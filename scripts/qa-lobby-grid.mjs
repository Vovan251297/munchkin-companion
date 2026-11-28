/** Grid & visual QA for v0.4 LobbyScreen. Env: BASE_URL, BROWSER_CHANNEL, SHOT_DIR. */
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

async function measureLobby(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;

    const imgs = [...document.querySelectorAll("img")].map((img) => ({
      alt: img.alt,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));

    const cards = [...document.querySelectorAll(".tavern-lobby-stack > .tavern-card")].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });

    const primaryBtn = document.querySelector(".tavern-lobby-stack > .tavern-btn");
    const primaryRect = primaryBtn
      ? (() => {
          const r = primaryBtn.getBoundingClientRect();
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
        ".tavern-topbar-back, .tavern-lobby-stack button",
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
      primaryRect,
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
    // Сценарий 1: Лобби хоста (3 участника, таймер хода 01:30)
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.addParticipant("Лютик"));
      store.dispatch(action.addParticipant("Геральт"));
      if (!store.getState().settings.turnTimer) {
        store.dispatch(action.toggleTimerSetting("turn"));
      }
      store.dispatch(action.go("lobby"));
    });
    await page.waitForSelector(".tavern-lobby-stack");
    await page.evaluate(() => document.fonts.ready);

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureLobby(page);
      assert.ok(m.overflow <= 1, `Horizontal overflow at ${w}px: ${m.overflow}`);
      assert.equal(m.cards.length, 2, `Expected 2 cards at ${w}px`);
      assert.ok(m.primaryRect, `Missing Начать партию button at ${w}px`);

      for (const img of m.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image "${img.alt}" at ${w}px`);
      }

      const boxes = [...m.cards, m.primaryRect];
      const leftSpread = spread(boxes.map((b) => b.left));
      const rightSpread = spread(boxes.map((b) => b.right));
      const widthSpread = spread(boxes.map((b) => b.width));

      assert.ok(leftSpread <= 1, `Card/btn left spread ${leftSpread} > 1 at ${w}px`);
      assert.ok(rightSpread <= 1, `Card/btn right spread ${rightSpread} > 1 at ${w}px`);
      assert.ok(widthSpread <= 1, `Card/btn width spread ${widthSpread} > 1 at ${w}px`);

      let minTap = Infinity;
      for (const el of m.interactive) {
        minTap = Math.min(minTap, el.width, el.height);
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `Tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
        assert.ok(el.left >= 0 && el.right <= w + 1, `Element "${el.label}" clipped at ${w}px`);
      }

      await page.screenshot({ path: path.join(SHOT_DIR, `lobby_${w}.png`) });

      if (w === 390) {
        await addGridOverlay(page, m);
        await page.screenshot({ path: path.join(SHOT_DIR, "lobby_390_grid.png") });
        await page.evaluate(() => document.getElementById("qa-grid-overlay")?.remove());
      }

      console.log(
        `[host ${w}x${h}] overflow=${m.overflow} box=${m.cards[0].width}px spreads(L/R/W)=${leftSpread}/${rightSpread}/${widthSpread} minTap=${minTap}px`,
      );
    }

    // Сценарий 2: Лобби обычного игрока
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.setRole("player"));
    });
    await page.waitForSelector(".tavern-lobby-wait-text");

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const m = await measureLobby(page);
      assert.ok(m.overflow <= 1, `Player lobby overflow at ${w}px: ${m.overflow}`);
      assert.equal(await page.locator('button:has-text("Начать партию")').count(), 0);
      assert.equal(await page.locator('button:has-text("+ Добавить участника")').count(), 0);
      assert.equal(await page.locator(".tavern-lobby-wait-text").count(), 1);

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "lobby_390_player.png") });
      }
      console.log(`[player ${w}x${h}] overflow=${m.overflow} waitVisible=true`);
    }

    // Сценарий 3: Хост открывает комнату по LAN -> SVG QR-код и статус
    await page.addInitScript(() => {
      window.WebSocket = class MockWebSocket {
        static OPEN = 1;
        constructor() {
          this.readyState = 1;
          this._listeners = new Map();
          setTimeout(() => this._emit("open"), 10);
        }
        addEventListener(type, fn) {
          let set = this._listeners.get(type);
          if (!set) {
            set = new Set();
            this._listeners.set(type, set);
          }
          set.add(fn);
        }
        removeEventListener(type, fn) {
          this._listeners.get(type)?.delete(fn);
        }
        _emit(type, ev) {
          this._listeners.get(type)?.forEach((fn) => fn(ev));
        }
        send() {}
        close() {
          this.readyState = 3;
          this._emit("close", { code: 1000, reason: "" });
        }
      };
    });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const { store } = await import("/src/store/store.ts");
      const { action } = await import("/src/model/reducer.ts");
      store.dispatch(action.createRoom("Гимли"));
      store.dispatch(action.addParticipant("Лютик"));
      store.dispatch(action.go("lobby"));
    });
    await page.waitForSelector(".tavern-lobby-stack");
    await page.click('button:has-text("Открыть комнату по LAN")');
    await page.waitForSelector(".tavern-qr-svg");

    for (const [w, h] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);

      const mLan = await measureLobby(page);
      assert.ok(mLan.overflow <= 1, `LAN QR lobby overflow at ${w}px: ${mLan.overflow}`);

      const qrBounds = await page.evaluate(() => {
        const qr = document.querySelector(".tavern-qr-svg")?.getBoundingClientRect();
        const card = document.querySelector(".tavern-lobby-stack > .tavern-card")?.getBoundingClientRect();
        return qr && card
          ? {
              qrLeft: Math.round(qr.left),
              qrRight: Math.round(qr.right),
              qrWidth: Math.round(qr.width),
              cardLeft: Math.round(card.left),
              cardRight: Math.round(card.right),
            }
          : null;
      });
      assert.ok(qrBounds, `Missing QR SVG at ${w}px`);
      assert.ok(
        qrBounds.qrLeft >= qrBounds.cardLeft && qrBounds.qrRight <= qrBounds.cardRight,
        `QR overflows card at ${w}px: ${JSON.stringify(qrBounds)}`,
      );

      for (const el of mLan.interactive) {
        assert.ok(
          el.width >= 44 && el.height >= 44,
          `LAN tap target "${el.label}" too small (${el.width}x${el.height}) at ${w}px`,
        );
      }

      if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "lobby_390_lan_qr.png"), fullPage: true });
      }
      console.log(
        `[lan-qr ${w}x${h}] overflow=${mLan.overflow} qrW=${qrBounds.qrWidth}px`,
      );
    }

    assert.equal(errors.length, 0, `Console/page errors: ${errors.join(" | ")}`);
    console.log("QA Lobby Grid: ALL CHECKS PASSED");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
