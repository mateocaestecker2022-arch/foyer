// Prévient chaque téléphone abonné des événements du lendemain. Lancé par .github/workflows/rappels.yml.
// Le dépôt et ses journaux sont publics : n'y écrire ni titre, ni adresse, ni prénom.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function message(evts) {
  const quand = e => e.heure ? e.heure.slice(0, 5).replace(':', ' h ') : 'toute la journée';
  const lien = `./?jour=${evts[0].jour}`;
  // Pour le bouton « Terminé ». Au-delà de 20, le message dépasserait la taille permise.
  const fini = evts.length > 20 ? null : { jour: evts[0].jour, evenements: evts.map(e => e.evenement) };
  if (evts.length === 1) return { titre: `Demain : ${evts[0].titre}`, texte: quand(evts[0])[0].toUpperCase() + quand(evts[0]).slice(1), lien, fini };
  const lignes = evts.slice(0, 5).map(e => `${e.titre}, ${quand(e)}`);
  if (evts.length > 5) lignes.push(`et ${evts.length - 5} de plus`);
  return { titre: `Demain : ${evts.length} événements`, texte: lignes.join('\n'), lien, fini };
}

// rpc(nom, paramètres) parle à la base, pousser(abonnement, texte) au service de notifications.
export async function envoyer({ rpc, pousser, secret }) {
  const parTelephone = Map.groupBy(await rpc('foyer_rappels_a_envoyer', { p_secret: secret }), l => l.endpoint);
  const envoyes = [], morts = []; let echecs = 0;
  await Promise.all([...parTelephone].map(async ([endpoint, evts]) => {
    try {
      await pousser({ endpoint, keys: { p256dh: evts[0].p256dh, auth: evts[0].auth } }, JSON.stringify(message(evts)));
      envoyes.push(...evts.map(e => ({ endpoint, evenement: e.evenement, jour: e.jour })));
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) morts.push(endpoint);
      else { echecs++; console.error('Envoi refusé, code', e.statusCode ?? 'réseau'); }
    }
  }));
  await rpc('foyer_rappels_bilan', { p_secret: secret, p_envoyes: envoyes, p_morts: morts });
  return { telephones: parTelephone.size, echecs };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const webpush = await import('web-push');
  const fenetre = {};
  new Function('window', readFileSync(new URL('../config.js', import.meta.url), 'utf8'))(fenetre);
  const { url, cle, vapid } = fenetre.FOYER;
  webpush.setVapidDetails('https://mateocaestecker2022-arch.github.io/foyer/', vapid, process.env.VAPID_PRIVEE);
  const rpc = async (nom, corps) => {
    const r = await fetch(`${url}/rest/v1/rpc/${nom}`, { method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { apikey: cle, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    if (!r.ok) throw new Error(`${nom} : réponse ${r.status}`);
    return r.status === 204 ? null : r.json();
  };
  const { echecs } = await envoyer({ rpc, secret: process.env.RAPPELS_SECRET,
    pousser: (a, t) => webpush.sendNotification(a, t, { TTL: 12 * 3600, urgency: 'high', timeout: 20000 }) });
  console.log('Rappels : terminé');
  if (echecs) process.exit(1);
}
