/** Grid & visual QA for v0.4 BattleScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureBattle(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-battle-stack > .tavern-card")].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    const finishBtn = document.querySelector(".tavern-battle-stack > .tavern-btn");
    const finishRect = finishBtn
      ? (() => {
          const r = finishBtn.getBoundingClientRect();
          return {
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        })()
      : null;

    const navItems = [...document.querySelectorAll(".tavern-bottom-nav-item")];
    const navBounds =
      navItems.length > 0
        ? {
            left: Math.round(navItems[0].getBoundingClientRect().left),
            right: Math.round(navItems[navItems.length - 1].getBoundingClientRect().right),
          }
        : null;

    const navLabels = [...document.querySelectorAll(".tavern-bottom-nav-label")].map((el) => ({
      text: el.textContent?.trim() ?? "",
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
    }));

    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-battle-stack button, .tavern-table-footer button",
      ),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName,
        width: Math.round(r.width),
        height: Math.round(r.height),
        left: Math.round(r.left),
        right: Math.round(r.right),
      };
    });

    return {
      clientWidth: doc.clientWidth,
      scrollWidth: doc.scrollWidth,
      overflow,
      imgs,
      cards,
      finishRect,
      navBounds,
      navLabels,
      interactive,
    };
  });
}

async function addGridOverlay(page, metrics) {
  const firstCard = metrics.cards[0];
  await page.evaluate(
    ({ leftEdge, rightEdge, clientWidth }) => {
      const overlay = document.createElement("div");
      overlay.id = "qa-grid-overlay";
      overlay.style.cssText =
        "position:fixed;inset:0;pointer-events:none;z-index:9999;";

      const addLine = (x, color, label) => {
        const line = document.createElement("div");
        line.style.cssText = `position:fixed;top:0;bottom:0;left:${x}px;width:1px;background:${color};`;
        const tag = document.createElement("span");
        tag.textContent = label;
        tag.style.cssText = `position:fixed;top:4px;left:${Math.min(x + 2, clientWidth - 68)}px;font:10px/1 monospace;background:rgba(0,0,0,0.75);color:${color};padding:2px 4px;border-radius:3px;`;
        overlay.appendChild(line);
        overlay.appendChild(tag);
      };

      addLine(16, "rgba(0,255,255,0.75)", "16px");
      addLine(clientWidth - 16, "rgba(0,255,255,0.75)", `${clientWidth - 16}px`);
      addLine(leftEdge, "rgba(255,215,0,0.85)", `L:${leftEdge}`);
      addLine(rightEdge, "rgba(255,215,0,0.85)", `R:${rightEdge}`);

      document.body.appendChild(overlay);
    },
    {
      leftEdge: firstCard.left,
      rightEdge: firstCard.right,
      clientWidth: metrics.clientWidth,
    },
  );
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
    // Сценарий 1: Бой от лица хоста (проклятый герой + помощник + 2 монстра, модификаторы, таймер боя)
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.addParticipant("Лютик"));
      store.dispatch(action.startParty());
      if (!store.getState().settings.fightTimer) {
        store.dispatch(action.toggleTimerSetting("fight"));
      }
      const [hero, helper] = store.getState().characters;
      store.dispatch(action.toggleCurse(hero.id));
      store.dispatch(action.startBattle(hero.id));
      store.dispatch(action.addHelper(helper.id));
      store.dispatch(action.addMonster(12));
      store.dispatch(action.battleMod("heroBonus", 3));
      store.dispatch(action.battleMod("heroDebuff", 1));
      store.dispatch(action.battleMod("monsterBonus", 2));
      store.dispatch(action.go("battle"));
    });
    await page.waitForSelector(".tavern-battle-stack");
    const ackBtn = page.locator('button:has-text("Понятно, проверил карту")');
    if (await ackBtn.isVisible()) {
      await ackBtn.click();
    }
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureBattle(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.ok(m.cards.length >= 3, `Expected >= 3 cards at ${w}px`);
      assert.ok(m.finishRect, `Missing Завершить бой button at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      const boxes = [...m.cards, m.finishRect];
      const leftSpread = spread(boxes.map((b) => b.left));
      const rightSpread = spread(boxes.map((b) => b.right));
      const widthSpread = spread(boxes.map((b) => b.width));

      assert.ok(leftSpread <= 1, `Box left spread ${leftSpread} > 1 at ${w}px`);
      assert.ok(rightSpread <= 1, `Box right spread ${rightSpread} > 1 at ${w}px`);
      assert.ok(widthSpread <= 1, `Box width spread ${widthSpread} > 1 at ${w}px`);

      if (m.navBounds) {
        assert.ok(
          Math.abs(m.navBounds.left - m.cards[0].left) <= 1,
          `BottomNav left (${m.navBounds.left}) != card left (${m.cards[0].left}) at ${w}px`,
        );
        assert.ok(
          Math.abs(m.navBounds.right - m.cards[0].right) <= 1,
          `BottomNav right (${m.navBounds.right}) != card right (${m.cards[0].right}) at ${w}px`,
        );
      }

      if (w >= 390) {
        for (const lbl of m.navLabels) {
          assert.ok(
            lbl.scrollWidth <= lbl.clientWidth + 1,
            `BottomNav label "${lbl.text}" truncated at ${w}px`,
          );
        }
      }

      let minTap = Infinity;
      for (const el of m.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
        assert.ok(el.left >= 0 && el.right <= w + 1, `Element "${el.label}" clipped at ${w}px`);
      }

      const shotName = w === 390 ? "battle_390_host.png" : `battle_${w}.png`;
      await page.screenshot({ path: path.join(SHOT_DIR, shotName) });

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "icons_battle_390.png") });
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "battle_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[host ${w}x${h}] overflow=${m.overflow} box=${m.cards[0].width}px spreads(L/R/W)=${leftSpread}/${rightSpread}/${widthSpread} minTap=${minTap}px`,
      );
    }

    // Сценарий 2: Бой от лица обычного игрока
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.setRole("player"));
    });
    await page.waitForTimeout(80);

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureBattle(page);
      assert.ok(m.overflow <= 1, `Player battle overflow at ${w}px: ${m.overflow}`);
      assert.equal(await page.locator('button:has-text("Добавить монстра")').count(), 0);
      assert.equal(await page.locator('button:has-text("Завершить бой")').count(), 0);

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "battle_390_player.png") });
      }
      console.log(`[player ${w}x${h}] overflow=${m.overflow}`);
    }

    // Сценарий 3: Таймер боя сверху под шапкой + проверка отсутствия перекрытия с FAB-кубиком
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.setRole("admin"));
      if (!store.getState().settings.fightTimer) {
        store.dispatch(action.toggleTimerSetting("fight"));
      }
    });
    await page.waitForSelector(".tavern-table-timer-bar");
    const curseAckBtn = page.locator('button:has-text("Понял, учту в бою")');
    if ((await curseAckBtn.count()) > 0) {
      await curseAckBtn.first().click();
      await page.waitForTimeout(80);
    }

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      const rects = await page.evaluate(() => {
        const doc = document.documentElement;
        const timer = document.querySelector(".tavern-table-timer-bar")?.getBoundingClientRect();
        const fab = document.querySelector(".tavern-dice-bar-btn")?.getBoundingClientRect();
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          timer: timer ? { top: Math.round(timer.top), bottom: Math.round(timer.bottom) } : null,
          fab: fab ? { top: Math.round(fab.top), bottom: Math.round(fab.bottom) } : null,
        };
      });
      assert.ok(rects.overflow <= 1, `Timer battle overflow at ${w}px: ${rects.overflow}`);
      assert.ok(rects.timer && rects.fab, `Expected timer and FAB rects at ${w}px`);
      assert.ok(rects.timer.top < 200, `Battle timer must be at top (<200), got ${rects.timer.top}`);
      assert.ok(
        rects.fab.top > rects.timer.bottom,
        `FAB top (${rects.fab.top}) must not overlap battle timer bottom (${rects.timer.bottom})`,
      );
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "timer_top_battle_390.png") });
      }
      console.log(
        `[timer top battle ${w}x${h}] overflow=${rects.overflow} timer=${rects.timer.top}..${rects.timer.bottom} fabTop=${rects.fab.top}`,
      );
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Battle Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
