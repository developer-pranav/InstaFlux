import { useState } from "react";
import { Copy, Pencil, Trash2, Plus, Search } from "lucide-react";
import {
  actions,
  chord,
  defaults,
  emojis,
  schema,
  type Config,
  type Binding,
  type Reply,
} from "./model";
function actionLabel(action: Binding["action"]) {
  return action === "toggleStrip"
    ? "Toggle emoji strip"
    : action === "miniChat"
      ? "Mini Chat"
      : action;
}
export function Editors({
  c,
  apply,
  replies,
}: {
  c: Config;
  apply: (x: Partial<Config>) => void;
  replies: boolean;
}) {
  const [query, search] = useState(""),
    [entry, edit] = useState<Binding>(),
    [template, compose] = useState<Reply>(),
    [index, select] = useState(-1),
    [message, warn] = useState(""),
    [binding, assign] = useState("");
  const matches = (...s: string[]) =>
    s.join(" ").toLowerCase().includes(query.toLowerCase());
  const label = (k: Binding) =>
    k.action === "reply"
      ? (c.replies.find((r) => r.id === k.value)?.name ?? "")
      : k.value;
  function start(i: number, r?: Reply) {
    select(i);
    warn("");
    if (replies) {
      const t = r ??
        c.replies[i] ?? {
          name: "",
          text: "",
          enabled: true,
          trigger: "",
          id: crypto.randomUUID(),
        };
      compose(t);
      assign(
        c.keys.find((k) => k.action === "reply" && k.value === t.id)?.key ?? "",
      );
    } else
      edit(c.keys[i] ?? { key: "", action: "emoji", enabled: true, value: "" });
  }
  function close() {
    edit(undefined);
    compose(undefined);
  }
  function submit() {
    const keys = [...c.keys],
      list = [...c.replies];
    if (entry) keys[index < 0 ? keys.length : index] = entry;
    if (template) {
      list[index < 0 ? list.length : index] = template;
      const pos = keys.findIndex(
        (k) => k.action === "reply" && k.value === template.id,
      );
      if (binding)
        keys[pos < 0 ? keys.length : pos] = {
          action: "reply",
          key: binding,
          value: template.id,
          enabled: pos < 0 || keys[pos].enabled,
        };
      else if (pos >= 0) keys.splice(pos, 1);
    }
    const result = schema.safeParse({ ...c, keys, replies: list });
    if (!result.success) return warn(result.error.issues[0].message);
    apply(result.data);
    close();
  }
  const record = (
    <label>
      Shortcut
      <input
        readOnly
        placeholder="Press a combination"
        value={entry?.key ?? binding}
        onKeyDown={(e) => {
          if (["Tab", "Escape"].includes(e.key)) return;
          e.preventDefault();
          if (["Alt", "Shift", "Control", "Meta"].includes(e.key)) return;
          const key = e.key === "Backspace" ? "" : chord(e.nativeEvent);
          if (entry) edit({ ...entry, key });
          else assign(key);
        }}
      />
    </label>
  );
  return (
    <>
      <div className="tools">
        <Search size={15} />
        <input
          placeholder={
            replies ? "Find replies or triggers" : "Find a key, action or value"
          }
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {!replies && (
          <button
            onClick={() =>
              confirm("Replace all shortcut mappings?") &&
              apply({ keys: defaults })
            }
          >
            Restore defaults
          </button>
        )}
        <button className="primary" onClick={() => start(-1)}>
          <Plus />
          Add {replies ? "reply" : "shortcut"}
        </button>
      </div>
      {replies ? (
        c.replies.map(
          (r, i) =>
            matches(r.name, r.trigger, r.text) && (
              <div className="row" key={r.id}>
                <div className="grow">
                  <strong>{r.name}</strong> <code>{r.trigger}</code>
                  <p className="preview">{r.text}</p>
                </div>
                <input
                  type="checkbox"
                  aria-label={"Enable " + r.name}
                  checked={r.enabled}
                  onChange={() =>
                    apply({
                      replies: c.replies.map((t) =>
                        t === r ? { ...r, enabled: !r.enabled } : t,
                      ),
                    })
                  }
                />
                <button title="Edit reply" onClick={() => start(i)}>
                  <Pencil />
                </button>
                <button
                  title="Duplicate"
                  onClick={() =>
                    start(-1, {
                      ...r,
                      id: crypto.randomUUID(),
                      name: r.name + " copy",
                      trigger: "",
                    })
                  }
                >
                  <Copy />
                </button>
                <button
                  title="Delete reply"
                  onClick={() =>
                    confirm("Delete reply and its shortcuts?") &&
                    apply({
                      replies: c.replies.filter((t) => t !== r),
                      keys: c.keys.filter(
                        (k) => k.action !== "reply" || k.value !== r.id,
                      ),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            ),
        )
      ) : (
        <table>
          <thead>
            <tr>
              {["Shortcut", "Action", "Value", "On", ""].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.keys.map(
              (k, i) =>
                matches(k.key, actionLabel(k.action), label(k)) && (
                  <tr key={k.key}>
                    <td>
                      <kbd>{k.key}</kbd>
                    </td>
                    <td>{actionLabel(k.action)}</td>
                    <td>
                      <div className="preview">{label(k)}</div>
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Enable " + k.key}
                        checked={k.enabled}
                        onChange={() =>
                          apply({
                            keys: c.keys.map((t) =>
                              t === k ? { ...k, enabled: !k.enabled } : t,
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <button title="Edit shortcut" onClick={() => start(i)}>
                        <Pencil />
                      </button>
                      <button
                        title="Delete shortcut"
                        onClick={() =>
                          confirm("Delete " + k.key + "?") &&
                          apply({ keys: c.keys.filter((t) => t !== k) })
                        }
                      >
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ),
            )}
          </tbody>
        </table>
      )}
      {(entry || template) && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={close}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <h2>
              {index < 0 ? "New" : "Edit"} {entry ? "shortcut" : "reply"}
            </h2>
            {entry && (
              <>
                <label>
                  Action
                  <select
                    value={entry.action}
                    onChange={(e) =>
                      edit({
                        ...entry,
                        action: e.target.value as Binding["action"],
                        value: "",
                      })
                    }
                  >
                    {actions.map((a) => (
                      <option key={a} value={a}>
                        {actionLabel(a)}
                      </option>
                    ))}
                  </select>
                </label>
                {["emoji", "text"].includes(entry.action) && (
                  <label>
                    Insert
                    <textarea
                      required
                      value={entry.value}
                      onChange={(e) =>
                        edit({ ...entry, value: e.target.value })
                      }
                    />
                  </label>
                )}
                {entry.action === "emoji" && (
                  <div>
                    {emojis.map((x) => (
                      <button
                        type="button"
                        key={x}
                        onClick={() =>
                          edit({ ...entry, value: entry.value + x })
                        }
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                )}
                {entry.action === "reply" && (
                  <label>
                    Quick reply
                    <select
                      value={entry.value}
                      onChange={(e) =>
                        edit({ ...entry, value: e.target.value })
                      }
                    >
                      <option value="">Choose a reply</option>
                      {c.replies.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {template && (
              <>
                <label>
                  Name
                  <input
                    required
                    value={template.name}
                    onChange={(e) =>
                      compose({ ...template, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Message
                  <textarea
                    required
                    value={template.text}
                    onChange={(e) =>
                      compose({ ...template, text: e.target.value })
                    }
                  />
                </label>
                <label>
                  Expansion trigger (optional)
                  <input
                    value={template.trigger}
                    placeholder=":hello:"
                    onChange={(e) =>
                      compose({ ...template, trigger: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            {record}
            <p>
              Use Insert, F1–F12 or a combination with Ctrl or Alt. Backspace
              clears the field.
            </p>
            {message && <p role="alert">{message}</p>}
            <div className="actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button className="primary">Save</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
