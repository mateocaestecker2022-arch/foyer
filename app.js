'use strict';
const $ = id => document.getElementById(id);
const { url, cle } = window.FOYER;
// storageKey propre : budget-spa est servi depuis le même domaine github.io.
const sb = window.supabase.createClient(url, cle, { auth: { storageKey: 'foyer-session' } });
const VIDE = { foyer: null, moi: null, membres: [], courses: [], evts: [] };
let etat = { ...VIDE }, vue = 'courses', canal = null, evtEdite = null, dejaEcoute = false;

// ── Outils ─────────────────────────────────────────────────────
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const date = s => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j); };
let jour = iso(new Date()), moisVu = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
function el(tag, props = {}, ...enfants) { const e = Object.assign(document.createElement(tag), props); e.append(...enfants); return e; }
let minuterie;
function dire(t) { $('message').textContent = t; $('message').classList.add('visible'); clearTimeout(minuterie); minuterie = setTimeout(() => $('message').classList.remove('visible'), 4000); }
function traduire(e) {
  const m = e?.message || '';
  if (/invalid login/i.test(m)) return 'Email ou mot de passe incorrect.';
  if (/not confirmed/i.test(m)) return 'Confirme d\'abord ton adresse avec le lien reçu par email.';
  if (/already registered/i.test(m)) return 'Ce compte existe déjà : utilise « Se connecter ».';
  if (/fetch|network|load failed/i.test(m)) return 'Pas de connexion. Réessaie dans un instant.';
  return m || 'Une erreur est survenue.';
}
async function faire(requete) {
  try { const { data, error } = await requete; if (error) throw error; return { ok: true, data }; }
  catch (e) { dire(traduire(e)); return { ok: false }; }
}
function ecran(id) { for (const e of ['ecran-connexion', 'ecran-foyer', 'appli']) $(e).hidden = e !== id; }

// ── Données ────────────────────────────────────────────────────
let tour = 0;
async function charger() {
  const n = ++tour;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  const moi = session.user.id;
  try {
    const r = await Promise.all([
      sb.from('foyers').select('*'), sb.from('foyer_membres').select('*'),
      sb.from('foyer_courses').select('*').order('cree_le'), sb.from('foyer_evenements').select('*').order('jour'),
    ]);
    const erreur = r.find(x => x.error); if (erreur) throw erreur.error;
    if (n !== tour) return; // une lecture plus récente est partie
    const [f, m, c, e] = r.map(x => x.data);
    etat = { foyer: f[0] || null, moi, membres: m, courses: c, evts: e };
    localStorage.setItem('foyer-cache', JSON.stringify(etat));
    $('hors-ligne').hidden = true;
  } catch (e) {
    if (n !== tour) return;
    const cache = JSON.parse(localStorage.getItem('foyer-cache') || 'null');
    if (cache?.foyer && cache.moi === moi) { etat = cache; $('hors-ligne').hidden = false; }
    else { ecran('ecran-connexion'); return dire(traduire(e)); }
  }
  if (!etat.foyer) return ecran('ecran-foyer');
  ecran('appli'); abonner(); ouvrirRappel(); dessiner(); ecouterOuverture(); verifierRappels();
}
function abonner() {
  if (canal) return;
  canal = sb.channel('foyer');
  for (const table of ['foyer_courses', 'foyer_evenements', 'foyer_membres'])
    canal.on('postgres_changes', { event: '*', schema: 'public', table }, () => charger());
  canal.subscribe();
}
function oublier() {
  tour++; if (canal) sb.removeChannel(canal); canal = null;
  etat = { ...VIDE }; localStorage.removeItem('foyer-cache');
}

