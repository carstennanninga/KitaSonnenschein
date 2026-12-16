// Browser run for the staff screens at phone width (demo mode, not part of `npm test`: needs Chrome).
//   node web/tests/tag-ablauf.mjs
// Checks what only shows in a browser: the block type select stays the same element (iOS keeps its
// picker open when it is replaced), the reason field toggles, date fields stay inside the card,
// the "Mein Konto" page, and the Monatsbogen without sideways scrolling.
import { starte } from './browser-harness.mjs';
const { schritt, ende } = await starte('demo=mitarbeitende&heute=2026-12-10', 9345, 360);

await schritt('Art-Auswahl bleibt dasselbe Element, Begründungsfeld erscheint', "window.__sel=document.querySelector('#a0');set('#a0','verfuegungszeit');await w(200)", "document.querySelector('#a0')===window.__sel&&document.querySelector('#a0').value==='verfuegungszeit'&&!document.querySelector('#nw0').hidden");
await schritt('Begründung tippen, Art zurück auf Kernzeit: Feld bleibt, solange ein Text da ist', "set('#n0','Elterngespräche');set('#a0','kernzeit');await w(200)", "document.querySelector('#a0')===window.__sel&&!document.querySelector('#nw0').hidden");
await schritt('Begründung leeren und Feld verlassen: Feld verschwindet', "set('#n0','');document.querySelector('#n0').dispatchEvent(new FocusEvent('focusout',{bubbles:true,relatedTarget:null}));await w(100)", "document.querySelector('#nw0').hidden&&document.querySelector('#a0')===window.__sel");
await schritt('Zeitraum buchen ist eingeklappt', "await w(10)", "!document.querySelector('#zrBox').open");
await schritt('Zeitraum buchen: Von/Bis liegen innerhalb der Karte, keine Seitwärtsscrollbar', "document.querySelector('#zrBox').open=true;document.querySelector('#zrWurzel').scrollIntoView();await w(200)", "(()=>{const k=document.querySelector('#zrWurzel').getBoundingClientRect();return ['#zrVon','#zrBis'].every(s=>{const r=document.querySelector(s).getBoundingClientRect();return r.left>=k.left&&r.right<=k.right+0.5})&&document.documentElement.scrollWidth<=innerWidth})()");
await schritt('Mein Konto öffnet über den Avatar, mit Daten, Passwortabschnitt und Zurück', "c('#avatar');await w(400)", "document.querySelector('#titel').textContent==='Mein Konto'&&/Meine Daten/.test(document.body.innerText)&&/E-Mail/.test(document.body.innerText)&&/Passwort ändern/.test(document.body.innerText)&&!!document.querySelector('#pwZurueck')&&document.querySelector('#avatar').hidden");
await schritt('Zurück führt in die App', "c('#pwZurueck');await w(800)", "document.querySelector('#titel').textContent!=='Mein Konto'&&!!document.querySelector('[data-tab=monat]')");
await schritt('Monat: Stundenkonto als Hauptzahl, genau ein (i) auf der Seite', "c('[data-tab=monat]');await w(400)", "/Stundenkonto/.test(document.querySelector('.res .big').innerText)&&document.querySelectorAll('#inhalt .tip').length===1&&/Stand heute, mit Übertrag/.test(document.querySelector('.res .stand').innerText)");
await schritt('Monatsbogen: Karten statt Tabelle, 16 px, kein Seitwärtsscrollen', "c('[data-tab=monat]');await w(400);c('#drucken');await w(400)", "(()=>{const s=document.querySelector('#sheet');const dd=document.querySelector('.tk-zahlen dd');const t=document.querySelector('table.tage');return getComputedStyle(t).display==='none'&&document.querySelectorAll('.tk').length>=28&&parseFloat(getComputedStyle(dd).fontSize)>=16&&s.scrollWidth<=s.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth})()");
await schritt('Monatsbogen: Knöpfe untereinander und innerhalb des Blattes', "await w(50)", "(()=>{const b=[...document.querySelectorAll('.sheet .bar .btn')];const s=document.querySelector('#sheet').getBoundingClientRect();return b.length===2&&b.every(x=>{const r=x.getBoundingClientRect();return r.left>=s.left&&r.right<=s.right+0.5&&r.height>=44})})()");
ende();
