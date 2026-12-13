// Browser run for the Leitung screens in demo mode (not part of `npm test`: needs Chrome).
//   node web/tests/leitung-ablauf.mjs            (CHROME=/path/to/chrome to override the default)
// Covers the sequence that once broke: save something -> switch the person's tabs -> press the
// buttons of the lists. Every step must leave the screen usable and raise no script error.
import { starte } from './browser-harness.mjs';
const { schritt, ende } = await starte('demo=leitung&heute=2026-12-10', 9344);
const personOffen = "c('[data-tab=leitung]');await w(400);if(!document.querySelector('[data-sub]')) c('[data-id]');await w(300);";
const inhaltDa = "!!document.querySelector('#detailCol .card, #detailCol .seg')";

await schritt('Person öffnen', personOffen, "!!document.querySelector('[data-sub=woche]')");
await schritt('Schließzeit buchen (zwei Tipps)', "c('[data-tab=leitung]');await w(300);set('#szVon','2027-02-01');set('#szBis','2027-02-05');c('#szBtn');await w(200);c('#szBtn');await w(900)", "document.querySelectorAll('#szListe li [data-szedit]').length===1");
await schritt('danach Reiter Woche', "c('[data-sub=woche]');await w(300)", inhaltDa);
await schritt('danach Reiter Monat', "c('[data-sub=monat]');await w(300)", inhaltDa);
await schritt('danach Reiter Abwesenheit', "c('[data-sub=abw]');await w(300)", "!!document.querySelector('#zrBuchen')");
await schritt('Schließzeit „Ändern“', "c('[data-tab=leitung]');await w(300);c('[data-szedit=\"0\"]');await w(200)", "document.querySelector('#szBtn').textContent.includes('Änderung')");
await schritt('Schließzeit ändern speichern', "set('#szBis','2027-02-06');c('#szBtn');await w(200);c('#szBtn');await w(900)", "document.querySelector('#szListe li').textContent.includes('06.02.2027')");
await schritt('Schließzeit löschen', "c('[data-szdel=\"0\"]');await w(200);c('[data-szdel=\"0\"]');await w(900)", "!document.querySelector('#szListe [data-szdel]')");
await schritt('Feiertag speichern, dann Reiter', "set('#fhDatum','2027-05-05');set('#fhName','Testfeiertag');c('#fhAdd');await w(900);c('[data-sub=woche]');await w(300)", inhaltDa);
await schritt('Feiertag löschen, dann Reiter', "c('[data-tab=leitung]');await w(300);document.querySelector('[data-fh]').click();await w(900);c('[data-sub=monat]');await w(300)", inhaltDa);
await schritt('Feiertage vorschlagen und übernehmen', "set('#fvJahr','2028');set('#fvLand','SN');c('#fvBtn');await w(300);c('#fvUebernehmen');await w(1500);c('[data-sub=woche]');await w(300)", inhaltDa);
await schritt('Abwesenheit buchen, dann Reiter, Ändern, Löschen', "c('[data-sub=abw]');await w(300);set('#zrVon','2027-06-07');set('#zrBis','2027-06-09');c('#zrBuchen');await w(900);c('[data-sub=woche]');await w(300);c('[data-sub=abw]');await w(300);c('[data-zredit]');await w(300);c('#zrAbbruch');await w(200);c('[data-zrdel]');await w(200);c('[data-zrdel]');await w(900)", "!!document.querySelector('#zrBuchen')");
await schritt('stammdaten speichern, dann Reiter', "c('[data-sub=stamm]');await w(300);c('#fSave');await w(1200);c('[data-sub=woche]');await w(300)", inhaltDa);

ende();