// ── Affichage ──────────────────────────────────────────────────
function dessiner() {
  for (const v of ['courses', 'calendrier', 'reglages']) $('v-' + v).hidden = v !== vue;
  document.querySelectorAll('[data-vue]').forEach(b => b.dataset.vue === vue ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  dessinerCourses(); dessinerCalendrier();
  $('nom-foyer').textContent = etat.foyer.nom;
  $('membres').textContent = etat.membres.map(m => m.prenom).join(', ');
  $('code').textContent = etat.foyer.code_invitation;
}
const prenom = id => etat.membres.find(m => m.user_id === id)?.prenom || '';
function ligneCourse(c) {
  const coche = el('input', { type: 'checkbox', checked: c.fait });
  coche.onchange = async () => {
    c.fait = coche.checked; dessinerCourses();
    await faire(sb.from('foyer_courses').update({ fait: c.fait }).eq('id', c.id)); charger();
  };
  const x = el('button', { className: 'suppr', textContent: '×', ariaLabel: `Supprimer ${c.nom}` });
  x.onclick = async () => { await faire(sb.from('foyer_courses').delete().eq('id', c.id)); charger(); };
  return el('li', {}, el('label', {}, coche, el('span', { textContent: c.nom }), el('span', { className: 'qui', textContent: etat.membres.length > 1 ? prenom(c.ajoute_par) : '' })), x);
}
function dessinerCourses() {
  const reste = etat.courses.filter(c => !c.fait), pris = etat.courses.filter(c => c.fait);
  $('a-acheter').replaceChildren(...reste.map(ligneCourse)); $('pris').replaceChildren(...pris.map(ligneCourse));
  $('reste').textContent = reste.length ? `${reste.length} à prendre` : '';
  $('courses-vide').hidden = reste.length > 0; $('bloc-pris').hidden = !pris.length;
}
function tombe(e, s) {
  if (s < e.jour) return false;
  if (e.jour === s) return true;
  const a = date(e.jour), b = date(s), dernier = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  const memeJour = b.getDate() === Math.min(a.getDate(), dernier); // le 31 tombe le 30 en avril
  if (e.repetition === 'semaine') return a.getDay() === b.getDay();
  if (e.repetition === 'mois') return memeJour;
  if (e.repetition === 'annee') return memeJour && a.getMonth() === b.getMonth();
  return false;
}
const evtsDu = s => etat.evts.filter(e => tombe(e, s)).sort((a, b) => (a.heure || '').localeCompare(b.heure || ''));
function dessinerCalendrier() {
  const a = moisVu.getFullYear(), m = moisVu.getMonth(), decalage = (moisVu.getDay() + 6) % 7;
  const cases = Math.ceil((decalage + new Date(a, m + 1, 0).getDate()) / 7) * 7;
  $('mois').textContent = moisVu.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  $('grille').replaceChildren(...Array.from({ length: cases }, (_, i) => {
    const d = new Date(a, m, 1 - decalage + i), s = iso(d), nb = evtsDu(s).length;
    const b = el('button', { className: (d.getMonth() !== m ? 'hors ' : '') + (s === iso(new Date()) ? 'auj' : '') }, String(d.getDate()),
      el('span', { className: 'points' }, ...Array.from({ length: Math.min(nb, 3) }, () => el('i'))));
    b.setAttribute('aria-pressed', s === jour);
    b.setAttribute('aria-label', d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (nb ? `, ${nb} événement${nb > 1 ? 's' : ''}` : ''));
    b.onclick = () => { jour = s; moisVu = new Date(d.getFullYear(), d.getMonth(), 1); dessinerCalendrier(); };
    return b;
  }));
  $('jour-titre').textContent = date(jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const evts = evtsDu(jour); $('evts-vide').hidden = evts.length > 0;
  $('evts').replaceChildren(...evts.map(e => {
    const s = jour, fait = (e.faits || []).includes(s);
    const coche = el('input', { type: 'checkbox', checked: fait, ariaLabel: `Terminé : ${e.titre}` });
    coche.onchange = async () => {
      e.faits = (e.faits || []).filter(j => j !== s).concat(coche.checked ? s : []); dessinerCalendrier();
      await faire(sb.rpc('foyer_terminer', { p_evenement: e.id, p_jour: s, p_fait: coche.checked })); charger();
    };
    const b = el('button', {}, el('time', { textContent: e.heure ? e.heure.slice(0, 5) : 'Journée' }), el('span', {}, e.titre, ...(e.note ? [el('small', { textContent: e.note })] : []), ...(fait ? [el('small', { textContent: 'Terminé' })] : [])));
    b.onclick = () => ouvrirEvt(e); return el('li', { className: fait ? 'fait' : '' }, el('label', {}, coche), b);
  }));
}

// ── Courses ────────────────────────────────────────────────────
async function ajouter(texte) {
  const r = await faire(sb.rpc('foyer_ajouter', { p_texte: texte }));
  if (r.ok) { dire(r.data); await charger(); }
  return r.ok;
}
$('f-course').onsubmit = async ev => {
  ev.preventDefault(); const champ = ev.target.elements.texte, t = champ.value.trim(); if (!t) return;
  champ.value = ''; if (!await ajouter(t) && !champ.value) champ.value = t;
};
$('vider').onclick = async () => { await faire(sb.from('foyer_courses').delete().eq('fait', true)); charger(); };

// ── Dictée ─────────────────────────────────────────────────────
const Dictee = window.SpeechRecognition || window.webkitSpeechRecognition;
let dictee = null;
function ecouter() {
  if (dictee) return dictee.stop();
  dictee = new Dictee(); dictee.lang = 'fr-FR'; $('micro').classList.add('actif'); dire('Je t\'écoute…');
  dictee.onresult = e => ajouter(e.results[0][0].transcript);
  dictee.onerror = e => { if (e.error !== 'aborted') dire(e.error === 'not-allowed' ? 'Autorise le micro pour dicter un article.' : 'Je n\'ai rien entendu. Touche le micro pour réessayer.'); };
  dictee.onend = () => { dictee = null; $('micro').classList.remove('actif'); };
  try { dictee.start(); } catch { dictee.onend(); }
}
$('micro').hidden = !Dictee; $('micro-absent').hidden = !!Dictee; $('auto-micro').disabled = !Dictee;
$('micro').onclick = ecouter;
$('auto-micro').checked = localStorage.getItem('foyer-auto-micro') === '1';
$('auto-micro').onchange = e => { localStorage.setItem('foyer-auto-micro', e.target.checked ? '1' : '0'); if (e.target.checked) { vue = 'courses'; dessiner(); ecouter(); } };
function ecouterOuverture() {
  if (dejaEcoute || document.hidden) return; dejaEcoute = true;
  const demande = new URLSearchParams(location.search).has('ecouter');
  if (Dictee && !dictee && (demande || $('auto-micro').checked)) { vue = 'courses'; dessiner(); ecouter(); }
}

// ── Calendrier ─────────────────────────────────────────────────
const bouger = n => { moisVu = new Date(moisVu.getFullYear(), moisVu.getMonth() + n, 1); dessinerCalendrier(); };
$('prec').onclick = () => bouger(-1); $('suiv').onclick = () => bouger(1);
$('auj').onclick = () => { const d = new Date(); jour = iso(d); moisVu = new Date(d.getFullYear(), d.getMonth(), 1); dessinerCalendrier(); };
function ouvrirEvt(e) {
  evtEdite = e; const f = $('f-evt').elements;
  f.titre.value = e?.titre || ''; f.jour.value = e?.jour || jour; f.heure.value = e?.heure?.slice(0, 5) || '';
  f.repetition.value = e?.repetition || 'aucune'; f.note.value = e?.note || '';
  $('evt-titre').textContent = e ? 'Modifier l\'événement' : 'Nouvel événement'; $('suppr-evt').hidden = !e; $('d-evt').showModal();
}
$('nouvel-evt').onclick = () => ouvrirEvt(null); $('annuler-evt').onclick = () => $('d-evt').close();
$('f-evt').onsubmit = async ev => {
  ev.preventDefault(); const f = ev.target.elements, bouton = ev.submitter;
  const v = { titre: f.titre.value.trim(), jour: f.jour.value, heure: f.heure.value || null, repetition: f.repetition.value, note: f.note.value.trim() };
  if (!v.titre) return f.titre.focus();
  if (bouton) bouton.disabled = true;
  const t = sb.from('foyer_evenements'), r = await faire(evtEdite ? t.update(v).eq('id', evtEdite.id) : t.insert(v));
  if (bouton) bouton.disabled = false;
  if (!r.ok) return $('d-evt').close(), $('d-evt').showModal();
  $('d-evt').close(); if (!evtEdite) { jour = v.jour; const d = date(jour); moisVu = new Date(d.getFullYear(), d.getMonth(), 1); } charger();
};
$('suppr-evt').onclick = async () => {
  const q = evtEdite.repetition === 'aucune' ? 'Supprimer cet événement ?' : 'Supprimer cet événement et toutes ses répétitions ?';
  if (!confirm(q)) return;
  if ((await faire(sb.from('foyer_evenements').delete().eq('id', evtEdite.id))).ok) { $('d-evt').close(); charger(); }
};

// ── Rappels la veille ──────────────────────────────────────────
const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
const RAPPELS = !!sw && 'PushManager' in window && 'Notification' in window;
let rappelsVerifies = false;
$('rappels').disabled = !RAPPELS; $('rappels-absent').hidden = RAPPELS;
const abonnementLocal = async () => RAPPELS ? (await sw.ready).pushManager.getSubscription() : null;
function inscrire(a) { const { endpoint, keys } = a.toJSON(); return faire(sb.rpc('foyer_abonner', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth })); }
// À chaque ouverture : l'adresse de notification d'un téléphone peut changer.
async function verifierRappels() {
  if (!RAPPELS || rappelsVerifies) return; rappelsVerifies = true;
  try { const a = await abonnementLocal(); $('rappels').checked = !!a && Notification.permission === 'granted' && (await inscrire(a)).ok; } catch { $('rappels').checked = false; }
}
async function couperRappels() {
  rappelsVerifies = false; $('rappels').checked = false;
  // Sans service worker prêt, « ready » n'aboutit jamais : ne pas bloquer la déconnexion.
  const a = await Promise.race([abonnementLocal().catch(() => null), new Promise(f => setTimeout(f, 2000, null))]);
  if (!a) return;
  try { await sb.rpc('foyer_desabonner', { p_endpoint: a.endpoint }); } catch { /* hors connexion : l'adresse coupée sera retirée à l'envoi */ }
  await a.unsubscribe().catch(() => {});
}
$('rappels').onchange = async ev => {
  const c = ev.target; if (!c.checked) return couperRappels();
  c.disabled = true;
  try {
    if (await Notification.requestPermission() !== 'granted') { c.checked = false; return dire('Autorise les notifications de Foyer dans les réglages du téléphone.'); }
    const reg = await sw.ready, b = atob(window.FOYER.vapid.replace(/-/g, '+').replace(/_/g, '/'));
    const a = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, x => x.charCodeAt(0)) });
    c.checked = (await inscrire(a)).ok; rappelsVerifies = c.checked;
    if (c.checked) await reg.showNotification('Rappels activés', { body: 'Tu seras prévenu ici la veille de chaque événement.', icon: 'icons/192.png', badge: 'icons/badge.png', lang: 'fr' });
  } catch { c.checked = false; dire('Impossible d\'activer les rappels sur ce téléphone.'); }
  finally { c.disabled = false; }
};
// Ouverture depuis une notification : montrer le jour concerné, sans lancer la dictée.
function ouvrirRappel() {
  const j = new URLSearchParams(location.search).get('jour'); if (!/^\d{4}-\d\d-\d\d$/.test(j || '')) return;
  history.replaceState(null, '', location.pathname); dejaEcoute = true;
  jour = j; const d = date(j); moisVu = new Date(d.getFullYear(), d.getMonth(), 1); vue = 'calendrier';
}

