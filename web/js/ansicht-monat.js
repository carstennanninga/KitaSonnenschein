// Screen "Monat": month totals, carry-over, balance, plus-hours hint and remaining vacation.
import { tip, dauer, saldo, klasse, hideTip } from './ui.js';
import { addMonate, monatsName, monatNurName, tageText, tageWort, datumKurz } from './logik.js';
import { monatsModell } from './modelle.js';
import { oeffneBogen } from './druck.js';
import { zeigeHistorie } from './historie.js';

/** subj = { profil, daten }, st = { datum } (first of the month is enough) */
export function renderMonat(el, ctx, subj, st) {
  // own history only (F-20): on the staff tab "Monat", not when the Leitung looks at somebody else
  const eigeneHistorie = ctx.state.tab === 'monat' && subj.profil.id === ctx.profil.id && ctx.profil.rolle !== 'traeger';
  st.histGruppe ??= 'eintraege';
  const zeichne = () => {
    hideTip();
    const m = monatsModell(subj.daten, subj.profil, st.datum, ctx.heute, ctx.grenzeMin, ctx.verfall);
    const name = monatNurName(st.datum);
    const grenzeText = dauer(ctx.grenzeMin * 60 * 420);
    const spaetesterMonat = addMonate(ctx.heute.slice(0, 7) + '-01', 0);
    el.innerHTML = `
      <section class="card"><div class="navrow">
        <button class="icon" id="prev" aria-label="Vorheriger Monat">‹</button>
        <strong aria-live="polite">${monatsName(st.datum)}</strong>
        <button class="icon" id="next" aria-label="Nächster Monat"${st.datum.slice(0, 7) >= spaetesterMonat.slice(0, 7) ? ' disabled' : ''}>›</button>
      </div></section>
      <section class="card"><dl class="kv">
        <dt>Soll${m.laufend ? ' bis heute' : ''}</dt><dd>${dauer(m.sollTick)}</dd>
        <dt>Ist</dt><dd>${dauer(m.istTick)}</dd>
        <dt>Plus/Minus im Monat</dt><dd class="${klasse(m.monatSaldoTick)}">${saldo(m.monatSaldoTick)}</dd>
        <dt>${m.uebertragAusStart ? 'Startsaldo' : `Übertrag bis Ende ${monatNurName(addMonate(st.datum, -1))}`}${tip('Saldo bis zum Vormonat. Wird bei jeder Änderung neu aus allen Einträgen berechnet, es gibt keinen Monatsabschluss.', 'Übertrag')}</dt>
        <dd class="${klasse(m.uebertragTick)}">${saldo(m.uebertragTick)}</dd>
      </dl></section>
      <section class="card res"><div class="big solo"><span>${m.laufend ? 'Saldo heute' : `Saldo Ende ${name}`}${tip('Übertrag plus Plus/Minus dieses Monats. Im laufenden Monat bis heute, danach der Übertrag in den nächsten Monat.', 'Saldo')}</span><strong class="${klasse(m.saldoTick)}" id="saldo">${saldo(m.saldoTick)}</strong></div></section>
      <div class="hintrow ${m.hinweis ? 'on' : 'off'}" id="hinweis">${m.hinweis
        ? `<span>⚠ Ab ${grenzeText} h Plus erreicht</span>${tip('Bitte ein Gespräch führen, wie die Plusstunden durch freie Tage abgebaut werden. Die Grenze stellt die Leitung ein.', 'Hinweis')}`
        : `<span>Kein Hinweis (Grenze ${grenzeText} h)</span>`}</div>
      <section class="card"><h3>Urlaub ${m.von.slice(0, 4)}</h3>
      <dl class="kv">
        <dt>Anspruch</dt><dd>${m.urlaub ? `${tageText(m.urlaub.anspruch)} ${tageWort(m.urlaub.anspruch)}` : '–'}</dd>
        <dt>Genommen</dt><dd>${m.urlaub ? `${tageText(m.urlaub.genommen)} ${tageWort(m.urlaub.genommen)}` : '–'}</dd>
        <dt>Resturlaub${tip('Anspruch plus Übertrag aus dem Vorjahr minus genommene Urlaubstage. Genommener Urlaub verbraucht zuerst den Übertrag. Übertrag, der bis zum Stichtag nicht genommen ist, verfällt. Zählt nur Urlaub an Diensttagen, nicht an Feiertagen. Krank und Entlastungstag zählen nicht.', 'Resturlaub')}</dt><dd>${m.urlaub ? `${tageText(m.urlaub.rest)} ${tageWort(m.urlaub.rest)}` : '–'}</dd>
      </dl>${m.urlaubUebertrag ? `<p class="urlaubhinweis">Resturlaub: ${tageText(m.urlaub.rest)} (davon ${tageText(m.urlaubUebertrag.tage)} aus Vorjahr, verfällt am ${datumKurz(m.urlaubUebertrag.verfallDatum)})</p>` : ''}</section>
      <button class="btn ghost full" id="drucken">Monatsbogen drucken</button>
      ${eigeneHistorie ? '<div id="histWurzel"></div>' : ''}`;
    if (eigeneHistorie) zeigeHistorie(el.querySelector('#histWurzel'), ctx, subj.profil.id, st);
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
