import { useEffect, useRef, useState } from 'react';
import {
  ICONS,
  STAGE,
  calcLayout,
  dockIcons,
} from '../../../shared/layout.mjs';
import type { Action, LinkState, Mode } from '../types';
import { AppGlyph } from './Icons';

type Win = {
  x: number;
  y: number;
  w: number;
  h: number;
  open: boolean;
  z: number;
  text?: string;
  saved?: boolean;
  display?: string;
  variant?: string;
  url?: string;
  title?: string;
  kicker?: string;
  body?: string;
  input?: string;
  lines?: string[];
};

type Desktop = {
  windows: Record<string, Win>;
  focus: string | null;
};

const DOCK = dockIcons();

export function SandboxStage({
  desktop,
  cursor,
  mode,
  link,
  onAction,
  onMove,
  onReset,
}: {
  desktop: Desktop;
  cursor: { x: number; y: number; clicking: boolean };
  mode: Mode;
  link: LinkState;
  onAction: (action: Action, trace?: boolean) => void;
  onMove: (app: string, x: number, y: number) => void;
  onReset: () => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(() => {
      setScale(frame.clientWidth / STAGE.width);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const windows = (['notes', 'calculator', 'browser', 'terminal'] as const)
    .map((app) => ({ app, win: desktop.windows[app] }))
    .filter((entry) => entry.win.open)
    .sort((a, b) => a.win.z - b.win.z);

  return (
    <div className="stage-wrap">
      {mode === 'local' && (
        <p className="banner" data-testid="dry-run-banner">
          {link.execute
            ? `Local runner · ${link.platform}. Commands go to this machine. The desk below is a preview, not a live screen.`
            : `Local runner · ${link.platform || 'this machine'} · dry-run. Start with npm run runner:execute for real input. The desk below is a preview.`}
        </p>
      )}
      <div className="stage-tools">
        <span>{mode === 'sandbox' ? 'Sandbox demo — nothing here touches your real computer.' : 'Local mode'}</span>
        <button type="button" className="ghost" data-testid="reset-desk" onClick={onReset}>Reset desk</button>
      </div>
      <div className="stage-frame" ref={frameRef} style={{ height: STAGE.height * scale }}>
        <div className="stage-scale" style={{ transform: `scale(${scale})` }}>
          <div className="desk" data-testid="desk">
            <div className="menu">
              <span>Lightning Sandbox</span>
              <span>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <div className="sticky">Try: open Notes and type hello world</div>
            {ICONS.map((icon) => (
              <button
                key={icon.id}
                type="button"
                className="icon"
                style={{ left: icon.x, top: icon.y, width: icon.w }}
                onClick={() => onAction({ type: 'open_app', app: icon.app, label: `Open ${icon.label}` })}
              >
                <span className={`glyph ${icon.app}`}><AppGlyph app={icon.app} /></span>
                <span>{icon.label}</span>
              </button>
            ))}
            {windows.map(({ app, win }) => (
              <Window
                key={app}
                app={app}
                win={win}
                focused={desktop.focus === app}
                scale={scale}
                onAction={onAction}
                onMove={onMove}
              />
            ))}
            <div className="dock">
              {DOCK.map((icon) => (
                <button
                  key={icon.id}
                  type="button"
                  className="icon"
                  style={{ width: icon.w }}
                  aria-label={`Open ${icon.label}`}
                  onClick={() => onAction({ type: 'open_app', app: icon.app, label: `Open ${icon.label}` })}
                >
                  <span className={`glyph ${icon.app}`}><AppGlyph app={icon.app} /></span>
                </button>
              ))}
            </div>
            <div
              className={cursor.clicking ? 'agent-cursor clicking' : 'agent-cursor'}
              data-testid="agent-cursor"
              style={{ left: cursor.x, top: cursor.y }}
              aria-hidden="true"
            >
              <span className="ripple" />
              <span className="diamond" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Window({
  app,
  win,
  focused,
  scale,
  onAction,
  onMove,
}: {
  app: string;
  win: Win;
  focused: boolean;
  scale: number;
  onAction: (action: Action, trace?: boolean) => void;
  onMove: (app: string, x: number, y: number) => void;
}) {
  const title = app === 'browser'
    ? win.variant === 'chrome' ? 'Chrome' : win.variant === 'safari' ? 'Safari' : 'Browser'
    : app === 'notes' ? 'Notes' : app === 'calculator' ? 'Calculator' : 'Terminal';

  function drag(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('[data-close]')) return;
    onAction({ type: 'focus_window', app, label: `Focus ${title}` }, false);
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { x: win.x, y: win.y };
    const move = (ev: PointerEvent) => {
      onMove(app, origin.x + (ev.clientX - startX) / scale, origin.y + (ev.clientY - startY) / scale);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  return (
    <section
      className="window"
      data-testid={`${app}-window`}
      style={{ left: win.x, top: win.y, width: win.w, height: win.h, zIndex: 10 + win.z }}
    >
      <div className="titlebar" onPointerDown={drag}>
        <div className="lights">
          <button
            type="button"
            className="light close"
            data-close
            data-testid={`${app}-close`}
            aria-label={`Close ${title}`}
            onClick={() => onAction({ type: 'close_window', app, label: `Close ${title}` })}
          />
          <span className="light idle" aria-hidden="true" />
          <span className="light go" aria-hidden="true" />
        </div>
        {title}
        {app === 'notes' && win.saved ? <span className="saved-pill">Saved</span> : null}
      </div>
      {app === 'notes' && <div className="notes-sheet" data-testid="notes-text">{win.text}</div>}
      {app === 'calculator' && <Calculator win={win} onAction={onAction} />}
      {app === 'browser' && (
        <div className="browser-body">
          <div className="url-bar" data-testid="browser-url">{win.url || 'Search or enter a URL'}</div>
          <div className="page">
            <div className="kicker">{win.kicker || 'New tab'}</div>
            <h2 data-testid="browser-title">{win.title}</h2>
            <p>{win.body}</p>
          </div>
        </div>
      )}
      {app === 'terminal' && (
        <div className="terminal-body">
          <div className="terminal-lines" data-testid="terminal-lines">{(win.lines || []).join('\n')}</div>
          <div className="terminal-input">
            $ {win.input}
            {focused ? <span className="caret" /> : null}
          </div>
        </div>
      )}
    </section>
  );
}

function Calculator({ win, onAction }: { win: Win; onAction: (action: Action) => void }) {
  const keys = calcLayout(win);
  return (
    <div className="calc">
      <div className="calc-display" data-testid="calc-display">{win.display}</div>
      {keys.map((key) => (
        <button
          key={`${key.key}-${key.x}`}
          type="button"
          className={`calc-key ${'+-*/'.includes(key.key) ? 'op' : ''} ${key.key === '=' ? 'eq' : ''}`}
          style={{ left: key.x - win.x, top: key.y - win.y, width: key.w, height: key.h }}
          onClick={() => onAction({ type: 'click', target: `calc-${key.key}`, x: null, y: null, name: key.key, label: `Click ${key.key}` })}
        >
          {key.key}
        </button>
      ))}
    </div>
  );
}
