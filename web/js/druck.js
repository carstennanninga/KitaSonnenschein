// Monatsbogen: print preview in an overlay; the browser's print dialog saves it as PDF.
import { $, esc, dauer, saldo } from './ui.js';
import { bogenModell } from './modelle.js';
import { monatsName, datumDe, heuteIso, wochentagKurz, datumKurz } from './logik.js';

export function oeffneBogen(ctx, subj, datum) {
  const { zeilen, monat: m } = bogenModell(subj.daten, subj.profil, datum, ctx.heute, ctx.grenzeMin, ctx.verfall);
  const p = subj.profil;
  const zeile = (z) => `<tr><td><span class="d-kurz">${wochentagKurz(z.datum)} ${datumKurz(z.datum)}</span><span class="d-voll">${z.label}</span></td><td>${esc(z.zeiten)}</td>
    <td class="num">${z.zaehlt && z.bil.pauseAbzugTick ? dauer(z.bil.pauseAbzugTick) : '–'}</td>
    <td class="num">${z.zaehlt ? dauer(z.bil.istTick) : '–'}</td><td class="num">${z.zaehlt ? dauer(z.bil.sollTick) : '–'}</td>
    <td class="num">${z.zaehlt ? saldo(z.bil.saldoTick) : '–'}</td></tr>`;
  $('#sheet').innerHTML = `
    <div class="bar"><button class="btn ghost" id="closePrint">Schließen</button><button class="btn" id="doPrint">Drucken / als PDF sichern</button></div>
    <h2 style="margin:0">Monatsbogen Arbeitszeit</h2>
    <p style="margin:2px 0 8px"><strong>${esc(p.vorname)} ${esc(p.nachname)}</strong> · ${monatsName(datum)}${m.laufend ? ' (Stand bis heute)' : ''}</p>
    <p class="wischen">Tabelle seitlich wischen.</p>
    <table class="tage"><thead><tr><th>Datum</th><th>Zeiten / Art</th><th class="num">Pause</th><th class="num">Ist</th><th class="num">Soll</th><th class="num">+/−</th></tr></thead>
    <tbody>${zeilen.map(zeile).join('')}</tbody></table>
    <table><tbody>
      <tr><th>Soll${m.laufend ? ' bis heute' : ''}</th><td class="num">${dauer(m.sollTick)}</td><th>Ist</th><td class="num">${dauer(m.istTick)}</td></tr>
      <tr><th>Plus/Minus im Monat</th><td class="num">${saldo(m.monatSaldoTick)}</td><th>${m.uebertragAusStart ? 'Startsaldo' : 'Übertrag Vormonat'}</th><td class="num">${saldo(m.uebertragTick)}</td></tr>
      <tr><th colspan="3">Saldo ${m.laufend ? 'heute' : 'Ende des Monats'}</th><td class="num"><strong>${saldo(m.saldoTick)}</strong></td></tr>
    </tbody></table>
    <p class="mute">Ausdruck vom ${datumDe(heuteIso())}. Der digitale Stand ist führend, dieser Ausdruck ist eine Kopie. „Pause“ ist der automatisch abgezogene Teil.</p>
    <div class="sig"><div>Unterschrift Beschäftigte/r</div><div>Unterschrift Leitung</div></div>`;
  $('#printOverlay').classList.add('open');
  $('#closePrint').focus();
}

export function initDruck() {
  $('#sheet').addEventListener('click', (e) => {
    if (e.target.id === 'closePrint') $('#printOverlay').classList.remove('open');
    if (e.target.id === 'doPrint') window.print();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#printOverlay').classList.remove('open'); });
}
