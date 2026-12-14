// Keep the real thread mounted, including React's draft, attachments and media.
(keys, insert) => {
  if (window !== top || location.origin !== "https://www.instagram.com") return;
  const thread = () => /^\/direct\/t\/[^/]+\/?$/.test(location.pathname);
  const media = () => /^\/(reels?|p)\/[^/]+/.test(location.pathname);
  const marker = "data-instaflux-mini";
  const sheet = document.createElement("style");
  sheet.textContent =
    "[" +
    marker +
    '="hidden"]{display:none!important}' +
    "[" +
    marker +
    '="parent"]{margin:0!important;padding:0!important;width:100%!important;max-width:none!important;height:100%!important;min-height:0!important;transform:none!important}' +
    "[" +
    marker +
    '="thread"]{position:fixed!important;inset:0!important;width:100vw!important;max-width:none!important;min-width:0!important;height:calc(100dvh - var(--flux-strip,0px))!important;max-height:none!important;margin:0!important}';
  let path = "",
    panel = null,
    frame = 0;

  const dock = document.createElement("div");
  dock.id = "flux-emoji-strip";
  const root = dock.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host{all:initial;position:fixed;inset:auto 0 0;z-index:10;background:#17181b;color:#bfc0c5;box-shadow:0 -1px #34353a;display:block}
    button{border:0;background:none;color:inherit;cursor:pointer;padding:0;font:10px "Segoe UI",sans-serif}
    button:hover,button:focus-visible{color:#ffae77;background:#303036;border-radius:5px}
    button:disabled{opacity:.4;cursor:default}
    .row{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));margin:0 auto;max-width:576px;height:40px}
    .row[hidden]{display:none}
    span{display:block;font:clamp(15px,4.8vw,19px)/23px "Segoe UI Emoji",sans-serif;white-space:nowrap;overflow:hidden}
  `;
  const row = document.createElement("div");
  row.className = "row";
  row.hidden = true;
  root.append(style, row);
  function layout() {
    panel?.style.setProperty("--flux-strip", row.hidden ? "0px" : "40px");
  }
  function toggleStrip(repeat = false) {
    if (!panel?.isConnected || !dock.isConnected || location.pathname !== path)
      return false;
    if (!repeat) {
      row.hidden = !row.hidden;
      layout();
    }
    return true;
  }
  root.addEventListener("mousedown", (e) => e.preventDefault());
  for (let i = 1; i <= 12; i++) {
    const name = "F" + i,
      b = document.createElement("button"),
      icon = document.createElement("span");
    const binding = keys.find((k) => k.key === name);
    const value = binding?.action === "emoji" ? binding.value : "";
    icon.textContent = value || "–";
    b.append(icon, name);
    b.disabled = !value;
    b.title = name + " · " + (value || binding?.action || "Unassigned");
    b.onclick = (ev) => {
      if (
        !ev.isTrusted ||
        !value ||
        !panel?.isConnected ||
        location.pathname !== path
      )
        return;
      const editor = [...panel.querySelectorAll(editorSelector)].find(
        (e) => e.getClientRects().length && !e.closest('[role="dialog"]'),
      );
      if (editor) {
        editor.focus({ preventScroll: true });
        insert(editor, value);
      }
    };
    row.append(b);
  }
  const editorSelector =
    '[contenteditable="true"][role="textbox"],[contenteditable="true"][data-lexical-editor],textarea';
  const touched = new Set();
  function mark(node, kind) {
    node.setAttribute(marker, kind);
    touched.add(node);
  }
  function clear() {
    for (const el of touched) el.removeAttribute(marker);
    touched.clear();
    dock.remove();
    panel?.style.removeProperty("--flux-strip");
    panel = null;
    sheet.remove();
  }
  function exit() {
    try {
      sessionStorage.removeItem(key);
    } catch {}
    path = "";
    row.hidden = true;
    clear();
    observer.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener("resize", resize);
  }
  // Find a full-height column containing the bottom editor, before reaching
  // the wider split pane. Never select a search box or a modal editor.
  function findPanel() {
    const editors = document.querySelectorAll(editorSelector);
    for (const editor of editors) {
      const box = editor.getBoundingClientRect();
      if (
        !box.width ||
        box.bottom < innerHeight * 0.5 ||
        editor.closest('nav,aside,[role="dialog"],[role="search"]')
      )
        continue;
      let best = null;
      for (
        let node = editor.parentElement;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const r = node.getBoundingClientRect();
        if (
          !r.width ||
          r.height < innerHeight * 0.55 ||
          r.top > innerHeight * 0.15
        )
          continue;
        if (best && r.width > best.getBoundingClientRect().width + 32) break;
        if (
          node.querySelector(
            'nav a[href="/"],aside a[href^="/direct/t/"],[role="navigation"] a[href^="/direct/t/"]',
          )
        )
          break;
        if (!best || r.top < best.getBoundingClientRect().top - 8) best = node;
      }
      if (best) return best;
    }
  }

  // Desktop Instagram can mount its fixed icon rail in a zero-size portal.
  // Inspect only navigation landmarks and viewport-edge strips outside the chat.
  function hideRails() {
    if (!panel?.isConnected || location.pathname !== path) return;
    const candidates = new Set(
      document.querySelectorAll(
        'nav,[role=navigation],a[href="/explore/"],a[href="/direct/inbox/"],a[href="/reels/"]',
      ),
    );
    for (const y of [0.25, 0.5, 0.75]) {
      for (const el of document.elementsFromPoint(24, innerHeight * y))
        candidates.add(el);
    }
    for (const el of candidates) {
      if (
        panel.contains(el) ||
        el.contains(panel) ||
        el.closest("[role=dialog],[aria-modal=true]")
      )
        continue;
      for (
        let node = el;
        node && node !== document.body && !node.contains(panel);
        node = node.parentElement
      ) {
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const rail =
          r.left <= 8 &&
          r.width <= Math.min(360, innerWidth * 0.42) &&
          r.height >= innerHeight * 0.55;
        const bottom =
          r.bottom >= innerHeight - 6 &&
          r.width >= innerWidth * 0.6 &&
          r.height <= 105;
        if (rail || bottom) {
          mark(node, "hidden");
          break;
        }
      }
    }
  }
  function render() {
    frame = 0;
    if (!path) return;
    if (media()) {
      if (panel) clear();
      return;
    }
    if (location.pathname !== path) {
      exit();
      return;
    }
    if (panel?.isConnected && sheet.isConnected) return hideRails();
    if (panel || sheet.isConnected) clear();
    panel = findPanel();
    if (!panel) return;
    const bounds = panel.getBoundingClientRect();
    const hidden = [];
    for (
      let node = panel;
      node && node !== document.body;
      node = node.parentElement
    ) {
      for (const other of node.parentElement.children) {
        if (
          other === node ||
          other.matches("[role=dialog],[aria-modal=true],script,style") ||
          other.querySelector("[role=dialog]")
        )
          continue;
        const r = other.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const side =
          r.height > innerHeight * 0.45 &&
          (r.right <= bounds.left + 4 || r.left >= bounds.right - 4);
        const nav =
          other.matches("nav,aside,[role=navigation]") ||
          other.querySelector(
            'nav,[role=navigation],a[href="/direct/inbox/"],a[href="/explore/"],a[href="/reels/"]',
          );
        if (side || nav || (r.top >= bounds.bottom - 3 && r.height < 110))
          hidden.push(other);
      }
    }
    for (const el of hidden) mark(el, "hidden");
    mark(panel, "thread");
    for (
      let p = panel.parentElement;
      p && p !== document.body;
      p = p.parentElement
    )
      mark(p, "parent");
    document.head.append(sheet);
    layout();
    document.body.append(dock);
    hideRails();
  }
  function schedule() {
    if (path && !frame) frame = requestAnimationFrame(render);
  }
  function resize() {
    if (path) {
      clear();
      render();
    }
  }
  const observer = new MutationObserver((changes) => {
    if (
      !panel?.isConnected ||
      location.pathname !== path ||
      !sheet.isConnected ||
      changes.some(
        (change) => change.addedNodes.length && !panel.contains(change.target),
      )
    )
      schedule();
  });
  function enter() {
    if (!thread() || !document.body) return;
    path = location.pathname;
    render();
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", resize);
  }
  window.addEventListener("instaflux:mini", () => (path ? exit() : enter()));
  window.navigation?.addEventListener("currententrychange", schedule);
  window.addEventListener("popstate", schedule);
  window.addEventListener("pageshow", schedule);
  // A full-document reel navigation can replace this JS context. Keep only
  // the random browser history key, never a conversation URL or message.
  const key = "flux:mini-return";
  window.navigation?.addEventListener("navigate", (ev) => {
    if (!path || location.pathname !== path) return;
    const next = new URL(ev.destination.url);
    if (
      next.origin !== location.origin ||
      !/^\/(reels?|p)\/[^/]+/.test(next.pathname)
    )
      return;
    try {
      sessionStorage.setItem(key, navigation.currentEntry.key);
    } catch {}
  });
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      try {
        const previous = sessionStorage.getItem(key);
        if (!previous) return;
        if (thread() && navigation.currentEntry.key === previous) {
          sessionStorage.removeItem(key);
          enter();
        } else if (
          media() &&
          navigation.entries()[navigation.currentEntry.index - 1]?.key ===
            previous
        ) {
          path = "return";
          render();
        } else sessionStorage.removeItem(key);
      } catch {}
    },
    { once: true },
  );
  return toggleStrip;
};
