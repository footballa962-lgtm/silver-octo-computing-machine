import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { parseCommand } from '../../shared/parser.mjs';
import { RUNNER_HOST, RUNNER_PORT } from '../../shared/ports.mjs';
import { CLIENT_SECRETS_URL, readEphemeralToken } from '../../shared/voice-protocol.mjs';
import { executePlan } from './execute.mjs';

const VERSION = '0.1.0';

/**
 * @param {{ port?: number, host?: string, execute?: boolean, env?: NodeJS.ProcessEnv, fetchImpl?: typeof fetch, platform?: string }} [options]
 */
export function startServer(options = {}) {
  const executeEnabled = options.execute ?? false;
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const platform = options.platform ?? process.platform;
  const host = options.host ?? RUNNER_HOST;
  const port = options.port ?? RUNNER_PORT;

  const server = http.createServer(async (req, res) => {
    try {
      await route(req, res, { executeEnabled, env, fetchImpl, platform });
    } catch (error) {
      const status = /** @type {any} */ (error).status || 500;
      send(res, status, { ok: false, error: status === 500 ? 'Runner error' : error.message });
    }
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const address = /** @type {any} */ (server.address());
      resolve({
        server,
        url: `http://${host}:${address.port}`,
        executeEnabled,
      });
    });
  });
}

async function route(req, res, ctx) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  setCors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/health') {
    send(res, 200, {
      ok: true,
      name: 'deckhand-runner',
      version: VERSION,
      platform: ctx.platform,
      execute: ctx.executeEnabled,
      voice: Boolean(ctx.env.XAI_API_KEY),
      dryRunDefault: !ctx.executeEnabled,
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/parse') {
    const body = await readBody(req);
    const parsed = parseCommand(body.command || '');
    send(res, 200, parsed);
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/execute') {
    const body = await readBody(req);
    const actions = body.actions;
    const allowed = ctx.executeEnabled && body.dryRun === false;
    const results = await executePlan(actions, { dryRun: !allowed, platform: ctx.platform });
    send(res, 200, {
      ok: results.every((item) => item.status === 'done' || item.status === 'dry-run'),
      dryRun: !allowed,
      forcedDryRun: !ctx.executeEnabled && body.dryRun === false,
      executeEnabled: ctx.executeEnabled,
      platform: ctx.platform,
      results,
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/voice/session') {
    if (!ctx.env.XAI_API_KEY) {
      send(res, 503, { ok: false, error: 'XAI_API_KEY is not set on the runner' });
      return;
    }
    let upstream;
    try {
      upstream = await ctx.fetchImpl(CLIENT_SECRETS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ctx.env.XAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expires_after: { seconds: 300 } }),
      });
    } catch {
      send(res, 502, { ok: false, error: 'Could not reach the voice token service' });
      return;
    }
    const data = await upstream.json().catch(() => null);
    const token = readEphemeralToken(data);
    if (!upstream.ok || !token) {
      send(res, 502, { ok: false, error: 'Could not mint a voice token', upstreamStatus: upstream.status });
      return;
    }
    send(res, 200, { ok: true, token, expiresAt: data?.expires_at ?? null });
    return;
  }
  send(res, 404, { ok: false, error: 'Not found' });
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 32_000) {
        reject(Object.assign(new Error('Body is too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Body must be JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const execute = process.argv.includes('--execute');
  const started = await startServer({ execute });
  console.log(`Lightning runner on ${started.url}`);
  console.log(execute
    ? 'Execute mode is ON. Real keystrokes and clicks are allowed.'
    : 'Execute mode is OFF. Every request is a dry run. Start with --execute to allow real input.');
}
