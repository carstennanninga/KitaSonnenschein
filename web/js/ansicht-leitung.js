// Screens for Leitung and Traeger: list of all employees with balance and notice limit,
// Stammdaten with change history, week/month of a person, Monatsbogen, holidays.
// The Traeger sees everything but every input is disabled (RLS enforces this in the database too).
import { $, esc, tip, dauer, saldo, klasse, status, hideTip } from './ui.js';
import {
  WOCHENTAGE, parseMinuten, parseTage, parseStichtag, stichtagText, minutenText, minutenSaldoText, tageText, addMonate, datumDe, beschreibeAenderung, gruppiereSchliesszeiten,
} from './logik.js';
import { saldoHeute, hatHinweis, stammdatenAktuell, tagessollTick, offeneTageInfo, istAusgeschieden, endsaldoPerson } from './modelle.js';
import { offenKurz } from './offene-tage.js';
import { ladeAlle, ladeHistorie, speichereStammdaten, speichereGrenze, speichereVerfall, speichereFeiertag, loescheFeiertag, speichereSchliesszeit, loescheSchliesszeit } from './daten.js';
import { feiertageFuer, LAENDER } from './feiertage.js';
import { renderWoche } from './ansicht-woche.js';
import { renderMonat } from './ansicht-monat.js';
import { oeffneBogen } from './druck.js';
import { renderKontoNeu, renderKontoPerson } from './ansicht-konten.js';
import { oeffnungPflegeHtml, zeigeOeffnungPflege } from './oeffnung-pflege.js';
import { zeichneZeitraum } from './abwesenheit-zeitraum.js';

export async function renderLeitung(el, ctx) {
  const L = (ctx.state.leitung ??= { view: 'liste', id: null, sub: 'stamm', filter: 'alle', histGruppe: 'stamm' });
  const nurLesen = ctx.profil.rolle === 'traeger';
  if (!ctx.alle) {
    el.innerHTML = '<p class="muted pad" role="status">Lade Beschäftigte …</p>';
    try { ctx.alle = await ladeAlle(ctx.api); } catch (e) { el.innerHTML = `<p class="minus pad" role="alert">${esc(e.message)}</p>`; return; }
  }
  el.innerHTML = `<div class="split" id="split" data-view="${L.view}"><div class="col-list" id="listCol"></div><div class="col-detail" id="detailCol"></div></div>`;
  zeigeListe($('#listCol', el), ctx, L, nurLesen);
  zeigePerson($('#detailCol', el), ctx, L, nurLesen);
  zeigeAnsicht(L.view, ctx, L);
}

const wurzel = () => $('#inhalt');
/**
 * After every write: reload the own data first (ctx.neuLaden also clears ctx.alle), then load
 * everybody again and redraw. The order matters: clearing ctx.alle after the redraw left the
 * sub tabs and buttons of the open person without data (TypeError).
 */
async function neuRendern(ctx) {
  const y = scrollY; // the "Lade …" placeholder collapses the page; without this the view jumps to the top and the success message is out of sight
  await ctx.neuLaden();
  ctx.alle = null;
  await renderLeitung(wurzel(), ctx);
  scrollTo({ top: y, left: 0, behavior: 'instant' });
}
const initialen = (p) => `${p.vorname?.[0] ?? ''}${p.nachname?.[0] ?? ''}`.toUpperCase();
/** Switch between list and detail (narrow screens show one of them, wide screens both). */
function zeigeAnsicht(view, ctx, L) {
  L.view = view;
  $('#split', wurzel()).dataset.view = view;
  ctx.setzeTitel(null);
  const p = ctx.alle.profile.find((x) => x.id === L.id);
  if (view === 'person' && p) ctx.setzeTitel(`${p.vorname} ${p.nachname}`);
}

// Last chosen state for the holiday suggestion (browser only, no database field).
const letztesLand = () => { try { return localStorage.getItem('kita.feiertageLand') ?? ''; } catch { return ''; } };
// F-32: from the day after the exit date a person is "Ausgeschieden" (readable, but not in the main list).
const ausgeschiedene = (ctx) => ctx.alle.profile.filter((p) => p.rolle !== 'traeger' && istAusgeschieden(p, ctx.heute));
const personen = (ctx) => ctx.alle.profile.filter((p) => p.rolle !== 'traeger' && p.aktiv !== false && !istAusgeschieden(p, ctx.heute));
const stand = (ctx, p) => {
  const daten = ctx.alle.daten.get(p.id);
  const saldoTick = saldoHeute(p, daten, ctx.heute);
  return { saldoTick, hinweis: hatHinweis(saldoTick, ctx.grenzeMin), vertrag: stammdatenAktuell(daten, ctx.heute).vertrag, offen: offeneTageInfo(daten, p, ctx.heute).anzahl };
};

