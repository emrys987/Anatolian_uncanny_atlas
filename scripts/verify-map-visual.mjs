import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { measureCanvasTerrainDetail, measureFocusReliefReadability, measureMapTone } from './measure-map-tone.mjs';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const requestedPort = Number(process.env.VERIFY_MAP_PORT ?? 5199);
if (!Number.isInteger(requestedPort) || requestedPort < 1024 || requestedPort > 65535) throw new Error('VERIFY_MAP_PORT must be an available TCP port between 1024 and 65535.');
const port = requestedPort;
const url = `http://127.0.0.1:${port}/?debug=terrain`;
const screenshotPath = resolve(projectRoot, 'docs/3d-relief/sonra-01-overview.png');
const southFocusScreenshotPath = resolve(projectRoot, 'docs/3d-relief/sonra-02-south-focus.png');
// Rendered RGB of the unlit skirt shader color in the verification browser; four levels allow edge coverage.
const renderedSkirtColor = [5, 13, 12];
const failures = [];
const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];
const shaderOrR3fErrors = [];
const serverOutput = [];
let server;
let browser;

function recordCheck(label, passed, detail = '') {
  const line = `[${passed ? 'PASS' : 'FAIL'}] ${label}${detail ? ` — ${detail}` : ''}`;
  console.log(line);
  if (!passed) failures.push(line);
}

function pixelAt(png, x, y) {
  const pixelX = Math.max(0, Math.min(png.width - 1, Math.round(x)));
  const pixelY = Math.max(0, Math.min(png.height - 1, Math.round(y)));
  const offset = (pixelY * png.width + pixelX) * 4;
  return [png.data[offset] ?? 0, png.data[offset + 1] ?? 0, png.data[offset + 2] ?? 0];
}

function countRenderedSkirtSamples(probe, screenshot) {
  let samples = 0;
  let skirtMatches = 0;
  for (const point of probe?.points ?? []) {
    const wallSpan = point.wallSpanPixels;
    if (!point.visible || Math.abs(wallSpan) < 14 || point.x < 0 || point.x >= screenshot.width) continue;
    samples += 1;
    let matched = false;
    for (const progress of [0.35, 0.45, 0.55, 0.65]) {
      const x = point.x + (point.wallEndX - point.x) * progress;
      const y = point.y + (point.wallEndY - point.y) * progress;
      for (let offsetY = -1; offsetY <= 1 && !matched; offsetY += 1) {
        for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
          const sampleX = x + offsetX;
          const sampleY = y + offsetY;
          if (sampleX < 0 || sampleX >= screenshot.width || sampleY < 0 || sampleY >= screenshot.height) continue;
          const color = pixelAt(screenshot, sampleX, sampleY);
          const maxChannelDifference = Math.max(...color.map((channel, index) => Math.abs(channel - (renderedSkirtColor[index] ?? 0))));
          if (maxChannelDifference <= 4) {
            matched = true;
            break;
          }
        }
      }
    }
    if (matched) skirtMatches += 1;
  }
  return { samples, skirtMatches };
}

