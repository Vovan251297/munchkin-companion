/** Grid & visual QA for v0.4 RulesScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

    const cards = [...document.querySelectorAll(".tavern-rules-stack .tavern-card")].map((el) => {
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

    const navLabels = [...document.querySelectorAll(".tavern-bottom-nav-label")].map((el) => ({
      text: el.textContent?.trim() ?? "",
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
    }));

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
      navBounds,
      navLabels,
      hasDiceBar,
      hasBottomNav,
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
    // Scenario 1: Active party -> RulesScreen
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.startParty());
      store.dispatch(action.setRulesQuery(""));
      store.dispatch(action.go("rules"));
    });
    await page.waitForSelector(".tavern-rules-stack");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureRules(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.ok(m.cards.length >= 25, `Expected >= 25 cards (search + base + epic) at ${w}px, got ${m.cards.length}`);
      assert.ok(m.hasDiceBar, `Expected TavernDiceBar at ${w}px`);
      assert.ok(m.hasBottomNav, `Expected TavernBottomNav at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      assert.ok(
        spread(m.cards.map((c) => c.left)) <= 1 && spread(m.cards.map((c) => c.right)) <= 1,
        `Card alignment mismatch at ${w}px: ${JSON.stringify(m.cards)}`,
      );

      if (m.navBounds) {
        assert.ok(
          Math.abs(m.navBounds.left - m.cards[0].left) <= 1 &&
            Math.abs(m.navBounds.right - m.cards[0].right) <= 1,
          `BottomNav bounds ${JSON.stringify(m.navBounds)} != card ${JSON.stringify(m.cards[0])} at ${w}px`,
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
      }

      const shotName = w === 390 ? "rules_390_party.png" : `rules_${w}.png`;
      await page.screenshot({ path: path.join(SHOT_DIR, shotName), fullPage: true });

      if (w === 390) {
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "rules_390_grid.png"), fullPage: true });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[rules party ${w}x${h}] overflow=${m.overflow} L=${m.cards[0].left} R=${m.cards[0].right} W=${m.cards[0].width} minTap=${minTap}px`,
      );
    }

    // Scenario 2: Pre-party (from HomeScreen) + live search & clear
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.setRulesQuery(""));
      store.dispatch(action.go("rules"));
    });

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      await page.fill("#rules-search", "Приручала");
      await page.waitForTimeout(50);

      const mFiltered = await measureRules(page);
      assert.ok(mFiltered.overflow <= 1, `Horizontal overflow during search at ${w}px: ${mFiltered.overflow}`);
      assert.equal(mFiltered.cards.length, 2, `Expected 2 cards (search + Приручала) at ${w}px`);
      assert.equal(mFiltered.hasDiceBar, false, `Expected no TavernDiceBar at ${w}px`);
      assert.equal(mFiltered.hasBottomNav, false, `Expected no TavernBottomNav at ${w}px`);

      let minTap = Infinity;
      for (const el of mFiltered.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) during search at ${w}px`,
        );
      }

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "rules_390_home.png"), fullPage: true });
      }

      await page.click('button[aria-label="Очистить поиск"]');
      await page.waitForTimeout(50);
      const mCleared = await measureRules(page);
      assert.ok(mCleared.cards.length >= 25, `Expected >= 25 cards after clear at ${w}px`);
      console.log(
        `[rules home ${w}x${h}] overflow=${mFiltered.overflow} filteredCards=${mFiltered.cards.length} clearedCards=${mCleared.cards.length} minTap=${minTap}px`,
      );
    }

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
