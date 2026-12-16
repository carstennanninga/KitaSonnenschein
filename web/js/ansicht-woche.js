// Screen "Woche" (Mon-Sun) for one person: per day target, actual, balance and the week total.
import { $, tip, dauer, saldo, klasse, hideTip, esc } from './ui.js';
import { addTage, datumDe, datumKurz, minutenText } from './logik.js';
import { wochenModell, wochenDetail, offeneTageInfo } from './modelle.js';
import { offenHinweis } from './offene-tage.js';

/** subj = { profil, daten }, st = { datum } (state of this view), opt = { onTag(datum) | null } */
export function renderWoche(el, ctx, subj, st, opt = {}) {
  const zeichne = () => {
    hideTip();
    const m = wochenModell(subj.daten, subj.profil, st.datum, ctx.heute);
    const tiptext = m.laufend
      ? `Laufende Woche: Das Soll zählt nur bis heute (${datumKurz(ctx.heute)}), spätere Tage zählen nicht. Vergangene Tage ohne Eintrag sind „offen“ und zählen mit Ist 0:00, heute erst ab morgen.`
      : 'Vergangene Tage ohne Eintrag sind „offen“ und zählen mit Ist 0:00.';
    const offen = offeneTageInfo(subj.daten, subj.profil, ctx.heute);
    el.innerHTML = `
      ${offenHinweis(offen)}
      <section class="card"><div class="navrow">
        <button class="icon" id="prev" aria-label="Vorherige Woche">‹</button>
        <strong aria-live="polite">KW ${m.kw} · ${datumKurz(m.von)}–${datumKurz(m.bis)}</strong>
        <button class="icon" id="next" aria-label="Nächste Woche">›</button>
      </div></section>
      <section class="card wk">
      <div class="wkhead"><span>Tag</span><span>Soll${tip(tiptext, 'Soll')}</span><span>Ist</span><span>+/−</span></div>
      <div>${m.tage.map((t) => {
        const mk = `${t.datum === ctx.heute ? ' heute' : ''}${t.offen ? ' offen' : ''}`;
        // second line over the full width, wrapping: "Gearbeitet" is dropped where times are shown (the times say it)
        const kopf = `<span>${t.label}</span>`;
        const detail = `<span class="wkdetail">${esc(wochenDetail(t))}${t.notizen.map((n) => `<small class="notiz">${esc(n)}</small>`).join('')}</span>`;
        const zahlen = t.zaehlt
          ? `<span>${dauer(t.bil.sollTick)}</span><span>${dauer(t.bil.istTick)}</span><span class="${t.status === 'heute' ? 'muted' : klasse(t.bil.saldoTick)}">${saldo(t.bil.saldoTick)}</span>`
          : '<span>–</span><span>–</span><span>–</span>';
        return opt.onTag
          ? `<button class="wkbtn${mk}" data-tag="${t.datum}">${kopf}${zahlen}${detail}</button>`
          : `<div class="wkbtn${mk}">${kopf}${zahlen}${detail}</div>`;
      }).join('')}</div>
      <div class="wkrow"><span>Woche</span><span>${dauer(m.summe.sollTick)}</span><span>${dauer(m.summe.istTick)}</span><span class="${klasse(m.summe.saldoTick)}">${saldo(m.summe.saldoTick)}</span></div>
      </section>${m.vz.vorgesehenMin || m.vz.eingetragenMin ? `<section class="card vzwoche"><strong>Verfügungszeit diese Woche</strong><span>vorgesehen ${minutenText(m.vz.vorgesehenMin)} · eingetragen ${minutenText(m.vz.eingetragenMin)}</span></section>` : ''}`;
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
