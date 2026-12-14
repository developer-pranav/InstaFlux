// Installed once, before site scripts. Keep the closure private to the top document.
(c, setupMini) => {
  const doc = document,
    active = () => doc.activeElement;
  const editable = (e) =>
    e &&
    !e.disabled &&
    !e.readOnly &&
    !e.closest("[aria-readonly=true],[aria-disabled=true]") &&
    (e.isContentEditable ||
      e instanceof HTMLTextAreaElement ||
      (e instanceof HTMLInputElement &&
        ["text", "search", "tel", "url"].includes(e.type) &&
        !/(username|password|one-time-code)/i.test(e.autocomplete) &&
        !/(username|password|verification|email)/i.test(e.name)));
  let writing = false;
  const edit = doc.execCommand.bind(doc);
  function insert(e, text) {
    if (writing || !editable(e) || active() !== e) return;
    writing = true;
    try {
      if (edit("insertText", false, text) && c.feedback)
        e.animate(
          [
            { outline: "2px solid #ff843a" },
            { outline: "2px solid transparent" },
          ],
          320,
        );
    } finally {
      writing = false;
    }
  }
  doc.addEventListener(
    "input",
    (ev) => {
      const e = active();
      if (
        !ev.isTrusted ||
        ev.isComposing ||
        ev.inputType !== "insertText" ||
        writing ||
        !c.rules.length ||
        !editable(e) ||
        ev.target !== e
      )
        return;
      const rich = e.isContentEditable,
        s = getSelection();
      if (
        rich
          ? !s.isCollapsed ||
            s.anchorNode?.nodeType !== 3 ||
            !e.contains(s.anchorNode)
          : e.selectionStart !== e.selectionEnd
      )
        return;
      const pos = rich ? s.anchorOffset : e.selectionStart,
        node = rich ? s.anchorNode : null;
      const before = (rich ? node.data : e.value).slice(
        Math.max(0, pos - 64),
        pos,
      );
      const rule = c.rules.find((r) => before.endsWith(r.trigger));
      if (!rule) return;
      // Chromium rejects nested editing commands during the original input event.
      setTimeout(() => {
        if (active() !== e) return;
        const from = pos - rule.trigger.length;
        if (rich) {
          if (
            !s.isCollapsed ||
            s.anchorNode !== node ||
            s.anchorOffset !== pos ||
            node.data.slice(from, pos) !== rule.trigger
          )
            return;
          s.setBaseAndExtent(node, from, node, pos);
        } else {
          if (
            e.selectionStart !== pos ||
            e.selectionEnd !== pos ||
            e.value.slice(from, pos) !== rule.trigger
          )
            return;
          e.setSelectionRange(from, pos);
        }
        insert(e, rule.text);
      }, 0);
    },
    true,
  );
  const toggleStrip = setupMini(c.keys, insert);
  window.addEventListener(
    "keydown",
    (ev) => {
      if (
        !ev.isTrusted ||
        ev.isComposing ||
        ev.metaKey ||
        ev.getModifierState("AltGraph")
      )
        return;
      const key =
        (ev.ctrlKey ? "Ctrl+" : "") +
        (ev.altKey ? "Alt+" : "") +
        (ev.shiftKey ? "Shift+" : "") +
        ev.code.replace(/^(Key|Digit|Arrow)/, "");
      const k = c.keys.find((x) => x.key === key),
        e = active();
      if (k?.action === "toggleStrip" && toggleStrip?.(ev.repeat)) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        return;
      }
      if (!k || !["emoji", "text", "reply"].includes(k.action) || !editable(e))
        return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      if (ev.repeat && !c.repeat) return;
      insert(e, k.value);
    },
    true,
  );
  doc.addEventListener(
    "DOMContentLoaded",
    () => {
      const style = doc.createElement("style");
      const hide = [];
      if (c.dm)
        hide.push(
          'nav a[href="/"]',
          'a[href="/"]:has(svg[aria-label="Home"])',
          'a[href^="/explore/"]:has(svg)',
        );
      if (c.dm || c.reels) hide.push('a[href="/reels/"]:has(svg)');
      if (c.dm || c.stories)
        hide.push('[aria-label="Stories"]', 'a[href^="/stories/"]:has(canvas)');
      if (c.labels) hide.push("nav a:has(svg) span:not(:has(svg))");
      style.textContent =
        (hide.length ? hide.join(",") + "{display:none!important}" : "") +
        (c.motion
          ? "*{animation-duration:.001s!important;transition-duration:.001s!important}"
          : "");
      doc.head.append(style);
      if (c.background)
        doc.addEventListener("visibilitychange", () => {
          if (doc.hidden)
            doc.querySelectorAll("video").forEach((v) => v.pause());
        });
      if (c.pause || c.background)
        doc.addEventListener(
          "play",
          (ev) => {
            if (
              ev.target instanceof HTMLVideoElement &&
              ((c.pause && !navigator.userActivation.isActive) ||
                (c.background && doc.hidden))
            )
              ev.target.pause();
          },
          true,
        );
    },
    { once: true },
  );
};
