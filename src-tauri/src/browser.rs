use super::{err, signal, Result};
use serde_json::Value;
use tauri::{
    webview::{NewWindowResponse, WebviewBuilder},
    AppHandle, LogicalPosition, LogicalSize, Manager, Rect, Url, Webview, WebviewUrl,
};
use webview2_com::{
    AcceleratorKeyPressedEventHandler, ClearBrowsingDataCompletedHandler,
    Microsoft::Web::WebView2::Win32::*,
};
use windows_core::Interface;

#[repr(C)]
struct LastInput {
    size: u32,
    time: u32,
}
#[link(name = "user32")]
extern "system" {
    fn GetLastInputInfo(info: *mut LastInput) -> i32;
    fn GetKeyState(key: i32) -> i16;
}
#[link(name = "kernel32")]
extern "system" {
    fn GetTickCount() -> u32;
}
pub fn idle() -> u32 {
    let mut info = LastInput { size: 8, time: 0 };
    // Windows reports both timestamps in wrapping milliseconds.
    unsafe {
        if GetLastInputInfo(&mut info) == 0 {
            0
        } else {
            GetTickCount().wrapping_sub(info.time) / 1000
        }
    }
}
fn key(v: u32) -> String {
    let mut s = String::new();
    let down = |k| unsafe { GetKeyState(k) < 0 };
    if down(91) || down(92) || down(165) {
        return s;
    }
    for (k, name) in [(17, "Ctrl+"), (18, "Alt+"), (16, "Shift+")] {
        if down(k) {
            s.push_str(name)
        }
    }
    s.push_str(&match v {
        112..=123 => format!("F{}", v - 111),
        48..=57 | 65..=90 => (v as u8 as char).to_string(),
        45 => "Insert".into(),
        188 => "Comma".into(),
        37 => "Left".into(),
        39 => "Right".into(),
        _ => return String::new(),
    });
    s
}
fn accelerators(view: &Webview, config: &Value) -> Result<()> {
    let app = view.app_handle().clone();
    let shortcuts = config["keys"].as_array().ok_or("Invalid mappings")?.clone();
    view.with_webview(move |platform| unsafe {
        let handler = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
            if let Some(args) = args {
                let mut status = COREWEBVIEW2_PHYSICAL_KEY_STATUS::default();
                args.PhysicalKeyStatus(&mut status)?;
                if status.IsKeyReleased.as_bool() {
                    return Ok(());
                }
                let mut vk = 0;
                args.VirtualKey(&mut vk)?;
                let chord = key(vk);
                if let Some(entry) = shortcuts.iter().find(|e| e["key"] == chord) {
                    if let Some(
                        action @ ("miniChat" | "settings" | "dm" | "lock" | "hide" | "fullscreen"
                        | "reload" | "back" | "forward"),
                    ) = entry["action"].as_str()
                    {
                        args.SetHandled(true)?;
                        if !status.WasKeyDown.as_bool() {
                            signal(&app, action)
                        }
                    }
                }
            }
            Ok(())
        }));
        let mut token = 0;
        if platform
            .controller()
            .add_AcceleratorKeyPressed(&handler, &mut token)
            .is_err()
        {
            eprintln!("Shortcut registration failed")
        }
    })
    .map_err(err)
}
pub fn cache(view: Webview) -> Result<()> {
    let (tx, rx) = std::sync::mpsc::channel();
    view.with_webview(move |v| unsafe {
        let done = ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
            let _ = tx.send(result.map_err(err));
            Ok(())
        }));
        let _ = v
            .controller()
            .CoreWebView2()
            .and_then(|c| c.cast::<ICoreWebView2_13>())
            .and_then(|c| c.Profile())
            .and_then(|p| p.cast::<ICoreWebView2Profile2>())
            .and_then(|p| p.ClearBrowsingData(COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE, &done));
    })
    .map_err(err)?;
    rx.recv_timeout(std::time::Duration::from_secs(15))
        .map_err(err)?
}
fn valid(u: &Url) -> bool {
    u.scheme() == "https" && u.port().is_none() && u.username().is_empty() && u.password().is_none()
}
fn allowed(u: &Url) -> bool {
    valid(u)
        && matches!(
            u.host_str(),
            Some(
                "www.instagram.com"
                    | "instagram.com"
                    | "accountscenter.instagram.com"
                    | "www.facebook.com"
                    | "m.facebook.com"
                    | "accountscenter.facebook.com"
            )
        )
}
fn external(u: &Url) {
    if valid(u)
        && matches!(u.domain(),Some(d) if d.contains('.')&&!d.ends_with(".localhost")&&!d.ends_with(".local")&&!d.ends_with(".invalid"))
    {
        let _ = open::that_detached(u.as_str());
    }
}
pub fn page(u: &Url) -> String {
    if u.host_str() == Some("www.instagram.com")
        && ["/direct/", "/explore/", "/reels/", "/p/", "/reel/"]
            .iter()
            .any(|prefix| u.path().starts_with(prefix))
    {
        u.path().into()
    } else {
        "/".into()
    }
}
fn bounds(app: &AppHandle, compact: bool) -> Result<(LogicalPosition<f64>, LogicalSize<f64>)> {
    let w = app.get_window("main").ok_or("Missing shell")?;
    let size = w
        .inner_size()
        .map_err(err)?
        .to_logical::<f64>(w.scale_factor().map_err(err)?);
    let h = if compact { 32. } else { 36. };
    Ok((
        LogicalPosition::new(0., h),
        LogicalSize::new(size.width.max(1.), (size.height - h).max(1.)),
    ))
}
pub fn resize(app: &AppHandle, compact: bool) -> Result<()> {
    if let Some(v) = app.get_webview("instagram") {
        let (p, s) = bounds(app, compact)?;
        v.set_bounds(Rect {
            position: p.into(),
            size: s.into(),
        })
        .map_err(err)?
    }
    Ok(())
}
// Serialize profile changes and never delete the currently mounted directory.
static CURRENT: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());
fn profile_id(s: &str) -> bool {
    s.len() == 36 && s.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}
