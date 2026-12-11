// Read-only change history of the own person (F-20), shown under "Monat" for staff.
// RLS lets everybody read the history rows of their own person; names of others stay hidden,
// so a change by somebody else is labelled "Leitung" (only the Leitung can change other people's data).
import { $, esc } from './ui.js';
import { ladeHistorie } from './daten.js';
import { beschreibeAenderung, datumDe } from './logik.js';

/** Fills `el` with the history card; `st` keeps the chosen group between redraws. */
export function zeigeHistorie(el, ctx, personId, st) {
  el.innerHTML = `<section class="card" id="histKarte"><h3>Änderungshistorie</h3>
    <div class="seg" role="group" aria-label="Art der Änderungen"><button data-g="eintraege" aria-pressed="${st.histGruppe === 'eintraege'}">Meine Einträge</button><button data-g="stamm" aria-pressed="${st.histGruppe === 'stamm'}">Stammdaten</button></div>
    <ul class="hist" id="hist"><li class="muted">Lade …</li></ul></section>`;
  const liste = $('#hist', el);
  const zeichne = () => {
    const zeilen = (st.histZeilen ?? []).map((h) => ({ h, ...beschreibeAenderung(h) })).filter((z) => z.gruppe === st.histGruppe);
    liste.innerHTML = zeilen.length
      ? zeilen.map(({ h, text }) => `<li><strong>${datumDe(h.geaendert_am.slice(0, 10))}</strong> · ${esc(text)} <span class="muted">(${h.geaendert_von === personId ? 'von dir' : 'Leitung'})</span></li>`).join('')
      : '<li class="muted">Keine Änderungen.</li>';
  };
  el.onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    st.histGruppe = b.dataset.g;
    el.querySelectorAll('[data-g]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    zeichne();
  };
  if (st.histZeilen) zeichne();
  else ladeHistorie(ctx.api, personId).then((z) => { st.histZeilen = z; zeichne(); }).catch((err) => { liste.innerHTML = `<li class="minus">${esc(err.message)}</li>`; });
}
