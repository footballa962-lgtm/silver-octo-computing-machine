import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { executePlan } from '../src/execute.mjs';
import { decodePowerShell, osPlan } from '../src/os-plan.mjs';
import { startServer } from '../src/server.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('plans real OS commands without running them', () => {
  const mac = osPlan({ type: 'open_app', app: 'notes' }, 'darwin');
  assert.equal(mac.steps[0].file, 'open');
  assert.deepEqual(mac.steps[0].args, ['-a', 'Notes']);

  const win = osPlan({ type: 'open_app', app: 'safari' }, 'win32');
  assert.match(win.summary, /Edge|msedge/i);
  assert.equal(win.steps[0].file, 'cmd.exe');

  const linux = osPlan({ type: 'open_app', app: 'notes' }, 'linux');
  assert.equal(linux.steps[0].file, 'gedit');

  const typed = osPlan({ type: 'type_text', text: 'say "hi"' }, 'darwin');
  assert.match(typed.steps[0].args[1], /keystroke "say \\"hi\\""/);

  const click = osPlan({ type: 'click', x: 10, y: 20 }, 'win32');
  assert.match(decodePowerShell(click.steps[0].args), /SetCursorPos\(10, 20\)/);

  const keys = osPlan({ type: 'hotkey', keys: ['ctrl', 's'] }, 'linux');
  assert.deepEqual(keys.steps[0].args, ['key', 'ctrl+s']);

  const url = osPlan({ type: 'navigate', url: 'example.com' }, 'linux');
  assert.deepEqual(url.steps[0].args, ['https://example.com/']);
});

test('dry-run never calls the OS, and destructive text is blocked even with execute', async () => {
  let calls = 0;
  const spy = async () => {
    calls += 1;
    throw new Error('should not run');
  };
  const dry = await executePlan(
    [{ type: 'open_app', app: 'notes', label: 'Open Notes' }, { type: 'wait', ms: 5000, label: 'Wait' }],
    { dryRun: true, platform: 'linux', run: spy },
  );
  assert.equal(calls, 0);
  assert.equal(dry[0].status, 'dry-run');
  assert.match(dry[0].plan.summary, /gedit/);
  assert.equal(dry[1].status, 'dry-run');

  const blocked = await executePlan(
    [{ type: 'type_text', text: 'rm -rf /', label: 'Type' }],
    { dryRun: false, platform: 'linux', run: spy },
  );
  assert.equal(calls, 0);
  assert.equal(blocked[0].status, 'blocked');

  const named = await executePlan(
    [{ type: 'click', target: 'notes-icon', x: null, y: null, label: 'Click Notes icon' }],
    { dryRun: false, platform: 'linux', run: spy },
  );
  assert.equal(named[0].status, 'blocked');
  assert.match(named[0].reason, /accessibility/);

  const live = [];
  const started = Date.now();
  const done = await executePlan(
    [{ type: 'open_app', app: 'calculator', label: 'Open Calculator' }, { type: 'wait', ms: 20, label: 'Wait' }],
    {
      dryRun: false,
      platform: 'linux',
      run: async (step) => {
        live.push(step);
        return { code: 0, stdout: '', stderr: '' };
      },
    },
  );
  assert.equal(live[0].file, 'gnome-calculator');
  assert.equal(done[0].status, 'done');
  assert.ok(Date.now() - started >= 15);
});

test('HTTP runner stays in dry-run unless started with --execute', async () => {
  const started = await startServer({ port: 0, execute: false, env: {} });
  try {
    const health = await fetch(`${started.url}/api/health`);
    const body = await health.json();
    assert.equal(body.ok, true);
    assert.equal(body.execute, false);
    assert.equal(body.voice, false);

    const parsed = await fetch(`${started.url}/api/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:4173' },
      body: JSON.stringify({ command: 'open Notes and type hello world' }),
    });
    assert.equal(parsed.headers.get('access-control-allow-origin'), 'http://127.0.0.1:4173');
    const plan = await parsed.json();
    assert.equal(plan.actions.length, 2);

    const executed = await fetch(`${started.url}/api/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actions: plan.actions, dryRun: false }),
    });
    const result = await executed.json();
    assert.equal(result.dryRun, true);
    assert.equal(result.forcedDryRun, true);
    assert.equal(result.results[0].status, 'dry-run');

    const voice = await fetch(`${started.url}/api/voice/session`, { method: 'POST' });
    const voiceBody = await voice.json();
    assert.equal(voice.status, 503);
    assert.equal(voiceBody.token, undefined);
  } finally {
    await close(started.server);
  }
});

test('voice token route returns the ephemeral token and hides failures', async () => {
  let auth = '';
  const started = await startServer({
    port: 0,
    execute: false,
    env: { XAI_API_KEY: 'unit-test-key' },
    fetchImpl: async (url, init) => {
      auth = init.headers.Authorization;
      assert.equal(url, 'https://api.grok.com/v1/realtime/client_secrets');
      assert.match(init.body, /"seconds":300/);
      return {
        ok: true,
        status: 200,
        json: async () => ({ value: 'ephemeral-test-token', expires_at: 123 }),
      };
    },
  });
  try {
    const response = await fetch(`${started.url}/api/voice/session`, { method: 'POST' });
    const body = await response.json();
    assert.equal(auth, 'Bearer unit-test-key');
    assert.equal(body.token, 'ephemeral-test-token');
  } finally {
    await close(started.server);
  }

  const broken = await startServer({
    port: 0,
    env: { XAI_API_KEY: 'unit-test-key' },
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
  });
  try {
    const response = await fetch(`${broken.url}/api/voice/session`, { method: 'POST' });
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.equal(body.token, undefined);
  } finally {
    await close(broken.server);
  }
});

test('CLI dry-run prints the plan and blocks destructive text', () => {
  const ok = spawnSync(process.execPath, ['agent-runner/src/cli.mjs', '--dry-run', 'open Notes and type hello world'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(ok.status, 0, ok.stderr);
  const payload = JSON.parse(ok.stdout);
  assert.equal(payload.dryRun, true);
  assert.equal(payload.actions[0].type, 'open_app');
  assert.equal(payload.actions[1].text, 'hello world');
  assert.match(ok.stderr, /Dry run only/);

  const bad = spawnSync(process.execPath, ['agent-runner/src/cli.mjs', '--dry-run', 'type rm -rf /'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(bad.status, 2);
  assert.match(bad.stdout, /blocked/i);
});

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
