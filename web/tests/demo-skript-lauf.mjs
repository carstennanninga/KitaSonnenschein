// Helper process of demo-skript.test.js: fake Supabase, then the script twice in one process.
import './fake-supabase.mjs';
const S = new URL('../../scripts/demo-daten-anlegen.mjs', import.meta.url).href;
process.argv = [process.argv[0], 'x', '--ausfuehren'];
await import(`${S}?erster`);
console.log('=====ZWEITER LAUF');
await import(`${S}?zweiter`);
