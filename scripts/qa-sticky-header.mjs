/** QA for sticky compact TavernTopBar on scroll & non-sticky hero HomeScreen. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/v0.4");

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function launchBrowser() {
  for (const channel of [process.env.BROWSER_CHANNEL || "chrome", "msedge", undefined]) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // try next channel
    }
  }
  throw new Error("Could not launch Chromium/Chrome/Edge via Playwright");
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
    // 1. Внутренний экран (TableScreen с 5 участниками) — compact header sticky при скролле
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      for (const name of ["Лютик", "Геральт", "Йеннифэр", "Цири", "Трисс"]) {
        store.dispatch(action.addParticipant(name));
      }
      store.dispatch(action.startParty());
    });
    await page.waitForSelector(".tavern-topbar");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const before = await page.evaluate(() => {
        const doc = document.documentElement;
        const topbar = document.querySelector(".tavern-topbar");
        const r = topbar.getBoundingClientRect();
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
        };
      });
      assert.ok(before.overflow <= 1, `Overflow before scroll at ${w}px: ${before.overflow}`);
      assert.ok(Math.abs(before.top) <= 1, `Header top before scroll (${before.top}) != 0 at ${w}px`);

      // Прокручиваем скролл-контейнер (.tavern-table-layout > .tavern-shell)
      const after = await page.evaluate(() => {
        const shell = document.querySelector(".tavern-table-layout > .tavern-shell");
        if (shell && shell.scrollHeight > shell.clientHeight) {
          shell.scrollTop = 320;
        } else {
          window.scrollTo(0, 320);
        }

        const doc = document.documentElement;
        const topbar = document.querySelector(".tavern-topbar");
        const backBtn = document.querySelector(".tavern-topbar-back");
        const hr = topbar.getBoundingClientRect();
        const br = backBtn.getBoundingClientRect();
        const cx = br.left + br.width / 2;
        const cy = br.top + br.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        const hitInsideBack = Boolean(hit && backBtn.contains(hit));

        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          scrolled: shell ? shell.scrollTop : window.scrollY,
          headerTop: Math.round(hr.top),
          headerBottom: Math.round(hr.bottom),
          backW: Math.round(br.width),
          backH: Math.round(br.height),
          hitInsideBack,
        };
      });

      assert.ok(after.scrolled > 100, `Page did not scroll at ${w}px: scrolled=${after.scrolled}`);
      assert.ok(
        Math.abs(after.headerTop) <= 1,
        `Header did not stick at ${w}px: headerTop=${after.headerTop}`,
      );
      assert.ok(
        after.backW >= 44 && after.backH >= 44,
        `Back button tap target too small (${after.backW}x${after.backH}) at ${w}px`,
      );
      assert.ok(after.hitInsideBack, `Back button occluded after scroll at ${w}px`);
      assert.ok(after.overflow <= 1, `Overflow after scroll at ${w}px: ${after.overflow}`);

      if (w === 390) {
        await page.screenshot({
          path: path.join(SHOT_DIR, "sticky_header_scrolled_390.png"),
        });
      }

      console.log(
        `[sticky compact ${w}x${h}] scrolled=${after.scrolled} top=${after.headerTop} bottom=${after.headerBottom} back=${after.backW}x${after.backH} hit=${after.hitInsideBack} overflow=${after.overflow}`,
      );
    }

    // 2. HomeScreen (hero) — шапка НЕ sticky
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.go("home"));
    });
    await page.waitForSelector('.tavern-shell[data-header-variant="hero"]');
    const heroCheck = await page.evaluate(() => {
      const hdr = document.querySelector(".tavern-shell-header--hero");
      const pos = hdr ? getComputedStyle(hdr).position : "";
      return { pos };
    });
    assert.notEqual(heroCheck.pos, "sticky", "HomeScreen hero header must not be sticky");
    console.log(`[hero header] position=${heroCheck.pos}`);

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Sticky Header: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
