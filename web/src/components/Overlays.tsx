import { useState } from 'react';
import { F11_NOTE, PRESETS } from '../../../shared/hotkeys.mjs';

const RUNNER_SETUP = `npm install
npm test
npm run runner`;

const RUNNER_EXECUTE = `npm run runner:execute`;

const DESKTOP_SETUP = `npm run dev
npm run desktop`;

const ROADMAP = [
  {
    title: 'Live screen-vision loop',
    body: 'Capture the desktop on a short interval with Electron desktopCapturer or the OS screenshot API. Send the latest frame, the goal, and the last few actions to a multimodal model. Take only the next action, run it, then look again. Stop on the kill switch, a step limit, or the model saying it is done.',
  },
  {
    title: 'Accessibility-tree grounding',
    body: 'Replace fragile raw coordinates with the OS accessibility tree: AXUIElement on macOS, UI Automation on Windows, AT-SPI on Linux. Resolve “the Save button” to a role, name, and path, then click that element. Keep coordinates as a fallback when no node matches, and show that fallback in the trace.',
  },
  {
    title: 'Self-correcting planner with approvals',
    body: 'A planner proposes the whole plan. A checker marks risky steps — send, delete, purchase, grant permission, leave the app allowlist — and those steps wait even when the confirm toggle is off. If a step fails, replan from the new screen instead of replaying the rest of a stale plan.',
  },
  {
    title: 'Native packaging',
    body: 'Ship a signed macOS helper with Accessibility and Input Monitoring, and a Windows UI Automation helper beside the tray app. The Electron shell in desktop/ is the frame: tray, global hotkey, and the always-on-top call button. Move execution out of the prototype runner and into that helper.',
  },
];

export function RoadmapDrawer({ onClose }: { onClose: () => void }) {
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <aside className="drawer" data-testid="roadmap-drawer" role="dialog" aria-label="What's next">
        <button type="button" className="close-x" aria-label="Close roadmap" onClick={onClose}>×</button>
        <h2>What's next</h2>
        <p>Lightning is a proof of concept. The sandbox proves the command loop. A full computer-use agent needs four upgrades.</p>
        {ROADMAP.map((item) => (
          <section key={item.title}>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
          </section>
        ))}
      </aside>
    </>
  );
}

export function SettingsDrawer({
  hotkey,
  hotkeyNote,
  showOrb,
  autoSubmit,
  recording,
  onHotkey,
  onRecord,
  onShowOrb,
  onAutoSubmit,
  onClose,
}: {
  hotkey: string;
  hotkeyNote: string;
  showOrb: boolean;
  autoSubmit: boolean;
  recording: boolean;
  onHotkey: (accelerator: string) => void;
  onRecord: () => void;
  onShowOrb: (value: boolean) => void;
  onAutoSubmit: (value: boolean) => void;
  onClose: () => void;
}) {
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <aside className="drawer" data-testid="settings-drawer" role="dialog" aria-label="Settings">
        <button type="button" className="close-x" aria-label="Close settings" onClick={onClose}>×</button>
        <h2>Settings</h2>
        <h3>Grok call hotkey</h3>
        <p data-testid="hotkey-note">{F11_NOTE}</p>
        {hotkeyNote ? <p>{hotkeyNote}</p> : null}
        <div className="preset">
          {PRESETS.map((preset) => (
            <label key={preset.id}>
              <input
                type="radio"
                name="hotkey"
                checked={hotkey === preset.accelerator}
                onChange={() => onHotkey(preset.accelerator)}
              />
              {preset.label}
            </label>
          ))}
          <label>
            <input
              type="radio"
              name="hotkey"
              checked={!PRESETS.some((preset) => preset.accelerator === hotkey)}
              onChange={onRecord}
            />
            Custom{!PRESETS.some((preset) => preset.accelerator === hotkey) ? ` · ${hotkey}` : ''}
          </label>
        </div>
        <div className="row">
          <button type="button" className="ghost" onClick={onRecord}>
            {recording ? 'Press a shortcut…' : 'Record custom shortcut'}
          </button>
        </div>
        <h3>Voice</h3>
        <label className="preset">
          <span>
            <input type="checkbox" checked={autoSubmit} onChange={(event) => onAutoSubmit(event.target.checked)} />
            {' '}Run dictated commands immediately
          </span>
          <span>
            <input type="checkbox" checked={showOrb} onChange={(event) => onShowOrb(event.target.checked)} />
            {' '}Show floating Grok button
          </span>
        </label>
        <p>Use headphones with Grok speech-to-speech so the microphone does not hear the reply. The browser demo listens with the Web Speech API. A live Grok call connects when the local runner has XAI_API_KEY.</p>
      </aside>
    </>
  );
}

export function ConnectModal({
  url,
  status,
  onUrl,
  onTest,
  onClose,
}: {
  url: string;
  status: string;
  onUrl: (value: string) => void;
  onTest: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState('');

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied('');
    }
  }

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="modal" data-testid="connect-modal" role="dialog" aria-label="Connect local machine">
        <button type="button" className="close-x" data-testid="close-connect" aria-label="Close connect" onClick={onClose}>×</button>
        <h2>Connect local machine</h2>
        <p>The sandbox is the default. A runner on this computer can open apps, type, and click. It stays in dry-run until you start it with execute mode.</p>
        <div className="row">
          <input data-testid="runner-url" value={url} onChange={(event) => onUrl(event.target.value)} aria-label="Runner URL" />
          <button type="button" className="ghost" data-testid="connect-test" onClick={onTest}>Test connection</button>
        </div>
        <p data-testid="link-status">{status}</p>
        <h3>From the repo root</h3>
        <pre>{RUNNER_SETUP}</pre>
        <button type="button" className="ghost" onClick={() => void copy('runner', RUNNER_SETUP)}>{copied === 'runner' ? 'Copied' : 'Copy setup'}</button>
        <p>macOS: allow the terminal under System Settings → Privacy & Security → Accessibility and Input Monitoring. Linux: install xdotool. Windows: the runner uses PowerShell.</p>
        <h3>Allow real input</h3>
        <pre>{RUNNER_EXECUTE}</pre>
        <button type="button" className="ghost" onClick={() => void copy('execute', RUNNER_EXECUTE)}>{copied === 'execute' ? 'Copied' : 'Copy execute command'}</button>
        <p>Coordinate clicks hit the real screen. Turn on Confirm before executing. Named clicks stay blocked until accessibility grounding exists.</p>
        <h3>Desktop app, tray, and F11</h3>
        <pre>{DESKTOP_SETUP}</pre>
        <button type="button" className="ghost" onClick={() => void copy('desktop', DESKTOP_SETUP)}>{copied === 'desktop' ? 'Copied' : 'Copy desktop command'}</button>
        <p>The desktop app adds a draggable always-on-top Grok button and a tray menu: Call Grok Now, Show/Hide Floating Button, Hotkey Settings, Quit. F11 is the default global shortcut.</p>
      </div>
    </>
  );
}
