/** Visual & functional QA for v0.4 3D TavernDiceOverlay, d6 FAB & transparent button chrome. */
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
    // 1. HomeScreen (прозрачность кнопок меню на тёмном дереве)
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForSelector(".tavern-btn");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(SHOT_DIR, "polish_home_390.png"), fullPage: true });

    // 2. TableScreen -> FAB кубика d6 + 3D оверлей
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.startParty());
    });
    await page.waitForSelector(".tavern-dice-bar-btn");

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      await page.click(".tavern-dice-bar-btn");
      await page.waitForSelector(".tavern-dice-overlay");
      await page.waitForTimeout(920);

      const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const overlay = document.querySelector(".tavern-dice-overlay");
        const cube = document.querySelector(".tavern-dice-cube");
        const faces = document.querySelectorAll(".tavern-dice-face").length;
        const target = document.querySelector(".tavern-dice-face--target");
        const fab = document.querySelector(".tavern-dice-bar-btn");
        const nav = document.querySelector(".tavern-bottom-nav");
        const mini = fab ? fab.querySelector(".tavern-dice-mini") : null;
        const miniPips = mini ? mini.querySelectorAll(".tavern-dice-mini-pip--on").length : 0;
        const fabRect = fab ? fab.getBoundingClientRect() : null;
        const navRect = nav ? nav.getBoundingClientRect() : null;
        const cubeRect = cube ? cube.getBoundingClientRect() : null;

        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          value: Number(overlay?.getAttribute("data-value") ?? "0"),
          nonce: Number(overlay?.getAttribute("data-roll-nonce") ?? "0"),
          faces,
          targetFace: Number(target?.getAttribute("data-face") ?? "0"),
          fabDiceValue: Number(fab?.getAttribute("data-dice-value") ?? "0"),
          miniFace: Number(mini?.getAttribute("data-face") ?? "0"),
          miniPips,
          fabW: fabRect ? Math.round(fabRect.width) : 0,
          fabH: fabRect ? Math.round(fabRect.height) : 0,
          fabRight: fabRect ? Math.round(fabRect.right) : 0,
          fabBottom: fabRect ? Math.round(fabRect.bottom) : 0,
          navTop: navRect ? Math.round(navRect.top) : 0,
          cubeCenterX: cubeRect ? Math.round(cubeRect.left + cubeRect.width / 2) : 0,
          viewportHalfX: Math.round(doc.clientWidth / 2),
        };
      });

      assert.ok(m.overflow <= 1, `Overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.faces, 6, `Expected 6 cube faces at ${w}px`);
      assert.ok(m.value >= 1 && m.value <= 6, `Invalid rolled value: ${m.value}`);
      assert.equal(m.targetFace, m.value, `Target face ${m.targetFace} != value ${m.value}`);
      assert.equal(m.fabDiceValue, m.value, `FAB data-dice-value ${m.fabDiceValue} != value ${m.value}`);
      assert.equal(m.miniFace, m.value, `Mini face ${m.miniFace} != value ${m.value}`);
      assert.equal(m.miniPips, m.value, `Mini pip count ${m.miniPips} != value ${m.value}`);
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
      assert.ok(
        Math.abs(m.cubeCenterX - m.viewportHalfX) <= 2,
        `Cube not centered (${m.cubeCenterX} vs ${m.viewportHalfX}) at ${w}px`,
      );

      await page.screenshot({ path: path.join(SHOT_DIR, `dice_overlay_${w}.png`) });
      console.log(
        `[dice fab+overlay ${w}x${h}] overflow=${m.overflow} value=${m.value} fab=${m.fabW}x${m.fabH} R=${m.fabRight} fabBottom=${m.fabBottom}<=navTop=${m.navTop}`,
      );

      // Закрываем оверлей и снимаем чистый вид стола с FAB
      await page.click(".tavern-dice-overlay");
      await page.waitForTimeout(80);
      assert.equal(await page.locator(".tavern-dice-overlay").count(), 0);

      // Скрываем тост при наличии для чистого скриншота стола, либо снимаем как есть
      await page.screenshot({ path: path.join(SHOT_DIR, `polish_table_${w}.png`) });
    }

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL DICE OVERLAY & FAB QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
