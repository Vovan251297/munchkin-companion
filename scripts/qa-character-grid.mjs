/** Grid & visual QA for v0.4 CharacterScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureCharacter(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-character-stack > .tavern-card")].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    const battleBtn = document.querySelector(".tavern-character-stack > .tavern-btn");
    const battleRect = battleBtn
      ? (() => {
          const r = battleBtn.getBoundingClientRect();
          return {
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        })()
      : null;

    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-character-stack button, .tavern-character-stack select",
      ),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute("aria-label") || el.textContent?.trim() || el.id || el.tagName,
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
      battleRect,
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
    // Сценарий 1: Хост в карточке персонажа (Полукровка + Проклятие, активная партия без боя)
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.startParty());
      store.dispatch(action.setRole("admin"));
      const hero = store.getState().characters[0];
      store.dispatch(action.toggleHalfBlood(hero.id));
      store.dispatch(action.setRace2(hero.id, "Эльф"));
      store.dispatch(action.toggleCurse(hero.id));
      store.dispatch(action.openCharacter(hero.id));
      store.dispatch(action.go("character"));
    });
    await page.waitForSelector(".tavern-character-stack");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureCharacter(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.cards.length, 2, `Expected 2 cards at ${w}px`);
      assert.ok(m.battleRect, `Missing Начать бой button at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      const boxes = [...m.cards, m.battleRect];
      const leftSpread = spread(boxes.map((b) => b.left));
      const rightSpread = spread(boxes.map((b) => b.right));
      const widthSpread = spread(boxes.map((b) => b.width));

      assert.ok(leftSpread <= 1, `Box left spread ${leftSpread} > 1 at ${w}px`);
      assert.ok(rightSpread <= 1, `Box right spread ${rightSpread} > 1 at ${w}px`);
      assert.ok(widthSpread <= 1, `Box width spread ${widthSpread} > 1 at ${w}px`);

      let minTap = Infinity;
      for (const el of m.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
        assert.ok(el.left >= 0 && el.right <= w + 1, `Element "${el.label}" clipped at ${w}px`);
      }

      const shotName = w === 390 ? "character_390_host.png" : `character_${w}.png`;
      await page.screenshot({ path: path.join(SHOT_DIR, shotName) });

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "power_character_390.png") });
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "character_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[host ${w}x${h}] overflow=${m.overflow} box=${m.cards[0].width}px spreads(L/R/W)=${leftSpread}/${rightSpread}/${widthSpread} minTap=${minTap}px`,
      );
    }

    // Сценарий 2: Обычный игрок в своей карточке (вне боя)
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

      const m = await measureCharacter(page);
      assert.ok(m.overflow <= 1, `Player character overflow at ${w}px: ${m.overflow}`);
      assert.equal(await page.locator('button[aria-label="Увеличить: Уровень"]').count(), 0);
      assert.equal(await page.locator('button[role="switch"][aria-label="Проклятие"]').count(), 0);
      assert.equal(await page.locator('button:has-text("Начать бой")').count(), 0);

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "character_390_player.png") });
      }
      console.log(`[player ${w}x${h}] overflow=${m.overflow}`);
    }

    // Сценарий 3: Эпическая партия (level >= 10) -> плашка способностей и переход в RulesScreen
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.setRole("admin"));
      store.dispatch(action.setEpic(true));
      const hero = store.getState().characters[0];
      store.dispatch(action.openCharacter(hero.id));
      store.dispatch(action.setLevel(hero.id, 10));
      store.dispatch(action.setRace(hero.id, "Человек"));
      store.dispatch(action.toggleHalfBlood(hero.id));
      store.dispatch(action.setRace2(hero.id, "Эльф"));
      store.dispatch(action.setClass(hero.id, "Воин"));
      store.dispatch(action.go("character"));
    });
    await page.waitForSelector(".tavern-epic-item");
    assert.equal(await page.locator('button:has-text("Не выбран")').count(), 0, "Gender 'Не выбран' must not exist");
    assert.equal(await page.locator(".tavern-toast").count(), 0, "No stale toast on character screen");

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      if (w === 320) {
        await page.locator(".tavern-epic-item").first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(50);
      }
      const m = await measureCharacter(page);
      assert.ok(m.overflow <= 1, `Epic character overflow at ${w}px: ${m.overflow}`);
      const leftSpread = spread(m.cards.map((b) => b.left));
      const rightSpread = spread(m.cards.map((b) => b.right));
      assert.ok(leftSpread <= 1 && rightSpread <= 1, `Epic card spread > 1 at ${w}px`);

      for (const el of m.interactive) {
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Epic tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
      }

      await page.screenshot({
        path: path.join(SHOT_DIR, `character_epic_${w}.png`),
        fullPage: true,
      });
      console.log(`[epic ${w}x${h}] overflow=${m.overflow} cards=${m.cards.length}`);
    }

    // Проверка скрытия при уровне 9 и возврата на 10 + переход в RulesScreen
    await page.click('button[aria-label="Уменьшить: Уровень"]');
    await page.waitForTimeout(50);
    assert.equal(await page.locator(".tavern-epic-item").count(), 0, "Epic plaque must hide at level 9");

    await page.click('button[aria-label="Увеличить: Уровень"]');
    await page.waitForSelector(".tavern-epic-item");
    await page.click('.tavern-epic-item:has-text("Качок")');
    await page.waitForSelector(".tavern-rules-stack");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    assert.equal(await page.inputValue("#rules-search"), "Качок");
    assert.equal(await page.locator(".tavern-toast").count(), 0, "No stale toast on rules screen");
    await page.screenshot({ path: path.join(SHOT_DIR, "rules_epic_390.png") });
    console.log("[epic -> rules] navigated with rulesQuery=Качок");

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Character Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
