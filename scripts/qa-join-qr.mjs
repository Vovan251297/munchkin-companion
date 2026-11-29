/** Grid & visual QA for JoinScreen QR scanner UI and modal. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/v0.4");
const VIEWPORTS = [
  [320, 568],
  [360, 780],
  [390, 844],
  [412, 915],
];

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function launchBrowser() {
  const channels = [process.env.BROWSER_CHANNEL || "chrome", "msedge", undefined];
  for (const channel of channels) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // try next channel
    }
  }
  throw new Error("Could not launch Chromium/Chrome/Edge via Playwright");
}

function spread(values) {
  return Math.max(...values) - Math.min(...values);
}

async function measureJoin(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;
    const cards = [...document.querySelectorAll(".tavern-join-form > .tavern-card")].map((el) => {
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
    });
    const interactive = [
      ...document.querySelectorAll(".tavern-topbar-back, .tavern-join-form button, .tavern-join-form input"),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute("aria-label") || el.textContent?.trim() || el.id || el.tagName,
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });
    return { clientWidth: doc.clientWidth, overflow, cards, interactive };
  });
}

async function main() {
  const browser = await launchBrowser();
  const context = await browser.newContext();
  const page = await context.newPage();

  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) {
      errors.push(`console: ${m.text()}`);
    }
  });

  try {
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.go("join"));
    });
    await page.waitForSelector('button:has-text("Сканировать QR-код")');
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureJoin(page);
      assert.ok(m.overflow <= 1, `JoinScreen overflow at ${w}px: ${m.overflow}`);
      assert.ok(m.cards.length >= 2, `Expected >= 2 cards at ${w}px`);
      assert.ok(
        spread(m.cards.map((c) => c.left)) <= 1 && spread(m.cards.map((c) => c.right)) <= 1,
        `Card alignment mismatch at ${w}px`,
      );
      for (const el of m.interactive) {
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
      }

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "join_qr_390.png"), fullPage: true });
      }
      console.log(`[join ${w}x${h}] overflow=${m.overflow} L=${m.cards[0].left} R=${m.cards[0].right}`);
    }

    // Открытие и закрытие модалки сканера QR
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('button:has-text("Сканировать QR-код")');
    await page.waitForSelector('[role="dialog"][aria-label="Сканирование QR-кода"]');
    await page.waitForTimeout(100);

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      assert.ok(overflow <= 1, `Scanner modal overflow at ${w}px: ${overflow}`);
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "join_scanner_modal_390.png") });
      }
    }

    await page.click('[role="dialog"] button:has-text("Закрыть")');
    await page.waitForTimeout(60);
    assert.equal(await page.locator('[role="dialog"]').count(), 0, "Scanner dialog must close");
    console.log("[join scanner modal] opened and closed cleanly");

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL JOIN QR QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