// ---------------------------------------------------------------------------
function zeigeListe(el, ctx, L, nurLesen) {
  hideTip();
  const dis = nurLesen ? ' disabled' : '';
  el.innerHTML = `
    <section class="card">
      <div class="setrow"><label for="grenze" class="lbl">Hinweis ab (Plusstunden)${tip('Ab diesem Saldo erscheint der Hinweis. Vorgabe 40:00, die Leitung kann ihn ändern. Er gilt für alle und erscheint auch in der Monatsansicht der Beschäftigten.', 'Hinweisgrenze')}</label>
        <input type="text" id="grenze" inputmode="numeric" value="${minutenText(ctx.grenzeMin)}" aria-label="Hinweisgrenze in Stunden und Minuten"${dis}>
        <button class="btn ghost" id="grenzeSpeichern"${dis}>Übernehmen</button></div>
      <div class="msgline" id="msg" role="status"></div>
      <div class="setrow"><label for="verfall" class="lbl">Resturlaub verfällt am${tip('Urlaub aus dem Vorjahr, der bis zu diesem Tag nicht genommen ist, verfällt. Vorgabe 31.03. Der Tag selbst zählt noch. Format TT.MM.', 'Verfall Resturlaub')}</label>
        <input type="text" id="verfall" inputmode="numeric" value="${stichtagText(ctx.verfall)}" aria-label="Verfallstag des Resturlaubs, Tag und Monat"${dis}>
        <button class="btn ghost" id="verfallSpeichern"${dis}>Übernehmen</button></div>
      <div class="msgline" id="vmsg" role="status"></div>
    </section>
    ${nurLesen ? '' : '<button class="btn full" id="kNeu" style="margin-bottom:12px">+ Neue Person anlegen</button>'}
    <div class="seg" role="group" aria-label="Filter">
      <button aria-pressed="${L.filter === 'alle'}" data-f="alle">Alle (${personen(ctx).length})</button>
      <button aria-pressed="${L.filter === 'hinweis'}" data-f="hinweis">Mit Hinweis</button></div>
    <ul class="list" id="liste"></ul>
    <details class="ausgeschieden" id="ausBereich"${ausgeschiedene(ctx).length ? '' : ' hidden'}${L.ausOffen ? ' open' : ''}><summary>Ausgeschieden (${ausgeschiedene(ctx).length})</summary>
      <ul class="list" id="listeAus"></ul></details>
    <section class="card" style="margin-top:16px">
      <h3>Feiertage${tip('Ein Feiertag an einem Arbeitstag schreibt das Tagessoll gut, an einem dienstfreien Tag nicht. Die Leitung pflegt die Tage, abhängig vom Bundesland.', 'Feiertage')}</h3>
      <div class="fields"><div><label class="lbl" for="fhDatum">Datum</label><input type="date" id="fhDatum"${dis}></div>
        <div><label class="lbl" for="fhName">Bezeichnung</label><input type="text" id="fhName" maxlength="60"${dis}></div></div>
      <div style="margin:12px 0 4px"><button class="btn ghost full" id="fhAdd"${dis}>Feiertag speichern</button></div>
      <div class="msgline" id="fhMsg" role="status"></div>
      <ul class="hol" id="fhListe"></ul>
      <h4 class="sub-h">Feiertage vorschlagen${tip('Die App berechnet die gesetzlichen Feiertage des Bundeslands für das Jahr. Regionale Feiertage einzelner Gemeinden sind nicht dabei. Bitte prüfen, dann die gewünschten übernehmen. Schon eingetragene Tage werden nicht doppelt angelegt.', 'Feiertage vorschlagen')}</h4>
      <div class="fields"><div><label class="lbl" for="fvJahr">Jahr</label><input type="text" inputmode="numeric" id="fvJahr" maxlength="4" value="${Number(ctx.heute.slice(0, 4)) + 1}"${dis}></div>
        <div><label class="lbl" for="fvLand">Bundesland</label><select id="fvLand"${dis}><option value="">Bitte wählen</option>${LAENDER.map((l) => `<option value="${l.kuerzel}"${l.kuerzel === letztesLand() ? ' selected' : ''}>${l.name}</option>`).join('')}</select></div></div>
      <div style="margin:12px 0 4px"><button class="btn ghost full" id="fvBtn"${dis}>Vorschlagen</button></div>
      <ul class="hol vorschlag" id="fvListe" hidden></ul>
      <div style="margin:12px 0 4px"><button class="btn full" id="fvUebernehmen" hidden${dis}>Ausgewählte übernehmen</button></div>
      <div class="msgline" id="fvMsg" role="status"></div>
    </section>
    <section class="card" style="margin-top:16px">
      <h3>Schließzeiten${tip('Z. B. Sommerferien: einmal für alle Beschäftigten als Urlaub oder Freizeitausgleich eintragen. Bereits eingetragene Abwesenheiten in diesem Zeitraum werden ersetzt; Zeiteinträge bleiben unberührt.', 'Schließzeiten')}</h3>
      <div class="fields"><div><label class="lbl" for="szVon">Von</label><input type="date" id="szVon"${dis}></div>
        <div><label class="lbl" for="szBis">Bis</label><input type="date" id="szBis"${dis}></div>
        <div class="wide"><label class="lbl" for="szArt">Als</label><select id="szArt"${dis}><option value="urlaub">Urlaub</option><option value="freizeitausgleich">Freizeitausgleich</option></select></div></div>
      <div style="margin:12px 0 4px"><button class="btn ghost full" id="szBtn"${dis}>Für alle eintragen</button></div>
      <div class="msgline" id="szMsg" role="status"></div>
      <h4 class="sub-h">Gebuchte Schließzeiten</h4>
      <ul class="hol" id="szListe"></ul>
    </section>
    ${oeffnungPflegeHtml()}`;
  zeigeOeffnungPflege($('#oeffBox', el), ctx, nurLesen);
  const zeichneListe = () => {
    const zeilen = personen(ctx).map((p) => ({ p, ...stand(ctx, p) })).filter((z) => L.filter === 'alle' || z.hinweis);
    $('#liste', el).innerHTML = zeilen.length ? zeilen.map(({ p, saldoTick, hinweis, vertrag, offen }) => `
      <li><button data-id="${p.id}" aria-current="${p.id === L.id}"><span class="avatar" aria-hidden="true">${esc(initialen(p))}</span>
        <span class="who-t"><strong>${esc(p.vorname)} ${esc(p.nachname)}</strong><small>${vertrag ? `${minutenText(vertrag.grundzeit_min + vertrag.vz_min)} h/Woche` : 'noch keine Stammdaten'}${offen ? ` · <span class="offen-n">${offenKurz(offen)}</span>` : ''}</small></span>
        <span class="badge ${hinweis ? 'warn' : klasse(saldoTick)}"${hinweis ? ' title="Hinweisgrenze erreicht"' : ''}>${hinweis ? '⚠ ' : ''}${saldo(saldoTick)}</span></button></li>`).join('')
      : `<li class="none">${L.filter === 'hinweis' ? `Niemand ab ${minutenText(ctx.grenzeMin)} h Plus.` : 'Noch keine Beschäftigten angelegt.'}</li>`;
  };
  const zeichneAus = () => {
    $('#listeAus', el).innerHTML = ausgeschiedene(ctx).map((p) => {
      const end = endsaldoPerson(p, ctx.alle.daten.get(p.id));
      return `<li><button data-id="${p.id}" aria-current="${p.id === L.id}"><span class="avatar" aria-hidden="true">${esc(initialen(p))}</span>
        <span class="who-t"><strong>${esc(p.vorname)} ${esc(p.nachname)}</strong><small>ausgeschieden am ${datumDe(p.austritt)}</small></span>
        <span class="badge ${klasse(end)}" title="Endsaldo zum ${datumDe(p.austritt)}">${saldo(end)}</span></button></li>`;
    }).join('');
  };
  $('#ausBereich', el).ontoggle = (e) => { L.ausOffen = e.target.open; };
  const zeichneFeiertage = () => {
    const f = [...ctx.alle.feiertage].sort((a, b) => b.datum.localeCompare(a.datum));
    $('#fhListe', el).innerHTML = f.length ? f.map((x) => `<li><span>${datumDe(x.datum)} · ${esc(x.bezeichnung)}</span><button class="icon" data-fh="${x.datum}" aria-label="Feiertag ${datumDe(x.datum)} löschen"${dis}>×</button></li>`).join('') : '<li class="muted">Keine Feiertage eingetragen.</li>';
  };
  const schliesszeiten = () => gruppiereSchliesszeiten([...ctx.alle.daten.values()].flatMap((d) => d.abwesenheiten));
  const zeichneSchliesszeiten = () => {
    const g = schliesszeiten();
    $('#szListe', el).innerHTML = g.length ? g.map((x, i) => `<li><span>${datumDe(x.von)}–${datumDe(x.bis)} · ${x.art === 'urlaub' ? 'Urlaub' : 'Freizeitausgleich'} · ${x.personen} ${x.personen === 1 ? 'Person' : 'Personen'}</span>
      <span class="act"><button class="icon wide" data-szedit="${i}" aria-label="Schließzeit ${datumDe(x.von)} ändern"${dis}>Ändern</button><button class="icon" data-szdel="${i}" aria-label="Schließzeit ${datumDe(x.von)} löschen"${dis}>×</button></span></li>`).join('') : '<li class="muted">Noch keine Schließzeit gebucht.</li>';
  };
  zeichneListe(); zeichneAus(); zeichneFeiertage(); zeichneSchliesszeiten();
  const meldung = (id, text, art) => status($(id, el), text, art);
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.f) { L.filter = b.dataset.f; zeigeListe(el, ctx, L, nurLesen); }
    else if (b.id === 'kNeu') {
      L.neu = true; L.id = null;
      zeigeAnsicht('person', ctx, L);
      scrollTo({ top: 0, left: 0, behavior: 'instant' });
      zeichneListe();
      zeigePerson($('#detailCol', wurzel()), ctx, L, nurLesen);
      ctx.setzeTitel('Neue Person');
    }
    else if (b.dataset.id) {
      L.id = b.dataset.id; L.sub = 'stamm'; L.neu = false;
      zeigeAnsicht('person', ctx, L);
      scrollTo({ top: 0, left: 0, behavior: 'instant' });
      zeichneListe(); zeichneAus();
      zeigePerson($('#detailCol', wurzel()), ctx, L, nurLesen);
    }
    else if (b.id === 'grenzeSpeichern') {
      const min = parseMinuten($('#grenze', el).value);
      if (!(min > 0)) return meldung('#msg', 'Bitte als h:mm eingeben, z. B. 40:00.', 'bad');
      try { await speichereGrenze(ctx.api, min); ctx.grenzeMin = min; zeigeListe(el, ctx, L, nurLesen); meldung('#msg', `✓ Hinweisgrenze ${minutenText(min)} gespeichert.`, 'ok'); }
      catch (err) { meldung('#msg', err.message, 'bad'); }
    } else if (b.id === 'verfallSpeichern') {
      const md = parseStichtag($('#verfall', el).value);
      if (!md) return meldung('#vmsg', 'Bitte Tag und Monat angeben, z. B. 31.03.', 'bad');
      try { await speichereVerfall(ctx.api, md); ctx.verfall = md; zeigeListe(el, ctx, L, nurLesen); meldung('#vmsg', `✓ Resturlaub verfällt jetzt am ${stichtagText(md)}`, 'ok'); }
      catch (err) { meldung('#vmsg', err.message, 'bad'); }
    } else if (b.id === 'fvBtn') {
      const jahr = Number($('#fvJahr', el).value);
      if (!Number.isInteger(jahr) || jahr < 2000 || jahr > 2100) return meldung('#fvMsg', 'Bitte ein Jahr zwischen 2000 und 2100 angeben.', 'bad');
      const land = $('#fvLand', el).value;
      if (!land) return meldung('#fvMsg', 'Bitte zuerst ein Bundesland wählen.', 'bad');
      try { localStorage.setItem('kita.feiertageLand', land); } catch { /* storage may be blocked; the choice is just not remembered */ }
      const vorhanden = new Set(ctx.alle.feiertage.map((x) => x.datum));
      $('#fvListe', el).innerHTML = feiertageFuer(jahr, land).map((x, i) => `<li><label class="chk"><input type="checkbox" data-fv="${i}" value="${x.datum}"${vorhanden.has(x.datum) ? ' disabled' : ' checked'}><span>${datumDe(x.datum)} · ${esc(x.bezeichnung)}${vorhanden.has(x.datum) ? ' <small class="muted">(schon eingetragen)</small>' : ''}</span></label></li>`).join('');
      $('#fvListe', el).dataset.namen = JSON.stringify(Object.fromEntries(feiertageFuer(jahr, land).map((x) => [x.datum, x.bezeichnung])));
      $('#fvListe', el).hidden = false; $('#fvUebernehmen', el).hidden = false;
      meldung('#fvMsg', 'Bitte prüfen, dann übernehmen.', '');
    } else if (b.id === 'fvUebernehmen') {
      const namen = JSON.parse($('#fvListe', el).dataset.namen ?? '{}');
      const tage = [...el.querySelectorAll('#fvListe input:checked:not(:disabled)')].map((c) => c.value);
      if (!tage.length) return meldung('#fvMsg', 'Nichts ausgewählt.', 'bad');
      b.disabled = true;
      try {
        for (const d of tage) await speichereFeiertag(ctx.api, d, namen[d]);
        await neuRendern(ctx);
        status($('#fvMsg'), `✓ ${tage.length} Feiertag(e) übernommen.`, 'ok');
      } catch (err) { b.disabled = false; meldung('#fvMsg', err.message, 'bad'); }
    } else if (b.dataset.szedit !== undefined) {
      const g = schliesszeiten()[Number(b.dataset.szedit)];
      $('#szVon', el).value = g.von; $('#szBis', el).value = g.bis; $('#szArt', el).value = g.art;
      const knopf = $('#szBtn', el); knopf.dataset.aendern = g.ids.join(','); knopf.dataset.bestaetigen = ''; knopf.textContent = 'Änderung für alle übernehmen';
      meldung('#szMsg', 'Zeitraum oder Art anpassen und übernehmen. Die alte Schließzeit wird dabei ersetzt.', '');
    } else if (b.dataset.szdel !== undefined) {
      const g = schliesszeiten()[Number(b.dataset.szdel)];
      if (b.dataset.sicher !== '1') { // ask first: this removes the booking for everybody
        b.dataset.sicher = '1'; b.textContent = 'Löschen?';
        return meldung('#szMsg', `${datumDe(g.von)}–${datumDe(g.bis)} für ${g.personen} Personen löschen? Zum Bestätigen noch einmal tippen.`, '');
      }
      b.disabled = true;
      try {
        const r = await loescheSchliesszeit(ctx.api, g.ids);
        await neuRendern(ctx);
        status($('#szMsg'), r.fehler.length ? `${r.geloescht} gelöscht, ${r.fehler.length} nicht. Bitte erneut tippen.` : `✓ Schließzeit gelöscht (${r.geloescht} Einträge).`, r.fehler.length ? 'bad' : 'ok');
      } catch (err) { b.disabled = false; meldung('#szMsg', err.message, 'bad'); }
    } else if (b.id === 'szBtn') {
      const von = $('#szVon', el).value, bis = $('#szBis', el).value, art = $('#szArt', el).value;
      if (!von || !bis || bis < von) return meldung('#szMsg', 'Bitte einen Zeitraum angeben (Bis nicht vor Von).', 'bad');
      const ziel = personen(ctx).map((p) => ({ id: p.id, name: `${p.vorname} ${p.nachname}`, abwesenheiten: ctx.alle.daten.get(p.id)?.abwesenheiten ?? [] }));
      const schluessel = `${von}|${bis}|${art}`;
      if (b.dataset.bestaetigen !== schluessel) { // two steps: nobody books a whole team by a slip
        b.dataset.bestaetigen = schluessel;
        b.textContent = 'Ja, jetzt eintragen';
        return meldung('#szMsg', `${datumDe(von)}–${datumDe(bis)} als ${art === 'urlaub' ? 'Urlaub' : 'Freizeitausgleich'} für ${ziel.length} Personen? Zum Bestätigen noch einmal tippen.`, '');
      }
      b.disabled = true; meldung('#szMsg', 'Trage ein …', '');
      try {
        if (b.dataset.aendern) await loescheSchliesszeit(ctx.api, b.dataset.aendern.split(',')); // replace the old period of this closing
        const r = await speichereSchliesszeit(ctx.api, personen(ctx).map((p) => ({ id: p.id, name: `${p.vorname} ${p.nachname}`, abwesenheiten: (ctx.alle.daten.get(p.id)?.abwesenheiten ?? []).filter((x) => !(b.dataset.aendern ?? '').split(',').includes(x.id)) })), von, bis, art);
        await neuRendern(ctx);
        status($('#szMsg'), r.fehler.length ? `${r.geaendert} eingetragen, nicht geklappt bei: ${r.fehler.join(', ')}. Bitte erneut tippen.` : `✓ ${r.geaendert} Person(en) eingetragen.`, r.fehler.length ? 'bad' : 'ok');
      } catch (err) { b.disabled = false; meldung('#szMsg', err.message, 'bad'); }
    } else if (b.id === 'fhAdd') {
      const d = $('#fhDatum', el).value, n = $('#fhName', el).value.trim();
      if (!d || !n) return meldung('#fhMsg', 'Bitte Datum und Bezeichnung angeben.', 'bad');
      try { await speichereFeiertag(ctx.api, d, n); await neuRendern(ctx); status($('#fhMsg'), `✓ ${datumDe(d)} gespeichert.`, 'ok'); }
      catch (err) { meldung('#fhMsg', err.message, 'bad'); }
    } else if (b.dataset.fh) {
      try { await loescheFeiertag(ctx.api, b.dataset.fh); await neuRendern(ctx); status($('#fhMsg'), '✓ Feiertag gelöscht.', 'ok'); }
      catch (err) { meldung('#fhMsg', err.message, 'bad'); }
    }
  };
}

