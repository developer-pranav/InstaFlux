import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fresh, migrateMiniChat } from "../src/model.ts";
test("existing shortcuts survive Mini Chat migration", () => {
  const s = fresh();
  assert.equal(
    s.config.keys.some((k) => k.action === "toggleStrip" || k.key === "Insert"),
    false,
  );
  delete s.miniChatMigrated;
  s.config.keys = s.config.keys.filter((k) => k.action !== "miniChat");
  const conflict = structuredClone(s);
  conflict.config.keys[0].key = "Ctrl+Shift+M";
  assert.equal(
    migrateMiniChat(conflict).config.keys.filter((k) => k.action === "miniChat")
      .length,
    0,
  );
  migrateMiniChat(s);
  assert.equal(s.config.keys.at(-1).key, "Ctrl+Shift+M");
  s.config.keys.pop();
  assert.equal(
    migrateMiniChat(s).config.keys.some((k) => k.action === "miniChat"),
    false,
  );
});
const html = `<!doctype html><style>
body{margin:0}main{display:flex;height:calc(100vh - 52px)}
aside{width:85px}section{display:flex;flex-direction:column;justify-content:space-between;flex:1}
nav{height:52px}[role=textbox]{height:45px}
</style><main><aside><a href="/direct/t/b/">Other chat</a></aside>
<section><header>Current chat</header><a href="/reel/fixture/">Watch reel</a>
<div role="textbox" contenteditable="true"></div></section></main><nav>Explore</nav>`;
test("Mini Chat keeps the composer, handles reel navigation and restores layout", async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage({ viewport: { width: 512, height: 720 } });
    p.setDefaultTimeout(4000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: r.request().url().includes("/reel/")
          ? "<video controls></video>"
          : html,
      }),
    );
    const script = (name) =>
      readFileSync("src-tauri/src/" + name + ".js", "utf8")
        .trim()
        .replace(/;$/, "");
    await p.addInitScript(
      "(" +
        script("adapter") +
        ")(" +
        JSON.stringify({
          keys: [
            ...fresh().config.keys,
            { key: "Insert", action: "toggleStrip", enabled: true, value: "" },
          ],
          rules: [],
        }) +
        "," +
        script("mini") +
        ")",
    );
    const send = (name) =>
      p.evaluate(
        (n) =>
          window.dispatchEvent(
            new Event("instaflux:" + n, { cancelable: true }),
          ),
        name,
      );
    const chat = "https://www.instagram.com/direct/t/a/";
    await p.goto(chat);
    await p.getByRole("textbox").fill("draft ❤️");
    await send("mini");
    for (const name of ["aside", "nav"])
      assert.equal(await p.locator(name).isVisible(), false);
    assert.equal(
      await p.locator("section").evaluate((e) => e.offsetWidth),
      512,
    );
    await p.setViewportSize({ width: 350, height: 650 });
    await p.waitForFunction(
      () => document.querySelector("section").offsetWidth === 350,
    );

    const dock = p.locator("#flux-emoji-strip");
    await p.getByRole("textbox").focus();
    await p.keyboard.press("End");
    await p.keyboard.press("F12");
    assert.equal(await p.getByRole("textbox").innerText(), "draft ❤️✨");
    await p.keyboard.press("Backspace");
    assert.equal(await dock.locator(".handle").count(), 0);
    assert.equal(await dock.isVisible(), false);
    await p.keyboard.down("Insert");
    await p.keyboard.down("Insert");
    await p.keyboard.up("Insert");
    assert.equal(await dock.isVisible(), true);
    await p.keyboard.press("Insert");
    assert.equal(await dock.isVisible(), false);
    assert.equal(await p.getByRole("textbox").innerText(), "draft ❤️");
    await p.keyboard.press("Insert");
    const tiles = dock.locator(".row button");
    assert.equal(await tiles.count(), 12);
    assert.equal(await tiles.first().isVisible(), true);
    await p.setViewportSize({ width: 320, height: 650 });
    await p.waitForFunction(
      () => document.querySelector("section").offsetWidth === 320,
    );
    const boxes = await tiles.evaluateAll((list) =>
      list.map((b) => b.getBoundingClientRect().toJSON()),
    );
    assert.equal(new Set(boxes.map((r) => r.top)).size, 1);
    assert.ok(boxes[11].right <= 320.1);
    await p.getByRole("textbox").focus();
    await p.keyboard.press("End");
    await tiles.last().click();
    assert.equal(await p.getByRole("textbox").innerText(), "draft ❤️✨");
    await p.keyboard.press("Backspace");
    await p.keyboard.press("Insert");
    assert.equal(await tiles.first().isVisible(), false);
    await p.keyboard.press("Insert");
    await p.keyboard.press("F12");
    assert.equal(await p.getByRole("textbox").innerText(), "draft ❤️✨");
    assert.equal(await tiles.first().isVisible(), true);
    await p.keyboard.press("Backspace");
    await p.keyboard.press("Insert");
    await p.setViewportSize({ width: 1536, height: 820 });
    await p.evaluate(() => {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width:0;height:0";
      const rail = document.createElement("div");
      rail.id = "desktop-rail";
      rail.style.cssText =
        "position:fixed;left:0;top:0;width:72px;height:100vh;z-index:99";
      rail.textContent = "Home";
      wrapper.append(rail);
      document.body.append(wrapper);
    });
    await p.locator("#desktop-rail").waitFor({ state: "hidden" });
    assert.equal(await p.locator("#flux-return").count(), 0);
    assert.deepEqual(await p.locator("section").boundingBox(), {
      x: 0,
      y: 0,
      width: 1536,
      height: 820,
    });
    assert.equal(await send("back"), true);
    assert.equal(await p.locator("aside").isVisible(), false);
    await send("mini");
    assert.equal(await dock.count(), 0);
    assert.equal(await p.locator("#desktop-rail").isVisible(), true);
    assert.equal(await p.locator("nav").isVisible(), true);
    assert.equal(await p.getByRole("textbox").innerText(), "draft ❤️");
    await send("mini");
    await p.evaluate(() => history.pushState({}, "", "/reel/42/"));
    await p.goBack();
    await p.locator('[data-instaflux-mini="thread"]').waitFor();
    assert.equal(await p.getByRole("textbox").innerText(), "draft ❤️");
    await p.getByText("Watch reel").click();
    await p.locator("video").waitFor();
    await p.goBack();
    await p.waitForURL(chat);
    await p.locator('[data-instaflux-mini="thread"]').waitFor();
    await send("mini");
    assert.equal(await p.locator("aside").isVisible(), true);
    await p.goto("https://www.instagram.com/direct/inbox/");
    await send("mini");
    assert.equal(await p.locator("#flux-return").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
});
