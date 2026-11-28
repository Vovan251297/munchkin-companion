/** Grid & visual QA for v0.4 ModalHost. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/v0.4");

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

async function measureModal(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const dialog = document.querySelector(".tavern-modal-dialog");
    const dr = dialog ? dialog.getBoundingClientRect() : null;

    const interactive = [...document.querySelectorAll(".tavern-modal-dialog button, .tavern-modal-dialog input")].map(
      (el) => {
        const r = el.getBoundingClientRect();
        return {
          label: el.getAttribute("aria-label") || el.textContent?.trim() || el.id || el.tagName,
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      },
    );

    return {
      overflow,
      dialog: dr
        ? {
            left: Math.round(dr.left),
            right: Math.round(dr.right),
            width: Math.round(dr.width),
            height: Math.round(dr.height),
          }
        : null,
      interactive,
    };
  });
}

async function checkViewport(page, w, h, label) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(80);
  const m = await measureModal(page);
  assert.ok(m.overflow <= 1, `${label} overflow at ${w}px: ${m.overflow}`);
  assert.ok(m.dialog, `${label} missing dialog at ${w}px`);
  const expectedWidth = Math.min(w - 32, 408);
  assert.ok(
    Math.abs(m.dialog.width - expectedWidth) <= 1,
    `${label} dialog width ${m.dialog.width} != ${expectedWidth} at ${w}px`,
  );
  let minTap = Infinity;
  for (const el of m.interactive) {
    minTap = Math.min(minTap, el.width, el.height);
    assert.ok(
      el.width >= 44 && el.height >= 44,
      `${label} tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
    );
  }
  return { ...m, minTap };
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
    await page.evaluate(() => document.fonts.ready);

    // Сценарий 1: curse-alert (блокирующая модалка)
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.startParty());
      const hero = store.getState().characters[0];
      store.dispatch(action.toggleCurse(hero.id));
      store.dispatch(action.startBattle(hero.id));
      store.dispatch(action.go("battle"));
    });
    await page.waitForSelector(".tavern-modal-dialog");

    const mCurse = await checkViewport(page, 390, 844, "curse-alert");
    // Клик по фону и Escape НЕ закрывают блокирующую модалку
    await page.mouse.click(4, 4);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(50);
    assert.equal(await page.locator(".tavern-modal-dialog").count(), 1, "curse-alert closed unexpectedly");
    await page.screenshot({ path: path.join(SHOT_DIR, "modal_curse_390.png") });
    console.log(
      `[curse-alert 390x844] overflow=${mCurse.overflow} dialog=${mCurse.dialog.left}/${mCurse.dialog.right}/${mCurse.dialog.width}px minTap=${mCurse.minTap}px`,
    );

    // Подтверждаем curse-alert
    await page.click('button:has-text("Понял, учту в бою")');
    await page.waitForTimeout(50);
    assert.equal(await page.locator(".tavern-modal-dialog").count(), 0);

    // Сценарий 2: result («Завершить бой» — ровно 3 исхода)
    await page.click('button:has-text("Завершить бой")');
    await page.waitForSelector(".tavern-modal-dialog");
    assert.equal(await page.locator(".tavern-modal-outcomes button").count(), 3);
    assert.equal(await page.locator('button:has-text("Другое завершение")').count(), 0);

    const mRes390 = await checkViewport(page, 390, 844, "result");
    await page.screenshot({ path: path.join(SHOT_DIR, "modal_result_390.png") });
    const mRes320 = await checkViewport(page, 320, 568, "result");
    await page.screenshot({ path: path.join(SHOT_DIR, "modal_result_320.png") });
    await checkViewport(page, 360, 780, "result");
    await checkViewport(page, 412, 915, "result");
    console.log(
      `[result 390x844] dialog=${mRes390.dialog.left}/${mRes390.dialog.right}/${mRes390.dialog.width}px | [320x568] dialog=${mRes320.dialog.width}px minTap=${mRes320.minTap}px`,
    );

    await page.click('.tavern-modal-dialog button:has-text("Отмена")');
    await page.waitForTimeout(50);

    // Сценарий 3: monster («Добавить монстра»)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('button:has-text("Добавить монстра")');
    await page.waitForSelector(".tavern-modal-dialog");
    const mMon = await checkViewport(page, 390, 844, "monster");
    await page.screenshot({ path: path.join(SHOT_DIR, "modal_monster_390.png") });
    console.log(
      `[monster 390x844] overflow=${mMon.overflow} dialog=${mMon.dialog.left}/${mMon.dialog.right}/${mMon.dialog.width}px minTap=${mMon.minTap}px`,
    );

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Modals Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
