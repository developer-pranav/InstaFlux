import { useState } from "react";
import {
  SlidersHorizontal,
  Keyboard,
  MessagesSquare,
  Palette,
  Gauge,
  Bell,
  ShieldCheck,
  Users,
  Archive,
  Info,
  ArrowLeft,
  Check,
} from "lucide-react";
import {
  initial,
  schema,
  defaults,
  type Config,
  type Flag,
  type State,
} from "./model";
import { call } from "./native";
import { Editors } from "./editors";

const areas = {
  General: SlidersHorizontal,
  Hotkeys: Keyboard,
  "Quick Replies": MessagesSquare,
  Appearance: Palette,
  Performance: Gauge,
  Notifications: Bell,
  Privacy: ShieldCheck,
  Accounts: Users,
  "Backup & Restore": Archive,
  About: Info,
};
const groups: Record<string, Partial<Record<Flag, string>>> = {
  General: {
    minimized: "Start minimized",
    minTray: "Minimize to tray",
    closeTray: "Close to tray",
    size: "Remember window size",
    position: "Remember window position",
    last: "Restore last supported page",
    top: "Always on top",
    confirm: "Confirm before quitting",
  },
  Hotkeys: {
    hotkeys: "Enable shortcuts",
    repeat: "Repeat insertions while held",
    feedback: "Highlight field after insertion",
  },
  "Quick Replies": {
    quick: "Enable quick replies",
    expand: "Expand typed triggers",
  },
  Appearance: {
    compact: "Compact title bar",
    labels: "Hide navigation labels",
    reels: "Hide Reels navigation",
    stories: "Hide Stories",
    dm: "DM Only Mode",
  },
  Performance: {
    motion: "Reduce site animations",
    pause: "Pause autoplay without recent interaction",
    background: "Pause videos in hidden documents",
  },
  Privacy: { lockMin: "Lock on minimize or hide" },
};
type Props = {
  state: State;
  save: (s: State) => void;
  panel: string;
  show: (s: string) => void;
  run: (s: string) => void;
  protectedPin: boolean;
  protect: (b: boolean) => void;
  startup: boolean;
  auto: (b: boolean) => void;
  fail: (e: unknown) => void;
};
export function Panel({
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
}: Props) {
  const { config: c, profiles, active } = state;
  const [name, rename] = useState(""),
    [msg, tell] = useState("");
  const apply = (patch: Partial<Config>) =>
    save({ ...state, config: { ...c, ...patch } });
  function backup() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(c, null, 2)], { type: "application/json" }),
    );
    a.download = "InstaFlux.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function restore(f: File) {
    if (f.size > 1500000) throw Error("Backup exceeds 1.5 MB");
    const result = schema.safeParse(JSON.parse(await f.text()));
    if (!result.success)
      throw Error("Invalid backup • " + result.error.issues[0].message);
    if (confirm("Replace preferences, replies and shortcuts with this file?"))
      apply(result.data);
  }
  return (
    <div className="layout">
      <aside>
        <button onClick={() => run("return")}>
          <ArrowLeft />
          Instagram
        </button>
        <select
          className="compact-nav"
          aria-label="Settings category"
          value={panel}
          onChange={(e) => {
            tell("");
            show(e.target.value);
          }}
        >
          {Object.keys(areas).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <h2>Settings</h2>
        {Object.entries(areas).map(([a, Icon]) => (
          <button
            className={panel === a ? "chosen" : ""}
            key={a}
            onClick={() => {
              tell("");
              show(a);
            }}
          >
            <Icon />
            {a}
          </button>
        ))}
      </aside>
      <section key={panel}>
        <article>
          <h1>{panel}</h1>
          {panel === "General" && (
            <label className="row">
              Launch at Windows startup
              <input
                type="checkbox"
                checked={startup}
                onChange={() =>
                  call("startup", !startup)
                    .then(() => auto(!startup))
                    .catch(fail)
                }
              />
            </label>
          )}
          {panel === "Appearance" && (
            <label className="row">
              Shell theme
              <select
                value={c.theme}
                onChange={(e) =>
                  apply({ theme: e.target.value as Config["theme"] })
                }
              >
                <option>system</option>
                <option>dark</option>
                <option>light</option>
              </select>
            </label>
          )}
          {Object.entries(groups[panel] ?? {}).map(([k, text]) => (
            <label className="row" key={k}>
              {text}
              <input
                type="checkbox"
                checked={c[k as Flag]}
                disabled={k === "lockMin" && !protectedPin}
                onChange={(e) => apply({ [k]: e.target.checked })}
              />
            </label>
          ))}
          {panel === "Hotkeys" && (
            <p>
              Insertion always requires an editable field. F11 inserts 🥰 while
              editing by default. Use Ctrl + Shift + F for fullscreen. In Mini
              Chat, assign “Toggle emoji strip” to a key such as Insert.
            </p>
          )}
          {panel === "Quick Replies" && (
            <p>
              Give any saved message a unique trigger for text expansion.
              Replies insert at the caret and never send.
            </p>
          )}
          {["Hotkeys", "Quick Replies"].includes(panel) && (
            <Editors
              key={panel}
              c={c}
              apply={apply}
              replies={panel === "Quick Replies"}
            />
          )}
          {panel === "Performance" && (
            <p>
              InstaFlux 0.1.0 · WebView2 · Windows x64. Video controls are best
              effort. Background notifications may be interrupted.
            </p>
          )}
          {panel === "Notifications" && (
            <p>
              Native notification delivery, sound, focus muting and preview
              controls are unsupported. Use Instagram’s own notification
              preferences where available. The local lock cannot conceal Windows
              notifications.
            </p>
          )}
          {panel === "Privacy" && (
            <>
              <label className="row">
                Windows inactivity (minutes, 0 disables)
                <input
                  type="number"
                  min="0"
                  max="1440"
                  disabled={!protectedPin}
                  value={c.idle}
                  onChange={(e) =>
                    apply({
                      idle: Math.min(
                        1440,
                        Math.max(0, Math.floor(+e.target.value)),
                      ),
                    })
                  }
                />
              </label>
              <h2>Local lock</h2>
              <p>
                A PIN conceals the app on launch. It does not encrypt files or
                protect against a Windows administrator. There is no PIN
                recovery.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    fd = new FormData(form),
                    next = fd.get("next");
                  if (next !== fd.get("repeat"))
                    return tell("PINs do not match");
                  if (
                    !next &&
                    (!protectedPin || !confirm("Remove the local PIN?"))
                  )
                    return;
                  try {
                    await call("pin", { old: fd.get("old"), next });
                    protect(!!next);
                    if (!next) apply({ idle: 0, lockMin: false });
                    form.reset();
                    tell(next ? "PIN saved" : "PIN removed");
                  } catch (e) {
                    tell(String(e));
                  }
                }}
              >
                {protectedPin && (
                  <input
                    name="old"
                    type="password"
                    required
                    placeholder="Current PIN"
                  />
                )}
                <input
                  type="password"
                  name="next"
                  pattern="[0-9]{6,32}"
                  required={!protectedPin}
                  placeholder="New PIN · 6–32 digits"
                />
                <input type="password" name="repeat" placeholder="Repeat PIN" />
                <div className="actions">
                  <button className="primary">Save PIN</button>
                  {protectedPin && (
                    <button type="button" onClick={() => run("lock")}>
                      Lock now
                    </button>
                  )}
                </div>
                {protectedPin && (
                  <p>Leave both new fields empty to remove the lock.</p>
                )}
              </form>
              <h2>Browsing data</h2>
              <p>
                To sign out, use Instagram’s More → Log out. Clearing all data
                also signs out the loaded profile.
              </p>
              <button
                onClick={() =>
                  confirm(
                    "Clear all cookies and browsing data for the loaded profile?",
                  ) &&
                  call("clear")
                    .then(() => call("reload"))
                    .then(() => tell("Clear requested"))
                    .catch(fail)
                }
              >
                Clear browsing data
              </button>
            </>
          )}
          {["Performance", "Privacy"].includes(panel) && (
            <button
              onClick={() =>
                confirm("Clear the loaded profile’s disk cache?") &&
                call("cache")
                  .then(() => tell("Cache cleared"))
                  .catch(fail)
              }
            >
              Clear cache
            </button>
          )}
          {panel === "Accounts" && (
            <>
              <p>
                Each profile has separate WebView2 storage. Return to Instagram
                to load your selection. Switch away and return to Instagram
                before deleting a profile and its local data.
              </p>
              {profiles.map((p) => (
                <div className="row" key={p.id}>
                  <input
                    aria-label="Profile name"
                    maxLength={50}
                    defaultValue={p.name}
                    onBlur={(e) => {
                      const n = e.target.value.trim() || p.name;
                      e.target.value = n;
                      save({
                        ...state,
                        profiles: profiles.map((t) =>
                          t === p ? { ...p, name: n } : t,
                        ),
                      });
                    }}
                  />
                  {active === p.id ? (
                    <Check />
                  ) : (
                    <button onClick={() => save({ ...state, active: p.id })}>
                      Switch
                    </button>
                  )}
                  <button
                    disabled={active === p.id}
                    onClick={async () => {
                      if (
                        !confirm(
                          "Permanently delete this profile and all its local browsing data?",
                        )
                      )
                        return;
                      try {
                        await call("removeProfile", p.id);
                        save({
                          ...state,
                          profiles: profiles.filter((t) => t !== p),
                        });
                      } catch (e) {
                        fail(e);
                      }
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <form
                className="actions"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!name.trim()) return;
                  const id = crypto.randomUUID();
                  save({
                    ...state,
                    active: id,
                    profiles: [
                      ...profiles,
                      { name: name.trim(), id, page: "/" },
                    ],
                  });
                  rename("");
                }}
              >
                <input
                  value={name}
                  maxLength={50}
                  placeholder="Profile name"
                  onChange={(e) => rename(e.target.value)}
                />
                <button className="primary">Add profile</button>
              </form>
            </>
          )}
          {panel === "Backup & Restore" && (
            <>
              <p>
                JSON includes reply text, triggers, shortcuts and preferences.
                Keep it private. Profiles, PINs, startup registration and
                session data stay on this computer.
              </p>
              <div className="actions">
                <button className="primary" onClick={backup}>
                  Export JSON
                </button>
                <label className="button">
                  Import JSON
                  <input
                    hidden
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) restore(file).catch(fail);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              <button
                onClick={() =>
                  confirm("Replace shortcuts?") && apply({ keys: defaults })
                }
              >
                Restore shortcuts
              </button>
              <button
                onClick={() =>
                  confirm(
                    "Reset preferences and delete custom replies and shortcuts?",
                  ) && apply(initial())
                }
              >
                Reset preferences
              </button>
            </>
          )}
          {panel === "About" && (
            <>
              <img width="58" src="/flux.svg" alt="" />
              <h2>InstaFlux 0.1.0</h2>
              <p>Flux your Instagram experience.</p>
              <p>
                Developer Pranav · MIT License
                <br />
                Rust · Tauri · React · Microsoft Edge WebView2
              </p>
              <p>Unofficial client. Unaffiliated with Instagram or Meta.</p>
              <button onClick={() => call("repo").catch(fail)}>
                GitHub repository
              </button>
              <button onClick={() => call("issue").catch(fail)}>
                Report issue
              </button>
            </>
          )}
          {msg && <p role="status">{msg}</p>}
          <p className="foot">
            Preferences save locally. Returning to Instagram reloads the site
            when integration settings change. Unsent drafts may be lost.
          </p>
        </article>
      </section>
    </div>
  );
}
