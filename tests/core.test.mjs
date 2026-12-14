import test from "node:test";
import assert from "node:assert/strict";
import { initial, schema, options } from "../src/model.ts";
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const config = initial();
test("versioned backup and conflicts", () => {
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(config))), config);
  for (const bad of [
    { version: 2 },
    { pin: "secret" },
    { keys: [...config.keys, config.keys[0]] },
    { keys: [{ ...config.keys[0], key: "Alt+F4" }] },
  ])
    assert.equal(schema.safeParse({ ...config, ...bad }).success, false);
  assert.equal(options({ ...config, hotkeys: false }).keys.length, 0);
});
test("Edge editing fixture", async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await browser.newPage();
    const opts = options({
      ...config,
      expand: true,
      keys: [
        ...config.keys,
        {
          key: "Ctrl+G",
          action: "reply",
          value: config.replies[0].id,
          enabled: true,
        },
        { key: "Ctrl+Q", action: "text", value: "🫶🏽✨", enabled: true },
      ],
    });
    await p.addInitScript(
      "(" +
        readFileSync("src-tauri/src/adapter.js", "utf8")
          .trim()
          .replace(/;$/, "") +
        ")(" +
        JSON.stringify(opts) +
        "," +
        readFileSync("src-tauri/src/mini.js", "utf8").trim().replace(/;$/, "") +
        ")",
    );
    await p.goto(new URL("editor.html", import.meta.url).href);
    const input = p.locator("input").first(),
      press = (k) => p.keyboard.press(k);
    await input.focus();
    await press("End");
    await press("F1");
    await press("Control+q");
    assert.equal(await input.inputValue(), "Hello❤️🫶🏽✨");
    await p.locator("textarea").evaluate((e) => {
      e.focus();
      e.setSelectionRange(0, 6);
    });
    await press("Control+g");
    assert.equal(await p.inputValue("textarea"), "Good morning ❤️ after");
    await p.focus("div");
    await press("End");
    await p.keyboard.type(":love:");
    await p.waitForFunction(
      () => document.querySelector("output").value === "Test❤️",
      null,
      { timeout: 3000 },
    );
    await press("F11");
    assert.equal(await p.textContent("div"), "Test❤️🥰");
    await press("F12");
    assert.equal(await p.textContent("div"), "Test❤️🥰✨");
    await p.focus("[type=password]");
    await press("F2");
    assert.equal(await p.inputValue("[type=password]"), "");
  } finally {
    await browser.close();
  }
});
