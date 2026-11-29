/** Grid & visual QA for v0.4 two-level RulesScreen (5 sections + global search). Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureRules(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const blocks = [
      ...document.querySelectorAll(".tavern-rules-stack .tavern-card, .tavern-rules-section-btn"),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    const navItems = [...document.querySelectorAll(".tavern-bottom-nav-item")];
    const navBounds =
      navItems.length > 0
        ? {
            left: Math.round(navItems[0].getBoundingClientRect().left),
            right: Math.round(navItems[navItems.length - 1].getBoundingClientRect().right),
          }
        : null;

    const hasDiceBar = Boolean(document.querySelector(".tavern-dice-bar"));
    const hasBottomNav = navItems.length > 0;

    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-rules-clear, .tavern-rules-stack button, .tavern-table-footer button",
      ),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName,
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    return {
      clientWidth: doc.clientWidth,
      overflow,
      imgs,
      blocks,
      navBounds,
      hasDiceBar,
      hasBottomNav,
      interactive,
    };
  });
}

function parseRgb(str) {
  const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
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
    // 1. Вход в Справочник: 5 разделов на 320 / 360 / 390 / 412 px
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.startParty());
      store.dispatch(action.setRulesQuery(""));
      store.dispatch(action.go("rules"));
    });
    await page.waitForSelector(".tavern-rules-sections");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureRules(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(await page.locator(".tavern-rules-section-btn").count(), 5, "Expected 5 sections");
      assert.ok(m.hasDiceBar, `Expected TavernDiceBar at ${w}px`);
      assert.ok(m.hasBottomNav, `Expected TavernBottomNav at ${w}px`);

      assert.ok(
        spread(m.blocks.map((b) => b.left)) <= 1 && spread(m.blocks.map((b) => b.right)) <= 1,
        `Alignment mismatch at ${w}px`,
      );
      assert.equal(m.blocks[0].left, 16, `Expected L=16 at ${w}px`);
      assert.equal(m.blocks[0].right, w - 16, `Expected R=${w - 16} at ${w}px`);

      for (const el of m.interactive) {
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
      }

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "rules_sections_390.png") });
      }
      console.log(
        `[rules sections ${w}x${h}] overflow=${m.overflow} L=${m.blocks[0].left} R=${m.blocks[0].right}`,
      );
    }

    // 2. Раздел «Расы» (8 рас с эпическими блоками) на 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('.tavern-rules-section-btn:has-text("Расы")');
    await page.waitForSelector(".tavern-rules-back-btn");
    assert.equal(await page.locator(".tavern-rules-article").count(), 8, "Expected 8 races");
    assert.equal(await page.locator(".tavern-rules-epic-box").count(), 8, "Expected 8 epic callouts");
    const mRaces = await measureRules(page);
    assert.ok(mRaces.overflow <= 1, `Races overflow: ${mRaces.overflow}`);
    await page.screenshot({ path: path.join(SHOT_DIR, "rules_races_390.png") });
    console.log(`[rules races 390x844] overflow=${mRaces.overflow} races=8`);

    // Возврат через «Все разделы»
    await page.click(".tavern-rules-back-btn");
    await page.waitForSelector(".tavern-rules-sections");

    // 3. Сквозной поиск «Приручала» + проверка контраста в тёмной теме dungeon
    await page.fill("#rules-search", "Приручала");
    await page.waitForSelector(".tavern-rules-section-badge");
    assert.equal(await page.locator(".tavern-rules-article").count(), 1, "Expected 1 search result");
    assert.equal(
      (await page.locator(".tavern-rules-section-badge").first().textContent())?.trim(),
      "Расы",
    );
    await page.screenshot({ path: path.join(SHOT_DIR, "rules_search_390.png") });
    console.log("[rules search 390x844] query=Приручала badge=Расы");

    // Тёмная тема dungeon — проверка контраста текста и эпического блока
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dungeon";
    });
    await page.waitForTimeout(60);
    const darkColors = await page.evaluate(() => {
      const title = document.querySelector(".tavern-rules-article-title");
      const epicBody = document.querySelector(".tavern-rules-epic-body");
      return {
        titleColor: title ? getComputedStyle(title).color : "",
        epicBodyColor: epicBody ? getComputedStyle(epicBody).color : "",
      };
    });
    const titleLum = luminance(parseRgb(darkColors.titleColor));
    const epicLum = luminance(parseRgb(darkColors.epicBodyColor));
    assert.ok(titleLum > 170, `Expected light title in dungeon, got lum=${titleLum}`);
    assert.ok(epicLum > 170, `Expected light epicBody in dungeon, got lum=${epicLum}`);
    console.log(`[rules dungeon] titleLum=${Math.round(titleLum)} epicLum=${Math.round(epicLum)}`);

    await page.evaluate(() => {
      document.documentElement.dataset.theme = "tavern";
    });

    // Очистка поиска
    await page.click(".tavern-rules-clear");
    await page.waitForSelector(".tavern-rules-sections");

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL RULES QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
