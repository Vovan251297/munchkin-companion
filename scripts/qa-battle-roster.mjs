/** Playwright QA for Task 063: BattleScreen 6-player roster, FAB clearance & first-monster modal across 4 themes. */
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

async function setupSixPlayerBattle(page) {
  await page.evaluate(async () => {
    const { store } = await import("/src/store/store.ts");
    const { action } = await import("/src/model/reducer.ts");
    const { applyTheme } = await import("/src/theme.ts");
    applyTheme("tavern");
    localStorage.clear();
    store.dispatch(action.createRoom("Гимли"));
    for (const name of ["Лютик", "Каспар", "Мелисента", "Бруно", "Тилла"]) {
      store.dispatch(action.addParticipant(name));
    }
    store.dispatch(action.startParty());
    const chars = store.getState().characters;
    store.dispatch(action.toggleCurse(chars[0].id));
    store.dispatch(action.startBattle(chars[0].id, 16));
    store.dispatch(action.addHelper(chars[1].id));
    store.dispatch(action.setRole("admin"));
    store.dispatch(action.go("battle"));
  });
  await page.waitForSelector('[data-testid="battle-table-roster"]');
  // Подтвердим блокирующую модалку проклятия, если появилась.
  const curseAckBtn = page.locator('button:has-text("Понял, учту в бою")');
  if ((await curseAckBtn.count()) > 0) {
    await curseAckBtn.first().click();
    await page.waitForTimeout(80);
  }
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
    await setupSixPlayerBattle(page);

    // 1. Проверка 6 игроков за столом на 320 / 360 / 390 / 412 px
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      // Прокручиваем до самого низа, чтобы проверить, что нижняя кнопка/карточка не перекрыта FAB-кубиком.
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const shell = document.querySelector(".tavern-table-layout > .tavern-shell");
        if (shell) shell.scrollTop = shell.scrollHeight;

        const rosterCards = [...document.querySelectorAll('[data-testid="battle-table-roster"] > button')];
        const fab = document.querySelector(".tavern-dice-bar-btn")?.getBoundingClientRect();
        const finishBtn = document.querySelector(".tavern-battle-stack > .tavern-btn")?.getBoundingClientRect();
        const lastCard = rosterCards[rosterCards.length - 1]?.getBoundingClientRect();
        const clipped = rosterCards.filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < 0 || r.right > doc.clientWidth + 1 || r.height < 44;
        });
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          cardCount: rosterCards.length,
          clippedCount: clipped.length,
          fabTop: fab ? Math.round(fab.top) : null,
          finishBottom: finishBtn ? Math.round(finishBtn.bottom) : null,
          lastCardBottom: lastCard ? Math.round(lastCard.bottom) : null,
        };
      });

      assert.ok(metrics.overflow <= 1, `Battle roster overflow at ${w}px: ${metrics.overflow}`);
      assert.equal(metrics.cardCount, 6, `Expected 6 player cards in battle roster, got ${metrics.cardCount}`);
      assert.equal(metrics.clippedCount, 0, `Clipped or undersized cards at ${w}px`);
      assert.ok(metrics.fabTop !== null && metrics.finishBottom !== null, "Expected FAB and Finish button");
      assert.ok(
        metrics.finishBottom <= metrics.fabTop + 4,
        `Bottom action button (${metrics.finishBottom}) overlaps FAB (${metrics.fabTop}) at ${w}px`,
      );

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "battle_roster_390.png") });
      } else if (w === 320) {
        await page.screenshot({ path: path.join(SHOT_DIR, "battle_roster_320.png") });
      }
      console.log(
        `[battle roster 6p ${w}x${h}] overflow=${metrics.overflow} cards=${metrics.cardCount} finishBottom=${metrics.finishBottom} fabTop=${metrics.fabTop}`,
      );
    }

    // 2. Проверка 4 тем на BattleScreen (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    for (const theme of THEMES) {
      await page.evaluate(async (t) => {
        const { applyTheme } = await import("/src/theme.ts");
        applyTheme(t);
      }, theme);
      await page.waitForTimeout(80);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      assert.ok(overflow <= 1, `Battle roster overflow in theme ${theme}: ${overflow}`);
      if (theme === "dungeon") {
        await page.screenshot({ path: path.join(SHOT_DIR, "battle_roster_dungeon_390.png") });
      }
      console.log(`[battle roster theme=${theme}] overflow=${overflow}`);
    }

    // 3. Проверка модалки «Первый монстр» (first-monster) на 320/390 px и во всех 4 темах
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      const { applyTheme } = await import("/src/theme.ts");
      applyTheme("tavern");
      const heroId = store.getState().characters[0].id;
      store.dispatch(action.openModal({ kind: "first-monster", charId: heroId, curseConfirmed: true }));
    });
    await page.waitForSelector("#first-monster-power");

    for (const [w, h] of [
      [320, 568],
      [390, 844],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      const modalMetrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const dialog = document.querySelector('[role="dialog"]');
        const r = dialog?.getBoundingClientRect();
        const btns = [...(dialog?.querySelectorAll("button") ?? [])].map((b) => {
          const br = b.getBoundingClientRect();
          return { text: b.textContent?.trim() || b.getAttribute("aria-label") || "", w: Math.round(br.width), h: Math.round(br.height) };
        });
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          dialogLeft: r ? Math.round(r.left) : -1,
          dialogRight: r ? Math.round(r.right) : -1,
          btns,
        };
      });
      assert.ok(modalMetrics.overflow <= 1, `first-monster modal overflow at ${w}px: ${modalMetrics.overflow}`);
      assert.ok(
        modalMetrics.dialogLeft >= 8 && modalMetrics.dialogRight <= w - 8,
        `first-monster modal out of bounds at ${w}px: ${modalMetrics.dialogLeft}..${modalMetrics.dialogRight}`,
      );
      for (const b of modalMetrics.btns) {
        assert.ok(b.w >= 44 && b.h >= 44, `Modal button "${b.text}" too small (${b.w}x${b.h}) at ${w}px`);
      }
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "first_monster_modal_390.png") });
      }
      console.log(`[first-monster ${w}x${h}] overflow=${modalMetrics.overflow} dialog=${modalMetrics.dialogLeft}..${modalMetrics.dialogRight}`);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    for (const theme of THEMES) {
      await page.evaluate(async (t) => {
        const { applyTheme } = await import("/src/theme.ts");
        applyTheme(t);
      }, theme);
      await page.waitForTimeout(80);
      if (theme === "dungeon") {
        await page.screenshot({ path: path.join(SHOT_DIR, "first_monster_modal_dungeon_390.png") });
      }
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Battle Roster & First Monster: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