// ── Compte, foyer, réglages ────────────────────────────────────
$('f-connexion').onsubmit = async ev => {
  ev.preventDefault(); const f = ev.target.elements, ident = { email: f.email.value.trim(), password: f.mdp.value };
  if (ev.submitter?.value === 'creation') {
    const r = await faire(sb.auth.signUp({ ...ident, options: { emailRedirectTo: location.origin + location.pathname } }));
    if (r.ok && !r.data.session) dire('Compte créé. Ouvre le lien reçu par email, puis connecte-toi.');
  } else await faire(sb.auth.signInWithPassword(ident));
};
$('f-foyer').onsubmit = async ev => {
  ev.preventDefault(); const f = ev.target.elements, code = f.code.value.trim(), p = f.prenom.value.trim();
  const r = await faire(code ? sb.rpc('foyer_rejoindre', { p_code: code, p_prenom: p }) : sb.rpc('foyer_creer', { p_nom: 'Notre foyer', p_prenom: p }));
  if (r.ok) charger();
};
document.querySelectorAll('[data-deconnexion]').forEach(b => b.onclick = async () => { await couperRappels(); faire(sb.auth.signOut({ scope: 'local' })); });
document.querySelectorAll('[data-vue]').forEach(b => b.onclick = () => { vue = b.dataset.vue; dessiner(); scrollTo(0, 0); if (vue === 'reglages') lireJeton(); });
document.querySelectorAll('[data-copie]').forEach(b => b.onclick = async () => {
  try { await navigator.clipboard.writeText($(b.dataset.copie).textContent); dire('Copié.'); } catch { dire('Copie impossible : sélectionne le texte à la main.'); }
});
$('siri-url').textContent = url + '/rest/v1/rpc/foyer_vocal'; $('siri-cle').textContent = cle;
async function lireJeton() { const r = await faire(sb.from('foyer_jetons').select('*')); if (r.ok) $('siri-jeton').textContent = r.data[0]?.jeton || ''; }
$('nouveau-jeton').onclick = async () => {
  if (!confirm('L\'ancien jeton ne marchera plus dans ton raccourci Siri. Continuer ?')) return;
  if ((await faire(sb.rpc('foyer_nouveau_jeton'))).ok) lireJeton();
};
$('quitter').onclick = async () => {
  if (!confirm(etat.membres.length > 1 ? 'Quitter ce foyer ? Tu ne verras plus sa liste ni son calendrier.' : 'Tu es la seule personne du foyer : sa liste et son calendrier seront supprimés. Continuer ?')) return;
  if ((await faire(sb.rpc('foyer_quitter'))).ok) { await couperRappels(); oublier(); vue = 'courses'; charger(); }
};

// setTimeout : supabase-js interdit d'attendre un autre appel dans ce rappel.
let compte;
sb.auth.onAuthStateChange((_, session) => setTimeout(() => {
  const id = session?.user.id || null; if (id === compte) return; compte = id;
  if (id) charger(); else { oublier(); vue = 'courses'; $('siri-jeton').textContent = ''; ecran('ecran-connexion'); }
}));
document.addEventListener('visibilitychange', () => { if (document.hidden) dejaEcoute = false; else if (compte) charger(); });
addEventListener('online', () => compte && charger());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
