// Screen "Monat": month totals, carry-over, balance, plus-hours hint and remaining vacation.
import { tip, dauer, saldo, klasse, hideTip } from './ui.js';
import { addMonate, monatsName, monatNurName, tageText } from './logik.js';
import { monatsModell } from './modelle.js';
import { oeffneBogen } from './druck.js';

/** subj = { profil, daten }, st = { datum } (first of the month is enough) */
export function renderMonat(el, ctx, subj, st) {
  const zeichne = () => {
    hideTip();
    const m = monatsModell(subj.daten, subj.profil, st.datum, ctx.heute, ctx.grenzeMin);
    const name = monatNurName(st.datum);
    const grenzeText = dauer(ctx.grenzeMin * 60 * 420);
    const spaetesterMonat = addMonate(ctx.heute.slice(0, 7) + '-01', 0);
    el.innerHTML = `
      <div class="navrow">
        <button class="icon" id="prev" aria-label="Vorheriger Monat">‹</button>
        <strong aria-live="polite">${monatsName(st.datum)}</strong>
        <button class="icon" id="next" aria-label="Nächster Monat"${st.datum.slice(0, 7) >= spaetesterMonat.slice(0, 7) ? ' disabled' : ''}>›</button>
      </div>
      <dl class="kv" style="margin-top:8px">
        <dt>Soll${m.laufend ? ' bis heute' : ''}</dt><dd>${dauer(m.sollTick)}</dd>
        <dt>Ist</dt><dd>${dauer(m.istTick)}</dd>
        <dt>Plus/Minus im Monat</dt><dd class="${klasse(m.monatSaldoTick)}">${saldo(m.monatSaldoTick)}</dd>
        <dt>${m.uebertragAusStart ? 'Startsaldo' : `Übertrag bis Ende ${monatNurName(addMonate(st.datum, -1))}`}${tip('Saldo bis zum Vormonat. Wird bei jeder Änderung neu aus allen Einträgen berechnet, es gibt keinen Monatsabschluss.', 'Übertrag')}</dt>
        <dd class="${klasse(m.uebertragTick)}">${saldo(m.uebertragTick)}</dd>
      </dl>
      <div class="res"><div class="big"><span>${m.laufend ? 'Saldo heute' : `Saldo Ende ${name}`}${tip('Übertrag plus Plus/Minus dieses Monats. Im laufenden Monat bis heute, danach der Übertrag in den nächsten Monat.', 'Saldo')}</span><strong class="${klasse(m.saldoTick)}" id="saldo">${saldo(m.saldoTick)}</strong></div></div>
      <div class="hintrow ${m.hinweis ? 'on' : 'off'}" id="hinweis">${m.hinweis
        ? `<span>⚠ Ab ${grenzeText} h Plus erreicht</span>${tip('Bitte ein Gespräch führen, wie die Plusstunden durch freie Tage abgebaut werden. Die Grenze stellt die Leitung ein.', 'Hinweis')}`
        : `<span>Kein Hinweis (Grenze ${grenzeText} h)</span>`}</div>
      <strong>Urlaub ${m.von.slice(0, 4)}</strong>
      <dl class="kv" style="margin-top:6px">
        <dt>Anspruch</dt><dd>${m.urlaub ? `${tageText(m.urlaub.anspruch)} Tage` : '–'}</dd>
        <dt>Genommen</dt><dd>${m.urlaub ? `${tageText(m.urlaub.genommen)} Tage` : '–'}</dd>
        <dt>Resturlaub${tip('Anspruch minus genommene Urlaubstage des Jahres. Zählt nur Urlaub an Diensttagen, nicht an Feiertagen. Krank und Entlastungstag zählen nicht.', 'Resturlaub')}</dt><dd>${m.urlaub ? `${tageText(m.urlaub.rest)} Tage` : '–'}</dd>
      </dl>
      <div style="margin-top:14px"><button class="btn ghost full" id="drucken">Monatsbogen drucken</button></div>`;
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.id === 'prev') { st.datum = addMonate(st.datum, -1); zeichne(); }
    else if (b.id === 'next') { st.datum = addMonate(st.datum, 1); zeichne(); }
    else if (b.id === 'drucken') oeffneBogen(ctx, subj, st.datum);
  };
  zeichne();
}
