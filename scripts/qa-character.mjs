/** Character-card + app-frame QA. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const CHANNEL = process.env.BROWSER_CHANNEL || "chrome";
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/mobile");
const VIEWPORTS = [[320, 568], [360, 780], [390, 844], [412, 915]];
fs.mkdirSync(SHOT_DIR, { recursive: true });
const state = (page) => page.evaluate(async () => (await import("/src/store/store.ts")).store.getState());
const select = (page, label) => page.getByLabel(label, { exact: true });
const toggle = (page, label) => page.locator("label.toggle-label").filter({ hasText: label }).click();
const active = async (page) => { const s = await state(page); return s.characters.find((c) => c.id === s.activeCharacterId); };
function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return () => assert.deepEqual(errors, []);
}
async function assertFrame(page) {
  const issues = await page.evaluate(() => {
    const out = [], doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) out.push("document overflow");
    const small = [];
    for (const el of document.querySelectorAll("button,select,input")) {
      if (el.classList.contains("toggle-input")) continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (cs.display === "none" || cs.visibility === "hidden" || !r.width) continue;
      if (r.left < -1 || r.right > innerWidth + 1) out.push(`clipped ${el.tagName}`);
      if (r.width < 43.5 || r.height < 43.5) small.push(`${el.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    if (small.length) out.push(`controls<44px: ${small.slice(0, 3).join(", ")}`);
    const screen = document.querySelector(".screen"), bar = document.querySelector(".dice-toolbar");
    if (!screen || !bar) return out.concat("missing screen/toolbar");
    const s = screen.getBoundingClientRect(), t = bar.getBoundingClientRect();
    if (screen.scrollWidth > screen.clientWidth + 1) out.push("screen overflow");
    if (Math.abs(t.top - s.bottom) > 1) out.push(`toolbar not after screen ${t.top}/${s.bottom}`);
    if (Math.round(t.height) !== 64) out.push(`toolbar height ${Math.round(t.height)}`);
    if (t.left < -1 || t.right > innerWidth + 1 || t.bottom > innerHeight + 1) out.push("toolbar outside viewport");
    return out;
  });
  assert.deepEqual(issues, [], "app frame");
}
async function pickSecond(page, label, primary) {
  const el = select(page, label);
  await el.waitFor({ state: "visible" });
  const dup = el.locator(`option[value="${primary}"]`);
  assert.equal(await dup.count(), 1);
  assert.equal(await dup.isDisabled(), true);
  const options = await el.locator("option:not([disabled])").evaluateAll((ns) => ns.map((n) => n.value).filter(Boolean));
  const value = options.find((v) => v !== primary);
  assert.ok(value, `${label}: distinct option`);
  await el.selectOption(value);
  return value;
}
async function run(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage();
  const errors = watchErrors(page);
  try {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".screen").first().waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: /Гимли/ }).first().click();
    await page.locator('.topbar-title:text-is("Карточка персонажа")').waitFor({ timeout: 5000 });
    assert.equal((await state(page)).screen, "character");
    const { id, race, cls } = await active(page);
    await toggle(page, "Полукровка");
    await toggle(page, "Суперманчкин");
    await select(page, "Раса 1").waitFor({ state: "visible" });
    await select(page, "Класс 1").waitFor({ state: "visible" });
    assert.equal(await select(page, "Раса").count(), 0);
    assert.equal(await select(page, "Класс").count(), 0);
    let c = await active(page);
    assert.equal(c.halfBlood, true);
    assert.equal(c.superMunchkin, true);
    assert.equal(await select(page, "Раса 2").inputValue(), "");
    assert.equal(await select(page, "Класс 2").inputValue(), "");
    assert.equal(await select(page, "Раса 2").evaluate((el) => el.selectedOptions[0].text), "Не выбран");
    const race2 = await pickSecond(page, "Раса 2", race), cls2 = await pickSecond(page, "Класс 2", cls);
    c = await active(page);
    assert.equal(c.race2, race2);
    assert.equal(c.cls2, cls2);
    await toggle(page, "Полукровка");
    c = await active(page);
    assert.equal(c.race2, null);
    assert.equal(await select(page, "Раса 2").count(), 0);
    assert.match((await state(page)).events.at(-1).label, /вторая раса очищена/);
    await toggle(page, "Суперманчкин");
    c = await active(page);
    assert.equal(c.cls2, null);
    assert.equal(await select(page, "Класс 2").count(), 0);
    assert.match((await state(page)).events.at(-1).label, /второй класс очищен/);
    await toggle(page, "Полукровка");
    await toggle(page, "Суперманчкин");
    assert.equal(await select(page, "Раса 2").inputValue(), "");
    assert.equal(await select(page, "Класс 2").inputValue(), "");
    await pickSecond(page, "Раса 2", race);
    await pickSecond(page, "Класс 2", cls);
    c = await active(page);
    assert.equal(c.id, id);
    assert.ok(c.race2 && c.cls2);
    await select(page, "Класс 2").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await assertFrame(page);
    await page.screenshot({ path: path.join(SHOT_DIR, `${width}_character_expanded.png`) });
    await page.locator(".screen").evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const dice = page.getByRole("button", { name: "Бросить кубик d6" }), box = await dice.boundingBox();
    const viewport = await page.evaluate(() => innerHeight);
    assert.ok(box && box.y >= 0 && box.y + box.height <= viewport + 1, "dice button stays in viewport");
    await dice.click();
    const after = await state(page);
    assert.ok(after.diceValue >= 1 && after.diceValue <= 6);
    assert.equal(after.events.at(-1).kind, "dice");
    assert.equal(after.events.at(-1).label, `Бросок d6: ${after.diceValue}`);
    assert.equal(after.toast, `Кубик d6: выпало ${after.diceValue}`);
    await page.getByRole("button", { name: "Назад", exact: true }).click();
    await page.getByRole("navigation", { name: "Основная навигация" }).waitFor({ timeout: 5000 });
    const flow = await page.evaluate(() => {
      const nav = document.querySelector(".bottom-nav"), bar = document.querySelector(".dice-toolbar");
      const n = nav.getBoundingClientRect(), b = bar.getBoundingClientRect();
      return { position: getComputedStyle(nav).position, navTop: n.top, navHeight: n.height,
        barTop: b.top, barBottom: b.bottom, screenBottom: document.querySelector(".screen").getBoundingClientRect().bottom };
    });
    assert.equal(flow.position, "static");
    assert.ok(flow.navTop >= flow.barBottom - 1);
    assert.ok(flow.navHeight >= 55);
    assert.ok(flow.barTop >= flow.screenBottom - 1);
    await errors();
    console.log(`✓ ${width}x${height} character and app frame`);
  } finally { await context.close(); }
}
async function main() {
  console.log(`QA character: ${BASE_URL} | channel ${CHANNEL} | shots ${SHOT_DIR}`);
  const browser = await chromium.launch({ headless: true, channel: CHANNEL });
  const failures = [];
  try {
    for (const [width, height] of VIEWPORTS) {
      try { await run(browser, width, height); }
      catch (error) {
        const message = String(error?.message ?? error).split("\n")[0];
        failures.push(`${width}px: ${message}`); console.error(`✗ ${width}px: ${message}`);
      }
    }
  } finally { await browser.close(); }
  if (failures.length) { failures.forEach((f) => console.error(` - ${f}`)); process.exit(1); }
  console.log(`${VIEWPORTS.length} viewports passed`);
}
main().catch((error) => { console.error("Fatal QA harness error:", error.message); process.exit(1); });
