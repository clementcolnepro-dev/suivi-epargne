import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore/lite';
import { createSync } from './sync.js';

const conf = window.FIREBASE_CONFIG, $ = i => document.getElementById(i);
if (conf && conf.apiKey) {
  const fb = initializeApp(conf), auth = getAuth(fb), db = getFirestore(fb);
  auth.languageCode = 'fr';
  const ref = uid => doc(db, 'users', uid, 'apps', 'suivi-epargne');
  const remote = {
    async read(uid) { const s = await getDoc(ref(uid)); return s.exists() ? s.data() : null },
    write: (uid, data, rev) => runTransaction(db, async t => {
      const s = await t.get(ref(uid)), actuel = s.exists() ? s.data().rev : null;
      if (actuel !== rev) throw Object.assign(new Error('conflit'), { code: 'conflit' });
      const suivant = (rev || 0) + 1;
      t.set(ref(uid), { data, rev: suivant, maj: serverTimestamp() });
      return suivant;
    })
  };
  const ui = (e, info) => {
    $('c-conflit').hidden = e !== 'conflit';
    if (e === 'sync') $('c-etat').textContent = 'Synchronisation…';
    if (e === 'ok') $('c-etat').textContent = '✓ Synchronisé à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (e === 'conflit') {
      const d = info.maj && info.maj.toDate ? info.maj.toDate().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '';
      $('c-etat').textContent = 'Synchro en pause';
      $('c-date').textContent = d ? ' (enregistrées le ' + d + ')' : '';
      window.epargne.etat('Choix à faire dans Réglages', true);
    }
    if (e === 'erreur') {
      console.error(info);
      $('c-etat').textContent = info && info.code === 'permission-denied' ? 'Accès refusé : vérifie les règles Firestore.' : 'Pas de synchro pour le moment. Tes données restent sur ce téléphone, nouvel essai à la prochaine ouverture.';
    }
  };
  const s = createSync({ app: window.epargne, remote, store: localStorage, ui });
  window.epargne.onChange = s.modifie;
  $('c-carte').hidden = false;
  onAuthStateChanged(auth, u => {
    $('c-out').hidden = !!u; $('c-in').hidden = !u; $('c-conflit').hidden = true;
    $('c-mail').textContent = u ? u.email : '';
    $('sv-txt').textContent = u ? "Tes données sont enregistrées dans ton compte. L'export reste utile comme copie de secours." : $('sv-txt').dataset.local;
    s.setUser(u ? u.uid : null);
  });
  $('c-login').addEventListener('click', async () => {
    $('c-err').textContent = '';
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth, p) }
    catch (e) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
      $('c-err').textContent = ({ 'auth/popup-blocked': 'La fenêtre Google a été bloquée. Réessaie.', 'auth/network-request-failed': 'Pas de connexion internet.', 'auth/unauthorized-domain': "Ce site n'est pas dans les domaines autorisés de Firebase." })[e.code] || 'Connexion impossible (' + e.code + ').';
    }
  });
  $('c-logout').addEventListener('click', () => signOut(auth));
  $('c-ligne').addEventListener('click', () => s.choisir(true));
  $('c-tel').addEventListener('click', () => s.choisir(false));
  document.addEventListener('visibilitychange', () => { s.sync() });
  window.addEventListener('online', () => s.sync());
}
