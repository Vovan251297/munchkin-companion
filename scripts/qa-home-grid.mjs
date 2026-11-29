/** Grid & visual QA for v0.4 HomeScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureHomeGrid(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const btns = [...document.querySelectorAll(".tavern-home-menu .tavern-btn")].map((btn) => {
      const r = btn.getBoundingClientRect();
      const svg = btn.querySelector(".tavern-btn-icon svg");
      const label = btn.querySelector(".tavern-btn-label");
      const sr = svg ? svg.getBoundingClientRect() : null;
      const lr = label ? label.getBoundingClientRect() : null;
      return {
        text: (label?.textContent ?? "").trim(),
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
        iconCenterX: sr ? Math.round(sr.left + sr.width / 2) : null,
        labelLeft: lr ? Math.round(lr.left) : null,
      };
    });

    const continueEl = document.querySelector(".tavern-home-continue");
    const continueRect = continueEl
      ? (() => {
          const r = continueEl.getBoundingClientRect();
          return {
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        })()
      : null;

    return {
      clientWidth: doc.clientWidth,
      scrollWidth: doc.scrollWidth,
      overflow,
      imgs,
      btns,
      continueRect,
    };
  });
}

async function addGridOverlay(page, metrics) {
  const firstBtn = metrics.btns[0];
  await page.evaluate(
    ({ leftEdge, rightEdge, iconAxis, labelAxis, clientWidth }) => {
      const overlay = document.createElement("div");
      overlay.id = "qa-grid-overlay";
      overlay.style.cssText =
        "position:fixed;inset:0;pointer-events:none;z-index:9999;";

      const addLine = (x, color, label) => {
        const line = document.createElement("div");
        line.style.cssText = `position:fixed;top:0;bottom:0;left:${x}px;width:1px;background:${color};`;
        const tag = document.createElement("span");
        tag.textContent = label;
        tag.style.cssText = `position:fixed;top:4px;left:${Math.min(x + 2, clientWidth - 64)}px;font:10px/1 monospace;background:rgba(0,0,0,0.75);color:${color};padding:2px 4px;border-radius:3px;`;
        overlay.appendChild(line);
        overlay.appendChild(tag);
      };

      addLine(16, "rgba(0,255,255,0.7)", "16px");
      addLine(clientWidth - 16, "rgba(0,255,255,0.7)", `${clientWidth - 16}px`);
      addLine(leftEdge, "rgba(255,215,0,0.8)", `L:${leftEdge}`);
      addLine(rightEdge, "rgba(255,215,0,0.8)", `R:${rightEdge}`);
      addLine(iconAxis, "rgba(255,80,180,0.9)", `I:${iconAxis}`);
      addLine(labelAxis, "rgba(80,255,120,0.9)", `T:${labelAxis}`);

      document.body.appendChild(overlay);
    },
    {
      leftEdge: firstBtn.left,
      rightEdge: firstBtn.right,
      iconAxis: firstBtn.iconCenterX,
      labelAxis: firstBtn.labelLeft,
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
    // 1. Загружаем приложение и сбрасываем состояние на чистый первый запуск
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom());
      store.dispatch(action.go("home"));
    });
    await page.waitForSelector(".tavern-home-menu .tavern-btn");
    await page.evaluate(() => document.fonts.ready);

    // Сценарий 1: Первый запуск на 320, 360, 390, 412
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureHomeGrid(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.btns.length, 5, `Expected 5 menu buttons at ${w}px`);
      assert.equal(m.continueRect, null, `Continue button should be hidden on fresh launch`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      const leftSpread = spread(m.btns.map((b) => b.left));
      const rightSpread = spread(m.btns.map((b) => b.right));
      const widthSpread = spread(m.btns.map((b) => b.width));
      const heightSpread = spread(m.btns.map((b) => b.height));
      const iconSpread = spread(m.btns.map((b) => b.iconCenterX));
      const labelSpread = spread(m.btns.map((b) => b.labelLeft));

      assert.ok(leftSpread <= 1, `Button left spread ${leftSpread} > 1 at ${w}px`);
      assert.ok(rightSpread <= 1, `Button right spread ${rightSpread} > 1 at ${w}px`);
      assert.ok(widthSpread <= 1, `Button width spread ${widthSpread} > 1 at ${w}px`);
      assert.ok(heightSpread <= 1, `Button height spread ${heightSpread} > 1 at ${w}px`);
      assert.ok(iconSpread <= 1, `Icon centerX spread ${iconSpread} > 1 at ${w}px`);
      assert.ok(labelSpread <= 1, `Label left spread ${labelSpread} > 1 at ${w}px`);

      for (const b of m.btns) {
        assert.ok(b.height >= 44, `Button "${b.text}" height ${b.height} < 44 at ${w}px`);
      }

      const shotPath = path.join(SHOT_DIR, `home_${w}.png`);
      await page.screenshot({ path: shotPath });

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "icons_home_390.png") });
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "home_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[fresh ${w}x${h}] overflow=${m.overflow} btn=${m.btns[0].width}x${m.btns[0].height} spreads(L/R/W/H/I/T)=${leftSpread}/${rightSpread}/${widthSpread}/${heightSpread}/${iconSpread}/${labelSpread}`,
      );
    }

    // Сценарий 2: Активная партия с кнопкой «Продолжить партию»
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom());
      store.dispatch(action.startParty());
      store.dispatch(action.go("home"));
    });
    await page.waitForSelector(".tavern-home-continue");

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      const m = await measureHomeGrid(page);
      assert.ok(m.overflow <= 1, `Active party overflow at ${w}px: ${m.overflow}`);
      assert.ok(m.continueRect, `Missing continue button at ${w}px`);
      assert.ok(m.continueRect.height >= 44, `Continue button height < 44 at ${w}px`);
      assert.ok(
        Math.abs(m.continueRect.left - m.btns[0].left) <= 1,
        `Continue button left misaligned at ${w}px`,
      );
      assert.ok(
        Math.abs(m.continueRect.right - m.btns[0].right) <= 1,
        `Continue button right misaligned at ${w}px`,
      );

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "home_390_active.png") });
      }
      console.log(
        `[active ${w}x${h}] overflow=${m.overflow} continue=${m.continueRect.width}x${m.continueRect.height}`,
      );
    }

    // Проверяем кликабельность «Продолжить партию»
    await page.click(".tavern-home-continue");
    await page.waitForTimeout(80);
    const nextScreen = await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      return store.getState().screen;
    });
    assert.notEqual(nextScreen, "home", "Continue button did not navigate away from home");

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Home Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
