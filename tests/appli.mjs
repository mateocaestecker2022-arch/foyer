// L'appli réelle dans Chromium ; seul le client Supabase est remplacé, branché sur le vrai schéma (pg.mjs).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { base, A, B } from './pg.mjs';
const { db, en } = await base();
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = createServer(async (q, r) => {
  let f = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
  try { const d = await readFile(new URL('../' + f, import.meta.url)); r.setHeader('content-type', TYPES[f.split('.').pop()]); r.end(d); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
await new Promise(r => srv.once('listening', r));
const adresse = `http://localhost:${srv.address().port}/`;
const faux = uid => `(() => {
  let s = null, cb;
  const q = (t) => { const o = { t, op: 'select', w: null, v: null, tri: null };
    const api = { select: () => api, order: c => (o.tri = c, api), insert: v => (o.op='insert', o.v=v, api), update: v => (o.op='update', o.v=v, api),
      delete: () => (o.op='delete', api), eq: (c, v) => (o.w=[c, v], api), then: (a, b) => window.__req('${uid}', o).then(a, b) }; return api; };
  window.supabase = { createClient: () => ({ from: q, rpc: (f, p) => window.__req('${uid}', { rpc: f, p }),
    channel: () => ({ on() { return this }, subscribe() {} }), removeChannel() {},
    auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange: f => { cb = f; f('INITIAL_SESSION', s) },
      signInWithPassword: async () => { s = { user: { id: '${uid}' } }; cb('SIGNED_IN', s); return { data: {}, error: null } },
      signOut: async () => { s = null; cb('SIGNED_OUT', null); return { error: null } } } }) };
  let abo = null; window.__notifs = [];
  const reg = { showNotification: async t => window.__notifs.push(t), pushManager: { getSubscription: async () => abo,
    subscribe: async o => abo = { endpoint: 'https://fcm.googleapis.com/${uid}', taille: o.applicationServerKey.length,
      toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'p', auth: 'a' } } }, unsubscribe: async () => (abo = null, true) } } };
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) } });
  window.__abo = () => abo; window.PushManager = class {};
  window.Notification = { permission: 'granted', requestPermission: async () => 'granted' };
  window.SpeechRecognition = class { start() { setTimeout(() => { this.onresult({ results: [[{ transcript: 'des tomates et du sel' }]] }); this.onend() }, 50) } stop() {} };
})()`;
async function requete(uid, o) {
  try {
    if (o.rpc) { const k = Object.keys(o.p || {}); const r = await en(uid, `select ${o.rpc}(${k.map((c, i) => `${c} => $${i + 1}`)}) r`, Object.values(o.p || {})); return { data: r[0].r, error: null }; }
    const k = Object.keys(o.v || {}), p = Object.values(o.v || {}); let sql;
    if (o.op === 'insert') sql = `insert into ${o.t}(${k}) values (${k.map((_, i) => '$' + (i + 1))})`;
    else { sql = o.op === 'select' ? `select to_jsonb(x) j from ${o.t} x` : o.op === 'delete' ? `delete from ${o.t}` : `update ${o.t} set ${k.map((c, i) => `${c}=$${i + 1}`)}`;
      if (o.w) { p.push(o.w[1]); sql += ` where ${o.w[0]}=$${p.length}`; } if (o.tri) sql += ` order by ${o.tri}`; }
    const r = await en(uid, sql, p); return { data: r.map(x => x.j), error: null };
  } catch (e) { return { data: null, error: { message: e.message } }; }
}
const nav = await chromium.launch(), erreurs = [];
async function telephone(uid, scheme = 'light') {
  const ctx = await nav.newContext({ viewport: { width: 375, height: 760 }, colorScheme: scheme, locale: 'fr-FR', serviceWorkers: 'block' });
  await ctx.exposeFunction('__req', requete);
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: faux(uid) }));
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', e => erreurs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(adresse); await p.fill('[name=email]', 'a@b.fr'); await p.fill('[name=mdp]', 'secret1'); await p.click('text=Se connecter'); return p;
}
const photo = (p, n) => process.env.PHOTOS && p.screenshot({ path: `${process.env.PHOTOS}/${n}.png`, fullPage: n === 'reglages' });
const large = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement horizontal');

