import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "reference", "assets-raw");
const OUT_DIR = path.join(ROOT, "src", "assets", "tavern");

function findRawFile(baseName) {
  const exts = [".png", ".webp", ".jpeg", ".jpg"];
  for (const ext of exts) {
    const full = path.join(RAW_DIR, `${baseName}${ext}`);
    if (fs.existsSync(full)) return full;
  }
  throw new Error(`Raw asset not found for "${baseName}" in ${RAW_DIR}`);
}

function toDataUrl(filePath) {
  const ext = path.extname(filePath).toLowerCase().slice(1);
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function saveDataUrl(dataUrl, outPath) {
  const base64 = dataUrl.split(",")[1];
  fs.writeFileSync(outPath, Buffer.from(base64, "base64"));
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
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.join(ROOT, "artifacts"), { recursive: true });

  const rawUrls = {
    castle: toDataUrl(findRawFile("castle-header")),
    wood: toDataUrl(findRawFile("wood-bg-tile")),
    logo: toDataUrl(findRawFile("logo-lockup")),
    parchment: toDataUrl(findRawFile("parchment-slice")),
    button: toDataUrl(findRawFile("button-burgundy-slice")),
  };

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();

    const results = await page.evaluate(async (urls) => {
      function loadImage(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = (e) => reject(e);
          img.src = src;
        });
      }

      function makeCanvas(w, h) {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        return c;
      }

      function resizeCanvas(srcCanvas, targetW, targetH) {
        const c = makeCanvas(targetW, targetH);
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(srcCanvas, 0, 0, targetW, targetH);
        return c;
      }

      // Flood-fill от внешних границ изображения по предикату цвета
      function floodFillOuter(data, w, h, isBg) {
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        function tryPush(idx) {
          if (visited[idx]) return;
          const p = idx * 4;
          if (isBg(data[p], data[p + 1], data[p + 2], data[p + 3])) {
            visited[idx] = 1;
            queue[tail++] = idx;
          }
        }

        for (let x = 0; x < w; x++) {
          tryPush(x);
          tryPush((h - 1) * w + x);
        }
        for (let y = 0; y < h; y++) {
          tryPush(y * w);
          tryPush(y * w + (w - 1));
        }

        while (head < tail) {
          const idx = queue[head++];
          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) tryPush(idx - 1);
          if (x < w - 1) tryPush(idx + 1);
          if (y > 0) tryPush(idx - w);
          if (y < h - 1) tryPush(idx + w);
        }

        for (let i = 0; i < w * h; i++) {
          if (visited[i]) {
            data[i * 4 + 3] = 0;
          }
        }
        return visited;
      }

      // Удаление замкнутых чисто-чёрных островков (внутри букв O, a, p и т.п.),
      // не затрагивая тёмно-бордовый щит.
      function removeBlackIslands(data, w, h) {
        const isPureBlack = (r, g, b, a) => {
          if (a === 0) return false;
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          return maxC < 26 && maxC - minC < 12;
        };

        for (let i = 0; i < w * h; i++) {
          const p = i * 4;
          if (isPureBlack(data[p], data[p + 1], data[p + 2], data[p + 3])) {
            data[p + 3] = 0;
          }
        }
      }

      // Подчистка тёмной бахромы на краях (1-2px вокруг прозрачности)
      function defringeDarkEdge(data, w, h, passes = 2) {
        for (let pass = 0; pass < passes; pass++) {
          const alphaCopy = new Uint8Array(w * h);
          for (let i = 0; i < w * h; i++) alphaCopy[i] = data[i * 4 + 3];

          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const idx = y * w + x;
              const a = alphaCopy[idx];
              if (a === 0) continue;

              const touchesTransparent =
                alphaCopy[idx - 1] === 0 ||
                alphaCopy[idx + 1] === 0 ||
                alphaCopy[idx - w] === 0 ||
                alphaCopy[idx + w] === 0;

              if (!touchesTransparent) continue;

              const p = idx * 4;
              const r = data[p];
              const g = data[p + 1];
              const b = data[p + 2];
              const maxC = Math.max(r, g, b);

              if (maxC < 45) {
                data[p + 3] = 0;
              } else if (maxC < 110) {
                const newA = Math.round(((maxC - 35) / 75) * a);
                const scale = newA > 0 ? 255 / newA : 1;
                data[p] = Math.min(255, Math.round(r * Math.min(scale, 2.2)));
                data[p + 1] = Math.min(255, Math.round(g * Math.min(scale, 2.2)));
                data[p + 2] = Math.min(255, Math.round(b * Math.min(scale, 2.2)));
                data[p + 3] = Math.max(0, Math.min(255, newA));
              }
            }
          }
        }
      }

      // Подчистка белого ореола вокруг золотого канта бордовой кнопки
      function defringeWhiteEdge(data, w, h, passes = 3) {
        for (let pass = 0; pass < passes; pass++) {
          const alphaCopy = new Uint8Array(w * h);
          for (let i = 0; i < w * h; i++) alphaCopy[i] = data[i * 4 + 3];

          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const idx = y * w + x;
              const a = alphaCopy[idx];
              if (a === 0) continue;

              const touchesTransparent =
                alphaCopy[idx - 1] === 0 ||
                alphaCopy[idx + 1] === 0 ||
                alphaCopy[idx - w] === 0 ||
                alphaCopy[idx + w] === 0;

              if (!touchesTransparent) continue;

              const p = idx * 4;
              const r = data[p];
              const g = data[p + 1];
              const b = data[p + 2];
              const minC = Math.min(r, g, b);
              const maxC = Math.max(r, g, b);
              const chroma = maxC - minC;

              // Белёсые антиалиасинговые пиксели на границе с белым фоном
              if (minC > 200 && chroma < 35) {
                data[p + 3] = 0;
              } else if (minC > 140) {
                // Оценка доли белого (1 - alpha) и un-premultiply против белого (255,255,255)
                const whiteRatio = Math.min(0.85, (minC - 130) / 120);
                const estAlpha = Math.max(0.15, 1 - whiteRatio);
                data[p] = Math.max(0, Math.min(255, Math.round((r - (1 - estAlpha) * 255) / estAlpha)));
                data[p + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - estAlpha) * 255) / estAlpha)));
                data[p + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - estAlpha) * 255) / estAlpha)));
                data[p + 3] = Math.round(a * estAlpha);
              }
            }
          }
        }
      }

      function cropToAlpha(srcCanvas, padding = 0, alphaThreshold = 8) {
        const w = srcCanvas.width;
        const h = srcCanvas.height;
        const ctx = srcCanvas.getContext("2d");
        const { data } = ctx.getImageData(0, 0, w, h);

        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const a = data[(y * w + x) * 4 + 3];
            if (a > alphaThreshold) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX < minX || maxY < minY) {
          throw new Error("Empty alpha bounding box after background removal");
        }

        const cropW = maxX - minX + 1;
        const cropH = maxY - minY + 1;
        const out = makeCanvas(cropW + padding * 2, cropH + padding * 2);
        const outCtx = out.getContext("2d");
        outCtx.drawImage(srcCanvas, minX, minY, cropW, cropH, padding, padding, cropW, cropH);
        return out;
      }

      // 1. castle-header.webp: ширина 960px, нижние ~14% уходят в прозрачность
      const castleImg = await loadImage(urls.castle);
      const castleW = 960;
      const castleH = Math.round((castleImg.height / castleImg.width) * castleW);
      const castleCanvas = makeCanvas(castleW, castleH);
      const castleCtx = castleCanvas.getContext("2d");
      castleCtx.imageSmoothingEnabled = true;
      castleCtx.imageSmoothingQuality = "high";
      castleCtx.drawImage(castleImg, 0, 0, castleW, castleH);

      castleCtx.globalCompositeOperation = "destination-in";
      const fadeGrad = castleCtx.createLinearGradient(0, Math.round(castleH * 0.84), 0, castleH);
      fadeGrad.addColorStop(0, "rgba(0,0,0,1)");
      fadeGrad.addColorStop(0.55, "rgba(0,0,0,0.6)");
      fadeGrad.addColorStop(1, "rgba(0,0,0,0)");
      castleCtx.fillStyle = fadeGrad;
      castleCtx.fillRect(0, 0, castleW, castleH);
      castleCtx.globalCompositeOperation = "source-over";

      const castleDataUrl = castleCanvas.toDataURL("image/webp", 0.85);

      // 2. wood-bg-tile.webp: 512x512, бесшовный тайлинг
      const woodImg = await loadImage(urls.wood);
      const woodSize = 512;
      const woodBase = makeCanvas(woodSize, woodSize);
      const woodBaseCtx = woodBase.getContext("2d");
      woodBaseCtx.imageSmoothingEnabled = true;
      woodBaseCtx.imageSmoothingQuality = "high";
      woodBaseCtx.drawImage(woodImg, 0, 0, woodSize, woodSize);

      // Создаём сдвинутую на half-tile копию и мягко блендим края шириной 48px
      const woodShifted = makeCanvas(woodSize, woodSize);
      const wsCtx = woodShifted.getContext("2d");
      const half = woodSize / 2;
      wsCtx.drawImage(woodBase, 0, 0, half, half, half, half, half, half);
      wsCtx.drawImage(woodBase, half, 0, half, half, 0, half, half, half);
      wsCtx.drawImage(woodBase, 0, half, half, half, half, 0, half, half);
      wsCtx.drawImage(woodBase, half, half, half, half, 0, 0, half, half);

      const baseData = woodBaseCtx.getImageData(0, 0, woodSize, woodSize);
      const shiftData = wsCtx.getImageData(0, 0, woodSize, woodSize);
      const feather = 48;

      for (let y = 0; y < woodSize; y++) {
        const dy = Math.min(y, woodSize - 1 - y);
        const wy = dy < feather ? 0.5 * (1 + Math.cos((Math.PI * dy) / feather)) : 0;
        for (let x = 0; x < woodSize; x++) {
          const dx = Math.min(x, woodSize - 1 - x);
          const wx = dx < feather ? 0.5 * (1 + Math.cos((Math.PI * dx) / feather)) : 0;
          const t = Math.max(wx, wy);
          if (t > 0) {
            const p = (y * woodSize + x) * 4;
            baseData.data[p] = Math.round(baseData.data[p] * (1 - t) + shiftData.data[p] * t);
            baseData.data[p + 1] = Math.round(baseData.data[p + 1] * (1 - t) + shiftData.data[p + 1] * t);
            baseData.data[p + 2] = Math.round(baseData.data[p + 2] * (1 - t) + shiftData.data[p + 2] * t);
          }
        }
      }
      woodBaseCtx.putImageData(baseData, 0, 0);
      const woodDataUrl = woodBase.toDataURL("image/webp", 0.82);

      // 3. logo-lockup.png: flood-fill чёрного фона + дырки в буквах + дефринжинг + 4px padding + max-width 900px
      const logoImg = await loadImage(urls.logo);
      const logoCanvas = makeCanvas(logoImg.width, logoImg.height);
      const logoCtx = logoCanvas.getContext("2d");
      logoCtx.drawImage(logoImg, 0, 0);
      const logoImgData = logoCtx.getImageData(0, 0, logoCanvas.width, logoCanvas.height);

      floodFillOuter(
        logoImgData.data,
        logoCanvas.width,
        logoCanvas.height,
        (r, g, b) => r < 34 && g < 34 && b < 34,
      );
      removeBlackIslands(logoImgData.data, logoCanvas.width, logoCanvas.height);
      defringeDarkEdge(logoImgData.data, logoCanvas.width, logoCanvas.height, 2);
      logoCtx.putImageData(logoImgData, 0, 0);

      let logoCropped = cropToAlpha(logoCanvas, 4, 10);
      if (logoCropped.width > 900) {
        const targetH = Math.round((logoCropped.height / logoCropped.width) * 900);
        logoCropped = resizeCanvas(logoCropped, 900, targetH);
      }
      const logoDataUrl = logoCropped.toDataURL("image/png");

      // 4. parchment-slice.png: flood-fill чёрного фона + дефринжинг + 0px crop + width 640px
      const parchImg = await loadImage(urls.parchment);
      const parchCanvas = makeCanvas(parchImg.width, parchImg.height);
      const parchCtx = parchCanvas.getContext("2d");
      parchCtx.drawImage(parchImg, 0, 0);
      const parchImgData = parchCtx.getImageData(0, 0, parchCanvas.width, parchCanvas.height);

      floodFillOuter(
        parchImgData.data,
        parchCanvas.width,
        parchCanvas.height,
        (r, g, b) => r < 36 && g < 36 && b < 36,
      );
      defringeDarkEdge(parchImgData.data, parchCanvas.width, parchCanvas.height, 2);
      parchCtx.putImageData(parchImgData, 0, 0);

      let parchCropped = cropToAlpha(parchCanvas, 0, 12);
      const parchTargetW = 640;
      const parchTargetH = Math.round((parchCropped.height / parchCropped.width) * parchTargetW);
      parchCropped = resizeCanvas(parchCropped, parchTargetW, parchTargetH);
      const parchmentDataUrl = parchCropped.toDataURL("image/png");

      // 5. button-burgundy-slice.png: детект белого фона по углам + flood-fill + дефринжинг + 0px crop + width 760px
      const btnImg = await loadImage(urls.button);
      const btnCanvas = makeCanvas(btnImg.width, btnImg.height);
      const btnCtx = btnCanvas.getContext("2d");
      btnCtx.drawImage(btnImg, 0, 0);
      const btnImgData = btnCtx.getImageData(0, 0, btnCanvas.width, btnCanvas.height);

      // Читаем цвет левого верхнего угла (белый фон)
      const cornerR = btnImgData.data[0];
      const cornerG = btnImgData.data[1];
      const cornerB = btnImgData.data[2];

      floodFillOuter(btnImgData.data, btnCanvas.width, btnCanvas.height, (r, g, b) => {
        const dist = Math.hypot(r - cornerR, g - cornerG, b - cornerB);
        return dist < 58 || (r > 215 && g > 215 && b > 215);
      });
      defringeWhiteEdge(btnImgData.data, btnCanvas.width, btnCanvas.height, 3);
      btnCtx.putImageData(btnImgData, 0, 0);

      let btnCropped = cropToAlpha(btnCanvas, 0, 16);
      const btnTargetW = 760;
      const btnTargetH = Math.round((btnCropped.height / btnCropped.width) * btnTargetW);
      btnCropped = resizeCanvas(btnCropped, btnTargetW, btnTargetH);
      const buttonDataUrl = btnCropped.toDataURL("image/png");

      return {
        castle: { dataUrl: castleDataUrl, width: castleW, height: castleH },
        wood: { dataUrl: woodDataUrl, width: woodSize, height: woodSize },
        logo: { dataUrl: logoDataUrl, width: logoCropped.width, height: logoCropped.height },
        parchment: { dataUrl: parchmentDataUrl, width: parchCropped.width, height: parchCropped.height },
        button: { dataUrl: buttonDataUrl, width: btnCropped.width, height: btnCropped.height },
      };
    }, rawUrls);

    saveDataUrl(results.castle.dataUrl, path.join(OUT_DIR, "castle-header.webp"));
    saveDataUrl(results.wood.dataUrl, path.join(OUT_DIR, "wood-bg-tile.webp"));
    saveDataUrl(results.logo.dataUrl, path.join(OUT_DIR, "logo-lockup.png"));
    saveDataUrl(results.parchment.dataUrl, path.join(OUT_DIR, "parchment-slice.png"));
    saveDataUrl(results.button.dataUrl, path.join(OUT_DIR, "button-burgundy-slice.png"));

    // Генерация контрольного листа artifacts/tavern-assets-check.png
    await page.setViewportSize({ width: 440, height: 1200 });
    await page.setContent(`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 440px;
    background-color: #341D19;
    background-image: url("${results.wood.dataUrl}");
    background-repeat: repeat;
    background-size: 256px 256px;
    color: #E5CCAA;
    font-family: Georgia, "Times New Roman", serif;
    padding-bottom: 32px;
  }
  .hero {
    position: relative;
    width: 100%;
    height: 300px;
  }
  .castle {
    width: 100%;
    height: 260px;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
  .logo-wrap {
    position: relative;
    margin: -72px auto 0;
    width: 358px;
    text-align: center;
  }
  .logo {
    width: 100%;
    height: auto;
    display: block;
  }
  .stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 20px 16px 0;
  }
  .label {
    font-size: 12px;
    color: #DEAD6E;
    font-family: system-ui, sans-serif;
    align-self: flex-start;
    margin-left: 25px;
    margin-bottom: -10px;
  }
  .btn-burgundy {
    display: flex;
    align-items: center;
    justify-content: center;
    border-style: solid;
    border-width: 18px 26px;
    border-image-source: url("${results.button.dataUrl}");
    border-image-slice: 46 64 46 64 fill;
    border-image-repeat: stretch;
    color: #E5CCAA;
    font-size: 20px;
    font-weight: 700;
    text-shadow: 0 1px 2px rgba(0,0,0,0.6);
  }
  .parch-box {
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    border-style: solid;
    border-width: 20px;
    border-image-source: url("${results.parchment.dataUrl}");
    border-image-slice: 52 fill;
    border-image-repeat: stretch;
    color: #341D19;
    font-size: 18px;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="hero">
    <img class="castle" src="${results.castle.dataUrl}" alt="castle" />
    <div class="logo-wrap">
      <img class="logo" src="${results.logo.dataUrl}" alt="logo" />
    </div>
  </div>
  <div class="stack">
    <div class="label">button-burgundy-slice 358x60</div>
    <div class="btn-burgundy" style="width: 358px; height: 60px;">Создать партию</div>

    <div class="label">button-burgundy-slice 288x60</div>
    <div class="btn-burgundy" style="width: 288px; height: 60px;">Создать партию</div>

    <div class="label">parchment-slice 358x60</div>
    <div class="parch-box" style="width: 358px; height: 60px;">Подключиться</div>

    <div class="label">parchment-slice 358x180</div>
    <div class="parch-box" style="width: 358px; height: 180px;">Средняя карточка 358×180<br/>Параметры партии</div>

    <div class="label">parchment-slice 288x140</div>
    <div class="parch-box" style="width: 288px; height: 140px;">Узкая карточка 288×140<br/>Экран 320px</div>
  </div>
</body>
</html>`, { waitUntil: "load" });
    await page.screenshot({
      path: path.join(ROOT, "artifacts", "tavern-assets-check.png"),
      fullPage: true,
    });

    const summary = {
      castle: { width: results.castle.width, height: results.castle.height },
      wood: { width: results.wood.width, height: results.wood.height },
      logo: { width: results.logo.width, height: results.logo.height },
      parchment: { width: results.parchment.width, height: results.parchment.height },
      button: { width: results.button.width, height: results.button.height },
    };
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
