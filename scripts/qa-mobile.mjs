/** Mobile QA for Munchkin Companion. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://localhost:5173";
const CHANNEL = process.env.BROWSER_CHANNEL || "chrome";
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/mobile");
const VIEWPORTS = [[320, 568], [360, 780], [390, 844], [412, 915]];
const SCREENS = {
  home: { text: "Мои персонажи" },
  "new-character": { title: "Новый персонаж", text: "Имя персонажа" },
  join: { title: "Подключиться", text: "Код комнаты" },
  "create-party": { title: "Создание партии", role: "tablist", name: "Победный уровень" },
  lobby: { title: "Лобби партии", text: "Участники" },
  player: { title: "Партия", text: "Мой персонаж" },
  admin: { title: "Администратор", text: "Управление" },
  character: { title: "Карточка персонажа", text: "Основное" },
  battle: { title: "Текущий бой", text: "Разница в силе" },
  journal: { title: "Журнал событий", text: "История партии" },
  stats: { title: "Статистика", text: "Избранные характеристики" },
  rules: { title: "Справочник", text: "Поиск по справочнику" },
  settings: { title: "Настройки", text: "Режим просмотра" },
};
fs.mkdirSync(SHOT_DIR, { recursive: true });
const failures = [];
let passed = 0;
function record(label, error) {
  const message = String(error?.message ?? error).split("\n")[0];
  failures.push(`${label}: ${message}`); console.error(`✗ ${label}: ${message}`);
}
async function step(label, fn) {
  try { await fn(); passed += 1; console.log(`✓ ${label}`); } catch (error) { record(label, error); }
}
const gameState = (page) => page.evaluate(async () => (await import("/src/store/store.ts")).store.getState());
const topbar = (page, title) =>
  page.locator(`.topbar-title:text-is("${title}")`).waitFor({ state: "visible", timeout: 5000 });
const home = (page) =>
  page.locator('.hero-title h1:text-is("Munchkin Companion")').waitFor({ state: "visible", timeout: 5000 });
async function tap(locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
  await locator.click();
}
const click = (page, name) => tap(page.getByRole("button", { name, exact: true }));
const nav = (page, name) =>
  page.getByRole("navigation", { name: "Основная навигация" }).getByRole("button", { name, exact: true }).click();

function watchErrors(page) {
  const errors = [];
  const favicon = (url) => { try { return new URL(url).pathname === "/favicon.ico"; } catch { return false; } };
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !(r.status() === 404 && favicon(r.url()))) errors.push(`http ${r.status()}: ${r.url()}`); });
  page.on("requestfailed", (r) => {
    if (!favicon(r.url())) errors.push(`request failed: ${r.url()} (${r.failure()?.errorText ?? "unknown"})`);
  });
  return () => assert.equal(errors.length, 0, errors.slice(0, 5).join(" | "));
}
async function assertLayout(page, label, width, height) {
  const issues = await page.evaluate(({ width, height }) => {
    const out = [], doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) out.push(`document ${doc.scrollWidth}>${doc.clientWidth}`);
    const box = (el) => {
      const style = getComputedStyle(el), rect = el.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 ? rect : null;
    };
    const clipped = [];
    for (const el of document.querySelectorAll("button,input,select,textarea,[role=button]")) {
      const r = box(el);
      if (r && (r.left < -1 || r.right > width + 1)) clipped.push(`${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} ${Math.round(r.left)}..${Math.round(r.right)}`);
    }
    if (clipped.length) out.push(`controls: ${clipped.slice(0, 3).join("; ")}`);
    for (const el of document.querySelectorAll('[role="dialog"],[aria-modal="true"]')) {
      const r = box(el);
      if (r && (r.left < -1 || r.top < -1 || r.right > width + 1 || r.bottom > height + 1)) out.push(`dialog ${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)}`);
    }
    return out;
  }, { width, height });
  assert.equal(issues.length, 0, `${label}: ${issues.join(" | ")}`);
}
const shot = (page, width, name) => page.screenshot({ path: path.join(SHOT_DIR, `${width}_${name}.png`) });
async function shotAndCheck(page, width, height, name, label) {
  await shot(page, width, name);
  await assertLayout(page, label, width, height);
}
async function snap(page, width, height, name) {
  const spec = SCREENS[name];
  const title = spec.title ? page.locator(`.topbar-title:text-is("${spec.title}")`) : page.locator('.hero-title h1:text-is("Munchkin Companion")');
  await title.waitFor({ state: "visible", timeout: 5000 });
  if (spec.role) await page.getByRole(spec.role, { name: spec.name, exact: true }).waitFor({ state: "visible", timeout: 5000 });
  else await page.getByText(spec.text, { exact: false }).first().waitFor({ state: "visible", timeout: 5000 });
  assert.equal((await gameState(page)).screen, name, `stale screen: expected ${name}`);
  await shotAndCheck(page, width, height, name, `${width}px ${name}`);
}
async function snapshots(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage();
  const checkErrors = watchErrors(page);
  try {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".screen").first().waitFor({ timeout: 15000 });
    await step(`${width}px home`, () => snap(page, width, height, "home"));
    await step(`${width}px new-character`, async () => {
      await click(page, "Создать персонажа"); await snap(page, width, height, "new-character");
      await click(page, "Назад"); await home(page);
    });
    await step(`${width}px join`, async () => {
      await click(page, "Подключиться к демо-комнате"); await snap(page, width, height, "join");
      await click(page, "Назад"); await home(page);
    });
    await step(`${width}px rules`, async () => {
      await click(page, "Справочник"); await snap(page, width, height, "rules");
      await click(page, "Назад"); await home(page);
    });
    await step(`${width}px create-party`, async () => { await click(page, "Новая партия"); await snap(page, width, height, "create-party"); });
    await step(`${width}px lobby`, async () => { await click(page, "Создать партию"); await snap(page, width, height, "lobby"); });
    await step(`${width}px admin`, async () => { await click(page, "Начать игру"); await snap(page, width, height, "admin"); });
    await step(`${width}px player`, async () => { await nav(page, "Игра"); await snap(page, width, height, "player"); });
    await step(`${width}px character`, async () => { await click(page, "Открыть карточку"); await snap(page, width, height, "character"); });
    await step(`${width}px stats`, async () => {
      await click(page, "Статистика"); await snap(page, width, height, "stats");
      await click(page, "Назад"); await topbar(page, "Карточка персонажа");
      await click(page, "Назад"); await topbar(page, "Администратор");
    });
    await step(`${width}px journal`, async () => { await nav(page, "Журнал"); await snap(page, width, height, "journal"); });
    await step(`${width}px settings`, async () => { await nav(page, "Настройки"); await snap(page, width, height, "settings"); });
    await step(`${width}px battle`, async () => {
      await nav(page, "Админ"); await topbar(page, "Администратор");
      await click(page, "Начать бой"); await snap(page, width, height, "battle");
    });
  } catch (error) {
    record(`${width}px snapshot setup`, error);
  } finally {
    await step(`${width}px snapshot runtime errors`, async () => checkErrors()); await context.close();
  }
}
async function interactions(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage();
  const checkErrors = watchErrors(page);
  const exact = (label) => page.getByLabel(label, { exact: true });
  let base = null;
  try {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".screen").first().waitFor({ timeout: 15000 });
    await step(`${width}px admin level and bonus`, async () => {
      await click(page, "Продолжить партию"); await topbar(page, "Партия");
      await nav(page, "Админ"); await topbar(page, "Администратор");
      const state = await gameState(page);
      base = state.characters[state.adminIndex];
      const current = async () => (await gameState(page)).characters.find((c) => c.id === base.id);
      await tap(page.getByRole("button", { name: "Увеличить: Уровень" }));
      assert.equal((await current()).level, base.level + 1);
      await tap(page.getByRole("button", { name: "Уменьшить: Уровень" }));
      assert.equal((await current()).level, base.level);
      await tap(page.getByRole("button", { name: "Увеличить: Бонус" }));
      assert.equal((await current()).bonus, base.bonus + 1);
      await tap(page.getByRole("button", { name: "Уменьшить: Бонус" }));
      assert.equal((await current()).bonus, base.bonus);
      await exact("Точный уровень").fill("8");
      await exact("Точный бонус").fill("12");
      const edited = await current();
      assert.equal(edited.level, 8); assert.equal(edited.bonus, 12);
      await shotAndCheck(page, width, height, "admin_controls", `${width}px admin controls`);
    });
    await step(`${width}px character card level and bonus`, async () => {
      await click(page, "Открыть карточку"); await topbar(page, "Карточка персонажа");
      const value = async (label) => (await page.locator(".grid .stat").filter({ hasText: label }).locator("strong").innerText()).trim();
      assert.equal(await value("Уровень"), "8");
      assert.equal(await value("Бонус"), "+12");
      assert.equal(await value("Сила"), "20");
      await shotAndCheck(page, width, height, "character_card", `${width}px character card`);
      await click(page, "Назад"); await topbar(page, "Администратор");
      await exact("Точный уровень").fill(String(base.level));
      await exact("Точный бонус").fill(String(base.bonus));
      const restored = (await gameState(page)).characters.find((c) => c.id === base.id);
      assert.equal(restored.level, base.level);
      assert.equal(restored.bonus, base.bonus);
    });
    await step(`${width}px battle helper and monsters`, async () => {
      const state = await gameState(page), mate = state.characters.find((c) => c.id !== base.id);
      await click(page, "Начать бой"); await topbar(page, "Текущий бой");
      await tap(page.getByRole("button", { name: /Добавить помощника/ }));
      const helper = page.getByRole("dialog");
      await helper.locator('.modal-title:text-is("Добавить помощника")').waitFor({ timeout: 3000 });
      await shotAndCheck(page, width, height, "helper_dialog", `${width}px helper dialog`);
      await helper.getByRole("button").filter({ hasText: mate.name }).click();
      await helper.waitFor({ state: "hidden", timeout: 3000 });
      await page.getByText(/· помощник/).waitFor({ timeout: 3000 });
      assert.equal((await gameState(page)).battle.helperId, mate.id);
      assert.equal(await page.getByRole("button", { name: /Добавить помощника/ }).isDisabled(), true);
      for (const power of [12, 5]) {
        await tap(page.getByRole("button", { name: /Добавить монстра/ }));
        const dialog = page.getByRole("dialog");
        await dialog.locator('.modal-title:text-is("Добавить монстра")').waitFor({ timeout: 3000 });
        await dialog.getByLabel("Базовая сила монстра", { exact: true }).fill(String(power));
        await shotAndCheck(page, width, height, `monster_dialog_${power}`, `${width}px monster dialog ${power}`);
        await dialog.getByRole("button", { name: "Добавить", exact: true }).click();
        await dialog.waitFor({ state: "hidden", timeout: 3000 });
      }
      const battle = (await gameState(page)).battle;
      assert.deepEqual(battle.monsters.map((m) => m.power), [16, 12, 5]);
      await page.getByText("Монстр 3", { exact: false }).waitFor({ timeout: 3000 });
      await shotAndCheck(page, width, height, "battle_admin", `${width}px battle admin`);
    });
    await step(`${width}px battle modifiers and neutral`, async () => {
      const heroSide = page.locator(".battle-side").filter({ has: page.locator('.battle-side-title:text-is("Игроки")') });
      const monsterSide = page.locator(".battle-side").filter({ has: page.locator('.battle-side-title:text-is("Монстры")') });
      const mod = async (side, label, key) => {
        const before = await gameState(page);
        const charBefore = before.characters.find((c) => c.id === before.battle.heroId);
        await tap(side.getByRole("button", { name: `Увеличить: ${label}` }));
        let after = await gameState(page);
        assert.equal(after.battle[key], before.battle[key] + 1, `${key} increment`);
        for (const other of ["heroBonus", "heroDebuff", "monsterBonus", "monsterDebuff"]) {
          if (other !== key) assert.equal(after.battle[other], before.battle[other], `${key} leaves ${other} alone`);
        }
        assert.equal(after.characters.find((c) => c.id === charBefore.id).bonus, charBefore.bonus, `${key} keeps permanent bonus`);
        const decrement = side.getByRole("button", { name: `Уменьшить: ${label}` });
        assert.equal(await decrement.isDisabled(), false, `${key} can decrement from 1`);
        await tap(decrement);
        after = await gameState(page);
        assert.equal(after.battle[key], before.battle[key], `${key} decrement`);
        assert.equal(await decrement.isDisabled(), true, `${key} stops at 0`);
      };
      await mod(heroSide, "Бонус", "heroBonus");
      await mod(heroSide, "Штраф", "heroDebuff");
      await mod(monsterSide, "Бонус", "monsterBonus");
      await mod(monsterSide, "Штраф", "monsterDebuff");
      await tap(heroSide.getByRole("button", { name: "Увеличить: Бонус" }));
      assert.equal((await gameState(page)).battle.heroBonus, 1);
      await page.getByText("Силы равны", { exact: true }).waitFor({ timeout: 3000 });
      assert.equal((await page.getByTestId("delta-value").innerText()).trim(), "0");
      await shotAndCheck(page, width, height, "battle_neutral", `${width}px battle neutral`);
    });
    await step(`${width}px battle role gating`, async () => {
      await nav(page, "Настройки"); await topbar(page, "Настройки");
      await page.getByRole("tab", { name: "Игрок", exact: true }).click();
      assert.equal((await gameState(page)).role, "player");
      await nav(page, "Бой"); await topbar(page, "Текущий бой");
      await page.getByText("Мой персонаж", { exact: true }).waitFor({ timeout: 3000 });
      assert.equal(await page.getByRole("button", { name: /Добавить помощника/ }).count(), 0);
      assert.equal(await page.getByRole("button", { name: /Добавить монстра/ }).count(), 0);
      assert.equal(await page.getByRole("button", { name: "Завершить бой", exact: true }).count(), 0);
      assert.equal(await page.getByRole("button", { name: /Увеличить:/ }).count(), 0);
      await shotAndCheck(page, width, height, "battle_player", `${width}px battle player`);
      await nav(page, "Настройки");
      await page.getByRole("tab", { name: "Администратор", exact: true }).click();
      assert.equal((await gameState(page)).role, "admin");
      await nav(page, "Бой"); await topbar(page, "Текущий бой");
      assert.equal(await page.getByRole("button", { name: /Добавить помощника/ }).count(), 1);
      assert.equal(await page.getByRole("button", { name: /Добавить монстра/ }).count(), 1);
      assert.equal(await page.getByRole("button", { name: "Завершить бой", exact: true }).count(), 1);
      assert.equal(await page.getByRole("button", { name: /Увеличить:/ }).count(), 4);
    });
    await step(`${width}px manual battle finish`, async () => {
      const before = await gameState(page);
      const heroBefore = before.characters.find((c) => c.id === before.battle.heroId);
      await click(page, "Завершить бой");
      const dialog = page.getByRole("dialog");
      await dialog.locator('.modal-title:text-is("Завершить бой")').waitFor({ timeout: 3000 });
      await shotAndCheck(page, width, height, "result_dialog", `${width}px result dialog`);
      await dialog.getByRole("button", { name: "Победа игроков", exact: true }).click();
      await dialog.locator('.modal-title:text-is("Подтвердите завершение")').waitFor({ timeout: 3000 });
      await shotAndCheck(page, width, height, "finish_confirm", `${width}px finish confirm`);
      await dialog.getByRole("button", { name: "Подтвердить завершение", exact: true }).click();
      await dialog.waitFor({ state: "hidden", timeout: 3000 });
      const after = await gameState(page);
      assert.equal(after.battle, null);
      assert.equal(after.screen, "admin");
      const heroAfter = after.characters.find((c) => c.id === heroBefore.id);
      assert.equal(heroAfter.fights, heroBefore.fights + 1);
      assert.equal(heroAfter.wins, heroBefore.wins + 1);
    });
  } catch (error) {
    record(`${width}px interactions setup`, error);
  } finally {
    await step(`${width}px interaction runtime errors`, async () => checkErrors()); await context.close();
  }
}
async function curseFlow(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage();
  const checkErrors = watchErrors(page);
  let charId = "";
  try {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".screen").first().waitFor({ timeout: 15000 });
    await step(`${width}px curse alert`, async () => {
      await click(page, "Продолжить партию"); await topbar(page, "Партия");
      await nav(page, "Админ"); await topbar(page, "Администратор");
      const state = await gameState(page);
      charId = state.characters[state.adminIndex].id;
      await click(page, "Открыть карточку"); await topbar(page, "Карточка персонажа");
      await page.locator("label.toggle-label").filter({ hasText: "Проклятие" }).click();
      assert.equal((await gameState(page)).characters.find((c) => c.id === charId).cursed, true);
      await click(page, "Назад"); await topbar(page, "Администратор");
      await click(page, "Начать бой");
      const dialog = page.getByRole("dialog");
      await dialog.locator('.modal-title:text-is("Внимание! Проклятие")').waitFor({ timeout: 5000 });
      await shotAndCheck(page, width, height, "curse_alert", `${width}px curse alert`);
      await dialog.getByRole("button", { name: "Понятно, проверил карту", exact: true }).click();
      await dialog.waitFor({ state: "hidden", timeout: 3000 });
      const acked = await gameState(page);
      assert.equal(acked.screen, "battle");
      assert.equal(acked.battle.heroId, charId);
      assert.ok(acked.curseAcks.some((a) => a.charId === charId && a.audience === "admin" && a.acknowledged));
    });
    await step(`${width}px curse finish confirmation`, async () => {
      await click(page, "Завершить бой");
      const dialog = page.getByRole("dialog");
      await dialog.locator('.modal-title:text-is("Завершить бой")').waitFor({ timeout: 3000 });
      await shotAndCheck(page, width, height, "curse_result", `${width}px curse result`);
      await dialog.getByRole("button", { name: "Побег", exact: true }).click();
      await dialog.locator('.modal-title:text-is("Подтвердите завершение")').waitFor({ timeout: 3000 });
      await page.getByText("Проклятия участников не снимаются автоматически", { exact: false }).waitFor({ timeout: 3000 });
      await shotAndCheck(page, width, height, "curse_finish", `${width}px curse finish`);
      await dialog.getByRole("button", { name: "Подтвердить завершение", exact: true }).click();
      await dialog.waitFor({ state: "hidden", timeout: 3000 });
      const done = await gameState(page);
      assert.equal(done.battle, null);
      assert.equal(done.screen, "admin");
      const hero = done.characters.find((c) => c.id === charId);
      assert.equal(hero.cursed, true);
      assert.equal(hero.escapes, 1);
    });
  } catch (error) {
    record(`${width}px curse setup`, error);
  } finally {
    await step(`${width}px curse runtime errors`, async () => checkErrors()); await context.close();
  }
}
async function main() {
  console.log(`QA mobile: ${BASE_URL} | channel ${CHANNEL} | shots ${SHOT_DIR}`);
  const browser = await chromium.launch({ headless: true, channel: CHANNEL });
  try {
    for (const [width, height] of VIEWPORTS) {
      console.log(`-- ${width}x${height}`);
      await snapshots(browser, width, height); await interactions(browser, width, height); await curseFlow(browser, width, height);
    }
  } finally {
    await browser.close();
  }
  if (!failures.length) return console.log(`\n${passed} checks passed`);
  console.error(`\n${failures.length} failure(s), ${passed} passed`);
  failures.forEach((failure) => console.error(` - ${failure}`));
  process.exit(1);
}
main().catch((error) => {
  console.error("Fatal QA harness error:", error.message);
  process.exit(1);
});
