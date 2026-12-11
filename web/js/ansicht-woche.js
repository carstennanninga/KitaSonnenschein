// Screen "Woche" (Mon-Sun) for one person: per day target, actual, balance and the week total.
import { $, tip, dauer, saldo, klasse, hideTip, esc } from './ui.js';
import { addTage, datumDe, datumKurz } from './logik.js';
import { wochenModell, offeneTageInfo } from './modelle.js';
import { offenHinweis } from './offene-tage.js';

/** subj = { profil, daten }, st = { datum } (state of this view), opt = { onTag(datum) | null } */
export function renderWoche(el, ctx, subj, st, opt = {}) {
  const zeichne = () => {
    hideTip();
    const m = wochenModell(subj.daten, subj.profil, st.datum, ctx.heute);
    const tiptext = m.laufend
      ? `Die laufende Woche zählt das Soll nur bis heute (${datumKurz(ctx.heute)}). Spätere Tage zeigen – und zählen nicht in die Summe. Vergangene Tage ohne Eintrag stehen als „offen“ und zählen mit Ist 0:00; heute gilt erst ab morgen als offen.`
      : 'Vergangene Wochen zählen voll, spätere Tage einer laufenden Woche zählen nicht. Tage ohne Eintrag stehen als „offen“ und zählen mit Ist 0:00.';
    const offen = offeneTageInfo(subj.daten, subj.profil, ctx.heute);
    el.innerHTML = `
      ${offenHinweis(offen)}
      <section class="card"><div class="navrow">
        <button class="icon" id="prev" aria-label="Vorherige Woche">‹</button>
        <strong aria-live="polite">KW ${m.kw} · ${datumKurz(m.von)}–${datumKurz(m.bis)}</strong>
        <button class="icon" id="next" aria-label="Nächste Woche">›</button>
      </div></section>
      <section class="card wk">
      <div class="wkhead"><span>Tag</span><span>Soll bis heute${tip(tiptext, 'Soll bis heute')}</span><span>Ist</span><span>+/−</span></div>
      <div>${m.tage.map((t) => {
        const mk = `${t.datum === ctx.heute ? ' heute' : ''}${t.offen ? ' offen' : ''}`;
        const kopf = `<span>${t.label}<small>${esc(t.status)}${t.zeiten ? ` · ${t.zeiten}` : ''}</small></span>`;
        const zahlen = t.zaehlt
          ? `<span>${dauer(t.bil.sollTick)}</span><span>${dauer(t.bil.istTick)}</span><span class="${klasse(t.bil.saldoTick)}">${saldo(t.bil.saldoTick)}</span>`
          : '<span>–</span><span>–</span><span>–</span>';
        return opt.onTag
          ? `<button class="wkbtn${mk}" data-tag="${t.datum}">${kopf}${zahlen}</button>`
          : `<div class="wkbtn${mk}">${kopf}${zahlen}</div>`;
      }).join('')}</div>
      <div class="wkrow"><span>Woche</span><span>${dauer(m.summe.sollTick)}</span><span>${dauer(m.summe.istTick)}</span><span class="${klasse(m.summe.saldoTick)}">${saldo(m.summe.saldoTick)}</span></div>
      </section>`;
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'prev') { st.datum = addTage(st.datum, -7); zeichne(); }
    else if (b.id === 'next') { st.datum = addTage(st.datum, 7); zeichne(); }
    else if (b.dataset.offen) { // jump to the first open day: Tag screen when available, else the week of that day
      if (opt.onTag) opt.onTag(b.dataset.offen);
      else { st.datum = b.dataset.offen; zeichne(); }
    }
    else if (b.dataset.tag) opt.onTag(b.dataset.tag);
  };
  zeichne();
}
