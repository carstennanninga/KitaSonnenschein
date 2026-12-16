// Entry point: sign-in, role-dependent tabs, routing between the screens.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { erzeugeApi } from './api.js';
import { ladeProfil, ladeGrenzeMin, ladeVerfall, ladeDaten } from './daten.js';
import { leereDaten, kontoSicht } from './modelle.js';
import { heuteIso, esc } from './logik.js';
import { $, initTooltips, hideTip } from './ui.js';
import { initDruck } from './druck.js';
import { renderTag } from './ansicht-tag.js';
import { renderWoche } from './ansicht-woche.js';
import { renderMonat } from './ansicht-monat.js';
import { renderLeitung } from './ansicht-leitung.js';
import { renderPasswortWahl } from './ansicht-konten.js';
import { ladeOeffnungOeffentlich, oeffnungHtml } from './oeffnung.js';

const ROLLEN = { mitarbeitende: 'Mitarbeitende', leitung: 'Leitung', traeger: 'Träger · nur lesen' };
const TABS = {
  tag: 'Tag', woche: 'Woche', monat: 'Monat', leitung: 'Beschäftigte',
};
const ICONS = {
  tag: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  woche: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14.5h2M14 14.5h2"/>',
  monat: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01"/>',
  leitung: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17.5 14.5c2.2.3 3.5 2 3.5 4.5"/>',
};
const TITEL = { tag: 'Zeit eintragen', woche: 'Meine Woche', monat: 'Mein Monat', leitung: 'Beschäftigte' };

const params = new URLSearchParams(location.search);
// Demo mode (invented data, no network) is only available on the local machine.
const lokal = ['localhost', '127.0.0.1'].includes(location.hostname);
const demoRolle = lokal ? params.get('demo') : null;
const heuteFest = lokal && /^\d{4}-\d{2}-\d{2}$/.test(params.get('heute') ?? '') ? params.get('heute') : null;

let api;
let ctx = null;