pub fn remove_profile(root: &std::path::Path, id: &str) -> Result<()> {
    let active = CURRENT.lock().map_err(err)?;
    if !profile_id(id) || active.eq_ignore_ascii_case(id) {
        return Err("Return to Instagram to finish switching before removal".into());
    }
    let parent = root.join("profiles");
    let dir = parent.join(id);
    if dir.try_exists().map_err(err)? {
        let canonical = dir.canonicalize().map_err(err)?;
        if canonical != root.canonicalize().map_err(err)?.join("profiles").join(id) {
            return Err("Unexpected profile location".into());
        }
        std::fs::remove_dir_all(canonical).map_err(err)?;
    }
    Ok(())
}
pub fn mount(app: &AppHandle, data: Value) -> Result<()> {
    let mut current = CURRENT.lock().map_err(err)?;
    let id = data["id"]
        .as_str()
        .filter(|s| profile_id(s))
        .ok_or("Invalid profile")?;
    let config = &data["options"];
    let base = Url::parse("https://www.instagram.com/").map_err(err)?;
    let requested = base
        .join(data["page"].as_str().unwrap_or("/"))
        .map_err(err)?;
    let url = base.join(&page(&requested)).map_err(err)?;
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(err)?
        .join("profiles")
        .join(id);
    std::fs::create_dir_all(&dir).map_err(err)?;
    let script = format!(
        "if(window===top && location.origin==='https://www.instagram.com')({})({},{});",
        include_str!("adapter.js").trim().trim_end_matches(';'),
        config,
        include_str!("mini.js").trim().trim_end_matches(';')
    );
    let app_for_reels = app.clone();
    let builder = WebviewBuilder::new("instagram", WebviewUrl::External(url))
        .data_directory(dir)
        .initialization_script(script)
        .on_navigation(|u| {
            if allowed(u) {
                true
            } else {
                external(u);
                false
            }
        })
        .on_new_window(move |u, _| {
            if valid(&u)
                && u.host_str() == Some("www.instagram.com")
                && u.path().starts_with("/reel/")
            {
                if let Some(site) = app_for_reels.get_webview("instagram") {
                    tauri::async_runtime::spawn(async move {
                        let _ = site.navigate(u);
                    });
                }
            } else {
                external(&u);
            }
            NewWindowResponse::Deny
        });
    let (p, s) = bounds(app, config["compact"] == true)?;
    if let Some(old) = app.get_webview("instagram") {
        old.close().map_err(err)?;
    }
    let v = app
        .get_window("main")
        .ok_or("Missing shell")?
        .add_child(builder, p, s)
        .map_err(err)?;
    *current = id.to_owned();
    if super::LOCKED.load(std::sync::atomic::Ordering::SeqCst) {
        v.hide().map_err(err)?;
        return Err("Locked".into());
    }
    accelerators(&v, config)?;
    v.set_focus().map_err(err)
}
#[test]
fn profile_boundaries() {
    let dir = tempfile::tempdir().unwrap();
    assert!(remove_profile(dir.path(), "../profiles").is_err());
    let id = "451d44b3-7396-4b9d-9b15-96aa32805c60";
    let profile = dir.path().join("profiles").join(id);
    std::fs::create_dir_all(&profile).unwrap();
    remove_profile(dir.path(), id).unwrap();
    assert!(!profile.exists());
}
#[test]
fn navigation() {
    for url in [
        "http://www.instagram.com",
        "https://www.instagram.com.evil.com",
        "https://guest@www.instagram.com",
        "https://tauri.localhost",
        "file:///C:/x",
    ] {
        assert!(!allowed(&Url::parse(url).unwrap()))
    }
    let u = Url::parse("https://www.instagram.com/direct/inbox/?token=private").unwrap();
    assert!(allowed(&u));
    assert_eq!(page(&u), "/direct/inbox/");
}
