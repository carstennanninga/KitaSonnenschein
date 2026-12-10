// Screens for Leitung and Traeger: list of all employees with balance and notice limit,
// Stammdaten with change history, week/month of a person, Monatsbogen, holidays.
// The Traeger sees everything but every input is disabled (RLS enforces this in the database too).
import { $, esc, tip, dauer, saldo, klasse, status, hideTip } from './ui.js';
import {
  WOCHENTAGE, parseMinuten, parseTage, minutenText, minutenSaldoText, tageText, addMonate, datumDe, beschreibeAenderung,
} from './logik.js';
import { saldoHeute, hatHinweis, stammdatenAktuell, tagessollTick } from './modelle.js';
import { ladeAlle, ladeHistorie, speichereStammdaten, speichereGrenze, speichereFeiertag, loescheFeiertag } from './daten.js';
import { renderWoche } from './ansicht-woche.js';
import { renderMonat } from './ansicht-monat.js';
import { oeffneBogen } from './druck.js';

export async function renderLeitung(el, ctx) {
  const L = (ctx.state.leitung ??= { view: 'liste', id: null, sub: 'stamm', filter: 'alle', histGruppe: 'stamm' });
  const nurLesen = ctx.profil.rolle === 'traeger';
  if (!ctx.alle) {
    el.innerHTML = '<p class="muted pad" role="status">Lade Beschäftigte …</p>';
    try { ctx.alle = await ladeAlle(ctx.api); } catch (e) { el.innerHTML = `<p class="minus pad" role="alert">${esc(e.message)}</p>`; return; }
  }
  if (L.view === 'liste') zeigeListe(el, ctx, L, nurLesen);
  else zeigePerson(el, ctx, L, nurLesen);
}

const personen = (ctx) => ctx.alle.profile.filter((p) => p.rolle !== 'traeger' && p.aktiv !== false);
const stand = (ctx, p) => {
  const daten = ctx.alle.daten.get(p.id);
  const saldoTick = saldoHeute(p, daten, ctx.heute);
  return { saldoTick, hinweis: hatHinweis(saldoTick, ctx.grenzeMin), vertrag: stammdatenAktuell(daten, ctx.heute).vertrag };
};

// ---------------------------------------------------------------------------
function zeigeListe(el, ctx, L, nurLesen) {
  hideTip();
  const dis = nurLesen ? ' disabled' : '';
  el.innerHTML = `
    <div class="setrow"><label for="grenze" class="lbl" style="margin:0">Hinweis ab (Plusstunden)${tip('Ab diesem Saldo erscheint der Hinweis. Vorgabe 40:00, die Leitung kann ihn ändern. Er gilt für alle und erscheint auch in der Monatsansicht der Beschäftigten.', 'Hinweisgrenze')}</label>
      <input type="text" id="grenze" inputmode="numeric" value="${minutenText(ctx.grenzeMin)}" aria-label="Hinweisgrenze in Stunden und Minuten"${dis}>
      <button class="btn ghost" id="grenzeSpeichern"${dis}>Übernehmen</button></div>
    <div class="msgline" id="msg" role="status"></div>
    <div class="chips" style="margin-bottom:10px">
      <button class="chip" aria-pressed="${L.filter === 'alle'}" data-f="alle">Alle (${personen(ctx).length})</button>
      <button class="chip" aria-pressed="${L.filter === 'hinweis'}" data-f="hinweis">Mit Hinweis</button></div>
    <ul class="list" id="liste"></ul>
    <h3 style="margin-top:18px">Feiertage${tip('Ein Feiertag an einem Arbeitstag schreibt das Tagessoll gut, an einem dienstfreien Tag nicht. Die Leitung pflegt die Tage, abhängig vom Bundesland.', 'Feiertage')}</h3>
    <div class="fields"><div><label class="lbl" for="fhDatum">Datum</label><input type="date" id="fhDatum"${dis}></div>
      <div><label class="lbl" for="fhName">Bezeichnung</label><input type="text" id="fhName" maxlength="60"${dis}></div></div>
    <div style="margin:8px 0"><button class="btn ghost full" id="fhAdd"${dis}>Feiertag speichern</button></div>
    <div class="msgline" id="fhMsg" role="status"></div>
    <ul class="hol" id="fhListe"></ul>`;
  const zeichneListe = () => {
    const zeilen = personen(ctx).map((p) => ({ p, ...stand(ctx, p) })).filter((z) => L.filter === 'alle' || z.hinweis);
    $('#liste', el).innerHTML = zeilen.length ? zeilen.map(({ p, saldoTick, hinweis, vertrag }) => `
      <li><button data-id="${p.id}"><span><strong>${esc(p.vorname)} ${esc(p.nachname)}</strong><small>${vertrag ? `${minutenText(vertrag.grundzeit_min + vertrag.vz_min)} h/Woche` : 'noch keine Stammdaten'}</small></span>
      <span class="${klasse(saldoTick)}"><strong>${saldo(saldoTick)}</strong>${hinweis ? '<small>⚠ Hinweis</small>' : ''}</span></button></li>`).join('')
      : `<li class="none">${L.filter === 'hinweis' ? `Niemand ab ${minutenText(ctx.grenzeMin)} h Plus.` : 'Noch keine Beschäftigten angelegt.'}</li>`;
  };
  const zeichneFeiertage = () => {
    const f = [...ctx.alle.feiertage].sort((a, b) => b.datum.localeCompare(a.datum));
    $('#fhListe', el).innerHTML = f.length ? f.map((x) => `<li><span>${datumDe(x.datum)} · ${esc(x.bezeichnung)}</span><button class="icon" data-fh="${x.datum}" aria-label="Feiertag ${datumDe(x.datum)} löschen"${dis}>×</button></li>`).join('') : '<li class="muted">Keine Feiertage eingetragen.</li>';
  };
  zeichneListe(); zeichneFeiertage();
  const meldung = (id, text, art) => status($(id, el), text, art);
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.f) { L.filter = b.dataset.f; zeigeListe(el, ctx, L, nurLesen); }
    else if (b.dataset.id) { L.view = 'person'; L.id = b.dataset.id; L.sub = 'stamm'; renderLeitung(el, ctx); }
    else if (b.id === 'grenzeSpeichern') {
      const min = parseMinuten($('#grenze', el).value);
      if (!(min > 0)) return meldung('#msg', 'Bitte als h:mm eingeben, z. B. 40:00.', 'bad');
      try { await speichereGrenze(ctx.api, min); ctx.grenzeMin = min; zeigeListe(el, ctx, L, nurLesen); meldung('#msg', `✓ Hinweisgrenze ${minutenText(min)} gespeichert.`, 'ok'); }
      catch (err) { meldung('#msg', err.message, 'bad'); }
    } else if (b.id === 'fhAdd') {
      const d = $('#fhDatum', el).value, n = $('#fhName', el).value.trim();
      if (!d || !n) return meldung('#fhMsg', 'Bitte Datum und Bezeichnung angeben.', 'bad');
      try { await speichereFeiertag(ctx.api, d, n); ctx.alle = null; await renderLeitung(el, ctx); status($('#fhMsg', el), `✓ ${datumDe(d)} gespeichert.`, 'ok'); await ctx.neuLaden(); }
      catch (err) { meldung('#fhMsg', err.message, 'bad'); }
    } else if (b.dataset.fh) {
      try { await loescheFeiertag(ctx.api, b.dataset.fh); ctx.alle = null; await renderLeitung(el, ctx); status($('#fhMsg', el), '✓ Feiertag gelöscht.', 'ok'); await ctx.neuLaden(); }
      catch (err) { meldung('#fhMsg', err.message, 'bad'); }
    }
  };
}