// ---------------------------------------------------------------------------
function zeigePerson(el, ctx, L, nurLesen) {
  hideTip();
  if (L.neu && !nurLesen) {
    // account creation lives in ansicht-konten.js; afterwards the new person opens at the Stammdaten
    const zurListe = () => { L.neu = false; zeigeAnsicht('liste', ctx, L); scrollTo({ top: 0, left: 0, behavior: 'instant' }); };
    renderKontoNeu(el, ctx, { zurueck: zurListe, fertig: async (id) => { L.neu = false; L.id = id; L.sub = 'stamm'; await neuRendern(ctx); zeigeAnsicht('person', ctx, L); } });
    return;
  }
  const p = ctx.alle.profile.find((x) => x.id === L.id);
  if (!p) { el.innerHTML = '<div class="leer">Beschäftigte oder Beschäftigten aus der Liste wählen.</div>'; el.onclick = null; return; }
  const subj = { profil: p, daten: ctx.alle.daten.get(p.id) };
  el.innerHTML = `
    <button class="btn ghost zurueck" id="zurueck">‹ Zurück zur Liste</button>
    ${p.austritt ? `<section class="card endsaldo"><span>Endsaldo zum ${datumDe(p.austritt)}${tip('Saldo bis einschließlich zum Austrittstag. Danach gibt es kein Soll mehr, der Wert ändert sich nicht.', 'Endsaldo')}</span><strong class="${klasse(endsaldoPerson(p, subj.daten))}">${saldo(endsaldoPerson(p, subj.daten))}</strong></section>` : ''}
    <div class="seg ${nurLesen ? 'vier' : 'fuenf'}" role="group" aria-label="Ansicht">
      ${[['stamm', 'Stammdaten'], ['abw', 'Abwesenheit'], ['woche', 'Woche'], ['monat', 'Monat'], ...(nurLesen ? [] : [['konto', 'Konto']])].map(([k, t]) => `<button data-sub="${k}" aria-pressed="${L.sub === k}">${t}</button>`).join('')}
    </div>
    <div id="sub"></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'zurueck') { zeigeAnsicht('liste', ctx, L); scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
    else if (b.dataset.sub) { L.sub = b.dataset.sub; zeigePerson(el, ctx, L, nurLesen); scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
  };
  const sub = $('#sub', el);
  if (L.sub === 'woche') renderWoche(sub, ctx, subj, (L.woche ??= { datum: ctx.heute }));
  else if (L.sub === 'konto' && !nurLesen) renderKontoPerson(sub, ctx, p);
  else if (L.sub === 'abw') {
    sub.innerHTML = '<section class="card" id="zrWurzel"></section>';
    zeichneZeitraum($('#zrWurzel', sub), {
      api: ctx.api, personId: p.id, titel: 'Abwesenheit buchen', vonVorgabe: ctx.heute, mitListe: true, lesen: nurLesen,
      holeDaten: () => ctx.alle.daten.get(p.id),
      neuLaden: async () => { // own data too (a Leitung can book for themselves), then the list with the balances
        await ctx.neuLaden(); ctx.alle = await ladeAlle(ctx.api);
        zeigeListe($('#listCol', wurzel()), ctx, L, nurLesen); // keeps this card (and its message) in place
      },
    });
  } else if (L.sub === 'monat') renderMonat(sub, ctx, subj, (L.monat ??= { datum: `${ctx.heute.slice(0, 7)}-01` }));
  else zeigeStammdaten(sub, ctx, L, subj, nurLesen);
}

function zeigeStammdaten(el, ctx, L, subj, nurLesen) {
  const { profil: p, daten } = subj;
  const { vertrag, tage, zeiten, mehrfach } = stammdatenAktuell(daten, ctx.heute);
  const dis = nurLesen ? ' disabled' : '';
  const v = (x, f) => (vertrag ? f(x) : '');
  el.innerHTML = `
    <section class="card"><h3>Arbeitszeit</h3>
    <div class="fields">
      <div><label class="lbl" for="fGrund">Grundzeit${tip('Feste Stunden pro Woche am Kind, im Format h:mm.', 'Grundzeit')}</label><input type="text" inputmode="numeric" id="fGrund" placeholder="h:mm" value="${v(vertrag?.grundzeit_min, minutenText)}"${dis}></div>
      <div><label class="lbl" for="fVz">Verfügungszeit${tip('VZ: Zeit für Vorbereitung und Besprechung, zählt zum Soll. Format h:mm.', 'Verfügungszeit')}</label><input type="text" inputmode="numeric" id="fVz" placeholder="h:mm" value="${v(vertrag?.vz_min, minutenText)}"${dis}></div>
      <div class="wide"><span class="lbl" id="lblTage">Arbeitstage${tip('Arbeitstage laut Dienstplan, auch Samstag und Sonntag. Daraus wird das Tagessoll berechnet.', 'Arbeitstage')}</span>
        <div class="chips days7" id="fDays" role="group" aria-labelledby="lblTage">${WOCHENTAGE.map((d, i) => `<button class="chip" aria-pressed="${tage[i]}" data-d="${i}"${dis}>${d}</button>`).join('')}</div></div>
      <div class="wide"><span class="lbl">Dienstzeiten${tip('Dienst von–bis je Arbeitstag. Daraus wird der Tag im Eintragen vorbelegt („Wie geplant bestätigen“). Ohne Zeiten bleibt der Tag ein Arbeitstag, aber ohne Vorbelegung.', 'Dienstzeiten')}</span>
        <div class="dienste" id="fDienste">${WOCHENTAGE.map((d, i) => `<div class="dienst" data-w="${i}"${tage[i] ? '' : ' hidden'}><span class="tag">${d}</span><input type="time" id="fDv${i}" aria-label="${d} Dienst von" value="${zeiten[i].beginn}"${dis}><input type="time" id="fDb${i}" aria-label="${d} Dienst bis" value="${zeiten[i].ende}"${dis}>${mehrfach[i] ? '<small class="muted extra">weitere Dienstzeiten bleiben erhalten</small>' : ''}</div>`).join('')}</div>
        <p class="muted hinweis">Leer lassen, wenn der Tag keine feste Dienstzeit hat.</p></div>
    </div>
    <div class="tsoll"><span>Tagessoll<span id="tsTip"></span></span><strong id="fTagessoll" aria-live="polite"></strong></div>
    <div class="fields" style="margin-top:12px">
      <div><label class="lbl" for="fUrlaub">Urlaub (Tage/Jahr)</label><input type="text" inputmode="decimal" id="fUrlaub" placeholder="Tage" value="${vertrag ? tageText(Number(vertrag.urlaubstage_jahr)) : ''}"${dis}></div>
      <div><label class="lbl" for="fAb">Gültig ab${tip('Grundzeit, VZ, Arbeitstage und Urlaub gelten ab diesem Datum. Gerechnet wird je Tag mit den Werten, die an diesem Tag galten; frühere Tage bleiben unverändert.', 'Gültig ab')}</label><input type="date" id="fAb" value="${vertrag ? ctx.heute : p.startdatum}"${dis}></div>
    </div></section>
    <section class="card"><h3>Startwerte</h3>
    <div class="fields">
      <div><label class="lbl" for="fStart">Startsaldo${tip('Übertrag aus den Papierzetteln, mit Vorzeichen, z. B. +1:30.', 'Startsaldo')}</label><input type="text" id="fStart" placeholder="±h:mm" value="${minutenSaldoText(p.startsaldo_min ?? 0)}"${dis}></div>
      <div><label class="lbl" for="fStartDatum">Startdatum${tip('Ab diesem Tag zählt die Erfassung. Davor gilt nur der Startsaldo.', 'Startdatum')}</label><input type="date" id="fStartDatum" value="${p.startdatum}"${dis}></div>
      <div><label class="lbl" for="fAustritt">Austrittsdatum${tip('Letzter Arbeitstag, optional. Ab dem Tag danach gibt es kein Soll mehr, auch keine offenen Tage als Minus. Der Endsaldo steht dann fest, die Person erscheint unter „Ausgeschieden“. Zum Zurücknehmen das Feld leeren. Den Zugang sperrt die Kontenverwaltung.', 'Austrittsdatum')}</label><input type="date" id="fAustritt" value="${p.austritt ?? ''}"${dis}></div>
    </div></section>
    <div class="msgline" id="fMsg" role="status"></div>
    <div class="two einspaltig"><button class="btn" id="fSave"${dis}>Speichern</button><button class="btn ghost" id="fPrint">Monatsbogen drucken</button></div>
    <section class="card" style="margin-top:16px"><h3>Änderungshistorie</h3>
    <div class="seg" role="group" aria-label="Art der Änderungen"><button data-g="stamm" aria-pressed="${L.histGruppe === 'stamm'}">Stammdaten</button><button data-g="eintraege" aria-pressed="${L.histGruppe === 'eintraege'}">Einträge</button></div>
    <ul class="hist" id="fHist"><li class="muted">Lade …</li></ul></section>`;

  const lies = () => {
    const tageAn = [...el.querySelectorAll('#fDays .chip')].map((b) => b.getAttribute('aria-pressed') === 'true');
    const zeitenForm = WOCHENTAGE.map((_, i) => ({ beginn: $(`#fDv${i}`, el).value, ende: $(`#fDb${i}`, el).value }));
    return { grundMin: parseMinuten($('#fGrund', el).value), vzMin: parseMinuten($('#fVz', el).value), tage: tageAn, zeiten: zeitenForm, n: tageAn.filter(Boolean).length };
  };
  const aktualisiereSoll = () => {
    const f = lies();
    const ok = !Number.isNaN(f.grundMin) && !Number.isNaN(f.vzMin) && f.n > 0;
    const t = ok ? tagessollTick(f.grundMin, f.vzMin, f.n) : 0;
    $('#fTagessoll', el).textContent = ok ? dauer(t) : '–';
    $('#tsTip', el).innerHTML = tip(ok ? `(${minutenText(f.grundMin)} + ${minutenText(f.vzMin)}) ÷ ${f.n} Arbeitstage = ${dauer(t)}` : 'Bitte gültige Werte und mindestens einen Arbeitstag angeben.', 'Tagessoll');
  };
  aktualisiereSoll();

  let histZeilen = null;
  const zeichneHist = () => {
    const namen = new Map(ctx.alle.profile.map((x) => [x.id, `${x.vorname} ${x.nachname}`]));
    const zeilen = (histZeilen ?? []).map((h) => ({ h, ...beschreibeAenderung(h) })).filter((z) => z.gruppe === L.histGruppe);
    $('#fHist', el).innerHTML = zeilen.length
      ? zeilen.map(({ h, text }) => `<li><strong>${datumDe(h.geaendert_am.slice(0, 10))}</strong> · ${esc(text)} <span class="muted">(${esc(namen.get(h.geaendert_von) ?? 'unbekannt')})</span></li>`).join('')
      : '<li class="muted">Keine Änderungen.</li>';
  };
  ladeHistorie(ctx.api, p.id).then((z) => { histZeilen = z; zeichneHist(); }).catch((e) => { $('#fHist', el).innerHTML = `<li class="minus">${esc(e.message)}</li>`; });

  el.oninput = (e) => { if (['fGrund', 'fVz'].includes(e.target.id)) aktualisiereSoll(); };
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const msg = (t, a) => status($('#fMsg', el), t, a);
    if (b.dataset.d !== undefined) {
      const an = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', an);
      el.querySelector(`.dienst[data-w="${b.dataset.d}"]`).hidden = !an;
      aktualisiereSoll();
    }
    else if (b.dataset.g) { L.histGruppe = b.dataset.g; el.querySelectorAll('[data-g]').forEach((x) => x.setAttribute('aria-pressed', x === b)); zeichneHist(); }
    else if (b.id === 'fPrint') oeffneBogen(ctx, subj, `${ctx.heute.slice(0, 7)}-01`);
    else if (b.id === 'fSave') {
      const f = lies();
      const urlaub = parseTage($('#fUrlaub', el).value);
      const start = parseMinuten($('#fStart', el).value, { vorzeichen: true });
      const ab = $('#fAb', el).value, startdatum = $('#fStartDatum', el).value, austritt = $('#fAustritt', el).value;
      if ([f.grundMin, f.vzMin, urlaub, start].some(Number.isNaN) || f.n === 0 || !ab || !startdatum) return msg('Bitte Werte prüfen, z. B. 25:00, 2:00, +1:30 und mindestens einen Arbeitstag.', 'bad');
      if (austritt && austritt < startdatum) return msg('Das Austrittsdatum liegt vor dem Startdatum.', 'bad');
      b.disabled = true; msg('Speichere …', '');
      try {
        await speichereStammdaten(ctx.api, p.id, { grundMin: f.grundMin, vzMin: f.vzMin, urlaub, tage: f.tage, zeiten: f.zeiten, gueltigAb: ab, startsaldoMin: start, startdatum, austritt }, daten, p);
        await neuRendern(ctx);
        status($('#fMsg'), '✓ Gespeichert, in der Historie vermerkt.', 'ok');
      } catch (err) { b.disabled = false; msg(err.message, 'bad'); }
    }
  };
}
