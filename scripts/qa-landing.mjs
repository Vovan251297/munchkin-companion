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

    const expectedApkHref =
      "https://github.com/Vovan251297/munchkin-companion/releases/latest/download/munchkin-companion.apk";

    // 1. Нет переключателя тем и подписи активной темы
    assert.equal(await page.locator("[data-theme-pick]").count(), 0, "Theme switcher must be removed");
    assert.equal(await page.locator(".hero-theme-caption").count(), 0, "Theme caption must be removed");
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.theme),
      "tavern",
      "Only Tavern theme must be active",
    );

    // 2. Нет ссылок на github.com, кроме прямой ссылки скачивания APK; в футере VSDev без ссылки
    const githubLinks = await page.evaluate(() =>
      [...document.querySelectorAll('a[href*="github.com"]')].map((a) => a.getAttribute("href")),
    );
    assert.ok(githubLinks.length > 0, "Expected APK download links");
    for (const href of githubLinks) {
      assert.equal(href, expectedApkHref, `Unexpected GitHub link: ${href}`);
    }
    const footerText = await page.locator(".site-footer").textContent();
    assert.ok(footerText && footerText.includes("VSDev"), "Footer must include VSDev");
    assert.equal(
      await page.locator('.site-footer a[href*="github.com"]').count(),
      0,
      "Footer must have no GitHub links",
    );

    // 3. Проверка вьюпортов: 1280x800, 390x844, 320x568 + центрирование на 390x844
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
        const h1Rect = document.querySelector("h1")?.getBoundingClientRect();
        const btnRect = document.querySelector("#hero-download-btn")?.getBoundingClientRect();
        return {
          overflow: doc.scrollWidth - doc.clientWidth,
          imgs,
          h1Center: h1Rect ? h1Rect.left + h1Rect.width / 2 : null,
          btnCenter: btnRect ? btnRect.left + btnRect.width / 2 : null,
        };
      });
      assert.ok(metrics.overflow <= 1, `Landing overflow at ${w}x${h}: ${metrics.overflow}`);
      for (const img of metrics.imgs) {
        assert.ok(img.complete && img.naturalWidth > 0, `Broken image ${img.src} at ${w}x${h}`);
      }

      if (w === 390) {
        const centerX = w / 2;
        assert.ok(
          Math.abs(metrics.h1Center - centerX) <= 4,
          `h1 not centered at 390px: ${metrics.h1Center} vs ${centerX}`,
        );
        assert.ok(
          Math.abs(metrics.btnCenter - centerX) <= 4,
          `download btn not centered at 390px: ${metrics.btnCenter} vs ${centerX}`,
        );
        await page.screenshot({ path: path.join(SHOT_DIR, "landing_mobile.png") });
      } else if (w === 1280) {
        await page.screenshot({ path: path.join(SHOT_DIR, "landing_desktop.png") });
      }
      console.log(`[landing ${w}x${h}] overflow=${metrics.overflow} imgs=${metrics.imgs.length}`);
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
