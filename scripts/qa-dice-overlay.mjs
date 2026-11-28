/** Visual & functional QA for v0.4 3D TavernDiceOverlay & TavernDiceBar. */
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
      store.dispatch(action.startParty());
    });
    await page.waitForSelector(".tavern-dice-bar-btn");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      await page.click(".tavern-dice-bar-btn");
      await page.waitForSelector(".tavern-dice-overlay");
      // Даём 3D-анимации приземлиться (~850ms)
      await page.waitForTimeout(920);

      const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const overlay = document.querySelector(".tavern-dice-overlay");
        const cube = document.querySelector(".tavern-dice-cube");
        const faces = document.querySelectorAll(".tavern-dice-face").length;
        const target = document.querySelector(".tavern-dice-face--target");
        const mini = document.querySelector(".tavern-dice-mini");
        const miniPips = mini ? mini.querySelectorAll(".tavern-dice-mini-pip--on").length : 0;
        const bar = document.querySelector(".tavern-dice-bar");
        const barRect = bar ? bar.getBoundingClientRect() : null;
        const cubeRect = cube ? cube.getBoundingClientRect() : null;

        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          value: Number(overlay?.getAttribute("data-value") ?? "0"),
          nonce: Number(overlay?.getAttribute("data-roll-nonce") ?? "0"),
          faces,
          targetFace: Number(target?.getAttribute("data-face") ?? "0"),
          miniFace: Number(mini?.getAttribute("data-face") ?? "0"),
          miniPips,
          barHeight: barRect ? Math.round(barRect.height) : 0,
          cubeCenterX: cubeRect ? Math.round(cubeRect.left + cubeRect.width / 2) : 0,
          viewportHalfX: Math.round(doc.clientWidth / 2),
        };
      });

      assert.ok(m.overflow <= 1, `Overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.faces, 6, `Expected 6 cube faces at ${w}px`);
      assert.ok(m.value >= 1 && m.value <= 6, `Invalid rolled value: ${m.value}`);
      assert.equal(m.targetFace, m.value, `Target face ${m.targetFace} != value ${m.value}`);
      assert.equal(m.miniFace, m.value, `Mini face ${m.miniFace} != value ${m.value}`);
      assert.equal(m.miniPips, m.value, `Mini pip count ${m.miniPips} != value ${m.value}`);
      assert.ok(m.barHeight <= 62, `DiceBar height expanded unexpectedly: ${m.barHeight}px`);
      assert.ok(
        Math.abs(m.cubeCenterX - m.viewportHalfX) <= 2,
        `Cube not centered (${m.cubeCenterX} vs ${m.viewportHalfX}) at ${w}px`,
      );

      await page.screenshot({ path: path.join(SHOT_DIR, `dice_overlay_${w}.png`), fullPage: true });
      console.log(
        `[dice overlay ${w}x${h}] overflow=${m.overflow} value=${m.value} nonce=${m.nonce} barH=${m.barHeight}px`,
      );

      // Проверка мгновенного закрытия по клику
      await page.click(".tavern-dice-overlay");
      await page.waitForTimeout(50);
      const stillVisible = await page.locator(".tavern-dice-overlay").count();
      assert.equal(stillVisible, 0, `Overlay did not dismiss on click at ${w}px`);
    }

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL DICE OVERLAY QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
