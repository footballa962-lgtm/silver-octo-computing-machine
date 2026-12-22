# Lightning desktop

The Electron shell wraps the same Lightning web app. It does not replace the sandbox or the local runner.

## Start

```bash
npm install
npm run build
npm run desktop
```

To iterate on the UI, run `npm run dev` and then:

```bash
DECKHAND_URL=http://127.0.0.1:5173 npm run desktop
```

## Call Grok from anywhere

- A small draggable window stays above other apps. Click it to start or focus a Grok call. The caret menu has **Call Grok now**, **Hide floating button**, and **Hotkey settings**.
- The tray or menu-bar icon opens **Call Grok Now**, **Show/Hide Floating Button**, **Hotkey Settings**, and **Quit**.
- **F11** is registered with `globalShortcut`, so it starts the call even when another app is focused. The main window is shown and the voice session starts, or the command box is focused if a call is already live.

If F11 is already taken, Lightning registers **Ctrl/Cmd+Shift+G** and says so in Settings. You can also choose F10 or record a custom shortcut. The choice is stored in the app's user data.

Closing the main window hides it. **Quit** exits and releases the global shortcut.

Allow the microphone when the desktop app asks. Use headphones for a live Grok call so the mic does not hear the reply.

The local runner is separate. Start `npm run runner` when you want This machine mode or a real Grok voice token.
