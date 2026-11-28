/** Grid & visual QA for v0.4 JournalScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureJournal(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-journal-stack > .tavern-card")].map((el) => {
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

    const interactive = [
      ...document.querySelectorAll(
        ".tavern-topbar-back, .tavern-journal-stack button, .tavern-table-footer button",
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
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.addParticipant("ЛютикОченьДлинноеИмяУчастникаДляПроверкиПереноса"));
      store.dispatch(action.startParty());
      const [h1, h2] = store.getState().characters;
      store.dispatch(action.recordEvent("stolenGood", h1.id));
      store.dispatch(action.recordEvent("cursesGot", h2.id));
      store.dispatch(action.startBattle(h1.id));
      store.dispatch(action.finishBattle("win"));
      store.dispatch(action.go("journal"));
    });
    await page.waitForSelector(".tavern-journal-stack");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureJournal(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.cards.length, 1, `Expected 1 card at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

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

      await page.screenshot({ path: path.join(SHOT_DIR, `journal_${w}.png`) });

      if (w === 390) {
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "journal_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[journal ${w}x${h}] overflow=${m.overflow} card=${m.cards[0].left}/${m.cards[0].right}/${m.cards[0].width}px minTap=${minTap}px`,
      );
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Journal Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
