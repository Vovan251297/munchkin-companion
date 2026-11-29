/** Static server + Playwright QA for docs/ landing page. Env: BROWSER_CHANNEL, SHOT_DIR. */
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const DOCS_DIR = path.resolve("docs");
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || "artifacts/v0.4");
fs.mkdirSync(SHOT_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
      let filePath = path.join(DOCS_DIR, safePath === "/" || safePath === "\\" ? "index.html" : safePath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DOCS_DIR, "index.html");
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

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

async function main() {
  const { server, url } = await startStaticServer();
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
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);

    // 1. Проверка прямой ссылки скачивания и брендинга VSDev
    const expectedHref =
      "https://github.com/Vovan251297/munchkin-companion/releases/latest/download/munchkin-companion.apk";
    const heroHref = await page.getAttribute("#hero-download-btn", "href");
    assert.equal(heroHref, expectedHref, `Expected hero APK href=${expectedHref}, got ${heroHref}`);

    const footerText = await page.locator(".site-footer").textContent();
    assert.ok(footerText && footerText.includes("VSDev"), "Footer must include VSDev");

    // 2. Проверка вьюпортов: 1280x800, 390x844, 320x568
    for (const [w, h] of [
      [1280, 800],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const imgs = [...document.querySelectorAll("img")].map((img) => ({
          src: img.getAttribute("src"),
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        }));
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          imgs,
        };
      });
      assert.ok(metrics.overflow <= 1, `Landing overflow at ${w}x${h}: ${metrics.overflow}`);
      for (const img of metrics.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image ${img.src} at ${w}x${h}`);
      }

      if (w === 1280) {
        await page.screenshot({ path: path.join(SHOT_DIR, "landing_desktop.png") });
      } else if (w === 390) {
        await page.screenshot({ path: path.join(SHOT_DIR, "landing_mobile.png") });
      }
      console.log(`[landing ${w}x${h}] overflow=${metrics.overflow} imgs=${metrics.imgs.length}`);
    }

    // 3. Переключение 4 тем
    for (const themeId of ["dungeon", "emerald", "arcane", "tavern"]) {
      await page.click(`[data-theme-pick="${themeId}"]`);
      const active = await page.evaluate(() => document.documentElement.dataset.theme);
      assert.equal(active, themeId, `Expected dataset.theme=${themeId}, got ${active}`);
    }

    // 4. Переключение вкладок галереи
    await page.click('.gallery-tab[data-slide="2"]');
    const galleryTitle = await page.textContent("#gallery-title");
    assert.equal(galleryTitle?.trim(), "Бой");
    const gallerySrc = await page.getAttribute("#gallery-img", "src");
    assert.ok(gallerySrc?.includes("battle.png"), `Expected battle.png, got ${gallerySrc}`);

    assert.equal(errors.length, 0, `Runtime/console errors: ${errors.join("; ")}`);
    console.log("ALL LANDING QA CHECKS PASSED");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
