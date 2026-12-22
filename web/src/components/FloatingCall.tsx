import { useEffect, useRef, useState } from 'react';
import { WaveIcon } from './Icons';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function defaultPos() {
  const narrow = window.innerWidth <= 860;
  return {
    x: Math.max(16, window.innerWidth - 100),
    y: Math.max(16, window.innerHeight - (narrow ? 300 : 148)),
  };
}

export function FloatingCall({
  live,
  hotkey,
  onToggle,
  onSettings,
  onHide,
}: {
  live: boolean;
  hotkey: string;
  onToggle: () => void;
  onSettings: () => void;
  onHide: () => void;
}) {
  const [pos, setPos] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('deckhand.orb') || 'null') as { x: number; y: number } | null;
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return saved;
    } catch {
      /* use the corner */
    }
    return defaultPos();
  });
  const [menu, setMenu] = useState(false);
  const moved = useRef(false);
  const posRef = useRef(pos);
  posRef.current = pos;

  useEffect(() => {
    const onResize = () => {
      setPos((current) => ({
        x: clamp(current.x, 8, window.innerWidth - 80),
        y: clamp(current.y, 8, window.innerHeight - 80),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    const start = { x: event.clientX, y: event.clientY, left: pos.x, top: pos.y };
    moved.current = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (Math.hypot(dx, dy) > 4) moved.current = true;
      setPos({
        x: clamp(start.left + dx, 8, window.innerWidth - 80),
        y: clamp(start.top + dy, 8, window.innerHeight - 80),
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      localStorage.setItem('deckhand.orb', JSON.stringify(posRef.current));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  return (
    <div className="orb-wrap" style={{ left: pos.x, top: pos.y }}>
      {menu && (
        <div className="orb-pop" role="menu" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" data-testid="menu-call" onClick={() => { setMenu(false); onToggle(); }}>Call Grok now</button>
          <button type="button" data-testid="menu-hide" onClick={() => { setMenu(false); onHide(); }}>Hide floating button</button>
          <button type="button" data-testid="menu-hotkey" onClick={() => { setMenu(false); onSettings(); }}>Hotkey settings</button>
        </div>
      )}
      <button
        type="button"
        className={live ? 'orb live' : 'orb'}
        data-testid="floating-call"
        aria-label={live ? 'End Grok call' : `Quick-Call Grok (${hotkey})`}
        onPointerDown={onPointerDown}
        onClick={() => {
          if (moved.current) {
            moved.current = false;
            return;
          }
          onToggle();
        }}
      >
        <WaveIcon />
        <span>Grok</span>
      </button>
      <button
        type="button"
        className="orb-menu"
        data-menu
        data-testid="orb-menu"
        aria-label="Call button menu"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => setMenu((open) => !open)}
      >
        ▾
      </button>
    </div>
  );
}
