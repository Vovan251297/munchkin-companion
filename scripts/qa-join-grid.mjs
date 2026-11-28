/** Grid & visual QA for v0.4 JoinScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureJoin(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-join-form .tavern-card")].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    const submitEl = document.querySelector('.tavern-join-form button[type="submit"]');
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

    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-join-form input, .tavern-join-form button",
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
      submitRect,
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
    // Сценарий 1: Базовое состояние (переход через «Подключиться» с главного меню)
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.go("home"));
    });
    await page.waitForSelector(".tavern-home-menu .tavern-btn");
    await page.click('button:has-text("Подключиться")');
    await page.waitForSelector(".tavern-join-form");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureJoin(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.cards.length, 2, `Expected 2 cards at ${w}px`);
      assert.ok(m.submitRect, `Missing submit button at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      const boxes = [...m.cards, m.submitRect];
      const leftSpread = spread(boxes.map((b) => b.left));
      const rightSpread = spread(boxes.map((b) => b.right));
      const widthSpread = spread(boxes.map((b) => b.width));

      assert.ok(leftSpread <= 1, `Card/submit left spread ${leftSpread} > 1 at ${w}px`);
      assert.ok(rightSpread <= 1, `Card/submit right spread ${rightSpread} > 1 at ${w}px`);
      assert.ok(widthSpread <= 1, `Card/submit width spread ${widthSpread} > 1 at ${w}px`);

      let minTap = Infinity;
      for (const el of m.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
        assert.ok(el.left >= 0 && el.right <= w + 1, `Element "${el.label}" clipped at ${w}px`);
      }

      await page.screenshot({ path: path.join(SHOT_DIR, `join_${w}.png`) });

      if (w === 390) {
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "join_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[base ${w}x${h}] overflow=${m.overflow} box=${m.cards[0].width}px spreads(L/R/W)=${leftSpread}/${rightSpread}/${widthSpread} minTap=${minTap}px`,
      );
    }

    // Сценарий 2: Валидация ошибок
    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.fill("#join-player-name", "");
      await page.fill("#join-room-code", "");
      await page.click('.tavern-join-form button[type="submit"]');
      await page.waitForSelector(".tavern-field-error");

      const alertCount = await page.locator('.tavern-join-form [role="alert"]').count();
      assert.equal(alertCount, 2, `Expected 2 validation alerts at ${w}px, got ${alertCount}`);

      const m = await measureJoin(page);
      assert.ok(m.overflow <= 1, `Error state overflow at ${w}px: ${m.overflow}`);

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "join_390_error.png") });
      }
      console.log(`[error ${w}x${h}] overflow=${m.overflow} alerts=${alertCount}`);
    }

    // Сценарий 3: Автозаполнение из query-параметров ?lan=...&room=...
    await page.goto(`${BASE_URL}/?lan=${encodeURIComponent("ws://192.168.1.42:8787")}&room=7F3K9`, {
      waitUntil: "networkidle",
    });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.go("join"));
    });
    await page.waitForSelector("#join-lan-endpoint");

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      const m = await measureJoin(page);
      assert.ok(m.overflow <= 1, `Invite prefill overflow at ${w}px: ${m.overflow}`);
      const codeVal = await page.inputValue("#join-room-code");
      const lanVal = await page.inputValue("#join-lan-endpoint");
      assert.equal(codeVal, "7F3K9");
      assert.equal(lanVal, "ws://192.168.1.42:8787");
      console.log(`[invite ${w}x${h}] overflow=${m.overflow} code=${codeVal} lan=${lanVal}`);
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Join Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
