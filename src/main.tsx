import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { Settings, Minus, Square, Copy, X, LockKeyhole } from "lucide-react";
import { call, win, mount, load, persist, signature } from "./native";
import type { State } from "./model";
import { Panel } from "./panel";
import "./style.css";

function App() {
  const [state, set] = useState<State>(),
    [panel, show] = useState(""),
    [locked, lock] = useState(false),
    [protectedPin, protect] = useState(false),
    [startup, auto] = useState(false),
    [max, maximize] = useState(false),
    [error, report] = useState(""),
    [pin, type] = useState("");
  const mounted = useRef(""),
    current = useRef<State>(undefined),
    busy = useRef(false),
    isLocked = useRef(false);
  const c = state?.config;
  function fail(e: unknown) {
    report(String(e));
    console.error("InstaFlux operation failed");
  }
  function save(s: State) {
    current.current = s;
    set(s);
    persist(s).catch(fail);
  }
  async function open(s: State) {
    await win.setAlwaysOnTop(s.config.top);
    if (mounted.current !== signature(s)) {
      const same =
        mounted.current && JSON.parse(mounted.current)[0] === s.active;
      const page = same
        ? await call<string>("page").catch(() => "/")
        : undefined;
      mounted.current = "";
      await mount(s, page);
      mounted.current = signature(s);
    } else await call("showView");
    await call("resize", s.config.compact);
    show("");
    report("");
  }
  async function init() {
    const s = await load();
    save(s);
    await open(s);
  }
  async function remember() {
    const s = current.current;
    if (!s || isLocked.current) return;
    let bounds = s.bounds;
    if (
      !(await win.isMinimized()) &&
      !(await win.isMaximized()) &&
      !(await win.isFullscreen())
    ) {
      const { x, y } = await win.outerPosition(),
        { width, height } = await win.innerSize();
      bounds = [x, y, width, height];
    }
    const page =
      s.config.last &&
      mounted.current &&
      JSON.parse(mounted.current)[0] === s.active
        ? await call<string>("page").catch(() => "/")
        : "/";
    const next = {
      ...s,
      bounds,
      profiles: s.profiles.map((p) => (p.id === s.active ? { ...p, page } : p)),
    };
    current.current = next;
    set(next);
    await persist(next);
  }
  async function act(a: string) {
    const s = current.current;
    if (a === "close") a = s?.config.closeTray ? "hide" : "quit";
    if (a === "quit") {
      if (s?.config.confirm && !confirm("Quit InstaFlux?")) return;
      try {
        await remember();
      } catch (e) {
        if (!confirm("Could not save window state. Quit anyway?"))
          return fail(e);
      }
      return call("quit");
    }
    if (a === "hide") {
      if (s?.config.lockMin && protectedPin && !isLocked.current)
        await act("lock");
      return win.hide();
    }
    if (isLocked.current || !s) return;
    switch (a) {
      case "settings":

      case "Privacy":
        await call("hideView");
        show(a === "settings" ? "General" : a);
        break;
      case "lock":
        if (!protectedPin) return act("Privacy");
        await call("lock");
        isLocked.current = true;
        lock(true);
        type("");
        show("");
        report("");
        break;
      case "fullscreen":
        return win.setFullscreen(!(await win.isFullscreen()));
      case "dm":
      case "toggle": {
        const next = {
          ...s,
          config: {
            ...s.config,
            ...(a === "dm"
              ? { dm: !s.config.dm }
              : { hotkeys: !s.config.hotkeys }),
          },
        };
        save(next);
        if (!panel) await open(next);
        break;
      }
      case "miniChat":
      case "back":
      case "forward":
      case "reload":
        return call(a);
      case "return":
        if (!busy.current) {
          busy.current = true;
          try {
            await open(s);
          } finally {
            busy.current = false;
          }
        }
        break;
    }
  }
  const run = (a: string) => act(a).catch(fail);
  const events = useRef(run);
  events.current = run;
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector("dialog") &&
        document.querySelector("aside")
      )
        events.current("return");
    };
    window.addEventListener("keydown", escape);
    const listener = getCurrentWebview().listen<string>("action", (e) =>
      events.current(e.payload),
    );
    let timer = 0;
    const resize = win.onResized(async () => {
      const s = current.current;
      maximize(await win.isMaximized());
      if (!s || isLocked.current) return;
      if (await win.isMinimized()) {
        if (s.config.minTray) events.current("hide");
        else if (s.config.lockMin && protectedPin) events.current("lock");
      } else {
        clearTimeout(timer);
        timer = window.setTimeout(
          () => call("resize", s.config.compact).catch(fail),
          16,
        );
      }
    });

    (async () => {
      const info = await call<{ protected: boolean; startup: boolean }>("boot");
      protect(info.protected);
      auto(info.startup);
      isLocked.current = info.protected;
      if (info.protected) lock(true);
      else await init();
      await win.show();
      if (!info.protected) await call("showView");
      if (current.current?.config.minimized) await win.minimize();
    })().catch((e) => {
      fail(e);
      win.show();
    });
    return () => {
      window.removeEventListener("keydown", escape);
      for (const p of [listener, resize]) p.then((off) => off());
    };
  }, []);
  useEffect(() => {
    if (!protectedPin || locked || !c?.idle) return;
    const t = setInterval(
      () =>
        call<number>("idle")
          .then((n) => {
            if (n >= c.idle * 60) events.current("lock");
          })
          .catch(fail),
      5000,
    );
    return () => clearInterval(t);
  }, [protectedPin, locked, c?.idle]);
  const controls = [
    ...(!locked
      ? ([["Settings", Settings, () => run("settings")]] as const)
      : []),
    ["Minimize", Minus, () => win.minimize()],
    [
      max ? "Restore" : "Maximize",
      max ? Copy : Square,
      () => win.toggleMaximize(),
    ],
    ["Close", X, () => run("close")],
  ] as const;
  return (
    <main className={(c?.theme ?? "dark") + (c?.compact ? " compact" : "")}>
      <header>
        <div
          className="drag"
          onMouseDown={(e) => {
            if (e.button === 0) {
              if (e.detail === 2) win.toggleMaximize();
              else win.startDragging();
            }
          }}
        >
          <img src="/flux.svg" alt="" />
          InstaFlux
        </div>
        {controls.map(([label, Icon, on]) => (
          <button key={label} title={label} aria-label={label} onClick={on}>
            <Icon
              size={label === "Maximize" || label === "Restore" ? 13 : 16}
            />
          </button>
        ))}
      </header>
      {locked ? (
        <form
          className="unlock"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy.current) return;
            busy.current = true;
            try {
              await call("unlock", pin);
              isLocked.current = false;
              type("");
              lock(false);
              report("");
              if (current.current) await open(current.current);
              else await init();
            } catch (e) {
              type("");
              fail(e);
            } finally {
              busy.current = false;
            }
          }}
        >
          <LockKeyhole />
          <h1>Unlock InstaFlux</h1>
          <input
            type="password"
            autoFocus
            required
            placeholder="Local PIN"
            value={pin}
            onChange={(e) => type(e.target.value)}
          />
          <button className="primary">Unlock</button>
        </form>
      ) : panel && state ? (
        <Panel
          {...{
            state,
            save,
            panel,
            show,
            run,
            protectedPin,
            protect,
            startup,
            auto,
            fail,
          }}
        />
      ) : (
        <div className="loading">
          {error ? (
            <button
              onClick={() =>
                current.current ? run("return") : location.reload()
              }
            >
              Retry
            </button>
          ) : (
            "Opening Instagram…"
          )}
        </div>
      )}
      {error && (
        <button className="error" onClick={() => report("")}>
          {error.slice(0, 320)} ×
        </button>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
