// Rappels de la veille : base réelle en mémoire, envoi simulé, puis service worker.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createECDH, randomBytes } from 'node:crypto';
import { base, A, B, C } from './pg.mjs';
import { envoyer, message } from '../rappels/envoyer.mjs';
const { db, en } = await base();

for (const [debut, rep, jour, attendu] of [
  ['2027-01-31', 'mois', '2027-02-28', true], ['2027-01-31', 'mois', '2027-04-30', true], ['2027-01-31', 'mois', '2027-03-30', false],
  ['2028-02-29', 'annee', '2029-02-28', true], ['2028-02-29', 'annee', '2032-02-28', false], ['2027-01-15', 'annee', '2028-02-15', false],
  ['2027-03-25', 'semaine', '2027-04-01', true], ['2027-03-25', 'semaine', '2027-04-02', false],
  ['2027-03-25', 'aucune', '2027-03-25', true], ['2027-03-25', 'aucune', '2027-04-01', false], ['2027-03-25', 'semaine', '2027-03-18', false],
]) assert.equal((await db.query('select foyer_tombe($1,$2,$3) r', [debut, rep, jour])).rows[0].r, attendu, `${debut} ${rep} ${jour}`);

await en(A, `select foyer_creer('Maison','Alex')`);
const [{ code_invitation: code }] = await en(A, 'select * from foyers');
await en(B, `select foyer_rejoindre($1,'Sam')`, [code]);
await en(C, `select foyer_creer('Voisins','Lou')`);
const tel = n => `https://fcm.googleapis.com/${n}`;
const abonner = (u, n) => en(u, `select foyer_abonner($1,'p','a')`, [tel(n)]);
await abonner(A, 'a'); await abonner(A, 'a'); await abonner(B, 'b'); await abonner(C, 'c');
await assert.rejects(en(A, `select foyer_abonner('https://exemple.fr/x','p','a')`), /check constraint/);
await en(C, 'select foyer_desabonner($1)', [tel('a')]); // sans effet : pas son téléphone
await assert.rejects(en(A, 'select * from foyer_abonnements'), /permission denied/);
await assert.rejects(en(null, 'select * from foyer_secret'), /permission denied/);
await assert.rejects(en(null, `select foyer_abonner('${tel('x')}','p','a')`), /permission denied/);
await assert.rejects(en(null, `select * from foyer_rappels_a_envoyer('secret')`), /Accès refusé/);
await db.query(`insert into foyer_secret values (sha256('secret'))`);
await assert.rejects(en(null, `select * from foyer_rappels_a_envoyer(null)`), /Accès refusé/);
await assert.rejects(en(null, `select foyer_rappels_bilan('faux','[]','{}')`), /Accès refusé/);

const demain = `(now() at time zone 'Europe/Paris')::date + 1`;
const evt = (u, titre, jour, heure = null, rep = 'aucune') => en(u, `insert into foyer_evenements(titre,jour,heure,repetition) values ($1,${jour},$2,$3)`, [titre, heure, rep]);
await evt(A, 'Dentiste', demain, '14:30'); await evt(B, 'Poubelles', `${demain} - 7`, null, 'semaine');
await evt(A, 'Plus tard', `${demain} + 1`); await evt(A, 'Ce jour', `${demain} - 1`);

const rpc = async (nom, p) => nom === 'foyer_rappels_a_envoyer'
  ? (await en(null, `select to_jsonb(x) j from ${nom}($1) x`, [p.p_secret])).map(l => l.j)
  : void await en(null, `select ${nom}($1,$2,$3)`, [p.p_secret, JSON.stringify(p.p_envoyes), p.p_morts]);
let recus = [], panne = {};
const passer = async () => { recus = []; return envoyer({ rpc, secret: 'secret', pousser: async (a, t) => {
  if (panne[a.endpoint]) throw Object.assign(new Error(), { statusCode: panne[a.endpoint] }); recus.push([a.endpoint, JSON.parse(t)]); } }); };
const erreur = console.error; console.error = () => {};
panne = { [tel('b')]: 500 }; assert.equal((await passer()).echecs, 1);
console.error = erreur;
assert.deepEqual(recus.map(r => r[0]), [tel('a')], 'le voisin ne reçoit rien');
assert.equal(recus[0][1].titre, 'Demain : 2 événements'); assert.equal(recus[0][1].texte, 'Poubelles, toute la journée\nDentiste, 14 h 30');
panne = {}; await passer(); assert.deepEqual(recus.map(r => r[0]), [tel('b')], 'seul l\'échec est repris');
await passer(); assert.equal(recus.length, 0, 'pas de doublon');
await evt(B, 'Dîner', demain, '20:00'); panne = { [tel('b')]: 410 }; await passer();
assert.equal(recus[0][1].titre, 'Demain : Dîner'); assert.equal(recus[0][1].texte, '20 h 00');
assert.equal((await db.query('select * from foyer_abonnements where endpoint=$1', [tel('b')])).rows.length, 0, 'téléphone disparu retiré');
await en(A, 'select foyer_quitter()');
assert.equal((await db.query('select * from foyer_abonnements where endpoint=$1', [tel('a')])).rows.length, 0, 'plus de rappel après avoir quitté');
assert.equal(message([{ titre: 'Fête', jour: '2027-01-02', heure: null }]).texte, 'Toute la journée');

// Service worker : affichage puis toucher.
const ecoute = {}, vu = [];
const page = { navigate: async u => vu.push(u), focus: async () => vu.push('focus') };
const self = { addEventListener: (n, f) => ecoute[n] = f, registration: { scope: 'https://x.io/foyer/', showNotification: async (...a) => vu.push(a) },
  clients: { matchAll: async () => [page], openWindow: async u => vu.push(['ouvre', u]) } };
vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, URL, location: { origin: 'https://x.io' } });
const jouer = async (n, e) => { let p; ecoute[n]({ ...e, waitUntil: x => p = x }); await p; };
const m = message([{ titre: 'Fête', jour: '2027-01-02', heure: null }]);
await jouer('push', { data: { json: () => m } });
assert.equal(vu[0][0], 'Demain : Fête');
const notification = { close() {}, data: vu[0][1].data };
await jouer('notificationclick', { notification });
assert.deepEqual(vu.slice(1), ['https://x.io/foyer/?jour=2027-01-02', 'focus']);
page.navigate = async () => { throw new Error(); }; await jouer('notificationclick', { notification });
assert.deepEqual(vu.at(-1), ['ouvre', 'https://x.io/foyer/?jour=2027-01-02']);

// La vraie bibliothèque d'envoi, chargée comme dans envoyer.mjs : signature et chiffrement, sans réseau.
const webpush = await import('web-push'), ecdh = createECDH('prime256v1'), cles = webpush.generateVAPIDKeys();
webpush.setVapidDetails('https://x.io/', cles.publicKey, cles.privateKey);
const envoi = webpush.generateRequestDetails({ endpoint: tel('z'), keys: { p256dh: ecdh.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') } }, JSON.stringify(m), { TTL: 60, urgency: 'high' });
assert.match(envoi.headers.Authorization, /^vapid t=/); assert.ok(envoi.body.length > 100); assert.equal(typeof webpush.sendNotification, 'function');
console.log('Rappels : OK');
