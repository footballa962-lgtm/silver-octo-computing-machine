import { center, ICONS } from './layout.mjs';

const notes = center(ICONS.find((icon) => icon.app === 'notes'));

export const NOTES_ICON_POINT = notes;

export const EXAMPLES = [
  'Open Notes and type hello world',
  'Open Calculator',
  `Click at (${notes.x}, ${notes.y})`,
  'Open Browser and go to https://example.com',
  'Press Ctrl+S',
  'Open Terminal, type date, and press enter',
];
