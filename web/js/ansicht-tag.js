// Screen "Tag": enter or change the times of one day (own data only).
import { $, esc, tip, dauer, saldo, klasse, status, hideTip } from './ui.js';
import { ARTEN, ABWESENHEIT_ARTEN, ZEIT_ARTEN, ZEIT_ART_NAMEN, NOTIZ_MAX, addTage, datumDe, isoKw, pruefeBloecke, planBloecke, tagZustand, speicherMeldung } from './logik.js';
import { tagVorschau, tagAusgangszustand, offeneTageInfo, mitAustritt } from './modelle.js';
import { offenHinweis } from './offene-tage.js';
import { speichereTag } from './daten.js';
import { zeichneZeitraum } from './abwesenheit-zeitraum.js';
import { wochentagIso, nachAustritt } from './rechenkern.js';

const TAGNAMEN = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function renderTag(el, ctx) {
  const { state, profil } = ctx;
  let D = null; // { datum, art, bloecke, gespeichert, plan, msg, msgArt, busy }
  const istFeiertag = (d) => ctx.daten.feiertage.some((f) => f.datum === d);
  // F-32: the exit date lives on the profile; the core only knows it through the data it is handed
  const kern = () => mitAustritt(ctx.daten, profil);
  const ausgeschieden = (d) => nachAustritt(d, kern());

  function lade(datum, msg = '', msgArt = '') {
    state.tagDatum = datum;
    const a = tagAusgangszustand(ctx.daten, datum);
    const plan = ausgeschieden(datum) ? [] : planBloecke(ctx.daten.dienstplan, datum); // no pre-fill after the exit
    D = { datum, art: a.art, gespeichert: a.gespeichert, plan, msg, msgArt, busy: false, bloecke: a.bloecke.length ? a.bloecke : a.gespeichert ? [] : plan.map((b) => ({ ...b })) };
    zeichne();
  }

  function zeichne() {
    hideTip();
    el.innerHTML = `
      ${offenHinweis(offeneTageInfo(ctx.daten, ctx.profil, ctx.heute))}
      <section class="card">
        <div class="navrow">
          <button class="icon" id="prev" aria-label="Vorheriger Tag">‹</button>
          <input type="date" id="datum" aria-label="Datum" value="${D.datum}">
          <button class="icon" id="next" aria-label="Nächster Tag">›</button>
        </div>
        <div class="sub" id="sub" aria-live="polite"></div>
      </section>
      <section class="card">
      <div class="fld">
        <label class="lbl" for="art">Art des Tages${tip('Urlaub, Krank, Entlastungstag und Feiertag schreiben das Tagessoll gut. Freizeitausgleich baut Plusstunden ab. Fortbildung zählt mit den echten Stunden.', 'Art des Tages')}</label>
        <select id="art" class="full">${Object.entries(ARTEN).map(([k, v]) => `<option value="${k}"${k === 'feiertag' && !istFeiertag(D.datum) ? ' disabled' : ''}>${v}</option>`).join('')}</select>
      </div>
      <div class="blocksArea" id="blocks"></div>
      </section>
      <section class="card res tagzeile" id="res" aria-live="polite"></section>
      <div class="two">
        <button class="btn ghost" id="bestaetigen">Wie geplant bestätigen</button>
        <button class="btn" id="speichern">Speichern</button>
      </div>
      <div class="status" id="status" role="status"></div>
      <details class="card zrbox" id="zrBox"${state.zrOffen ? ' open' : ''}><summary>Zeitraum buchen <small>Urlaub, Krank, Freizeitausgleich für mehrere Tage</small></summary><div id="zrWurzel"></div></details>`;
    $('#zrBox', el).ontoggle = (e) => { state.zrOffen = e.target.open; };
    zeichneZeitraum($('#zrWurzel', el), {
      api: ctx.api, personId: profil.id, titel: 'Zeitraum buchen', vonVorgabe: D.datum, holeDaten: () => ctx.daten,
      neuLaden: async (text) => { await ctx.neuLaden(); lade(D.datum, `✓ ${text}`, 'ok'); }, // redraw the whole day: its type may have changed
    });
    $('#art', el).value = D.art;
    $('#art', el).disabled = ausgeschieden(D.datum);
    $('#sub', el).textContent = `${TAGNAMEN[wochentagIso(D.datum) - 1]} · KW ${isoKw(D.datum)}${D.datum === ctx.heute ? ' · heute' : ''}${istFeiertag(D.datum) ? ' · Feiertag' : ''}${ausgeschieden(D.datum) ? ' · ausgeschieden' : ''}`;
    zeichneBloecke();
    zeichneErgebnis();
  }

  const fest = () => ABWESENHEIT_ARTEN.has(D.art) || D.art === 'feiertag' || ausgeschieden(D.datum);

  /** The reason field is shown for every type but Kernzeit, or while a reason exists. */
  const notizSichtbar = (b) => (b.art !== 'kernzeit' && D.art !== 'fortbildung') || !!(b.notiz ?? '').trim();
  const leererBlock = () => ({ beginn: '', ende: '', art: 'kernzeit', notiz: '' });
  /** Per-block type (F-01). "Fortbildung" is only offered where a block already has it (a mixed day); otherwise it is the day type. */
  const artOptionen = (b) => Object.entries(b.art === 'fortbildung' ? ZEIT_ART_NAMEN : ZEIT_ARTEN).map(([k, v]) => `<option value="${k}"${k === (b.art ?? 'kernzeit') ? ' selected' : ''}>${v}</option>`).join('');

  function zeichneBloecke() {
    const dis = fest() || D.busy ? ' disabled' : '';
    if (!D.bloecke.length) D.bloecke.push(leererBlock());
    const area = $('#blocks', el);
    area.className = `blocksArea${fest() ? ' dim' : ''}`;
    area.innerHTML = D.bloecke.map((b, i) => `
      <div class="block">
        <div><label for="b${i}">Von</label><input type="time" id="b${i}" data-i="${i}" data-k="beginn" value="${esc(b.beginn)}"${dis}></div>
        <div><label for="e${i}">Bis</label><input type="time" id="e${i}" data-i="${i}" data-k="ende" value="${esc(b.ende)}"${dis}></div>
        <button class="icon" data-del="${i}" aria-label="Zeitblock ${i + 1} entfernen"${dis}>×</button>
        <div class="blockart"><label for="a${i}">Art</label><select id="a${i}" data-i="${i}" data-k="art"${dis || (D.art === 'fortbildung' ? ' disabled' : '')}>${artOptionen(b)}</select></div>
        <div class="blockart" id="nw${i}"${notizSichtbar(b) ? '' : ' hidden'}><label for="n${i}">Begründung angeben (optional)</label><input type="text" id="n${i}" data-i="${i}" data-k="notiz" maxlength="${NOTIZ_MAX}" autocomplete="off" value="${esc(b.notiz ?? '')}"${dis}></div>
      </div>`).join('') + `<button class="btn ghost full" id="add"${dis}>+ Weiteren Zeitblock</button>`;
  }

  function zeichneErgebnis() {
    const v = tagVorschau(kern(), D.datum, D);
    const { bil } = v;
    const diff = bil.saldoTick;
    const zustand = tagZustand(D);
    const karte = $('#res', el);
    karte.classList.toggle('vorschlag', zustand !== '');
    karte.innerHTML = `${zustand ? `<p class="vorschlagtext"><strong>${zustand === 'vorschlag' ? 'Vorschlag – noch nicht gespeichert' : 'Noch nicht gespeichert'}</strong> <span>${zustand === 'vorschlag' ? 'Aus dem Dienstplan. Mit „Wie geplant bestätigen“ oder „Speichern“ zählt der Tag.' : 'Mit „Speichern“ zählt der Tag.'}</span></p>` : ''}
      <dl class="vier">
        <div><dt>Gearbeitet</dt><dd id="ist">${v.festerTag ? '–' : dauer(v.bruttoTick)}</dd></div>
        <div><dt>Pause${tip(v.pauseText, 'Pause')}</dt><dd>${v.festerTag ? '–' : v.pauseTick ? `−${dauer(v.pauseTick)}` : '0:00'}</dd></div>
        <div><dt>Soll${tip('Tagessoll = (Grundzeit + VZ) ÷ Arbeitstage, exakt gerechnet (daher z. B. 3:55:43 bei sieben Arbeitstagen). Die Verfügungszeit steckt im Soll, wird aber nicht täglich genommen: Wähle bei dem Zeitblock die Art „Verfügungszeit“. Die Woche zeigt, wie viel vorgesehen und eingetragen ist.', 'Soll')}</dt><dd>${dauer(bil.sollTick)}</dd></div>
        <div><dt>Plus/Minus</dt><dd class="${zustand ? 'muted' : klasse(diff)}">${zustand ? `(${saldo(diff)})` : saldo(diff)}</dd></div>
      </dl>`;
    // fixed-height status line: message > warning > hint
    const st = $('#status', el);
    if (D.msg) status(st, D.msg, D.msgArt || 'ok');
    else if (ausgeschieden(D.datum)) status(st, `Ausgeschieden seit dem ${datumDe(profil.austritt)}: kein Soll, keine Vorbelegung.`);
    else if (v.warnung) status(st, `⚠ ${v.warnung}`, 'warn');
    else if (!D.gespeichert && !bil.sollTick) status(st, 'Dienstfrei laut Dienstplan.');
    else status(st, '');
    const gleichPlan = D.plan.length === D.bloecke.length && D.plan.every((b, i) => b.beginn === D.bloecke[i].beginn && b.ende === D.bloecke[i].ende && (D.bloecke[i].art ?? 'kernzeit') === 'kernzeit' && !(D.bloecke[i].notiz ?? '').trim()); // "as planned" always means Kernzeit
    $('#bestaetigen', el).disabled = D.busy || D.gespeichert || !D.plan.length || D.art !== 'arbeit' || !gleichPlan;
    $('#speichern', el).disabled = D.busy || ausgeschieden(D.datum);
  }

  async function sichern(text) {
    const { bloecke, fehler } = fest() ? { bloecke: [], fehler: '' } : pruefeBloecke(D.bloecke);
    text ??= speicherMeldung({ hatteEintraege: ctx.daten.zeiteintraege.some((e) => e.datum === D.datum), bloecke, art: D.art });
    if (fehler) { D.msg = fehler; D.msgArt = 'bad'; zeichneErgebnis(); return; }
    const hatteEintraege = ctx.daten.zeiteintraege.some((e) => e.datum === D.datum);
    D.busy = true; D.msg = 'Speichere …'; D.msgArt = ''; zeichneBloecke(); zeichneErgebnis();
    try {
      await speichereTag(ctx.api, { personId: profil.id, datum: D.datum, art: D.art, bloecke }, ctx.daten);
      await ctx.neuLaden();
      lade(D.datum, `✓ ${text}${fest() && hatteEintraege ? ' Frühere Zeiteinträge des Tages wurden entfernt (die Historie bleibt).' : ''}`);
      $('#status', el).scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // the message must not stay out of sight after a long form
    } catch (e) {
      D.busy = false; D.msg = e.message; D.msgArt = 'bad'; zeichneBloecke(); zeichneErgebnis();
    }
  }

  el.onchange = (e) => {
    if (e.target.id === 'art') {
      D.art = e.target.value; D.msg = '';
      if (!fest() && !D.bloecke.some((b) => b.beginn || b.ende)) D.bloecke = D.plan.map((b) => ({ ...b }));
      zeichneBloecke(); zeichneErgebnis();
    } else if (e.target.id === 'datum' && /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) lade(e.target.value);
  };
  // An empty reason of a Kernzeit block disappears when the field is left (not while typing). Not when the
  // focus moves to something further down: the layout would shift under the tap and swallow the click.
  el.addEventListener('focusout', (e) => {
    const i = e.target.dataset?.i;
    if (e.target.dataset?.k !== 'notiz' || D.bloecke[i]?.art !== 'kernzeit' || (D.bloecke[i].notiz ?? '').trim()) return;
    const ziel = e.relatedTarget;
    if (ziel && ziel.closest('.block') !== e.target.closest('.block')) return;
    D.bloecke[i].notiz = '';
    $(`#nw${i}`, el).hidden = true; // hide only: the block (and its select) is not drawn again
  });
  el.oninput = (e) => {
    const i = e.target.dataset?.i;
    if (i === undefined) return;
    D.bloecke[i][e.target.dataset.k] = e.target.value; D.msg = '';
    // Only the reason field is shown/hidden. The select itself must stay the same element: on iOS Safari replacing it
    // while the native picker is open leaves the picker stuck open.
    if (e.target.dataset.k === 'art') $(`#nw${i}`, el).hidden = !notizSichtbar(D.bloecke[i]);
    zeichneErgebnis();
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.offen) lade(b.dataset.offen); // F-33: jump to the first open day
    else if (b.id === 'prev') lade(addTage(D.datum, -1));
    else if (b.id === 'next') lade(addTage(D.datum, 1));
    else if (b.id === 'add') { D.bloecke.push({ ...leererBlock(), beginn: D.bloecke.at(-1)?.ende ?? '' }); D.msg = ''; zeichneBloecke(); zeichneErgebnis(); }
    else if (b.dataset.del !== undefined) { D.bloecke.splice(Number(b.dataset.del), 1); D.msg = ''; zeichneBloecke(); zeichneErgebnis(); }
    else if (b.id === 'speichern') sichern(null);
    else if (b.id === 'bestaetigen') sichern('Wie geplant bestätigt.');
  };

  lade(state.tagDatum ?? ctx.heute);
}
