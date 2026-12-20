#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${CAPTURE_URL:-}" ]]; then
  echo "CAPTURE_URL is required" >&2
  exit 1
fi
if [[ -z "${CAPTURE_DIR:-}" ]]; then
  echo "CAPTURE_DIR is required" >&2
  exit 1
fi

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

export CAPTURE_URL CAPTURE_DIR
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"

/usr/bin/time -p node <<'NODE'
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const url = process.env.CAPTURE_URL;
const out = process.env.CAPTURE_DIR;
const runtime = path.join(process.env.HOME, '.local/share/omgithub-playwright');
let config = { browser: { launchOptions: { headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] } } };

try {
  const linuxConfig = path.join(runtime, 'linux.json');
  if (process.platform === 'linux' && fs.existsSync(linuxConfig)) {
    config = JSON.parse(fs.readFileSync(linuxConfig, 'utf8'));
  }
} catch (error) {
  console.error('Capture config defect:', error.message);
  process.exit(1);
}

const transient = (error) => {
  console.error('Temporary navigation/browser infrastructure failure:', error.message);
  process.exitCode = 75;
};

let browser;
(async () => {
  try {
    try {
      browser = await chromium.launch({
        ...config.browser.launchOptions,
        headless: true,
        timeout: 30000,
      });
    } catch (error) {
      transient(error);
      return;
    }

    const views = [
      ['desktop', 1440, 900],
      ['mobile', 390, 844],
    ];

    for (const [name, width, height] of views) {
      let page;
      try {
        page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        page.setDefaultTimeout(30000);

        const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
        if (!response || !response.ok()) {
          const status = response ? response.status() : 0;
          if ([408, 429, 500, 502, 503, 504].includes(status) || status === 0) {
            transient(new Error(`HTTP ${status} loading ${url}`));
            return;
          }
          throw new Error(`HTTP ${status} loading ${url}`);
        }

        await page.locator('#game').waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(2500);

        const canvasCount = await page.locator('canvas').count();
        const gameVisible = await page.locator('#game').isVisible();
        if (!gameVisible || canvasCount < 1) {
          throw new Error(`Rendered app defect: game visible=${gameVisible}, canvas count=${canvasCount}`);
        }

        const desktopShot = path.join(out, `final-${name}.png`);
        await page.screenshot({ path: desktopShot, fullPage: true, timeout: 30000 });
        const stats = fs.statSync(desktopShot);
        if (stats.size < 10000) {
          throw new Error(`Screenshot render defect: ${desktopShot} is only ${stats.size} bytes`);
        }
      } catch (error) {
        const transientSignals = /net::|ERR_|Navigation timeout|Timeout|Target closed|Browser/i.test(error.message);
        if (transientSignals) transient(error);
        else {
          console.error('Script or rendering defect:', error.message);
          process.exitCode = 1;
        }
        return;
      } finally {
        await page?.close().catch(() => {});
      }
    }
  } finally {
    await browser?.close().catch((error) => {
      console.error('Browser close failure:', error.message);
      process.exitCode ||= 75;
    });
  }
})().catch((error) => {
  console.error('Capture script defect:', error.message);
  process.exitCode = 1;
});
NODE

status=$?
exit "$status"
