import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { resolve } from "node:path";
test("built React shell with simulated native operations", async () => {
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(5000);
    await p.route("https://localhost/**", (r) =>
      r.fulfill({
        path: resolve("dist", "." + new URL(r.request().url()).pathname),
      }),
    );
    await p.addInitScript(() => {
      window.calls = [];
      window.__TAURI_INTERNALS__ = {
        metadata: {
          currentWindow: { label: "main" },
          currentWebview: { label: "main", windowLabel: "main" },
        },
        transformCallback: () => 1,
        invoke: async (cmd, args) => {
          if (cmd !== "control") return false;
          const { op, data } = args;
          window.calls.push(op);
          if (op === "load") return JSON.parse(localStorage.state ?? "null");
          if (op === "save") localStorage.state = JSON.stringify(data);
          if (op === "boot") return { protected: false, startup: false };
          if (op === "page") return "/";
        },
      };
    });
    const btn = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await p.goto("https://localhost/index.html");
    await p.waitForFunction(() => window.calls.includes("mount"));
    await btn("Settings");
    for (const page of [
      "General",
      "Appearance",
      "Performance",
      "Accounts",
      "Notifications",
      "About",
      "Quick Replies",
      "Hotkeys",
    ]) {
      await btn(page);
      await p.locator("h1").getByText(page, { exact: true }).waitFor();
    }
    await btn("Add shortcut");
    const field = p.locator("dialog input");
    await field.press("F1");
    await p.locator("textarea").fill("✨");
    await btn("Save");
    await p.getByText("Already assigned", { exact: false }).waitFor();
    await field.press("Control+J");
    await btn("Save");
    await p
      .locator("tr")
      .filter({ hasText: "Ctrl+J" })
      .getByTitle("Edit shortcut")
      .click();
    await p.locator("textarea").fill("❤️✨");
    await btn("Save");
    await btn("Add shortcut");
    await p
      .locator("dialog select")
      .selectOption({ label: "Toggle emoji strip" });
    await field.press("Insert");
    await btn("Save");
    await p
      .locator("tr")
      .filter({ hasText: "Insert" })
      .getByText("Toggle emoji strip")
      .waitFor();
    await btn("Backup & Restore");
    const dl = p.waitForEvent("download");
    await btn("Export JSON");
    const path = await (await dl).path();
    p.on("dialog", (d) => d.accept());
    await p.locator("input[type=file]").setInputFiles(path);
    await btn("Instagram");
    await p.waitForFunction(
      () => window.calls.filter((c) => c === "mount").length === 2,
    );
    await p.reload();
    await p.waitForFunction(() => window.calls.includes("mount"));
    await p.setViewportSize({ width: 320, height: 640 });
    assert.equal(await p.locator('header [title="Hotkeys"]').count(), 0);
    await btn("Settings");
    await p.getByLabel("Settings category").selectOption("Hotkeys");
    await p.locator("table").waitFor();
    for (const width of [320, 390, 512]) {
      await p.setViewportSize({ width, height: 640 });
      assert.equal(
        await p
          .locator("section")
          .evaluate((e) => e.scrollWidth <= e.clientWidth),
        true,
        "overflow at " + width,
      );
    }
    assert.match(
      await p.locator("tr").filter({ hasText: "Ctrl+J" }).innerText(),
      /❤️✨/,
    );
    await p.getByLabel("Settings category").selectOption("Privacy");
    await p.getByPlaceholder("New PIN", { exact: false }).fill("123456");
    await p.getByPlaceholder("Repeat PIN").fill("123456");
    await btn("Save PIN");
    await btn("Lock now");
    await p.getByText("Unlock InstaFlux").waitFor();
    assert.equal(await p.locator("aside").count(), 0);
    await p.getByPlaceholder("Local PIN").fill("123456");
    await btn("Unlock");
    await p.waitForFunction(
      () =>
        window.calls.indexOf("unlock") > 0 &&
        window.calls.lastIndexOf("showView") > window.calls.indexOf("unlock"),
    );
  } finally {
    await b.close();
  }
});
