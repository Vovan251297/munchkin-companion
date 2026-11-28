/** Grid & visual QA for v0.4 CreatePartyScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureCreateParty(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-create-form .tavern-card")].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    const submitEl = document.querySelector('.tavern-create-form button[type="submit"]');
    const submitRect = submitEl
      ? (() => {
          const r = submitEl.getBoundingClientRect();
          return {
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        })()
      : null;

    // Правая ось контролов внутри карточек: селект, степперы, визуальные дорожки тумблеров (или сами кнопки)
    const controls = [
      ...document.querySelectorAll(
        ".tavern-create-form .tavern-setting-control > select, .tavern-create-form .tavern-setting-control > .tavern-stepper, .tavern-create-form .tavern-setting-control > .tavern-switch",
      ),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        tag: el.className,
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    // Все интерактивные элементы для проверки >= 44x44px
    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-create-form input, .tavern-create-form select, .tavern-create-form button",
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
      submitRect,
      controls,
      interactive,
    };
  });
}

async function addGridOverlay(page, metrics) {
  const firstCard = metrics.cards[0];
  const controlRight = metrics.controls[0].right;
  await page.evaluate(
    ({ leftEdge, rightEdge, controlRight, clientWidth }) => {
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
      addLine(controlRight, "rgba(80,255,120,0.9)", `C:${controlRight}`);

      document.body.appendChild(overlay);
    },
    {
      leftEdge: firstCard.left,
      rightEdge: firstCard.right,
      controlRight,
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
    // Сценарий 1: Базовое состояние (lastUsedName: "Гимли", обычная партия до 10, таймеры выключены)
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.go("create-party"));
    });
    await page.waitForSelector(".tavern-create-form");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureCreateParty(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.cards.length, 3, `Expected 3 cards at ${w}px`);
      assert.ok(m.submitRect, `Missing submit button at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      const boxes = [...m.cards, m.submitRect];
      const leftSpread = spread(boxes.map((b) => b.left));
      const rightSpread = spread(boxes.map((b) => b.right));
      const widthSpread = spread(boxes.map((b) => b.width));
      const controlRightSpread = spread(m.controls.map((c) => c.right));

      assert.ok(leftSpread <= 1, `Card/submit left spread ${leftSpread} > 1 at ${w}px`);
      assert.ok(rightSpread <= 1, `Card/submit right spread ${rightSpread} > 1 at ${w}px`);
      assert.ok(widthSpread <= 1, `Card/submit width spread ${widthSpread} > 1 at ${w}px`);
      assert.ok(controlRightSpread <= 1, `Controls right spread ${controlRightSpread} > 1 at ${w}px`);

      let minTap = Infinity;
      for (const el of m.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(el.width >= 44 && el.height >= 44, `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`);
        assert.ok(el.left >= 0 && el.right <= w + 1, `Element "${el.label}" clipped at ${w}px`);
      }

      await page.screenshot({ path: path.join(SHOT_DIR, `create_party_${w}.png`) });

      if (w === 390) {
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "create_party_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[base ${w}x${h}] overflow=${m.overflow} box=${m.cards[0].width}px spreads(L/R/W/C)=${leftSpread}/${rightSpread}/${widthSpread}/${controlRightSpread} minTap=${minTap}px`,
      );
    }

    // Сценарий 2: Раскрытые таймеры и валидация
    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(async () => {
        const { store } = await import("/src/store/store.ts");
        const { action } = await import("/src/model/reducer.ts");
        const s = store.getState().settings;
        if (s.turnTimer) store.dispatch(action.toggleTimerSetting("turn"));
        if (s.fightTimer) store.dispatch(action.toggleTimerSetting("fight"));
        store.dispatch(action.setTimerSeconds("turn", 90));
        store.dispatch(action.setTimerSeconds("fight", 60));
        store.dispatch(action.createRoom("Гимли"));
        store.dispatch(action.go("create-party"));
      });
      await page.waitForSelector(".tavern-create-form");

      await page.click('button[role="switch"][aria-label="Таймер хода"]');
      await page.click('button[role="switch"][aria-label="Таймер боя"]');
      await page.waitForSelector('button[aria-label="Увеличить: Длительность хода"]');
      await page.waitForSelector('button[aria-label="Увеличить: Длительность боя"]');

      await page.click('button[aria-label="Увеличить: Длительность хода"]');
      const turnText = await page.textContent('[role="group"][aria-label="Длительность хода"] .tavern-stepper-value');
      assert.equal(turnText?.trim(), "02:00", `Expected 02:00 after increment, got ${turnText}`);

      await page.fill("#create-party-host-name", "");
      await page.click('.tavern-create-form button[type="submit"]');
      await page.waitForSelector(".tavern-field-error");

      const m = await measureCreateParty(page);
      assert.ok(m.overflow <= 1, `Expanded overflow at ${w}px: ${m.overflow}`);

      if (w === 390) {
        await page.screenshot({
          path: path.join(SHOT_DIR, "create_party_390_expanded.png"),
          fullPage: true,
        });
      }
      console.log(`[expanded ${w}x${h}] overflow=${m.overflow} errorVisible=true`);
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Create Party Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
