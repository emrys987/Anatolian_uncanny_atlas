import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = 5199;
const url = `http://127.0.0.1:${port}/`;
const screenshotPath = resolve(projectRoot, 'docs/3d-relief/sonra-01-overview.png');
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
    const startButton = page.getByRole('button', { name: 'Keşfe Başla' });
    await startButton.waitFor({ state: 'visible', timeout: 60_000 });
    buttonReady = await startButton.isEnabled();
    recordCheck('“Keşfe Başla” hazır', buttonReady);
    if (buttonReady) {
      await startButton.click();
      await page.waitForTimeout(8_000);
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
