// Absence as a period (F-38) and booking for another person (F-37). One card, used on the screen
// "Tag" (own data) and in the person view of the Leitung (with the list of the person's absences).
import { $, esc, tip, status } from './ui.js';
import { ARTEN, ABWESENHEIT_ARTEN, zeitraumVorschau, ueberschneidungen, datumDe, SCHLIESSZEIT } from './logik.js';
import { speichereZeitraum, loescheAbwesenheit } from './daten.js';

/**
 * o = { api, personId, holeDaten: () => daten of the person, neuLaden: async (meldung) => reload (gets the success text, so a screen that redraws itself can show it),
 *       vonVorgabe, lesen, mitListe, titel }
 * The card draws itself again after every write with the data `holeDaten` returns then.
 */
export function zeichneZeitraum(el, o) {
  const W = { von: o.vonVorgabe, bis: o.vonVorgabe, art: 'urlaub', aendern: null }; // aendern = ids of the absence being changed
  let bestaetigt = ''; // key of a booking that replaces something and was asked for once

  const dis = o.lesen ? ' disabled' : '';
  const zeilenOhne = (d) => d.abwesenheiten.filter((z) => !(W.aendern ?? []).includes(z.id));
  const bereich = (z) => (z.von === z.bis ? datumDe(z.von) : `${datumDe(z.von)}–${datumDe(z.bis)}`);

  function zeichne(msg = '', msgArt = '') {
    const d = o.holeDaten();
    const liste = [...d.abwesenheiten].sort((a, b) => b.von.localeCompare(a.von));
    el.innerHTML = `
      <h3>${esc(o.titel)}${tip('Urlaub, Krank und Entlastungstag schreiben an Diensttagen das Tagessoll gut, Freizeitausgleich baut Plusstunden ab. Feiertage im Zeitraum werden nicht doppelt gutgeschrieben, Tage ohne Dienst nichts. Bereits eingetragene Abwesenheiten in diesem Zeitraum werden ersetzt; Zeiteinträge bleiben unberührt.', o.titel)}</h3>
      <div class="fields">
        <div><label class="lbl" for="zrVon">Von</label><input type="date" id="zrVon" value="${W.von ?? ''}"${dis}></div>
        <div><label class="lbl" for="zrBis">Bis</label><input type="date" id="zrBis" value="${W.bis ?? ''}"${dis}></div>
        <div class="wide"><label class="lbl" for="zrArt">Art</label><select id="zrArt"${dis}>${[...ABWESENHEIT_ARTEN].map((k) => `<option value="${k}"${k === W.art ? ' selected' : ''}>${ARTEN[k]}</option>`).join('')}</select></div>
      </div>
      <p class="muted" id="zrVorschau" aria-live="polite"></p>
      <div style="margin:12px 0 4px"><button class="btn full" id="zrBuchen"${dis}>${W.aendern ? 'Änderung übernehmen' : 'Zeitraum buchen'}</button>${W.aendern ? '<button class="btn ghost full" id="zrAbbruch" style="margin-top:8px">Abbrechen</button>' : ''}</div>
      <div class="msgline" id="zrMsg" role="status"></div>
      ${o.mitListe ? `<h4 class="sub-h">Gebuchte Abwesenheiten</h4>
      <ul class="hol" id="zrListe">${liste.length ? liste.map((z) => `<li><span>${bereich(z)} · ${ARTEN[z.art] ?? esc(z.art)}${z.notiz === SCHLIESSZEIT ? ' (Schließzeit)' : ''}</span>
        <span class="act"><button class="icon wide" data-zredit="${z.id}" aria-label="Abwesenheit ${datumDe(z.von)} ändern"${dis}>Ändern</button><button class="icon" data-zrdel="${z.id}" aria-label="Abwesenheit ${datumDe(z.von)} löschen"${dis}>×</button></span></li>`).join('') : '<li class="muted">Noch keine Abwesenheit gebucht.</li>'}</ul>` : ''}`;
    status($('#zrMsg', el), msg, msgArt);
    vorschau();
  }

  /** Live line under the form: what the booking means, before anything is written. */
  function vorschau() {
    const d = o.holeDaten();
    const v = zeitraumVorschau(W.von, W.bis, d.dienstplan, d.feiertage, W.art);
    const t = $('#zrVorschau', el);
    if (v.fehler) { t.textContent = W.von && W.bis ? v.fehler : ''; return v; }
    const n = ueberschneidungen(zeilenOhne(d), W.von, W.bis, W.art);
    const mitEintraegen = new Set(d.zeiteintraege.filter((e) => e.datum >= W.von && e.datum <= W.bis).map((e) => e.datum)).size;
    t.textContent = `${v.text}.${n ? ` Ersetzt ${n} bestehende ${n === 1 ? 'Abwesenheit' : 'Abwesenheiten'} in diesem Zeitraum.` : ''}${mitEintraegen ? ` An ${mitEintraegen} ${mitEintraegen === 1 ? 'Tag' : 'Tagen'} stehen schon Zeiteinträge (bleiben erhalten und zählen zusätzlich).` : ''}`;
    return v;
  }

  el.oninput = (e) => {
    if (e.target.id === 'zrVon') { W.von = e.target.value; if (!W.bis || W.bis < W.von) { W.bis = W.von; $('#zrBis', el).value = W.bis; } }
    else if (e.target.id === 'zrBis') W.bis = e.target.value;
    else if (e.target.id === 'zrArt') W.art = e.target.value;
    else return;
    bestaetigt = ''; $('#zrBuchen', el).textContent = W.aendern ? 'Änderung übernehmen' : 'Zeitraum buchen';
    status($('#zrMsg', el), '', ''); vorschau();
  };
  el.onchange = el.oninput;

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = o.holeDaten();
    if (b.id === 'zrAbbruch') { W.aendern = null; zeichne(); }
    else if (b.dataset.zredit) {
      const z = d.abwesenheiten.find((x) => x.id === b.dataset.zredit);
      if (!z) return;
      Object.assign(W, { von: z.von, bis: z.bis, art: z.art, aendern: [z.id] }); bestaetigt = '';
      zeichne('Zeitraum oder Art anpassen und übernehmen.'); $('#zrVon', el).scrollIntoView({ block: 'center' });
    } else if (b.dataset.zrdel) {
      if (b.dataset.sicher !== '1') { // ask first: a booking disappears
        b.dataset.sicher = '1'; b.textContent = 'Löschen?';
        return status($('#zrMsg', el), 'Zum Löschen noch einmal tippen.', '');
      }
      b.disabled = true;
      try { await loescheAbwesenheit(o.api, b.dataset.zrdel); await o.neuLaden('Abwesenheit gelöscht.'); W.aendern = null; zeichne('✓ Abwesenheit gelöscht.', 'ok'); }
      catch (err) { b.disabled = false; status($('#zrMsg', el), err.message, 'bad'); }
    } else if (b.id === 'zrBuchen') {
      const v = vorschau();
      if (v.fehler) return status($('#zrMsg', el), v.fehler, 'bad');
      const n = ueberschneidungen(zeilenOhne(d), W.von, W.bis, W.art);
      const schluessel = `${W.von}|${W.bis}|${W.art}`;
      if (n && bestaetigt !== schluessel) { // replacing bookings needs a second tap
        bestaetigt = schluessel; b.textContent = 'Ja, ersetzen und buchen';
        return status($('#zrMsg', el), `${n} bestehende ${n === 1 ? 'Abwesenheit wird' : 'Abwesenheiten werden'} ersetzt. Zum Bestätigen noch einmal tippen.`, '');
      }
      b.disabled = true; status($('#zrMsg', el), 'Buche …', '');
      try {
        await speichereZeitraum(o.api, o.personId, W.von, W.bis, W.art, d.abwesenheiten, W.aendern ?? []);
        const text = `${ARTEN[W.art]} gebucht.`;
        await o.neuLaden(text);
        W.aendern = null; bestaetigt = '';
        zeichne(`✓ ${text}`, 'ok');
      } catch (err) { b.disabled = false; status($('#zrMsg', el), err.message, 'bad'); }
    }
  };
  zeichne();
}
