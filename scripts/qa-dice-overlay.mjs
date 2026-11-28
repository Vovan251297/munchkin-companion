/** Visual & functional QA for v0.4 3D TavernDiceOverlay (manual close) & FAB over parchment. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/v0.4");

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
      for (const name of ["Лютик", "Геральт", "Йеннифэр", "Цири"]) {
        store.dispatch(action.addParticipant(name));
      }
      store.dispatch(action.startParty());
    });
    await page.waitForSelector(".tavern-dice-bar-btn");
    await page.evaluate(() => document.fonts.ready);

    // 1. Проверка 3D-полёта, приземления, отсутствия автоскрытия и ручного закрытия на 390×844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);

    await page.click(".tavern-dice-bar-btn");
    await page.waitForSelector('.tavern-dice-overlay[data-rolling="true"]');
    await page.waitForTimeout(280);

    const midTransform = await page.evaluate(() => {
      const cube = document.querySelector(".tavern-dice-cube");
      return cube ? getComputedStyle(cube).transform : "none";
    });
    assert.notEqual(midTransform, "none", "Cube must have active 3D transform mid-roll");
    await page.screenshot({ path: path.join(SHOT_DIR, "dice_roll_mid_390.png") });
    console.log(`[3D mid-roll 390x844] transform=${midTransform.slice(0, 48)}...`);

    // Ждём приземления (~1000ms), затем ещё 1500ms чтобы убедиться, что не закрывается сам
    await page.waitForSelector('.tavern-dice-overlay[data-rolling="false"]');
    await page.waitForTimeout(1500);
    assert.equal(
      await page.locator(".tavern-dice-overlay").count(),
      1,
      "Overlay must stay open until manually closed",
    );
    assert.equal(
      await page.locator(".tavern-toast").count(),
      0,
      "Duplicate dice toast must not be shown",
    );
    await page.waitForSelector('.tavern-dice-close-btn:has-text("Закрыть")');
    await page.screenshot({ path: path.join(SHOT_DIR, "dice_roll_landed_390.png") });
    console.log("[3D landed 390x844] stayed open >1.5s, Закрыть visible, no duplicate toast");

    // Закрываем кнопкой «Закрыть»
    await page.click(".tavern-dice-close-btn");
    await page.waitForTimeout(60);
    assert.equal(await page.locator(".tavern-dice-overlay").count(), 0);

    // 2. Проверка FAB поверх пергамента на 390×844 и 320×568
    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const fab = document.querySelector(".tavern-dice-bar-btn");
        const nav = document.querySelector(".tavern-bottom-nav");
        const fabRect = fab.getBoundingClientRect();
        const navRect = nav.getBoundingClientRect();
        const cards = [...document.querySelectorAll(".tavern-table-stack > .tavern-card")].map((el) =>
          el.getBoundingClientRect(),
        );
        const overlapsParchment = cards.some(
          (cr) =>
            fabRect.right > cr.left &&
            fabRect.left < cr.right &&
            fabRect.bottom > cr.top &&
            fabRect.top < cr.bottom,
        );

        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          fabW: Math.round(fabRect.width),
          fabH: Math.round(fabRect.height),
          fabRight: Math.round(fabRect.right),
          fabBottom: Math.round(fabRect.bottom),
          navTop: Math.round(navRect.top),
          overlapsParchment,
        };
      });

      assert.ok(m.overflow <= 1, `Overflow at ${w}px: ${m.overflow}`);
      assert.ok(
        m.fabW >= 44 && m.fabW <= 64 && m.fabH >= 44 && m.fabH <= 64,
        `FAB size out of bounds (${m.fabW}x${m.fabH}) at ${w}px`,
      );
      assert.ok(
        Math.abs(m.fabRight - (w - 16)) <= 1,
        `FAB right (${m.fabRight}) != grid right (${w - 16}) at ${w}px`,
      );
      assert.ok(
        m.fabBottom <= m.navTop,
        `FAB bottom (${m.fabBottom}) overlaps BottomNav top (${m.navTop}) at ${w}px`,
      );
      assert.ok(m.overlapsParchment, `FAB should sit over parchment cards at ${w}px`);

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "fab_over_parchment_390.png") });
      }
      console.log(
        `[fab over parchment ${w}x${h}] overflow=${m.overflow} fab=${m.fabW}x${m.fabH} R=${m.fabRight} fabBottom=${m.fabBottom}<=navTop=${m.navTop}`,
      );
    }

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL DICE 3D & TIGHT FAB QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
