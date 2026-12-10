// Small DOM helpers shared by all screens: escaping, tooltips (ⓘ), status lines, number classes.
import { formatDauer, formatSaldo } from './rechenkern.js';
import { esc } from './logik.js';

export const $ = (s, el = document) => el.querySelector(s);
export { esc };
export const dauer = (t) => formatDauer(t);
export const saldo = (t) => formatSaldo(t);
/** Colour class derived from the displayed text so colour and sign never disagree. */
export const klasse = (t) => { const s = formatSaldo(t); return s.startsWith('+') ? 'plus' : s.startsWith('−') ? 'minus' : 'zero'; };

export const tip = (text, label) =>
  `<button type="button" class="tip" aria-label="Info zu ${esc(label)}" data-tip="${esc(text)}">i</button>`;

/** Fixed-height status line: text + kind ('ok' | 'bad' | 'warn' | ''). */
export function status(el, text = '', art = '') {
  el.className = `${el.className.split(' ')[0]} ${art}`.trim();
  el.textContent = text;
}

// ---- tooltips: floating box, never moves the layout ----
let tipFor = null;
export function hideTip() {
  $('#tipbox').style.display = 'none';
  if (tipFor) tipFor.removeAttribute('aria-expanded');
  tipFor = null;
}
function showTip(t) {
  const box = $('#tipbox');
  tipFor = t;
  box.textContent = t.dataset.tip;
  box.style.display = 'block';
  const r = t.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8)}px`;
  box.style.top = `${r.bottom + 8 + h > innerHeight ? r.top - h - 8 : r.bottom + 8}px`;
  t.setAttribute('aria-expanded', 'true');
}
export function initTooltips() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('.tip');
    if (t) {
      e.preventDefault();
      const same = tipFor === t;
      hideTip();
      if (!same) showTip(t);
    } else hideTip();
  });
  window.addEventListener('scroll', hideTip, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
}
