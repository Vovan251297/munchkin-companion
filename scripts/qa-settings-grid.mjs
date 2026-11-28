/** Grid & visual QA for v0.4 SettingsScreen & .tavern-toast. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureSettings(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-settings-stack > .tavern-card")].map((el) => {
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

    const diceBarEl = document.querySelector(".tavern-dice-bar");
    const diceBarRect = diceBarEl
      ? (() => {
          const r = diceBarEl.getBoundingClientRect();
          return {
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
            left: Math.round(r.left),
            right: Math.round(r.right),
          };
        })()
      : null;

    const toastEl = document.querySelector(".tavern-toast");
    const toastRect = toastEl
      ? (() => {
          const r = toastEl.getBoundingClientRect();
          return {
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
          };
        })()
      : null;

    const hasDiceBar = Boolean(diceBarEl);
    const hasBottomNav = navItems.length > 0;

    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-settings-stack button, .tavern-table-footer button",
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
      scrollWidth: doc.scrollWidth,
      overflow,
      imgs,
      cards,
      navBounds,
      navLabels,
      diceBarRect,
      toastRect,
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
    // Scenario 1: Active party (host) + toast positioning
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.startParty());
      const hero = store.getState().characters[0];
      store.dispatch(action.setLevel(hero.id, 5));
      store.dispatch(action.toggleTimerSetting("turn"));
      store.dispatch(action.go("settings"));
      store.dispatch(action.toast("Настройки партии сохранены"));
    });
    await page.waitForSelector(".tavern-settings-stack");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(async () => {
        const { store } = await import("/src/store/store.ts");
        const { action } = await import("/src/model/reducer.ts");
        store.dispatch(action.toast("Настройки партии сохранены"));
      });
      await page.waitForTimeout(80);

      const m = await measureSettings(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.cards.length, 3, `Expected 3 cards at ${w}px`);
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

      assert.ok(m.toastRect && m.diceBarRect, `Expected toast and diceBar rects at ${w}px`);
      assert.ok(
        m.toastRect.bottom <= m.diceBarRect.top,
        `Toast bottom (${m.toastRect.bottom}) overlaps diceBar top (${m.diceBarRect.top}) at ${w}px`,
      );
      assert.ok(
        Math.abs(m.toastRect.left - m.cards[0].left) <= 1 &&
          Math.abs(m.toastRect.right - m.cards[0].right) <= 1,
        `Toast bounds ${JSON.stringify(m.toastRect)} != card ${JSON.stringify(m.cards[0])} at ${w}px`,
      );

      let minTap = Infinity;
      for (const el of m.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
      }

      const shotName = w === 390 ? "settings_390_party.png" : `settings_${w}.png`;
      await page.screenshot({ path: path.join(SHOT_DIR, shotName), fullPage: true });

      if (w === 390) {
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "settings_390_grid.png"), fullPage: true });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[settings party ${w}x${h}] overflow=${m.overflow} L=${m.cards[0].left} R=${m.cards[0].right} W=${m.cards[0].width} toastBottom=${m.toastRect.bottom}<=diceTop=${m.diceBarRect.top} minTap=${minTap}px`,
      );
    }

    // Scenario 1b: Party actions (reset + delete) at 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.clearToast());
    });
    await page.locator(".tavern-settings-party-actions").scrollIntoViewIfNeeded();
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(SHOT_DIR, "settings_party_actions_390.png"), fullPage: true });

    await page.click('button:has-text("Сбросить партию")');
    await page.waitForSelector('[role="dialog"]');
    assert.equal(
      await page.locator("#settings-party-confirm-title").textContent(),
      "Сбросить партию?",
    );
    await page.screenshot({ path: path.join(SHOT_DIR, "settings_reset_confirm_390.png") });
    await page.click('[role="dialog"] button:has-text("Сбросить")');
    await page.waitForTimeout(80);
    assert.equal(await page.locator('[role="dialog"]').count(), 0, "Reset confirm dialog must close");
    const levelAfterReset = await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      return store.getState().characters[0]?.level;
    });
    assert.equal(levelAfterReset, 1, `Expected hero level 1 after reset, got ${levelAfterReset}`);
    console.log("[settings reset party] level reset to 1");

    await page.click('button:has-text("Удалить партию")');
    await page.waitForSelector('[role="dialog"]');
    await page.click('[role="dialog"] button:has-text("Удалить")');
    await page.waitForSelector(".tavern-home");
    assert.equal(
      await page.locator('button:has-text("Продолжить партию")').count(),
      0,
      "Continue party button must disappear after deleteParty",
    );
    console.log("[settings delete party] navigated to HomeScreen without Continue button");

    // Scenario 2: Pre-party (from HomeScreen, no active party)
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.clearToast());
      store.dispatch(action.go("settings"));
    });

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const mHome = await measureSettings(page);
      assert.ok(mHome.overflow <= 1, `Horizontal overflow in home settings at ${w}px: ${mHome.overflow}`);
      assert.equal(mHome.cards.length, 1, `Expected 1 card when partyStarted is false at ${w}px`);
      assert.equal(mHome.hasDiceBar, false, `Expected no TavernDiceBar at ${w}px`);
      assert.equal(mHome.hasBottomNav, false, `Expected no TavernBottomNav at ${w}px`);

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "settings_390_home.png"), fullPage: true });
      }
      console.log(
        `[settings home ${w}x${h}] overflow=${mHome.overflow} L=${mHome.cards[0].left} R=${mHome.cards[0].right} cards=${mHome.cards.length}`,
      );
    }

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL SETTINGS QA CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
