/** Playwright QA for Task 068: 4 battle outcomes, finish-party, party-finished, Settings party actions & Thief "Steal" UI across 320-412px and 4 themes. */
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

async function checkDialogBounds(page, label, w) {
  const m = await page.evaluate(() => {
    const doc = document.documentElement;
    const dialog = document.querySelector('[role="dialog"]');
    const r = dialog?.getBoundingClientRect();
    const btns = [...(dialog?.querySelectorAll("button") ?? [])].map((b) => {
      const br = b.getBoundingClientRect();
      return {
        text: b.textContent?.trim() || b.getAttribute("aria-label") || "",
        w: Math.round(br.width),
        h: Math.round(br.height),
        left: Math.round(br.left),
        right: Math.round(br.right),
      };
    });
    const labels = [...(dialog?.querySelectorAll("label.tavern-winner-option") ?? [])].map((el) => {
      const lr = el.getBoundingClientRect();
      return { h: Math.round(lr.height), left: Math.round(lr.left), right: Math.round(lr.right) };
    });
    return {
      overflow: doc.scrollWidth - doc.clientWidth,
      dialogLeft: r ? Math.round(r.left) : -1,
      dialogRight: r ? Math.round(r.right) : -1,
      btns,
      labels,
    };
  });
  assert.ok(m.overflow <= 1, `${label} overflow at ${w}px: ${m.overflow}`);
  assert.ok(m.dialogLeft >= 8 && m.dialogRight <= w - 8, `${label} dialog out of bounds at ${w}px`);
  for (const b of m.btns) {
    assert.ok(b.w >= 44 && b.h >= 44, `${label} button "${b.text}" too small (${b.w}x${b.h}) at ${w}px`);
  }
  for (const l of m.labels) {
    assert.ok(l.h >= 44, `${label} winner option too short (${l.h}px) at ${w}px`);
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

    // Инициализируем партию из 4 игроков, Вора и активного боя
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      const { applyTheme } = await import("/src/theme.ts");
      applyTheme("tavern");
      localStorage.clear();
      store.dispatch(action.createRoom("Гимли"));
      for (const name of ["Лютик", "Каспар", "Мелисента"]) {
        store.dispatch(action.addParticipant(name));
      }
      store.dispatch(action.startParty());
      const chars = store.getState().characters;
      store.dispatch(action.setClass(chars[0].id, "Вор"));
      store.dispatch(action.startBattle(chars[0].id, 12));
      store.dispatch(action.setRole("admin"));
      store.dispatch(action.openModal({ kind: "result" }));
    });
    await page.waitForSelector('button:has-text("Монстры скинуты")');

    // 1. Модалка 4 исходов боя
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      const m = await checkDialogBounds(page, "result-modal", w);
      const outcomeWidths = await page.evaluate(() =>
        [...document.querySelectorAll(".tavern-modal-outcomes .tavern-btn")].map((b) =>
          Math.round(b.getBoundingClientRect().width),
        ),
      );
      assert.equal(outcomeWidths.length, 4, "Expected 4 outcome buttons");
      assert.ok(Math.max(...outcomeWidths) - Math.min(...outcomeWidths) <= 1, "Outcome widths must match");
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "battle_result_4_outcomes_390.png") });
      }
      console.log(`[result-modal ${w}x${h}] overflow=${m.overflow} outcomes=4`);
    }

    // Закрываем бой и открываем finish-party с 4 игроками и 2 победителями
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.finishBattle("monsters-discarded"));
      const chars = store.getState().characters;
      store.dispatch(
        action.openModal({
          kind: "finish-party",
          suggestedWinnerIds: [chars[0].id, chars[1].id],
          triggeredByWinLevel: true,
        }),
      );
    });
    await page.waitForSelector('button:has-text("Зафиксировать победу")');

    // 2. Модалка finish-party
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      await checkDialogBounds(page, "finish-party", w);
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "finish_party_modal_390.png") });
      }
      console.log(`[finish-party ${w}x${h}] ok`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const theme of THEMES) {
      await page.evaluate(async (t) => {
        const { applyTheme } = await import("/src/theme.ts");
        applyTheme(t);
      }, theme);
      await page.waitForTimeout(50);
      await checkDialogBounds(page, `finish-party(${theme})`, 390);
      if (theme === "dungeon") {
        await page.screenshot({ path: path.join(SHOT_DIR, "finish_party_modal_dungeon_390.png") });
      }
    }

    // 3. Модалка party-finished
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      const { applyTheme } = await import("/src/theme.ts");
      applyTheme("tavern");
      store.dispatch(
        action.openModal({
          kind: "party-finished",
          winnerIds: ["c1", "c2"],
          winnerNames: ["Гимли", "Лютик"],
          roomSummary: { roomCode: "ABCD5", participants: 4, battles: 5 },
        }),
      );
    });
    await page.waitForSelector('button:has-text("История партий")');
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      await checkDialogBounds(page, "party-finished", w);
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "party_finished_modal_390.png") });
      }
      console.log(`[party-finished ${w}x${h}] ok`);
    }

    // 4. SettingsScreen: 3 кнопки управления партией
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.closeModal());
      store.dispatch(action.go("settings"));
    });
    await page.waitForSelector('button:has-text("Завершить партию")');
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      const s = await page.evaluate(() => {
        const doc = document.documentElement;
        const btns = [...document.querySelectorAll(".tavern-settings-party-actions button")].map((b) => {
          const r = b.getBoundingClientRect();
          return { text: b.textContent?.trim(), w: Math.round(r.width), h: Math.round(r.height) };
        });
        return { overflow: doc.scrollWidth - doc.clientWidth, btns };
      });
      assert.ok(s.overflow <= 1, `Settings overflow at ${w}px: ${s.overflow}`);
      assert.equal(s.btns.length, 3, "Expected 3 host party buttons");
      for (const b of s.btns) {
        assert.ok(b.w >= 44 && b.h >= 44, `Settings button "${b.text}" too small at ${w}px`);
      }
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "settings_party_3_actions_390.png") });
      }
      console.log(`[settings party actions ${w}x${h}] overflow=${s.overflow} btns=3`);
    }

    // 5. Кнопка «Воровство» на TableScreen, CharacterScreen и модалка theft
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.go("admin"));
    });
    await page.waitForSelector('button:has-text("Воровство")');
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      const t = await page.evaluate(() => {
        const doc = document.documentElement;
        const steal = [...document.querySelectorAll("button")].find((b) =>
          b.textContent?.includes("Воровство"),
        );
        const r = steal?.getBoundingClientRect();
        return { overflow: doc.scrollWidth - doc.clientWidth, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 };
      });
      assert.ok(t.overflow <= 1, `TableScreen thief overflow at ${w}px`);
      assert.ok(t.w >= 200 && t.h >= 44, `TableScreen thief button size invalid (${t.w}x${t.h}) at ${w}px`);
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "table_thief_390.png") });
      }
      console.log(`[table thief ${w}x${h}] overflow=${t.overflow} btn=${t.w}x${t.h}`);
    }

    // Модалка theft во всех 4 темах
    await page.locator('button:has-text("Воровство")').first().click();
    await page.waitForSelector('button:has-text("Удачно")');
    await page.setViewportSize({ width: 390, height: 844 });
    for (const theme of THEMES) {
      await page.evaluate(async (t) => {
        const { applyTheme } = await import("/src/theme.ts");
        applyTheme(t);
      }, theme);
      await page.waitForTimeout(50);
      await checkDialogBounds(page, `theft(${theme})`, 390);
      if (theme === "tavern") {
        await page.screenshot({ path: path.join(SHOT_DIR, "theft_modal_390.png") });
      }
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Task 068: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
