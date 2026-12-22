export const STAGE = { width: 960, height: 600 };
export const MENU_H = 34;

export const ICONS = [
  { id: 'notes-icon', app: 'notes', label: 'Notes', x: 22, y: 48, w: 76, h: 86 },
  { id: 'calculator-icon', app: 'calculator', label: 'Calculator', x: 22, y: 142, w: 76, h: 86 },
  { id: 'browser-icon', app: 'browser', label: 'Browser', x: 22, y: 236, w: 76, h: 86 },
  { id: 'terminal-icon', app: 'terminal', label: 'Terminal', x: 22, y: 330, w: 76, h: 86 },
];

export const WINDOW_DEFAULTS = {
  notes: { x: 148, y: 48, w: 440, h: 460 },
  calculator: { x: 620, y: 64, w: 288, h: 430 },
  browser: { x: 168, y: 46, w: 700, h: 460 },
  terminal: { x: 210, y: 96, w: 620, h: 370 },
};

export const CALC_ROWS = [
  ['C', '±', '%', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];

/**
 * @param {{ x: number, y: number, w: number, h: number }} rect
 */
export function center(rect) {
  return {
    x: Math.round(rect.x + rect.w / 2),
    y: Math.round(rect.y + rect.h / 2),
  };
}

/**
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {number} x
 * @param {number} y
 */
export function contains(rect, x, y) {
  return x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h;
}

/** @param {{ x: number, y: number, w: number, h: number }} win */
export function closeRect(win) {
  return { x: win.x + 14, y: win.y + 12, w: 14, h: 14 };
}

/** @param {{ x: number, y: number, w: number, h: number }} win */
export function urlRect(win) {
  return { x: win.x + 16, y: win.y + 44, w: win.w - 32, h: 30 };
}

/** @param {{ x: number, y: number, w: number }} win */
export function calcLayout(win) {
  const top = win.y + 118;
  const left = win.x + 16;
  const gap = 8;
  const bw = (win.w - 32 - gap * 3) / 4;
  const bh = 44;
  /** @type {{ key: string, x: number, y: number, w: number, h: number }[]} */
  const rects = [];
  CALC_ROWS.forEach((row, rowIndex) => {
    let col = 0;
    for (const key of row) {
      const span = key === '0' ? 2 : 1;
      rects.push({
        key,
        x: left + col * (bw + gap),
        y: top + rowIndex * (bh + gap),
        w: span * bw + (span - 1) * gap,
        h: bh,
      });
      col += span;
    }
  });
  return rects;
}

export function dockIcons() {
  const w = 68;
  const h = 56;
  const gap = 18;
  const total = ICONS.length * w + (ICONS.length - 1) * gap;
  const start = (STAGE.width - total) / 2;
  const y = 528;
  return ICONS.map((icon, index) => ({
    ...icon,
    id: icon.id.replace('-icon', '-dock'),
    x: start + index * (w + gap),
    y,
    w,
    h,
  }));
}
