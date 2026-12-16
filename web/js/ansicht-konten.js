// Account screens (no e-mail dispatch): create a person, set a new start password, block/unblock,
// and the own password change (forced after the first sign-in, voluntary any time).
// All admin work goes through the Edge Function "konten" (api.funktion); no key lives here.
import { $, esc, status } from './ui.js';
import { DARSTELLUNGEN, ladeDarstellung, setzeDarstellung } from './darstellung.js';
import { datumDe } from './logik.js';
import { pruefeEigenesPasswort, gruppiereStartpasswort, pruefeKontoFormular, ROLLEN_AUSWAHL } from './konten.js';

const KONTEN = 'konten';
const rufe = (ctx, body) => ctx.api.funktion(KONTEN, body);

/** Large, copyable start password. The text itself is also in data-pw for the copy button. */
function startpasswortBox(pw) {
  return `<div class="pwbox" role="group" aria-label="Startpasswort">
    <div class="pw-zeichen" data-pw="${esc(pw)}" aria-label="Startpasswort: ${esc(pw.split('').join(' '))}">${gruppiereStartpasswort(pw).map((g) => `<span>${esc(g)}</span>`).join('')}</div>
    <button class="btn ghost full" type="button" data-kopieren>Kopieren</button>
    <p class="pw-hinweis" role="status">Dieses Passwort wird nur jetzt angezeigt und ist danach nicht mehr sichtbar. Bitte abschreiben oder kopieren und der Person geben. Beim ersten Anmelden wählt sie ein eigenes.</p>
  </div>`;
}

async function kopiere(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back to a hidden textarea */ }
  const t = document.createElement('textarea');
  t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
  document.body.append(t); t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  t.remove();
  return ok;
}

function verdrahteKopieren(el) {
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-kopieren]');
    if (!b) return;
    const ok = await kopiere($('.pw-zeichen', el).dataset.pw);
    b.textContent = ok ? 'Kopiert' : 'Bitte von Hand abschreiben';
    setTimeout(() => { if (b.isConnected) b.textContent = 'Kopieren'; }, 2500);
  });
}

// ---------------------------------------------------------------------------
/** Form "Neue Person" in the detail column of the Leitung screen. */
export function renderKontoNeu(el, ctx, { zurueck, fertig }) {
  el.innerHTML = `
    <button class="btn ghost zurueck" id="kZurueck" type="button">‹ Zurück zur Liste</button>
    <form class="card" id="kForm" novalidate>
      <h2>Neue Person anlegen</h2>
      <div class="fields">
        <div><label class="lbl" for="kVor">Vorname</label><input type="text" id="kVor" maxlength="60" autocomplete="off"></div>
        <div><label class="lbl" for="kNach">Nachname</label><input type="text" id="kNach" maxlength="60" autocomplete="off"></div>
        <div class="wide"><label class="lbl" for="kMail">E-Mail (Benutzername)</label><input type="email" id="kMail" class="full" autocomplete="off" inputmode="email"></div>
        <div class="wide"><label class="lbl" for="kRolle">Rolle</label><select id="kRolle" class="full">${ROLLEN_AUSWAHL.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
      </div>
      <p class="muted hinweis">Es wird keine E-Mail verschickt. Die App erzeugt ein Startpasswort und zeigt es einmal an.</p>
      <div class="status" id="kMsg" role="status"></div>
      <button class="btn full" id="kSend" type="submit">Konto anlegen</button>
    </form>
    <div id="kErgebnis"></div>`;
  $('#kZurueck', el).onclick = zurueck;
  const form = $('#kForm', el);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const w = { vorname: $('#kVor', el).value, nachname: $('#kNach', el).value, email: $('#kMail', el).value, rolle: $('#kRolle', el).value };
    const msg = (t, a) => status($('#kMsg', el), t, a);
    const fehler = pruefeKontoFormular(w);
    if (fehler) return msg(fehler, 'bad');
    $('#kSend', el).disabled = true; msg('Lege an …', '');
    try {
      const r = await rufe(ctx, { aktion: 'anlegen', ...w });
      form.hidden = true;
      $('#kErgebnis', el).innerHTML = `<section class="card"><h2>Konto angelegt: ${esc(w.vorname.trim())} ${esc(w.nachname.trim())}</h2>
        <p>Benutzername: <strong>${esc(r.email)}</strong></p>${startpasswortBox(r.startpasswort)}
        <button class="btn full" id="kFertig" type="button" style="margin-top:12px">Weiter zu den Stammdaten</button></section>`;
      verdrahteKopieren($('#kErgebnis', el));
      $('#kFertig', el).onclick = () => fertig(r.id);
    } catch (err) { $('#kSend', el).disabled = false; msg(err.message, 'bad'); }
  };
}

