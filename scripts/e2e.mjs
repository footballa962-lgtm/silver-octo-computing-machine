import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preview = 'http://127.0.0.1:4173/?fast=1';
const runner = 'http://127.0.0.1:3921';

function waitFor(url, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const response = await fetch(url);
        if (response.ok) {
          resolve();
          return;
        }
      } catch {
        /* retry */
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(tick, 150);
    };
    void tick();
  });
}

function start(command, args, cwd = root) {
  const child = spawn(command, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  child.stdout.on('data', (chunk) => process.stdout.write(chunk));
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  return child;
}

async function main() {
  if (!fs.existsSync(path.join(root, 'web', 'dist', 'index.html'))) {
    throw new Error('Run npm run build before npm run e2e');
  }

  const runnerProc = start(process.execPath, ['agent-runner/src/server.mjs']);
  const viteBin = fs.existsSync(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'))
    ? path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
    : path.join(root, 'web', 'node_modules', 'vite', 'bin', 'vite.js');
  const previewProc = start(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'],
    path.join(root, 'web'),
  );
  const failures = [];
  const consoleErrors = [];

  try {
    await waitFor(`${runner}/api/health`);
    await waitFor('http://127.0.0.1:4173/');

    const browser = await chromium.launch({
      headless: true,
      channel: 'chrome',
      args: ['--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
    page.on('pageerror', (error) => consoleErrors.push(String(error)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(preview, { waitUntil: 'networkidle' });
    await page.getByTestId('floating-call').waitFor();
    await page.getByRole('heading', { name: 'Lightning' }).waitFor();

    await page.getByTestId('example-chip').filter({ hasText: 'Open Notes and type hello world' }).click();
    await page.getByTestId('notes-text').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-testid="notes-text"]')?.textContent === 'hello world');
    const noteSteps = page.locator('[data-testid="step"]');
    await noteSteps.first().waitFor();
    const noteStatuses = await noteSteps.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-status')));
    if (!noteStatuses.length || noteStatuses.some((status) => status !== 'done')) {
      failures.push(`Notes plan statuses: ${noteStatuses.join(', ')}`);
    }
    const traceText = await page.getByTestId('trace').innerText();
    if (!/hello world/i.test(traceText) || !/done/i.test(traceText)) {
      failures.push('Action trace did not record the Notes plan');
    }

    await page.getByTestId('command-input').fill('Open Calculator and click 7');
    await page.getByTestId('send-button').click();
    await page.getByTestId('calc-display').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-testid="calc-display"]')?.textContent === '7');

    await page.getByTestId('example-chip').filter({ hasText: 'Open Browser and go to https://example.com' }).click();
    await page.getByTestId('browser-title').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-testid="browser-title"]')?.textContent === 'Example Domain');

    await page.getByTestId('example-chip').filter({ hasText: 'Open Terminal, type date, and press enter' }).click();
    await page.getByTestId('terminal-lines').waitFor();
    await page.waitForFunction(() => /\d{4}-\d{2}-\d{2}T/.test(document.querySelector('[data-testid="terminal-lines"]')?.textContent || ''));

    await page.getByTestId('confirm-toggle').click();
    await page.getByTestId('command-input').fill('Open Notes');
    await page.getByTestId('send-button').click();
    await page.getByTestId('run-plan').waitFor();
    const pending = await page.locator('[data-testid="step"][data-status="pending"]').count();
    if (pending < 1) failures.push('Confirm mode did not leave the plan pending');
    await page.getByTestId('run-plan').click();
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="step"]')].at(-1)?.getAttribute('data-status') === 'done');
    await page.getByTestId('confirm-toggle').click();

    await page.getByTestId('command-input').fill('wait 4 seconds');
    await page.getByTestId('send-button').click();
    await page.locator('[data-testid="step"][data-status="running"]').waitFor();
    await page.getByTestId('kill-switch').click();
    await page.locator('[data-testid="step"][data-status="blocked"]').waitFor();

    await page.getByTestId('command-input').fill('wait 4 seconds');
    await page.getByTestId('send-button').click();
    await page.locator('[data-testid="step"][data-status="running"]').waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const steps = [...document.querySelectorAll('[data-testid="step"]')];
      return steps.at(-1)?.getAttribute('data-status') === 'blocked';
    });

    const orb = page.getByTestId('floating-call');
    const before = await orb.boundingBox();
    if (!before) failures.push('Floating call button has no box');
    else {
      await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
      await page.mouse.down();
      await page.mouse.move(before.x - 120, before.y - 80, { steps: 8 });
      await page.mouse.up();
      const after = await orb.boundingBox();
      if (!after || Math.hypot(after.x - before.x, after.y - before.y) < 40) {
        failures.push('Floating call button did not move when dragged');
      }
    }

    await page.getByTestId('orb-menu').click();
    await page.getByTestId('menu-call').click();
    await page.waitForFunction(() => {
      const status = document.querySelector('[data-testid="voice-status"]')?.textContent || '';
      return status !== 'Tell Lightning what to do…';
    });
    await page.getByTestId('send-button').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="voice-status"]')?.textContent === 'Tell Lightning what to do…');

    await page.keyboard.press('F11');
    await page.waitForTimeout(400);
    const afterF11 = await page.getByTestId('voice-status').innerText();
    const f11Started = afterF11 !== 'Tell Lightning what to do…';
    if (f11Started) {
      await page.getByTestId('send-button').click();
    }

    await page.getByTestId('settings-button').click();
    await page.getByTestId('settings-drawer').waitFor();
    const note = await page.getByTestId('hotkey-note').innerText();
    if (!/F11/.test(note) || !/fullscreen/i.test(note)) failures.push('Settings is missing the F11 fallback note');
    await page.getByLabel('F10').check();
    await page.getByLabel('Close settings').click();
    await page.keyboard.press('F10');
    await page.waitForFunction(() => {
      const status = document.querySelector('[data-testid="voice-status"]')?.textContent || '';
      return status !== 'Tell Lightning what to do…';
    });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('[data-testid="voice-status"]')?.textContent === 'Tell Lightning what to do…');

    await page.getByTestId('roadmap-button').click();
    await page.getByTestId('roadmap-drawer').waitFor();
    const roadmap = await page.getByTestId('roadmap-drawer').innerText();
    for (const phrase of ['screen-vision', 'Accessibility-tree', 'Self-correcting', 'Native packaging']) {
      if (!roadmap.toLowerCase().includes(phrase.toLowerCase()) && !roadmap.includes(phrase)) {
        failures.push(`Roadmap missing ${phrase}`);
      }
    }
    await page.getByLabel('Close roadmap').click();

    await page.getByTestId('connect-button').click();
    await page.getByTestId('connect-modal').waitFor();
    await page.getByTestId('connect-test').click();
    await page.waitForFunction(() => (document.querySelector('[data-testid="link-status"]')?.textContent || '').includes('Connected'));
    await page.getByTestId('close-connect').click();
    await page.getByTestId('mode-local').click();
    await page.getByTestId('dry-run-banner').waitFor();
    await page.getByTestId('command-input').fill('Open Notes');
    await page.getByTestId('send-button').click();
    await page.getByTestId('run-plan').click();
    await page.waitForFunction(() => (document.querySelector('[data-testid="trace"]')?.textContent || '').includes('Dry run'));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('heading', { name: 'Lightning' }).waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 24) failures.push(`Mobile layout overflows by ${overflow}px`);

    const shotDir = process.env.DECKHAND_SHOTS;
    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      await page.setViewportSize({ width: 1440, height: 920 });
      await page.screenshot({ path: path.join(shotDir, 'deckhand_desktop.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(shotDir, 'deckhand_mobile.png'), fullPage: true });
    }

    if (consoleErrors.length) failures.push(`Console errors: ${consoleErrors.join(' | ')}`);
    await browser.close();

    console.log(f11Started ? 'F11 started a call in this browser.' : 'F11 was not delivered to the page; F10 fallback started the call.');
    if (failures.length) {
      for (const failure of failures) console.error(failure);
      process.exitCode = 1;
    } else {
      console.log('e2e passed');
    }
  } finally {
    runnerProc.kill('SIGTERM');
    previewProc.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
