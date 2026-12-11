// Public widget: opening hours and closures. Loads only the two public tables with the publishable key.
// ?kompakt=1 -> narrow variant (no header, short weekday names).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { heuteIso, esc } from './logik.js';
import { ladeOeffnungOeffentlich, oeffnungHtml } from './oeffnung.js';

const kompakt = new URLSearchParams(location.search).get('kompakt') === '1';
document.body.classList.toggle('kompakt', kompakt);
const box = document.getElementById('ow');

async function zeige() {
  try {
    const daten = await ladeOeffnungOeffentlich({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
    box.innerHTML = oeffnungHtml(daten, heuteIso(), { kompakt });
  } catch (e) {
    box.innerHTML = `<p class="ow-fehler" role="alert">${esc(e.message)}</p>`;
  }
}
zeige();
// keep a page that stays open overnight current (highlight of today, expired closures)
setInterval(zeige, 30 * 60 * 1000);