const a = await telephone(A);
await a.fill('[name=prenom]', 'Alex'); await a.click('text=Continuer');
await a.fill('[name=texte]', 'du riz, des pâtes et du lait'); await a.click('#f-course .principal');
await a.waitForSelector('#a-acheter li:nth-child(3)');
await a.click('#micro'); await a.waitForSelector('#a-acheter li:nth-child(5)');
await a.click('[data-vue=reglages]'); await a.waitForFunction(() => document.getElementById('siri-jeton').textContent.length === 32);
await a.click('#rappels'); await a.waitForFunction(() => window.__notifs.length === 1);
assert.equal(await a.evaluate(() => window.__abo().taille), 65, 'clé VAPID');
assert.equal((await db.query('select * from foyer_abonnements')).rows.length, 1);
await a.click('#rappels'); await a.waitForFunction(() => !window.__abo());
assert.equal((await db.query('select * from foyer_abonnements')).rows.length, 0);
await a.click('#rappels'); await a.waitForFunction(() => window.__notifs.length === 2);
const code = await a.textContent('#code'); await large(a); await photo(a, 'reglages');

const b = await telephone(B, 'dark');
await b.fill('[name=prenom]', 'Sam'); await b.fill('[name=code]', code); await b.click('text=Continuer');
await b.waitForSelector('#a-acheter li:nth-child(5)');
await b.click('#a-acheter li:first-child input'); await b.waitForSelector('#pris li'); await large(b); await photo(b, 'courses');
await b.waitForTimeout(300);
assert.equal((await db.query('select * from foyer_courses where fait')).rows.length, 1);
await b.click('#vider'); await b.waitForSelector('#pris li', { state: 'detached' });

await b.click('[data-vue=calendrier]'); await b.click('#nouvel-evt');
assert.ok(await b.evaluate(() => { const e = document.querySelector('#v-calendrier header'); return e.scrollWidth <= e.clientWidth; }), 'en-tête trop large'); await b.fill('[name=titre]', 'Dîner <b>chez Paul</b>'); await b.fill('[name=jour]', '2027-01-31'); await b.fill('[name=heure]', '19:30');
await b.selectOption('[name=repetition]', 'mois'); await photo(b, 'evenement'); await b.click('#f-evt .principal');
await b.waitForSelector('#evts li'); assert.match(await b.textContent('#evts'), /19:30Dîner <b>chez Paul<\/b>/);
await b.click('#evts input'); await b.waitForSelector('#evts li.fait'); await b.waitForTimeout(300);
assert.deepEqual((await db.query('select faits::text[] f from foyer_evenements')).rows[0].f, ['2027-01-31']);
assert.ok(await b.isChecked('#evts input')); await large(b); await photo(b, 'termine');
await b.click('#suiv'); await b.click('[aria-label^="dimanche 28 février"]'); assert.equal(await b.locator('#evts li').count(), 1);
assert.equal(await b.locator('#evts li.fait').count(), 0, 'les autres répétitions restent à faire');

// Le premier téléphone revient au premier plan : il voit tout.
await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await a.click('[data-vue=calendrier]');
while (!/janvier 2027/i.test(await a.textContent('#mois'))) await a.click('#suiv');
await a.click('[aria-label^="dimanche 31 janvier"]'); await a.waitForSelector('#evts li'); await large(a); await photo(a, 'calendrier');
await a.click('#evts button'); await a.click('#suppr-evt'); await a.waitForSelector('#evts li', { state: 'detached' });
await a.click('[data-vue=reglages]'); await a.click('#v-reglages [data-deconnexion]'); await a.waitForSelector('#ecran-connexion:not([hidden])');
assert.equal(await a.evaluate(() => localStorage.getItem('foyer-cache')), null);
assert.equal((await db.query('select * from foyer_abonnements')).rows.length, 0, 'déconnexion : plus de rappels');

// Ouverture depuis une notification : le bon jour, sans dictée même si elle est réglée à l'ouverture.
await b.evaluate(() => localStorage.setItem('foyer-auto-micro', '1'));
await b.goto(adresse + '?jour=2027-03-05'); await b.fill('[name=email]', 'a@b.fr'); await b.fill('[name=mdp]', 'secret1'); await b.click('text=Se connecter');
await b.waitForSelector('#v-calendrier:not([hidden])'); assert.match(await b.textContent('#jour-titre'), /vendredi 5 mars/);
await b.waitForTimeout(200); assert.ok(await b.isVisible('#v-calendrier')); assert.equal(await b.evaluate(() => location.search), '');
assert.deepEqual(erreurs, []);
await nav.close(); srv.close(); console.log('Appli : OK');
