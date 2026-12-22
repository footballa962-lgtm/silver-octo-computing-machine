# Lightning

Lightning is a voice and text desktop agent. The default experience is a live sandbox in the browser: type or speak a command, watch the plan, and see an animated cursor carry it out on a small desk. A local runner can repeat the same plan on a real machine, and it stays in dry-run until you start it with execute mode.

The same app includes an always-available Grok call:

- In the browser demo, a draggable **Quick-Call Grok** button floats over the sandbox.
- The desktop app adds a draggable always-on-top call button and a system tray menu: **Call Grok Now**, **Show/Hide Floating Button**, **Hotkey Settings**, **Quit**.
- **F11** is the default shortcut. In the desktop app it is a global shortcut, so it works while another app is focused. In the browser it starts the call when the page can see the key. Browsers often reserve F11 for fullscreen, and macOS may bind it to Show Desktop. If the OS already holds F11, the desktop app falls back to **Ctrl/Cmd+Shift+G**. Settings also offers F10 and a custom shortcut.

A live Grok speech-to-speech call needs the local runner and `XAI_API_KEY`. Without that, the call button and F11 still open a listening session through the browser Web Speech API, and you can type the command.

## Run the sandbox

```bash
npm install
npm test
npm run build
npm run preview
```

Open `http://127.0.0.1:4173`. For development, `npm run dev` serves `http://127.0.0.1:5173`.

Try a chip such as `Open Notes and type hello world`. **STOP** or a double Escape halts the current plan. **Confirm before executing** holds the plan until you press **Run plan**.

## Desktop app, tray, and F11

```bash
npm run build
npm run desktop
```

During UI work, start the Vite server and point the desktop shell at it:

```bash
npm run dev
DECKHAND_URL=http://127.0.0.1:5173 npm run desktop
```

Closing the window hides Lightning to the tray. **Quit** in the tray menu exits. The floating button stays above other windows and can be dragged. Use its menu, the tray, or F11 to start a call.

## Local runner

See [agent-runner/README.md](agent-runner/README.md). From the repo root:

```bash
npm run runner
```

Then open **Connect**, test `http://127.0.0.1:3921`, and switch to **This machine**. The runner answers in dry-run. Real clicks and typing need:

```bash
npm run runner:execute
```

Set `XAI_API_KEY` on the runner before starting it if you want the browser to mint a short-lived Grok voice token. The long-lived key stays on the runner.

## Safety

- Sandbox commands never leave the page.
- The runner binds to `127.0.0.1` and accepts browser calls only from localhost.
- Destructive text is blocked. Named clicks on a real machine stay blocked until an accessibility tree can resolve them.
- Coordinate clicks in execute mode hit the real screen. Leave **Confirm before executing** on.

## What's next

The in-app roadmap covers screen vision, accessibility-tree grounding, a self-correcting planner with approvals, and native packaging.
