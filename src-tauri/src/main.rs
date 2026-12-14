#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod browser;
mod storage;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Webview, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
static LOCKED: AtomicBool = AtomicBool::new(true);

fn signal(app: &AppHandle, action: &str) {
    let _ = app.emit_to(tauri::EventTarget::webview("main"), "action", action);
}
fn restore(app: &AppHandle) {
    if let Some(w) = app.get_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
fn trusted(url: &tauri::Url) -> bool {
    let origin = url.origin().ascii_serialization();
    origin == "http://tauri.localhost"
        || (cfg!(debug_assertions) && origin == "http://localhost:1420")
}
#[tauri::command]
async fn control(webview: Webview, op: String, data: Value) -> Result<Value> {
    if webview.label() != "main" || !trusted(&webview.url().map_err(err)?) {
        return Err("Local shell required".into());
    }
    let app = webview.app_handle();
    let root = app.path().app_local_data_dir().map_err(err)?;
    let pin = root.join("lock");
    let prefs = root.join("preferences.json");
    let protected = pin.try_exists().map_err(err)?;
    let site = || {
        app.get_webview("instagram")
            .ok_or("No active profile".to_string())
    };
    match op.as_str() {
        "boot" => {
            if !protected {
                LOCKED.store(false, Ordering::SeqCst)
            }
            return Ok(
                json!({"protected":protected,"startup":app.autolaunch().is_enabled().map_err(err)?}),
            );
        }
        "unlock" => {
            storage::verify(&pin, &data)?;
            LOCKED.store(false, Ordering::SeqCst);
        }
        "quit" => app.exit(0),
        _ if LOCKED.load(Ordering::SeqCst) => return Err("Unlock InstaFlux first".into()),
        "lock" if protected => {
            if let Ok(v) = site() {
                v.hide().map_err(err)?;
            }
            LOCKED.store(true, Ordering::SeqCst);
            let _ = webview.set_focus();
        }
        "pin" => {
            if protected {
                storage::verify(&pin, &data["old"])?;
            }
            storage::set_pin(&pin, &data["next"])?;
        }
        "load" => {
            if prefs.try_exists().map_err(err)? {
                return serde_json::from_slice(&std::fs::read(prefs).map_err(err)?).map_err(err);
            }
        }
        "save" if data["config"]["version"] == 1 => {
            let bytes = serde_json::to_vec(&data).map_err(err)?;
            if bytes.len() > 2_000_000 {
                return Err("Preferences exceed 2 MB".into());
            }
            storage::write(&prefs, &bytes)?;
        }
        "startup" => {
            if data == true {
                app.autolaunch().enable()
            } else {
                app.autolaunch().disable()
            }
            .map_err(err)?;
        }
        "mount" => browser::mount(app, data)?,
        "removeProfile" => {
            let id = data.as_str().ok_or("Expected a profile id")?;
            let saved: Value =
                serde_json::from_slice(&std::fs::read(&prefs).map_err(err)?).map_err(err)?;
            if saved["active"] == id
                || !saved["profiles"]
                    .as_array()
                    .is_some_and(|ps| ps.iter().any(|p| p["id"] == id))
            {
                return Err("Select another profile first".into());
            }
            browser::remove_profile(&root, id)?;
        }
        "hideView" => {
            if let Ok(v) = site() {
                v.hide().map_err(err)?
            }
            let _ = webview.set_focus();
        }
        "showView" => {
            let v = site()?;
            v.show().map_err(err)?;
            v.set_focus().map_err(err)?;
        }
        "resize" => browser::resize(app, data == true)?,
        "page" => return Ok(json!(browser::page(&site()?.url().map_err(err)?))),
        "clear" => site()?.clear_all_browsing_data().map_err(err)?,
        "reload" => site()?.reload().map_err(err)?,
        "miniChat" => site()?.eval("if(location.origin==='https://www.instagram.com')window.dispatchEvent(new Event('instaflux:mini'))").map_err(err)?,
        "back" => site()?.eval("history.back()").map_err(err)?,
        "forward" => site()?.eval("history.forward()").map_err(err)?,
        "cache" => browser::cache(site()?)?,
        "idle" => return Ok(json!(browser::idle())),
        "repo" | "issue" => open::that_detached(if op == "repo" {
            "https://github.com/developer-pranav/instaflux"
        } else {
            "https://github.com/developer-pranav/instaflux/issues/new"
        })
        .map_err(err)?,
        _ => return Err("Unavailable action".into()),
    }
    Ok(Value::Null)
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| restore(app)))
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("boundary")
                .on_navigation(|v, url| v.label() != "main" || trusted(url))
                .build(),
        )
        .invoke_handler(tauri::generate_handler![control])
        .setup(|app| {
            let menu = Menu::new(app)?;
            for (id, label) in [
                ("show", "Show InstaFlux"),
                ("hide", "Hide InstaFlux"),
                ("settings", "Open Settings"),
                ("lock", "Lock Application"),
                ("toggle", "Enable / Disable Hotkeys"),
                ("quit", "Quit InstaFlux"),
            ] {
                menu.append(&MenuItem::with_id(app, id, label, true, None::<&str>)?)?;
            }
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("InstaFlux")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|a, e| {
                    let id = e.id().as_ref();
                    if matches!(id, "show" | "settings" | "quit") {
                        restore(a)
                    }
                    signal(a, id)
                })
                .on_tray_icon_event(|tray, e| {
                    if matches!(
                        e,
                        TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        }
                    ) {
                        restore(tray.app_handle())
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|w, e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                api.prevent_close();
                signal(w.app_handle(), "close")
            }
        })
        .run(tauri::generate_context!())
        .expect("Unable to start InstaFlux")
}