async function waitForServer(child) {
  const deadline = Date.now() + 45_000;
  let lastError = 'Vite sunucusu yanıt vermedi.';
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Vite sunucusu erken kapandı (çıkış ${child.exitCode}).`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_500) });
      if (response.ok) return;
      lastError = `Vite HTTP ${response.status} döndürdü.`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await delay(250);
  }
  throw new Error(`Vite hazır olmadı: ${lastError}`);
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  server.kill('SIGTERM');
  const exited = await new Promise((resolveExit) => {
    const timeout = setTimeout(() => resolveExit(false), 3_000);
    server.once('exit', () => {
      clearTimeout(timeout);
      resolveExit(true);
    });
  });
  if (exited === false && server.exitCode === null) server.kill('SIGKILL');
}

async function main() {
  await mkdir(resolve(projectRoot, 'docs/3d-relief'), { recursive: true });
  server = spawn(process.execPath, [resolve(projectRoot, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: projectRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (chunk) => serverOutput.push(String(chunk)));
  server.stderr.on('data', (chunk) => serverOutput.push(String(chunk)));
  await waitForServer(server);
  console.log(`[INFO] Vite hazır: ${url}`);

  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const sourceUrl = message.location().url;
      consoleErrors.push(sourceUrl ? `${message.text()} [${sourceUrl}]` : message.text());
    }
    if (/R3F:|Shader Error/iu.test(message.text())) shaderOrR3fErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) httpErrors.push(`${response.status()} ${response.url()}`);
  });

  let buttonReady = false;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.addStyleTag({ content: '.terrain-debug{display:none!important}' });
    const startButton = page.getByRole('button', { name: 'Keşfe Başla' });
    await startButton.waitFor({ state: 'visible', timeout: 60_000 });
    buttonReady = await startButton.isEnabled();
    recordCheck('“Keşfe Başla” hazır', buttonReady);
    if (buttonReady) {
      await startButton.click();
      await page.waitForTimeout(8_000);
      await page.mouse.move(10, 10);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await page.waitForTimeout(250);
    }
  } catch (error) {
    recordCheck('“Keşfe Başla” düğmesine ulaşma ve haritayı açma', false, error instanceof Error ? error.message : String(error));
  }

  const fallbackVisible = await page.locator('.map-fallback').evaluateAll((nodes) => nodes.some((node) => {
    const style = getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden' && node.getBoundingClientRect().width > 0;
  })).catch(() => true);
  recordCheck('Yedek görünüm gizli', !fallbackVisible);

  const screenshotBuffer = await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log(`[INFO] Ekran görüntüsü: ${screenshotPath}`);
  const screenshot = PNG.sync.read(screenshotBuffer);
  const canvasLocator = page.locator('canvas').first();
  let overviewCanvasRelief = null;
  let southFocusReliefReadability = null;
  let overviewMeasurementBuffer = screenshotBuffer;
  try {
    const measurementStyle = await page.addStyleTag({ content: '.map-crest,.record-pin-wrap,.pin-rollover{visibility:hidden!important;opacity:0!important}' });
    overviewMeasurementBuffer = await page.screenshot({ fullPage: false });
    const measurementScreenshot = PNG.sync.read(overviewMeasurementBuffer);
    overviewCanvasRelief = measureCanvasTerrainDetail(measurementScreenshot.data, measurementScreenshot.width, measurementScreenshot.height);
    await measurementStyle.evaluate((element) => element.remove());
  } catch (error) {
    recordCheck('Genel görünüm rölyef ölçümü', false, error instanceof Error ? error.message : String(error));
  }
  const overviewProbe = await page.evaluate(() => window.__terrainCoastProbe ?? null);
  recordCheck('64 güney kıyısı ölçüm noktası hazır', overviewProbe?.points.length === 64,
    `${overviewProbe?.points.length ?? 0} nokta`);
  const toneResult = await measureMapTone({ root: projectRoot, screenshotPath, screenshotBuffer: overviewMeasurementBuffer });
  recordCheck('İlk boyamaya göre ekran tonu', toneResult.passed,
    `ortalama ${toneResult.rendered.mean.toFixed(1)} / kaynak ${toneResult.reference.mean.toFixed(1)}; sapma ${toneResult.rendered.standardDeviation.toFixed(1)}; detay ${toneResult.rendered.detailEnergy.toFixed(2)} / kaynak ${toneResult.reference.detailEnergy.toFixed(2)}; turkuaz ${(toneResult.turquoiseArtifactRatio * 100).toFixed(3)}%`);
  recordCheck('Genel görünümde rölyef ayrıntısı korunuyor', toneResult.rendered.detailEnergy >= 14,
    `yüksek geçiren ayrıntı ${toneResult.rendered.detailEnergy.toFixed(2)} (hedef ≥ 14)`);
  recordCheck('Render rengi kaynak boyamaya sadık', toneResult.color.passed,
    `CIEDE2000 ${toneResult.renderedColor.meanDeltaE.toFixed(2)} / p90 ${toneResult.renderedColor.p90DeltaE.toFixed(2)}; hue farkı ${toneResult.renderedColor.meanHueDifference.toFixed(2)}°`);
  recordCheck('Genel görünüm kara kararması sınır içinde', toneResult.renderedColor.darkPixelRatio < 0.03,
    `${(toneResult.renderedColor.darkPixelRatio * 100).toFixed(2)}% kara pikseli luma 22 altında`);
  console.log(`[INFO] Genel görünüm dağ pencereleri: ${toneResult.mountainWindows.map((window) => `${window.name} ${window.detailEnergy.toFixed(2)} / kaynak ${window.referenceDetailEnergy.toFixed(2)}`).join(' · ')}`);

  let southCoastSamples = 0;
  let southCoastMatches = 0;
  for (const region of ['Ege', 'Akdeniz']) {
    const regionButton = page.getByRole('button', { name: `Bölgeye odaklan: ${region}` });
    try {
      await regionButton.waitFor({ state: 'visible', timeout: 10_000 });
      await regionButton.click();
      await page.waitForTimeout(1_450);
      await page.mouse.move(10, 10);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await page.waitForTimeout(200);
      const terrainDebug = await page.locator('.terrain-debug').innerText();
      const tilt = Number(/Eğim ([0-9.]+)°/u.exec(terrainDebug)?.[1] ?? Number.NaN);
      const distance = Number(/mesafe ([0-9.]+)/u.exec(terrainDebug)?.[1] ?? Number.NaN);
      const regionPinCount = await page.locator('.record-pin').count();
      recordCheck(`${region} odağı 42° eğimde`, Number.isFinite(tilt) && Math.abs(tilt - 42) < 0.2, `eğim ${Number.isFinite(tilt) ? `${tilt.toFixed(1)}°` : 'okunamadı'}`);
      recordCheck(`${region} pinleri bölge görünümünde etkileşimli`, regionPinCount > 0, `${regionPinCount} pin`);
      recordCheck(`${region} yakın kadraj mesafesi geçerli`, Number.isFinite(distance) && distance >= 4.25 && distance < 6, `kamera mesafesi ${Number.isFinite(distance) ? distance.toFixed(2) : 'okunamadı'}`);
      const focusBuffer = await page.screenshot(region === 'Akdeniz' ? { path: southFocusScreenshotPath, fullPage: false } : { fullPage: false });
      const focusPng = PNG.sync.read(focusBuffer);
      if (region === 'Akdeniz') {
        const measurementStyle = await page.addStyleTag({ content: '.map-crest,.record-pin-wrap,.pin-rollover{visibility:hidden!important;opacity:0!important}' });
        const measurementScreenshot = PNG.sync.read(await page.screenshot({ fullPage: false }));
        southFocusReliefReadability = measureFocusReliefReadability(measurementScreenshot.data, measurementScreenshot.width, measurementScreenshot.height);
        await measurementStyle.evaluate((element) => element.remove());
      }
      const focusProbe = await page.evaluate(() => window.__terrainCoastProbe ?? null);
      if (focusProbe?.points.length !== 64) {
        recordCheck(`${region} yakınlaştırmasında kıyı probu`, false, `${focusProbe?.points.length ?? 0} nokta`);
      } else {
        const result = countRenderedSkirtSamples(focusProbe, focusPng);
        southCoastSamples += result.samples;
        southCoastMatches += result.skirtMatches;
        recordCheck(`${region} kıyı eteği ekran örneklemesi`, result.skirtMatches >= 4,
          `${result.skirtMatches}/${result.samples} kıyı probunda shader etek rengi bulundu`);
      }
      await page.locator('.overview-button').click();
      await page.waitForTimeout(1_250);
    } catch (error) {
      recordCheck(`${region} güney kıyısı yakınlaştırması`, false, error instanceof Error ? error.message : String(error));
    }
  }
  recordCheck('Güney kıyısı probunda en az 8 sabit etek yüzeyi görünür', southCoastMatches >= 8,
    `${southCoastMatches}/${southCoastSamples} kıyı probunda sabit etek rengi bulundu`);
  if (overviewCanvasRelief && southFocusReliefReadability) {
    recordCheck('Bölge odağında dağ rölyefi okunuyor', southFocusReliefReadability.passed,
      `merkez 520×260 pencere p95−p5 ${southFocusReliefReadability.percentileRange.toFixed(1)}/255; yatay kesitte ${southFocusReliefReadability.horizontalPeakCount} tepe`);
  } else {
    recordCheck('Bölge odağında rölyef ayrıntısı ölçüldü', false, 'Genel veya yakın görünüm rölyef ölçümü alınamadı.');
  }
  console.log(`[INFO] Akdeniz yakınlaştırma görüntüsü: ${southFocusScreenshotPath}`);
  const canvasState = await canvasLocator.count().then(async (count) => {
    if (count === 0) return { error: 'Canvas bulunamadı.', width: 0, height: 0, ratio: 0 };
    const box = await canvasLocator.boundingBox();
    const size = await canvasLocator.evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));
    if (!box || box.width <= 0 || box.height <= 0 || size.width <= 0 || size.height <= 0) {
      return { error: 'Canvas görünür boyutta değil.', width: size.width, height: size.height, ratio: 0 };
    }
    // WebGL may clear its drawing buffer after compositing; sample the captured canvas area as displayed.
    const scaleX = screenshot.width / 1440;
    const scaleY = screenshot.height / 900;
    let visiblePixels = 0;
    for (let row = 0; row < 64; row += 1) {
      for (let column = 0; column < 64; column += 1) {
        const x = Math.max(0, Math.min(screenshot.width - 1, Math.floor((box.x + ((column + 0.5) / 64) * box.width) * scaleX)));
        const y = Math.max(0, Math.min(screenshot.height - 1, Math.floor((box.y + ((row + 0.5) / 64) * box.height) * scaleY)));
        const offset = (y * screenshot.width + x) * 4;
        if (Math.max(screenshot.data[offset] ?? 0, screenshot.data[offset + 1] ?? 0, screenshot.data[offset + 2] ?? 0) > 32) visiblePixels += 1;
      }
    }
    return { width: size.width, height: size.height, ratio: visiblePixels / (64 * 64) };
  });

  const canvasWidth = 'width' in canvasState ? canvasState.width : 0;
  recordCheck('Canvas mevcut ve genişliği sıfırdan büyük', canvasWidth > 0, `width=${canvasWidth}`);
  const nonBlackRatio = 'ratio' in canvasState ? canvasState.ratio : 0;
  recordCheck('Canvas örneklemesinde siyah olmayan piksel oranı > %15', nonBlackRatio > 0.15,
    `${(nonBlackRatio * 100).toFixed(1)}%${'error' in canvasState ? `; ${canvasState.error}` : ''}`);

  recordCheck('R3F/Shader derleyici hatası yok', shaderOrR3fErrors.length === 0,
    shaderOrR3fErrors.length ? `${shaderOrR3fErrors.length} hata kaydı` : 'R3F ve Shader Error kaydı bulunmadı');
  console.log(`[INFO] Tarayıcı console.error: ${consoleErrors.length}`);
  for (const message of consoleErrors) console.log(`[CONSOLE ERROR] ${message}`);
  console.log(`[INFO] pageerror: ${pageErrors.length}`);
  for (const message of pageErrors) console.log(`[PAGE ERROR] ${message}`);
  for (const message of httpErrors) console.log(`[HTTP ERROR] ${message}`);
  for (const message of shaderOrR3fErrors) console.log(`[R3F/SHADER] ${message}`);

  await context.close();

  if (failures.length > 0) {
    console.error(`\n${failures.length} doğrulama başarısız.`);
    process.exitCode = 1;
  } else {
    console.log('\nTüm görsel harita doğrulamaları geçti.');
  }
}

try {
  await main();
} catch (error) {
  console.error(`[FAIL] verify:map çalıştırılamadı: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  if (serverOutput.length) console.error(`[VITE OUTPUT]\n${serverOutput.join('')}`);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => undefined);
  await stopServer();
}