async function start() {
  initTooltips();
  initDruck();
  if (demoRolle) {
    const { erzeugeDemoApi } = await import('./demo-api.js');
    api = erzeugeDemoApi(demoRolle, heuteFest ?? heuteIso(), { muss: params.get('muss') === '1' });
  } else {
    if (!SUPABASE_ANON_KEY) return zeigeMeldung('Die Seite ist noch nicht eingerichtet: Der öffentliche Schlüssel fehlt in js/config.js.');
    api = erzeugeApi({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
  }
  $('#logout').onclick = async () => { await api.abmelden(); ctx = null; zeigeLogin(); };
  if (api.sitzung()) {
    try { return await hochfahren(); } catch { /* session expired or no profile: fall through to sign-in */ }
  }
  zeigeLogin();
}

function zeigeMeldung(text) {
  kopf(null);
  $('#inhalt').innerHTML = `<p class="pad" role="alert">${esc(text)}</p>`;
}

function kopf(titel, who = '') {
  document.body.classList.remove('vorlogin');
  delete $('#inhalt').dataset.tabAktuell;
  $('#inhalt').className = 'narrow';
  $('#titel').textContent = titel ?? 'Arbeitszeit';
  $('#who').textContent = who;
  $('#avatar').hidden = !who;
  $('#avatar').textContent = who ? `${ctx?.profil?.vorname?.[0] ?? ''}${ctx?.profil?.nachname?.[0] ?? ''}`.toUpperCase() : '';
  const initialen = $('#avatar').textContent;
  $('#avatar').title = who ? 'Mein Konto' : '';
  $('#avatar').setAttribute('aria-label', `${initialen} – Mein Konto`); // the accessible name contains the visible initials
  $('#logout').hidden = !who;
  $('#tabs').hidden = !who;
  if (!who) $('#tabs').innerHTML = '';
}

// Opening hours for the landing page: loaded once per visit, then re-rendered from the cache
// so a failed sign-in (which redraws the page) never makes the block flash or jump.
let oeffnungCache = null;
async function holeOeffnung() {
  if (oeffnungCache) return oeffnungCache;
  oeffnungCache = demoRolle
    ? { zeiten: await api.liste('oeffnungszeiten'), ausfaelle: await api.liste('ausfaelle') }
    : await ladeOeffnungOeffentlich({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
  return oeffnungCache;
}

const SONNE = '<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="96" fill="#1c6b59"/><g stroke="#f6f1e2" stroke-width="34" stroke-linecap="round"><path d="M256 96V42M369 143l38-38M416 256h54M369 369l38 38M256 416v54M143 369l-38 38M96 256H42M143 143l-38-38"/></g><circle cx="256" cy="256" r="120" fill="#f4b93c"/><path d="M256 256v-78M256 256l52 30" stroke="#14524a" stroke-width="24" stroke-linecap="round"/><circle cx="256" cy="256" r="16" fill="#14524a"/></svg>';

function zeigeLogin(email = '') {
  kopf(null);
  document.body.classList.add('vorlogin');
  $('#inhalt').innerHTML = `
    <div class="start">
      <div class="start-kopf">${SONNE}<h1>Kita Sonnenschein – Arbeitszeit</h1></div>
      <p class="start-zeile">Hier tragen Beschäftigte ihre Arbeitszeit ein und sehen Saldo, Urlaub und Dienstplan.</p>
      <form class="login" id="loginForm" novalidate><div class="login-card">
        <h2>Anmelden</h2>
        <div class="fld"><label class="lbl" for="email">E-Mail</label><input type="email" id="email" class="full" autocomplete="username" value="${esc(email)}" required></div>
        <div class="fld"><label class="lbl" for="pw">Passwort</label><input type="password" id="pw" class="full" autocomplete="current-password" required></div>
        <button class="btn full" id="loginBtn" type="submit">Anmelden</button>
        <div class="status" id="loginStatus" role="status"></div>
        <div class="vergessen"><button type="button" id="vergessen" aria-expanded="false" aria-controls="vergessenText">Passwort vergessen?</button></div>
        <p class="vergessen-hinweis zu" id="vergessenText">Bitte wenden Sie sich an die Leitung. Sie setzt Ihr Passwort neu.</p>
      </div></form>
      <div class="ow-box" id="ow" aria-live="polite"><p class="muted">Lade Öffnungszeiten …</p></div>
      <p class="start-fuss">Für Beschäftigte der Kita. Fragen zum Zugang: Leitung.<br><a href="impressum.html">Impressum/Datenschutz</a></p>
    </div>`;
  holeOeffnung().then(
    (d) => { const box = $('#ow'); if (box) box.innerHTML = oeffnungHtml(d, heuteFest ?? heuteIso()); },
    (e) => { const box = $('#ow'); if (box) box.innerHTML = `<p class="ow-fehler" role="alert">${esc(e.message)}</p>`; },
  );
  $('#vergessen').onclick = () => {
    // the text only fades in (visibility), its space is always reserved: nothing below moves
    const t = $('#vergessenText'), offen = t.classList.contains('zu');
    t.classList.toggle('zu', !offen);
    $('#vergessen').setAttribute('aria-expanded', String(offen));
  };
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const st = $('#loginStatus');
    const email = $('#email').value.trim(), pw = $('#pw').value;
    if (!email || !pw) { st.className = 'status bad'; st.textContent = 'Bitte E-Mail und Passwort eingeben.'; return; }
    $('#loginBtn').disabled = true; st.className = 'status'; st.textContent = 'Melde an …';
    try {
      await api.anmelden(email, pw);
      await hochfahren();
    } catch (err) {
      await api.abmelden().catch(() => {});
      zeigeLogin(email);
      $('#loginStatus').className = 'status bad';
      $('#loginStatus').textContent = err.message;
    }
  };
}

/** Own password screen. Forced (nothing else visible) after a start password, otherwise voluntary. */
function zeigePasswortWahl(pflicht) {
  kopf(pflicht ? null : 'Mein Konto');
  renderPasswortWahl($('#inhalt'), api, {
    pflicht,
    konto: pflicht || !ctx ? null : { name: `${ctx.profil.vorname} ${ctx.profil.nachname}`, rolle: ROLLEN[ctx.profil.rolle], email: api.sitzung()?.email, beschaeftigtSeit: ctx.profil.startdatum, sicht: kontoSicht(ctx.daten, ctx.heute) },
    abmeldenAlle: async () => { await api.abmeldenAlle(); ctx = null; zeigeLogin(); },
    fertig: () => hochfahren().catch((e) => { zeigeLogin(); $('#loginStatus').className = 'status bad'; $('#loginStatus').textContent = e.message; }),
    abbrechen: pflicht ? async () => { await api.abmelden(); ctx = null; zeigeLogin(); } : () => hochfahren().catch((e) => zeigeMeldung(e.message)),
  });
}

async function hochfahren() {
  if (api.sitzung().mussPasswortAendern) return zeigePasswortWahl(true);
  const userId = api.sitzung().userId;
  const profil = await ladeProfil(api, userId);
  if (!profil) throw new Error('Für dieses Konto ist noch kein Profil angelegt. Bitte die Leitung informieren.');
  const [grenzeMin, verfall, daten] = await Promise.all([ladeGrenzeMin(api), ladeVerfall(api), profil.rolle === 'traeger' ? leereDaten() : ladeDaten(api, profil.id)]);
  const heute = heuteFest ?? heuteIso();
  ctx = {
    api, profil, grenzeMin, verfall, heute, daten, alle: null,
    state: { tab: profil.rolle === 'traeger' ? 'leitung' : 'tag', woche: { datum: heute }, monat: { datum: `${heute.slice(0, 7)}-01` }, tagDatum: heute },
    // also reloads the own profile: start date and start balance live there (a Leitung can edit them for themselves)
    async neuLaden() {
      ctx.profil = (await ladeProfil(api, profil.id)) ?? ctx.profil;
      ctx.daten = profil.rolle === 'traeger' ? leereDaten() : await ladeDaten(api, profil.id);
      ctx.alle = null;
    },
    setzeTitel: (t) => { $('#titel').textContent = t ?? TITEL[ctx.state.tab]; },
  };
  const tabs = profil.rolle === 'traeger' ? ['leitung'] : profil.rolle === 'leitung' ? ['tag', 'woche', 'monat', 'leitung'] : ['tag', 'woche', 'monat'];
  $('#tabs').innerHTML = `<div class="tabbar-in">${tabs.map((t) => `<button data-tab="${t}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[t]}</svg><span>${TABS[t]}</span></button>`).join('')}</div>`;
  $('#tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { ctx.state.tab = b.dataset.tab; zeichne(); nachOben(); $('#inhalt').focus({ preventScroll: true }); } };
  kopf(TITEL[ctx.state.tab], `${profil.vorname} ${profil.nachname} · ${ROLLEN[profil.rolle]}`);
  // the avatar opens "Mein Konto" (own data, change password), for every role
  const av = $('#avatar');
  av.setAttribute('role', 'button'); av.tabIndex = 0;
  av.onclick = () => zeigePasswortWahl(false);
  av.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zeigePasswortWahl(false); } };
  if (profil.rolle === 'traeger') nurLesenTitel();
  zeichne();
}

/** Träger: every disabled control explains why (title), also after each redraw of a screen. */
let nurLesenBeobachter = null;
function nurLesenTitel() {
  const setze = () => $('#inhalt').querySelectorAll('button:disabled:not([title]),input:disabled:not([title]),select:disabled:not([title])').forEach((x) => { x.title = 'Nur lesen – als Träger keine Änderungen'; });
  nurLesenBeobachter?.disconnect();
  nurLesenBeobachter = new MutationObserver(setze);
  nurLesenBeobachter.observe($('#inhalt'), { childList: true, subtree: true });
  setze();
}

/** A new screen always starts at the top, without animation. */
export const nachOben = () => scrollTo({ top: 0, left: 0, behavior: 'instant' });

function zeichne() {
  hideTip();
  const { state, profil } = ctx;
  const el = $('#inhalt');
  el.onclick = el.onchange = el.oninput = null;
  const breite = state.tab === 'leitung' ? 'wide' : 'narrow';
  if (el.dataset.tabAktuell !== state.tab) {
    // soft fade-in only when the screen changes (transform/opacity only; skipped for reduced motion in CSS)
    el.className = breite;
    void el.offsetWidth;
    el.className = `${breite} enter`;
    el.dataset.tabAktuell = state.tab;
  }
  $('#titel').textContent = TITEL[state.tab];
  document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.tab === state.tab)));
  const subj = { profil, daten: ctx.daten };
  if (state.tab === 'tag') renderTag(el, ctx);
  else if (state.tab === 'woche') renderWoche(el, ctx, subj, state.woche, { onTag: (d) => { state.tagDatum = d; state.tab = 'tag'; zeichne(); } });
  else if (state.tab === 'monat') renderMonat(el, ctx, subj, state.monat);
  else renderLeitung(el, ctx);
}

start().catch((e) => zeigeMeldung(e.message));