// ---------------------------------------------------------------------------
function zeigePerson(el, ctx, L, nurLesen) {
  hideTip();
  const p = ctx.alle.profile.find((x) => x.id === L.id);
  if (!p) { L.view = 'liste'; return zeigeListe(el, ctx, L, nurLesen); }
  const subj = { profil: p, daten: ctx.alle.daten.get(p.id) };
  ctx.setzeTitel(`${p.vorname} ${p.nachname}`);
  el.innerHTML = `
    <button class="btn ghost" id="zurueck">‹ Zurück zur Liste</button>
    <div class="seg" role="group" aria-label="Ansicht" style="margin-top:10px">
      ${[['stamm', 'Stammdaten'], ['woche', 'Woche'], ['monat', 'Monat']].map(([k, t]) => `<button class="chip" data-sub="${k}" aria-pressed="${L.sub === k}">${t}</button>`).join('')}
    </div>
    <div id="sub"></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'zurueck') { L.view = 'liste'; ctx.setzeTitel(null); renderLeitung(el, ctx); }
    else if (b.dataset.sub) { L.sub = b.dataset.sub; zeigePerson(el, ctx, L, nurLesen); }
  };
  const sub = $('#sub', el);
  if (L.sub === 'woche') renderWoche(sub, ctx, subj, (L.woche ??= { datum: ctx.heute }));
  else if (L.sub === 'monat') renderMonat(sub, ctx, subj, (L.monat ??= { datum: `${ctx.heute.slice(0, 7)}-01` }));
  else zeigeStammdaten(sub, ctx, L, subj, nurLesen, el);
}

function zeigeStammdaten(el, ctx, L, subj, nurLesen, wurzel) {
  const { profil: p, daten } = subj;
  const { vertrag, tage } = stammdatenAktuell(daten, ctx.heute);
  const dis = nurLesen ? ' disabled' : '';
  const v = (x, f) => (vertrag ? f(x) : '');
  el.innerHTML = `
    <div class="fields">
      <div><label class="lbl" for="fGrund">Grundzeit/Woche${tip('Feste Stunden pro Woche am Kind, im Format h:mm.', 'Grundzeit')}</label><input type="text" inputmode="numeric" id="fGrund" placeholder="h:mm" value="${v(vertrag?.grundzeit_min, minutenText)}"${dis}></div>
      <div><label class="lbl" for="fVz">Verfügungszeit${tip('VZ: Zeit für Vorbereitung und Besprechung, zählt zum Soll. Format h:mm.', 'Verfügungszeit')}</label><input type="text" inputmode="numeric" id="fVz" placeholder="h:mm" value="${v(vertrag?.vz_min, minutenText)}"${dis}></div>
      <div class="wide"><span class="lbl" id="lblTage">Arbeitstage${tip('Arbeitstage laut Dienstplan, auch Samstag und Sonntag. Daraus wird das Tagessoll berechnet.', 'Arbeitstage')}</span>
        <div class="chips days7" id="fDays" role="group" aria-labelledby="lblTage">${WOCHENTAGE.map((d, i) => `<button class="chip" aria-pressed="${tage[i]}" data-d="${i}"${dis}>${d}</button>`).join('')}</div></div>
    </div>
    <div class="tsoll"><span>Tagessoll<span id="tsTip"></span></span><strong id="fTagessoll" aria-live="polite"></strong></div>
    <div class="fields" style="margin-top:8px">
      <div><label class="lbl" for="fUrlaub">Urlaub (Tage/Jahr)</label><input type="text" inputmode="decimal" id="fUrlaub" placeholder="Tage" value="${vertrag ? tageText(Number(vertrag.urlaubstage_jahr)) : ''}"${dis}></div>
      <div><label class="lbl" for="fAb">Gültig ab${tip('Grundzeit, VZ, Arbeitstage und Urlaub gelten ab diesem Datum. Gerechnet wird je Tag mit den Werten, die an diesem Tag galten; frühere Tage bleiben unverändert.', 'Gültig ab')}</label><input type="date" id="fAb" value="${vertrag ? ctx.heute : p.startdatum}"${dis}></div>
      <div><label class="lbl" for="fStart">Startsaldo${tip('Übertrag aus den Papierzetteln, mit Vorzeichen, z. B. +1:30.', 'Startsaldo')}</label><input type="text" id="fStart" placeholder="±h:mm" value="${minutenSaldoText(p.startsaldo_min ?? 0)}"${dis}></div>
      <div><label class="lbl" for="fStartDatum">Startdatum${tip('Ab diesem Tag zählt die Erfassung. Davor gilt nur der Startsaldo.', 'Startdatum')}</label><input type="date" id="fStartDatum" value="${p.startdatum}"${dis}></div>
    </div>
    <div class="msgline" id="fMsg" role="status"></div>
    <div class="two"><button class="btn" id="fSave"${dis}>Speichern</button><button class="btn ghost" id="fPrint">Monatsbogen drucken</button></div>
    <span class="lbl" style="margin-top:14px">Änderungshistorie</span>
    <div class="chips" style="margin:4px 0"><button class="chip" data-g="stamm" aria-pressed="${L.histGruppe === 'stamm'}">Stammdaten</button><button class="chip" data-g="eintraege" aria-pressed="${L.histGruppe === 'eintraege'}">Einträge</button></div>
    <ul class="hist" id="fHist"><li class="muted">Lade …</li></ul>`;

  const lies = () => {
    const tageAn = [...el.querySelectorAll('#fDays .chip')].map((b) => b.getAttribute('aria-pressed') === 'true');
    return { grundMin: parseMinuten($('#fGrund', el).value), vzMin: parseMinuten($('#fVz', el).value), tage: tageAn, n: tageAn.filter(Boolean).length };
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
    if (b.dataset.d !== undefined) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); aktualisiereSoll(); }
    else if (b.dataset.g) { L.histGruppe = b.dataset.g; el.querySelectorAll('[data-g]').forEach((x) => x.setAttribute('aria-pressed', x === b)); zeichneHist(); }
    else if (b.id === 'fPrint') oeffneBogen(ctx, subj, `${ctx.heute.slice(0, 7)}-01`);
    else if (b.id === 'fSave') {
      const f = lies();
      const urlaub = parseTage($('#fUrlaub', el).value);
      const start = parseMinuten($('#fStart', el).value, { vorzeichen: true });
      const ab = $('#fAb', el).value, startdatum = $('#fStartDatum', el).value;
      if ([f.grundMin, f.vzMin, urlaub, start].some(Number.isNaN) || f.n === 0 || !ab || !startdatum) return msg('Bitte Werte prüfen, z. B. 25:00, 2:00, +1:30 und mindestens einen Arbeitstag.', 'bad');
      b.disabled = true; msg('Speichere …', '');
      try {
        await speichereStammdaten(ctx.api, p.id, { grundMin: f.grundMin, vzMin: f.vzMin, urlaub, tage: f.tage, gueltigAb: ab, startsaldoMin: start, startdatum }, daten, p);
        ctx.alle = null;
        await renderLeitung(wurzel, ctx);
        status($('#fMsg', wurzel), '✓ Gespeichert, in der Historie vermerkt.', 'ok');
        if (p.id === ctx.profil.id) await ctx.neuLaden(false);
      } catch (err) { b.disabled = false; msg(err.message, 'bad'); }
    }
  };
}