// ---------------------------------------------------------------------------
/** Sub view "Konto" of a person: status, new start password, block/unblock. */
export async function renderKontoPerson(el, ctx, p) {
  const msgHtml = '<div class="status" id="kMsg" role="status"></div>';
  el.innerHTML = '<p class="muted pad" role="status">Lade Konto …</p>';
  let konto;
  try {
    const { konten } = await rufe(ctx, { aktion: 'liste' });
    konto = konten.find((k) => k.id === p.id);
  } catch (err) { el.innerHTML = `<p class="minus pad" role="alert">${esc(err.message)}</p>`; return; }
  if (!konto) { el.innerHTML = '<p class="minus pad" role="alert">Zu dieser Person gibt es kein Anmelde-Konto.</p>'; return; }

  const eigenes = p.id === ctx.profil.id;
  const zeichne = (ergebnis = '', meldung = ['', '']) => {
    el.innerHTML = `
      <section class="card"><h2>Konto</h2>
        <p class="kto"><span class="muted">Benutzername</span><strong>${esc(konto.email)}</strong></p>
        <p class="kto"><span class="muted">Status</span><strong>${konto.gesperrt ? '⛔ Gesperrt' : konto.mussAendern ? 'Wartet auf eigenes Passwort' : 'Aktiv'}</strong></p>
        ${msgHtml}
        <div class="two einspaltig">
          <button class="btn ghost" id="kPw" type="button">Neues Startpasswort setzen</button>
          <button class="btn ghost" id="kSperre" type="button"${eigenes && !konto.gesperrt ? ' disabled' : ''}>${konto.gesperrt ? 'Konto entsperren' : 'Konto sperren'}</button>
        </div>
        <p class="muted hinweis">Passwort vergessen? Neues Startpasswort setzen und der Person geben; sie wählt beim Anmelden ein eigenes. Sperren z. B. bei Austritt: Die Person kann sich nicht mehr anmelden, ihre Daten bleiben erhalten.</p>
      </section><div id="kErgebnis">${ergebnis}</div>`;
    status($('#kMsg', el), meldung[0], meldung[1]);
    if (ergebnis) verdrahteKopieren($('#kErgebnis', el));
  };
  zeichne();
  let offen = null; // button waiting for the second tap
  el.onclick = async (e) => {
    const b = e.target.closest('#kPw, #kSperre');
    if (!b || b.disabled) return;
    const msg = (t, a) => status($('#kMsg', el), t, a);
    const sperrt = b.id === 'kSperre';
    const text = b.textContent;
    if (offen !== b.id) {
      offen = b.id;
      b.textContent = 'Ja, jetzt ausführen';
      return msg(sperrt ? `${konto.gesperrt ? 'Entsperren' : 'Sperren'} für ${p.vorname} ${p.nachname}? Zum Bestätigen noch einmal tippen.` : `Neues Startpasswort für ${p.vorname}? Das alte gilt dann nicht mehr. Noch einmal tippen.`, 'warn');
    }
    offen = null;
    b.disabled = true; msg('Einen Moment …', '');
    try {
      if (sperrt) {
        await rufe(ctx, { aktion: konto.gesperrt ? 'entsperren' : 'sperren', id: p.id });
        konto = { ...konto, gesperrt: !konto.gesperrt };
        zeichne('', [konto.gesperrt ? 'Konto gesperrt.' : 'Konto entsperrt.', 'ok']);
      } else {
        const r = await rufe(ctx, { aktion: 'passwort_setzen', id: p.id });
        konto = { ...konto, mussAendern: true };
        zeichne(`<section class="card"><h2>Neues Startpasswort für ${esc(p.vorname)} ${esc(p.nachname)}</h2>${startpasswortBox(r.startpasswort)}</section>`, ['Startpasswort gesetzt.', 'ok']);
      }
    } catch (err) { b.disabled = false; b.textContent = text; msg(err.message, 'bad'); }
  };
}

// ---------------------------------------------------------------------------
/**
 * Own password. pflicht = true: first sign-in with a start password, nothing else is shown
 * (no tabs); pflicht = false: voluntary change with a way back.
 */
