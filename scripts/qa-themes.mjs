/** Visual & layout QA for all 4 themes (tavern, dungeon, emerald, arcane). Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

function parseRgb(str) {
  const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function luminance(rgb) {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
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
      store.dispatch(action.addParticipant("Леголас"));
      store.dispatch(action.startParty());
      store.dispatch(action.go("settings"));
    });
    await page.waitForSelector(".tavern-theme-grid");
    await page.evaluate(() => document.fonts.ready);

    // 1. Проверка переключателя тем в SettingsScreen на 390x844 и 320x568
    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const overflow = doc.scrollWidth - doc.clientWidth;
        const card = document.querySelector(".tavern-settings-appearance > .tavern-card");
        const r = card.getBoundingClientRect();
        const tiles = [...document.querySelectorAll(".tavern-theme-tile")].map((el) => {
          const tr = el.getBoundingClientRect();
          return {
            text: el.textContent?.trim() ?? "",
            width: Math.round(tr.width),
            height: Math.round(tr.height),
          };
        });
        return {
          overflow,
          cardLeft: Math.round(r.left),
          cardRight: Math.round(r.right),
          clientWidth: doc.clientWidth,
          tiles,
        };
      });

      assert.ok(metrics.overflow <= 1, `Theme switcher overflow at ${w}px: ${metrics.overflow}`);
      assert.equal(metrics.tiles.length, 4, `Expected 4 theme tiles at ${w}px`);
      assert.equal(metrics.cardLeft, 16, `Expected L=16 at ${w}px, got ${metrics.cardLeft}`);
      assert.equal(
        metrics.cardRight,
        metrics.clientWidth - 16,
        `Expected R=${metrics.clientWidth - 16} at ${w}px, got ${metrics.cardRight}`,
      );
      for (const tile of metrics.tiles) {
        assert.ok(
          tile.width >= 44 && tile.height >= 44,
          `Theme tile "${tile.text}" too small (${tile.width}x${tile.height}) at ${w}px`,
        );
      }

      if (w === 390) {
        await page.locator(".tavern-settings-appearance").scrollIntoViewIfNeeded();
        await page.waitForTimeout(60);
        await page.screenshot({ path: path.join(SHOT_DIR, "theme_switcher_390.png") });
      }
      console.log(
        `[theme switcher ${w}x${h}] overflow=${metrics.overflow} L=${metrics.cardLeft} R=${metrics.cardRight} tiles=${metrics.tiles.length}`,
      );
    }

    // 2. Переключение 3 новых тем: сохранение после reload и проверка TableScreen на 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    const themesToCheck = [
      { id: "dungeon", label: "Подземелье", dark: true },
      { id: "emerald", label: "Изумрудный лес", dark: false },
      { id: "arcane", label: "Тайная башня", dark: true },
    ];

    for (const item of themesToCheck) {
      await page.evaluate(async () => {
        const { store } = await import("/src/store/store.ts");
        const { action } = await import("/src/model/reducer.ts");
        store.dispatch(action.go("settings"));
      });
      await page.waitForSelector(".tavern-theme-grid");
      await page.click(`.tavern-theme-tile:has-text("${item.label}")`);
      await page.waitForTimeout(60);

      const activeTheme = await page.evaluate(() => document.documentElement.dataset.theme);
      assert.equal(activeTheme, item.id, `Expected dataset.theme=${item.id}, got ${activeTheme}`);

      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const persistedTheme = await page.evaluate(() => document.documentElement.dataset.theme);
      assert.equal(persistedTheme, item.id, `Theme ${item.id} must persist after reload`);

      await page.evaluate(async () => {
        const { store } = await import("/src/store/store.ts");
        const { action } = await import("/src/model/reducer.ts");
        store.dispatch(action.createRoom("Гимли"));
        store.dispatch(action.addParticipant("Леголас"));
        store.dispatch(action.startParty());
        store.dispatch(action.go("admin"));
      });
      await page.waitForSelector(".tavern-table-list");
      await page.waitForTimeout(80);

      const tableMetrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const overflow = doc.scrollWidth - doc.clientWidth;
        const shell = document.querySelector(".tavern-shell");
        const card = document.querySelector(".tavern-card");
        const cardTitle = document.querySelector(".tavern-card-title");
        return {
          overflow,
          shellBg: shell ? getComputedStyle(shell).backgroundColor : "",
          cardColor: card ? getComputedStyle(card).color : "",
          titleColor: cardTitle ? getComputedStyle(cardTitle).color : "",
        };
      });

      assert.ok(tableMetrics.overflow <= 1, `Table overflow in ${item.id}: ${tableMetrics.overflow}`);
      const textRgb = parseRgb(tableMetrics.titleColor);
      assert.ok(textRgb, `Could not parse titleColor for ${item.id}: ${tableMetrics.titleColor}`);
      const textLum = luminance(textRgb);
      if (item.dark) {
        assert.ok(textLum > 170, `Expected light text in dark theme ${item.id}, got lum=${textLum}`);
      } else {
        assert.ok(textLum < 80, `Expected dark text in light theme ${item.id}, got lum=${textLum}`);
      }

      await page.screenshot({
        path: path.join(SHOT_DIR, `theme_${item.id}_390.png`),
        fullPage: true,
      });
      console.log(
        `[theme ${item.id} 390x844] overflow=${tableMetrics.overflow} shellBg=${tableMetrics.shellBg} titleLum=${Math.round(textLum)}`,
      );
    }

    // 3. Возврат темы tavern
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.go("settings"));
    });
    await page.waitForSelector(".tavern-theme-grid");
    await page.click('.tavern-theme-tile:has-text("Таверна")');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "tavern");

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL THEME QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
