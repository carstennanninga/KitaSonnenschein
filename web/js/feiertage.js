// Statutory public holidays of a year and German state (F-29). Pure functions, no clock,
// no external service. Only the holidays that apply to the whole state are listed; regional
// ones (e.g. Fronleichnam in parts of Saxony/Thuringia, Mariä Himmelfahrt in parts of Bavaria,
// Augsburger Friedensfest) are not, the Leitung adds those by hand. Without warranty: the
// Leitung checks the list before taking it over.
import { addTage } from './logik.js';

export const LAENDER = [
  ['BW', 'Baden-Württemberg'], ['BY', 'Bayern'], ['BE', 'Berlin'], ['BB', 'Brandenburg'], ['HB', 'Bremen'],
  ['HH', 'Hamburg'], ['HE', 'Hessen'], ['MV', 'Mecklenburg-Vorpommern'], ['NI', 'Niedersachsen'],
  ['NW', 'Nordrhein-Westfalen'], ['RP', 'Rheinland-Pfalz'], ['SL', 'Saarland'], ['SN', 'Sachsen'],
  ['ST', 'Sachsen-Anhalt'], ['SH', 'Schleswig-Holstein'], ['TH', 'Thüringen'],
].map(([kuerzel, name]) => ({ kuerzel, name }));

const p2 = (n) => String(n).padStart(2, '0');

/** Easter Sunday of the year (Gregorian calendar, "Anonymous Gregorian" algorithm) as YYYY-MM-DD. */
export function ostersonntag(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return `${jahr}-${p2(monat)}-${p2(tag)}`;
}

/** Buß- und Bettag: the Wednesday before 23 November (Saxony). */
export function bussUndBettag(jahr) {
  const wt = new Date(Date.UTC(jahr, 10, 23)).getUTCDay(); // 0 = Sunday ... 3 = Wednesday
  return addTage(`${jahr}-11-23`, -(((wt - 3 + 7) % 7) || 7));
}

/** Holidays of the state for the year: [{ datum: 'YYYY-MM-DD', bezeichnung }] sorted by date. */
export function feiertageFuer(jahr, land) {
  const o = ostersonntag(jahr);
  const f = [
    [`${jahr}-01-01`, 'Neujahr'],
    [addTage(o, -2), 'Karfreitag'],
    [addTage(o, 1), 'Ostermontag'],
    [`${jahr}-05-01`, 'Tag der Arbeit'],
    [addTage(o, 39), 'Christi Himmelfahrt'],
    [addTage(o, 50), 'Pfingstmontag'],
    [`${jahr}-10-03`, 'Tag der Deutschen Einheit'],
    [`${jahr}-12-25`, '1. Weihnachtstag'],
    [`${jahr}-12-26`, '2. Weihnachtstag'],
  ];
  const nur = (laender, datum, name) => { if (laender.includes(land)) f.push([datum, name]); };
  nur(['BW', 'BY', 'ST'], `${jahr}-01-06`, 'Heilige Drei Könige');
  if (land === 'BE' && jahr >= 2019) f.push([`${jahr}-03-08`, 'Internationaler Frauentag']);
  if (land === 'MV' && jahr >= 2023) f.push([`${jahr}-03-08`, 'Internationaler Frauentag']);
  nur(['BB'], o, 'Ostersonntag');
  nur(['BB'], addTage(o, 49), 'Pfingstsonntag');
  nur(['BW', 'BY', 'HE', 'NW', 'RP', 'SL'], addTage(o, 60), 'Fronleichnam');
  nur(['SL'], `${jahr}-08-15`, 'Mariä Himmelfahrt');
  if (land === 'TH' && jahr >= 2019) f.push([`${jahr}-09-20`, 'Weltkindertag']);
  const reformation = ['BB', 'MV', 'SN', 'ST', 'TH'].includes(land) || (['HB', 'HH', 'NI', 'SH'].includes(land) && jahr >= 2018);
  if (reformation) f.push([`${jahr}-10-31`, 'Reformationstag']);
  nur(['BW', 'BY', 'NW', 'RP', 'SL'], `${jahr}-11-01`, 'Allerheiligen');
  nur(['SN'], bussUndBettag(jahr), 'Buß- und Bettag');
  return f.map(([datum, bezeichnung]) => ({ datum, bezeichnung })).sort((a, b) => a.datum.localeCompare(b.datum));
}
