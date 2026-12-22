const orb = document.getElementById('orb');
const menu = document.getElementById('menu');
const more = document.getElementById('more');
const api = window.deckhandOverlay;

let drag = null;

orb.addEventListener('pointerdown', (event) => {
  drag = { x: event.screenX, y: event.screenY, moved: false };
  orb.setPointerCapture(event.pointerId);
});
orb.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const dx = event.screenX - drag.x;
  const dy = event.screenY - drag.y;
  if (Math.hypot(dx, dy) > 3) drag.moved = true;
  if (!drag.moved) return;
  api.dragBy(dx, dy);
  drag.x = event.screenX;
  drag.y = event.screenY;
});
orb.addEventListener('pointerup', () => {
  const moved = drag?.moved;
  drag = null;
  if (!moved) api.call();
});

function setMenu(open) {
  menu.classList.toggle('open', open);
  api.setMenuOpen(open);
}

more.addEventListener('click', (event) => {
  event.stopPropagation();
  setMenu(!menu.classList.contains('open'));
});
document.getElementById('call').addEventListener('click', () => {
  setMenu(false);
  api.call();
});
document.getElementById('hide').addEventListener('click', () => {
  setMenu(false);
  api.hide();
});
document.getElementById('settings').addEventListener('click', () => {
  setMenu(false);
  api.settings();
});
window.addEventListener('pointerdown', (event) => {
  if (!menu.contains(event.target) && event.target !== more) setMenu(false);
});
api.onLive((live) => {
  orb.classList.toggle('live', live);
  orb.setAttribute('aria-label', live ? 'End Grok call' : 'Quick-Call Grok');
});
