# Lightning local runner

The runner turns a parsed Lightning plan into operating-system actions. It listens on `http://127.0.0.1:3921`.

## Dry-run (default)

```bash
npm install
npm run runner
```

Every `/api/execute` call is planned and returned. Nothing is typed or clicked.

One command, without the HTTP server:

```bash
node agent-runner/src/cli.mjs --dry-run "open Notes and type hello world"
```

## Execute

```bash
npm run runner:execute
```

The web app still sends `dryRun: false` only after you connect and switch to **This machine**. The server ignores that flag unless it was started with `--execute`.

- macOS: allow the terminal in System Settings → Privacy & Security → Accessibility and Input Monitoring.
- Linux: install `xdotool`. App launch uses `gedit`, `gnome-calculator`, `gnome-terminal`, and the default browser.
- Windows: actions go through PowerShell.

Named targets such as "the Save button" are blocked on a real machine. Use coordinates, or run the command in the sandbox.

## Grok voice token

```bash
XAI_API_KEY=... npm run runner
```

`POST /api/voice/session` asks `https://api.grok.com/v1/realtime/client_secrets` for a short-lived token and returns only that token. The browser never sees `XAI_API_KEY`. Without the variable, the route returns 503 and the app falls back to the Web Speech API.

## HTTP

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Platform, execute flag, and whether voice tokens can be minted |
| `POST /api/parse` | Parse a command into actions |
| `POST /api/execute` | Dry-run or execute a list of actions |
| `POST /api/voice/session` | Mint an ephemeral Grok voice token |

CORS allows `http://localhost` and `http://127.0.0.1` origins only.
