// Leitung editor "Für Eltern: Öffnungszeiten und Ausfälle" (F-36). Own file so the big Leitung screen stays small.
// The Traeger sees everything but every input is disabled (RLS enforces this in the database as well).
import { $, esc, status } from './ui.js';
import { AUSFALL_ARTEN, normalisiereWoche, pruefeOeffnungszeile, pruefeAusfall, zeitraumText } from './oeffnung.js';

const WOCHE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** Section HTML; the content is filled by zeigeOeffnungPflege(). */
export const oeffnungPflegeHtml = () => '<section class="card oeffpflege" id="oeffBox" style="margin-top:16px"><p class="muted">Lade …</p></section>';

export async function zeigeOeffnungPflege(box, ctx, nurLesen) {
  const dis = nurLesen ? ' disabled' : '';
  let zeiten, ausfaelle;
  try {
    [zeiten, ausfaelle] = await Promise.all([
      ctx.api.liste('oeffnungszeiten', { order: 'wochentag' }),
      ctx.api.liste('ausfaelle', { order: 'von' }),
    ]);
  } catch (e) {
    box.innerHTML = `<h3>Für Eltern: Öffnungszeiten und Ausfälle</h3><p class="minus" role="alert">${esc(e.message)}</p>`;
    return;
  }
  const woche = normalisiereWoche(zeiten);
  let bearbeite = null; // id of the closure that is being edited
  box.innerHTML = `
    <h3>Für Eltern: Öffnungszeiten und Ausfälle</h3>
    <p class="muted" style="margin:0 0 12px">Das ist öffentlich sichtbar (Widget und Anmeldeseite). Bitte keine Namen oder Krankheitsangaben eintragen.</p>
    <h4 class="sub-h" style="margin-top:0">Öffnungszeiten</h4>
    <div class="oeffzeilen">${woche.map((z) => `
      <div class="oeffzeile" data-w="${z.wochentag}">
        <span class="oeffwt">${WOCHE_LANG[z.wochentag - 1]}</span>
        <label class="chk oeffzu"><input type="checkbox" data-zu${z.geschlossen ? ' checked' : ''}${dis}><span>geschlossen</span></label>
        <input type="time" data-von value="${z.von ?? ''}" aria-label="${WOCHE_LANG[z.wochentag - 1]} von"${dis}>
        <input type="time" data-bis value="${z.bis ?? ''}" aria-label="${WOCHE_LANG[z.wochentag - 1]} bis"${dis}>
      </div>`).join('')}</div>
    <div style="margin:12px 0 4px"><button class="btn ghost full" id="oeffSpeichern"${dis}>Öffnungszeiten speichern</button></div>
    <div class="msgline" id="oeffMsg" role="status"></div>
    <h4 class="sub-h">Ausfälle und Hinweise</h4>
    <div class="fields">
      <div><label class="lbl" for="afVon">Von</label><input type="date" id="afVon"${dis}></div>
      <div><label class="lbl" for="afBis">Bis</label><input type="date" id="afBis"${dis}></div>
      <div class="wide"><label class="lbl" for="afArt">Art</label><select id="afArt"${dis}>${Object.entries(AUSFALL_ARTEN).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="wide"><label class="lbl" for="afText">Kurzer Text (z. B. „Schließtag Teamfortbildung“)</label><input type="text" id="afText" maxlength="200"${dis}></div>
    </div>
    <div class="two" style="margin:12px 0 4px"><button class="btn full" id="afSpeichern"${dis}>Eintrag speichern</button><button class="btn ghost full" id="afAbbrechen" disabled>Abbrechen</button></div>
    <div class="msgline" id="afMsg" role="status"></div>
    <ul class="hol" id="afListe"></ul>`;

  const meldung = (id, text, art) => status($(id, box), text, art);
  const zeichneListe = () => {
    const liste = [...ausfaelle].sort((a, b) => b.von.localeCompare(a.von));
    $('#afListe', box).innerHTML = liste.length ? liste.map((a) => `<li><span>${zeitraumText(a)} · ${AUSFALL_ARTEN[a.art]} · ${esc(a.text)}</span>
      <span class="act"><button class="icon wide" data-afedit="${a.id}" aria-label="Eintrag ${zeitraumText(a)} ändern"${dis}>Ändern</button><button class="icon" data-afdel="${a.id}" aria-label="Eintrag ${zeitraumText(a)} löschen"${dis}>×</button></span></li>`).join('')
      : '<li class="muted">Keine Ausfälle eingetragen.</li>';
  };
  const leereFormular = () => {
    bearbeite = null;
    for (const id of ['#afVon', '#afBis', '#afText']) $(id, box).value = '';
    $('#afArt', box).value = 'geschlossen';
    $('#afSpeichern', box).textContent = 'Eintrag speichern';
    $('#afAbbrechen', box).disabled = true;
  };
  const zeitenSync = (zeile) => {
    const zu = $('[data-zu]', zeile).checked;
    $('[data-von]', zeile).disabled = zu || nurLesen;
    $('[data-bis]', zeile).disabled = zu || nurLesen;
  };
  box.querySelectorAll('.oeffzeile').forEach(zeitenSync);
  zeichneListe();

  box.onchange = (e) => { const z = e.target.closest('.oeffzeile'); if (z && e.target.matches('[data-zu]')) zeitenSync(z); };
  box.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.id === 'oeffSpeichern') {
      const zeilen = [...box.querySelectorAll('.oeffzeile')].map((z) => {
        const w = Number(z.dataset.w), geschlossen = $('[data-zu]', z).checked;
        return { wochentag: w, geschlossen, von: geschlossen ? null : $('[data-von]', z).value || null, bis: geschlossen ? null : $('[data-bis]', z).value || null };
      });
      for (const z of zeilen) { const f = pruefeOeffnungszeile(z, z.wochentag); if (f) return meldung('#oeffMsg', f, 'bad'); }
      b.disabled = true;
      try { await ctx.api.upsert('oeffnungszeiten', zeilen, 'wochentag'); meldung('#oeffMsg', '✓ Öffnungszeiten gespeichert.', 'ok'); }
      catch (err) { meldung('#oeffMsg', err.message, 'bad'); }
      b.disabled = false;
    } else if (b.id === 'afSpeichern') {
      const werte = { von: $('#afVon', box).value, bis: $('#afBis', box).value, art: $('#afArt', box).value, text: $('#afText', box).value.trim() };
      const f = pruefeAusfall(werte);
      if (f) return meldung('#afMsg', f, 'bad');
      b.disabled = true;
      try {
        if (bearbeite) {
          const neu = await ctx.api.aendern('ausfaelle', bearbeite, werte);
          ausfaelle = ausfaelle.map((a) => (a.id === bearbeite ? neu : a));
        } else {
          ausfaelle = [...ausfaelle, ...(await ctx.api.einfuegen('ausfaelle', [werte]))];
        }
        leereFormular(); zeichneListe(); meldung('#afMsg', '✓ Eintrag gespeichert.', 'ok');
      } catch (err) { meldung('#afMsg', err.message, 'bad'); }
      b.disabled = false;
    } else if (b.id === 'afAbbrechen') {
      leereFormular(); meldung('#afMsg', '', '');
    } else if (b.dataset.afedit) {
      const a = ausfaelle.find((x) => x.id === b.dataset.afedit);
      if (!a) return;
      bearbeite = a.id;
      $('#afVon', box).value = a.von; $('#afBis', box).value = a.bis; $('#afArt', box).value = a.art; $('#afText', box).value = a.text;
      $('#afSpeichern', box).textContent = 'Änderung speichern';
      $('#afAbbrechen', box).disabled = false;
      $('#afText', box).focus();
      meldung('#afMsg', 'Bitte ändern und speichern.', '');
    } else if (b.dataset.afdel) {
      if (b.dataset.sicher !== '1') { // ask first, same two taps as for closing times and absences
        const z = ausfaelle.find((x) => x.id === b.dataset.afdel);
        b.dataset.sicher = '1'; b.textContent = 'Löschen?';
        return meldung('#afMsg', `${z ? zeitraumText(z) : 'Eintrag'} löschen? Zum Bestätigen noch einmal tippen.`, '');
      }
      b.disabled = true;
      try {
        await ctx.api.loeschen('ausfaelle', b.dataset.afdel);
        ausfaelle = ausfaelle.filter((a) => a.id !== b.dataset.afdel);
        if (bearbeite === b.dataset.afdel) leereFormular();
        zeichneListe(); meldung('#afMsg', '✓ Eintrag gelöscht.', 'ok');
      } catch (err) { b.disabled = false; meldung('#afMsg', err.message, 'bad'); }
    }
  };
}
