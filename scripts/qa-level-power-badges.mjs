/** Playwright QA for Task 064: Level & Total Power paired badges on TableScreen & CharacterScreen (double-digit values, 320-412px, 4 themes). */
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
const THEMES = ["tavern", "dungeon", "emerald", "arcane"];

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

async function setupDoubleDigitParty(page) {
  await page.evaluate(async () => {
    const { store } = await import("/src/store/store.ts");
    const { action } = await import("/src/model/reducer.ts");
    const { applyTheme } = await import("/src/theme.ts");
    applyTheme("tavern");
    localStorage.clear();
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.addParticipant("Лютик"));
    store.dispatch(action.addParticipant("Каспар"));
    store.dispatch(action.setEpic(true));
    store.dispatch(action.startParty());

    const chars = store.getState().characters;
    // Устанавливаем двузначные значения: Уровень 18, Бонус +16 -> Общая сила 34
    for (let i = 0; i < 17; i += 1) store.dispatch(action.stepLevel(chars[0].id, 1));
    for (let i = 0; i < 16; i += 1) store.dispatch(action.stepBonus(chars[0].id, 1));

    // Для второго игрока тоже двузначные значения: Уровень 12, Бонус +14 -> Сила 26
    for (let i = 0; i < 11; i += 1) store.dispatch(action.stepLevel(chars[1].id, 1));
    for (let i = 0; i < 14; i += 1) store.dispatch(action.stepBonus(chars[1].id, 1));

    store.dispatch(action.setRole("admin"));
    store.dispatch(action.go("admin"));
  });
  await page.waitForSelector('[data-testid="hero-level-badge"]');
}

async function checkPairedBadgesInRow(page, leftSel, rightSel, label, viewportW) {
  const m = await page.evaluate(
    ({ lSel, rSel }) => {
      const doc = document.documentElement;
      const left = document.querySelector(lSel);
      const right = document.querySelector(rSel);
      const lr = left?.getBoundingClientRect();
      const rr = right?.getBoundingClientRect();
      const pills = [...document.querySelectorAll(".tavern-stat-pills")].map((row) => {
        const children = [...row.children].map((c) => {
          const cr = c.getBoundingClientRect();
          return { top: Math.round(cr.top), bottom: Math.round(cr.bottom), w: Math.round(cr.width), scrollW: c.scrollWidth, clientW: c.clientWidth };
        });
        return {
          sameRow: children.length === 2 && Math.abs(children[0].top - children[1].top) <= 2,
          clipped: children.some((c) => c.scrollW > c.clientW + 1),
        };
      });
      return {
        overflow: doc.scrollWidth - doc.clientWidth,
        left: lr ? { top: Math.round(lr.top), bottom: Math.round(lr.bottom), left: Math.round(lr.left), right: Math.round(lr.right), height: Math.round(lr.height) } : null,
        right: rr ? { top: Math.round(rr.top), bottom: Math.round(rr.bottom), left: Math.round(rr.left), right: Math.round(rr.right), height: Math.round(rr.height) } : null,
        pills,
      };
    },
    { lSel: leftSel, rSel: rightSel },
  );

  assert.ok(m.overflow <= 1, `${label} overflow at ${viewportW}px: ${m.overflow}`);
  assert.ok(m.left && m.right, `${label} missing paired badges at ${viewportW}px`);
  assert.ok(
    Math.abs(m.left.top - m.right.top) <= 2,
    `${label} paired badges not on same row at ${viewportW}px: top ${m.left.top} vs ${m.right.top}`,
  );
  assert.ok(m.left.right < m.right.left, `${label} badges overlap at ${viewportW}px`);
  for (const p of m.pills) {
    assert.ok(p.sameRow, `${label} list pills wrapped to 2 lines at ${viewportW}px`);
    assert.ok(!p.clipped, `${label} list pill text clipped at ${viewportW}px`);
  }
  return m;
}

async function main() {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !/Failed to load resource/.test(msg.text())) {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await setupDoubleDigitParty(page);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      await checkPairedBadgesInRow(
        page,
        '[data-testid="hero-level-badge"]',
        '[data-testid="hero-power-badge"]',
        "TableScreen",
        w,
      );
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "table_level_power_390.png") });
      } else if (w === 320) {
        await page.screenshot({ path: path.join(SHOT_DIR, "table_level_power_320.png") });
      }
      console.log(`[TableScreen 18/34 ${w}x${h}] overflow=0 paired=ok`);
    }

    // CharacterScreen с двузначными значениями 18 / 34
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      const myId = store.getState().characters[0].id;
      store.dispatch(action.openCharacter(myId));
      store.dispatch(action.go("character"));
    });
    await page.waitForSelector('[data-testid="char-level-badge"]');

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      await checkPairedBadgesInRow(
        page,
        '[data-testid="char-level-badge"]',
        '[data-testid="char-power-badge"]',
        "CharacterScreen",
        w,
      );
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "character_level_power_390.png") });
      }
      console.log(`[CharacterScreen 18/34 ${w}x${h}] overflow=0 paired=ok`);
    }

    // Проверка 4 тем на TableScreen (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.go("admin"));
    });
    await page.waitForSelector('[data-testid="hero-level-badge"]');

    for (const theme of THEMES) {
      await page.evaluate(async (t) => {
        const { applyTheme } = await import("/src/theme.ts");
        applyTheme(t);
      }, theme);
      await page.waitForTimeout(60);
      await checkPairedBadgesInRow(
        page,
        '[data-testid="hero-level-badge"]',
        '[data-testid="hero-power-badge"]',
        `TableScreen(${theme})`,
        390,
      );
      console.log(`[TableScreen theme=${theme}] overflow=0 paired=ok`);
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Level & Power Badges: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
