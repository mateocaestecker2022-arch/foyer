import assert from 'node:assert/strict';
import { base, A, B, C } from './pg.mjs';
const { db, en } = await base();
await en(A, `select foyer_creer('Maison','Alex')`);
const [{ code_invitation: code }] = await en(A, 'select * from foyers');
await assert.rejects(en(B, `select foyer_rejoindre('FAUX','Sam')`), /inconnu/);
await en(B, `select foyer_rejoindre($1,'Sam')`, [code.toLowerCase()]);
await en(C, `select foyer_creer('Voisins','Lou')`);
const [{ jeton }] = await en(A, 'select jeton from foyer_jetons');

const cas = [
  ['du riz', ['Riz']],
  ['Ajoute du lait à la liste de courses.', ['Lait']],
  ["des pâtes, de l'huile d'olive et de la crème", ['Pâtes', "Huile d'olive", 'Crème']],
  ['de l’eau', ['Eau']],
  ['1,5 litre de jus', ['1,5 litre de jus']],
  ['un kilo et demi de pommes', ['Kilo et demi de pommes']],
  ['deux baguettes et des œufs', ['Deux baguettes', 'Œufs']],
  ['dentifrice', ['Dentifrice']], ['lessive', ['Lessive']], ['desserts', ['Desserts']],
  ['  ', []],
];
for (const [texte, attendu] of cas) {
  await db.query('delete from foyer_courses');
  await en(null, 'select foyer_vocal($1,$2)', [jeton, texte]);
  assert.deepEqual((await en(B, 'select nom from foyer_courses')).map(r => r.nom).sort(), [...attendu].sort(), texte);
}
await db.query('delete from foyer_courses');
await en(A, `select foyer_ajouter('du riz')`); await en(B, `select foyer_ajouter('riz')`);
assert.equal((await en(A, 'select * from foyer_courses')).length, 1, 'pas de doublon');

// Événement terminé : jour par jour, et seulement par son foyer
await en(A, `insert into foyer_evenements(titre,jour,repetition) values ('Poubelles','2027-01-04','semaine')`);
const [{ id: eid }] = await en(A, 'select id from foyer_evenements');
const terminer = (u, j, f) => en(u, 'select foyer_terminer($1,$2,$3)', [eid, j, f]);
const faits = async () => (await en(A, 'select faits::text[] f from foyer_evenements'))[0].f;
await terminer(A, '2027-01-04', true); await terminer(B, '2027-01-11', true); await terminer(B, '2027-01-11', true);
await terminer(C, '2027-01-18', true);
assert.deepEqual(await faits(), ['2027-01-04', '2027-01-11']);
await terminer(B, '2027-01-04', false); assert.deepEqual(await faits(), ['2027-01-11']);
await assert.rejects(terminer(null, '2027-01-04', true), /permission denied/);

// Cloisonnement
assert.equal((await en(C, 'select * from foyer_courses')).length, 0);
assert.equal((await en(C, 'select * from foyers')).length, 1);
assert.equal((await en(B, 'select * from foyer_jetons')).length, 1);
await en(C, 'delete from foyer_courses');
assert.equal((await en(A, 'select * from foyer_courses')).length, 1);
const [{ id: fid }] = await en(A, 'select id from foyers');
await assert.rejects(en(C, `insert into foyer_courses(foyer_id,nom) values ($1,'x')`, [fid]), /row-level/);
await assert.rejects(en(C, `select foyer_inserer($1,$2,'x')`, [fid, C]), /permission denied/);
await assert.rejects(en(null, 'select * from foyer_courses'), /permission denied/);
await assert.rejects(en(null, `select foyer_ajouter('x')`), /permission denied/);
assert.match((await en(null, `select foyer_vocal('faux','riz') r`))[0].r, /plus valable/);
await en(A, 'select foyer_nouveau_jeton()');
assert.match((await en(null, `select foyer_vocal($1,'riz') r`, [jeton]))[0].r, /plus valable/);
await en(B, 'select foyer_quitter()');
assert.equal((await en(B, 'select * from foyer_courses')).length, 0);
await en(A, 'select foyer_quitter()');
assert.equal((await db.query('select * from foyers')).rows.length, 1);
console.log('Base : OK');
