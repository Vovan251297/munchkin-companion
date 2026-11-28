/** Live two-browser LAN E2E test against real scripts/lan-relay.mjs. */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:5173";
const LAN_PORT = Number(process.env.LAN_PORT || 8798);
const LAN_ENDPOINT = `ws://127.0.0.1:${LAN_PORT}`;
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

function startRelay(port) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", ["scripts/lan-relay.mjs"], {
      env: { ...process.env, LAN_PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const timer = setTimeout(() => resolve(child), 600);
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      if (/listening|8798|relay/i.test(text)) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.once("exit", (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timer);
        reject(new Error(`lan-relay exited early with code ${code}`));
      }
    });
  });
}

async function main() {
  const relay = await startRelay(LAN_PORT);
  const browser = await launchBrowser();

  const hostErrors = [];
  const playerErrors = [];

  try {
    const hostCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const playerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const hostPage = await hostCtx.newPage();
    const playerPage = await playerCtx.newPage();

    hostPage.on("pageerror", (e) => hostErrors.push(`pageerror: ${e.message}`));
    hostPage.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource/.test(m.text())) {
        hostErrors.push(`console: ${m.text()}`);
      }
    });
    playerPage.on("pageerror", (e) => playerErrors.push(`pageerror: ${e.message}`));
    playerPage.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource/.test(m.text())) {
        playerErrors.push(`console: ${m.text()}`);
      }
    });

    // 1. Хост создаёт комнату и открывает LAN
    await hostPage.goto(BASE_URL, { waitUntil: "networkidle" });
    await hostPage.click('button:has-text("Создать партию")');
    await hostPage.waitForSelector("#create-party-host-name");
    await hostPage.fill("#create-party-host-name", "Гимли");
    await hostPage.click('button[type="submit"]');
    await hostPage.waitForSelector(".tavern-lobby-code");

    await hostPage.fill("#lobby-lan-endpoint", LAN_ENDPOINT);
    await hostPage.click('button:has-text("Открыть комнату по LAN")');
    await hostPage.waitForSelector(".tavern-qr-svg");
    await hostPage.waitForSelector('text="В сети · игроков: 0"');

    const roomCode = (await hostPage.textContent(".tavern-lobby-code"))?.trim() ?? "";
    assert.ok(roomCode.length >= 4, `Invalid roomCode: "${roomCode}"`);
    const inviteUrl = `${BASE_URL}/?lan=${encodeURIComponent(LAN_ENDPOINT)}&room=${encodeURIComponent(roomCode)}`;
    console.log(`[1] Host opened room ${roomCode} on ${LAN_ENDPOINT}`);

    // 2. Игрок заходит по QR-ссылке
    await playerPage.goto(inviteUrl, { waitUntil: "networkidle" });
    await playerPage.waitForSelector("#join-player-name");
    assert.equal(await playerPage.inputValue("#join-room-code"), roomCode);
    assert.equal(await playerPage.inputValue("#join-lan-endpoint"), LAN_ENDPOINT);

    await playerPage.fill("#join-player-name", "Лютик");
    await playerPage.click('.tavern-join-form button[type="submit"]');
    await playerPage.waitForSelector(".tavern-lobby-stack");
    await playerPage.waitForSelector('text="Подключено к хосту"');

    await hostPage.waitForSelector('text="В сети · игроков: 1"');
    await hostPage.waitForSelector('.tavern-lobby-member-name:has-text("Лютик")');
    console.log("[2] Player Лютик joined via QR invite URL and synced to Host lobby");

    // 3. Старт партии и двусторонняя синхронизация
    await hostPage.click('button:has-text("Начать партию")');
    await hostPage.waitForSelector(".tavern-table-hero-name");
    await playerPage.waitForSelector('.tavern-table-hero-name:has-text("Лютик")');
    console.log("[3a] Party started; Player auto-transitioned to TableScreen");

    // Хост повышает уровень Лютика (+1 -> уровень 2) и включает Проклятие
    await hostPage.click('button[aria-label="Увеличить уровень: Лютик"]');
    await hostPage.click('button[aria-label="Проклятие: Лютик"]');

    await playerPage.waitForSelector('.tavern-card:has-text("Ваш герой"):has-text("Ур. 2")');
    await playerPage.waitForSelector('.tavern-card:has-text("Ваш герой"):has-text("Проклят")');
    console.log("[3b] Host level+curse updates synced live to Player");

    // Игрок открывает свою карточку, меняет расу на Эльф и возвращается
    await playerPage.click('button:has-text("Настроить пол, расу и класс")');
    await playerPage.waitForSelector("#char-race-1");
    await playerPage.selectOption("#char-race-1", "Эльф");
    await playerPage.click('button[aria-label="Назад"]');
    await playerPage.waitForSelector('.tavern-card:has-text("Ваш герой"):has-text("Эльф")');

    await hostPage.waitForSelector('.tavern-table-member:has-text("Лютик"):has-text("Эльф")');
    console.log("[3c] Player race change (Эльф) synced live to Host");

    await hostPage.screenshot({ path: path.join(SHOT_DIR, "lan_e2e_host_390.png") });
    await playerPage.screenshot({ path: path.join(SHOT_DIR, "lan_e2e_player_390.png") });

    // 4. Бой, проклятие и кубик по сети
    await hostPage.click('button[aria-label="Начать бой: Лютик"]');
    await hostPage.waitForSelector('[role="dialog"]:has-text("Проклятие в бою!")');
    await hostPage.click('[role="dialog"] button:has-text("Понял, учту в бою")');

    await playerPage.waitForSelector('[role="dialog"]:has-text("Проклятие в бою!")');
    await playerPage.click('[role="dialog"] button:has-text("Понял, учту в бою")');
    console.log("[4a] Curse alert raised and acknowledged on both Host and Player");

    // Игрок бросает кубик d6
    await playerPage.click(".tavern-dice-bar-btn");
    await playerPage.waitForSelector(".tavern-dice-bar-btn[data-dice-value]");
    const playerDiceVal = (await playerPage.getAttribute(".tavern-dice-bar-btn", "data-dice-value")) ?? "";
    assert.match(playerDiceVal, /^[1-6]$/, `Unexpected player dice value: "${playerDiceVal}"`);

    await hostPage.waitForFunction(
      (expected) =>
        document.querySelector(".tavern-dice-bar-btn")?.getAttribute("data-dice-value") === expected,
      playerDiceVal,
    );
    console.log(`[4b] Dice roll (d6: ${playerDiceVal}) synced from Player to Host`);

    assert.equal(hostErrors.length, 0, `Host console/page errors: ${hostErrors.join(" | ")}`);
    assert.equal(playerErrors.length, 0, `Player console/page errors: ${playerErrors.join(" | ")}`);
    console.log("ALL LIVE LAN E2E CHECKS PASSED");
  } finally {
    await browser.close();
    relay.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