export function renderPasswortWahl(el, api, { pflicht, fertig, abbrechen, konto = null, abmeldenAlle = null }) {
  // voluntary: the page "Mein Konto" (data, contract, roster, appearance, password); forced: only the password form
  const sicht = konto?.sicht ?? null;
  const vertragKarte = sicht?.aktuell ? `<section class="card"><h2>Mein Vertrag</h2><dl class="kv"><dt>Wochenstunden</dt><dd>${sicht.aktuell.teile.wochen} h</dd><dd class="muted sub">davon Grundzeit ${sicht.aktuell.teile.grund} · Verfügungszeit ${sicht.aktuell.teile.vz}</dd><dt>Arbeitstage</dt><dd>${sicht.aktuell.teile.tage}</dd><dt>Gilt seit</dt><dd>${datumDe(sicht.aktuell.seit)}</dd>${sicht.kuenftig ? `<dt>Ab ${datumDe(sicht.kuenftig.ab)}</dt><dd>${sicht.kuenftig.teile.wochen} h, ${sicht.kuenftig.teile.tage} ${sicht.kuenftig.teile.tage === 1 ? 'Tag' : 'Tage'}</dd>` : ''}${konto.beschaeftigtSeit ? `<dt>Beschäftigt seit</dt><dd>${datumDe(konto.beschaeftigtSeit)}</dd>` : ''}</dl></section>` : '';
  const planKarte = sicht?.plan ? `<section class="card"><h2>Mein Dienstplan</h2><dl class="kv plan">${sicht.plan.map((z) => `<dt>${z.tag}</dt><dd class="${z.text === 'frei' ? 'muted' : ''}">${esc(z.text)}</dd>`).join('')}</dl></section>` : '';
  const aktuell = ladeDarstellung();
  const darstellung = `<section class="card"><h2>Darstellung</h2><div class="seg drei" role="group" aria-label="Darstellung">${Object.entries(DARSTELLUNGEN).map(([k, t]) => `<button type="button" data-dar="${k}" aria-pressed="${k === aktuell}">${t}</button>`).join('')}</div></section>`;
  const kopfteil = pflicht ? `<h1 style="font-size:1.4rem">Eigenes Passwort wählen</h1>
      <p>Sie haben sich mit einem Startpasswort angemeldet. Bitte wählen Sie jetzt ein eigenes Passwort, bevor es weitergeht.</p>`
    : `<button class="btn ghost" id="pwZurueck" type="button">‹ Zurück</button>
      <h1 style="font-size:1.4rem;margin-top:var(--s3)">Mein Konto</h1>
      <p>Deine Daten, dein Vertrag und dein Dienstplan. Hier änderst du Passwort und Darstellung.</p>
      <section class="card"><h2>Meine Daten</h2><dl class="kv"><dt>Name</dt><dd>${esc(konto?.name ?? '–')}</dd><dt>Rolle</dt><dd>${esc(konto?.rolle ?? '–')}</dd><dt>E-Mail</dt><dd style="overflow-wrap:anywhere">${esc(konto?.email || '–')}</dd></dl></section>
      ${vertragKarte}${planKarte}
      ${vertragKarte || planKarte ? '<p class="feldhinweis" style="margin-bottom:var(--s4)">Vertrag und Dienstplan pflegt die Leitung. Jede Änderung steht in der Historie.</p>' : ''}
      ${darstellung}
      <section class="card"><h2>Passwort ändern</h2>
      <p>Ersetze dein Passwort durch ein eigenes. Es braucht mindestens 10 Zeichen. Danach meldest du dich wie gewohnt mit dem neuen Passwort an.</p>`;
  el.innerHTML = `
    <form class="login konto" id="pwForm" novalidate>
      ${kopfteil}
      <div class="fld"><label class="lbl" for="pw1">Neues Passwort (mindestens 10 Zeichen)</label><input type="password" id="pw1" class="full" autocomplete="new-password"></div>
      <div class="fld"><label class="lbl" for="pw2">Neues Passwort wiederholen</label><input type="password" id="pw2" class="full" autocomplete="new-password"></div>
      <button class="btn full" id="pwSend" type="submit">Passwort speichern</button>
      ${pflicht ? '<button class="btn ghost full" id="pwWeg" type="button" style="margin-top:12px">Abmelden</button>' : '<button class="btn ghost full" id="alleAb" type="button" style="margin-top:12px">Auf allen Geräten abmelden</button>'}
      <div class="status" id="pwStatus" role="status"></div>
    ${pflicht ? '' : '</section>'}</form>`;
  (pflicht ? $('#pwWeg', el) : $('#pwZurueck', el)).onclick = abbrechen;
  if (!pflicht) {
    el.querySelector('.seg.drei').onclick = (e) => {
      const b = e.target.closest('[data-dar]');
      if (!b) return;
      const w = setzeDarstellung(b.dataset.dar);
      el.querySelectorAll('[data-dar]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.dar === w));
    };
    let sicher = false; // first tap asks, second tap signs out everywhere
    $('#alleAb', el).onclick = async (e) => {
      const st = $('#pwStatus', el);
      if (!sicher) { sicher = true; e.target.textContent = 'Wirklich abmelden? Noch einmal tippen'; st.className = 'status'; st.textContent = 'Du wirst auf allen deinen Geräten abgemeldet, auch auf diesem.'; return; }
      e.target.disabled = true;
      try { await (abmeldenAlle ?? abbrechen)(); } catch (err) { e.target.disabled = false; sicher = false; e.target.textContent = 'Auf allen Geräten abmelden'; st.className = 'status bad'; st.textContent = err.message; }
    };
  }
  $('#pwForm', el).onsubmit = async (e) => {
    e.preventDefault();
    const st = $('#pwStatus', el);
    const fehler = pruefeEigenesPasswort($('#pw1', el).value, $('#pw2', el).value);
    if (fehler) { st.className = 'status bad'; st.textContent = fehler; return; }
    $('#pwSend', el).disabled = true; st.className = 'status'; st.textContent = 'Speichere …';
    try {
      await api.passwortAendern($('#pw1', el).value);
      fertig();
    } catch (err) { $('#pwSend', el).disabled = false; st.className = 'status bad'; st.textContent = err.message; }
  };
  if (pflicht) $('#pw1', el).focus({ preventScroll: true });
}
