// Online leaderboard (Firebase Auth + Firestore) with a local fallback when Firebase isn't configured.
import { store } from './store.js';
import { firebaseConfig } from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1';
const LOCAL_KEY = 'ddd_local_scores';
export const MAX_SCORE = 120000; // also enforced in firestore.rules

export class Leaderboard {
  constructor() {
    this.online = !!firebaseConfig;
    this.user = null;
    this.listeners = [];
    this.ready = this.online ? this.initFirebase().catch((e) => { console.warn('Firebase failed, using local leaderboard', e); this.online = false; }) : Promise.resolve();
  }

  async initFirebase() {
    const [{ initializeApp }, auth, fs] = await Promise.all([
      import(`${FB}/firebase-app.js`),
      import(`${FB}/firebase-auth.js`),
      import(`${FB}/firebase-firestore.js`),
    ]);
    this.app = initializeApp(firebaseConfig);
    this.A = auth; this.F = fs;
    this.auth = auth.getAuth(this.app);
    this.db = fs.getFirestore(this.app);
    auth.getRedirectResult(this.auth).catch(() => {});
    auth.onAuthStateChanged(this.auth, (u) => {
      // guests get a silent anonymous account: they can post scores but count as "not signed in" in the UI
      this.anon = u && u.isAnonymous ? u : null;
      if (u && u.isAnonymous) u = null;
      this.user = u ? { uid: u.uid, name: u.displayName || 'Anonymous Hoser', photo: u.photoURL || '', provider: (u.providerData[0] || {}).providerId || '' } : null;
      this.listeners.forEach((f) => f(this.user));
    });
  }

  onUser(f) { this.listeners.push(f); f(this.user); }

  async signIn(which) {
    await this.ready;
    if (!this.online) throw new Error('Online leaderboard is not set up yet (see README).');
    const P = which === 'twitter' ? new this.A.TwitterAuthProvider() : new this.A.GoogleAuthProvider();
    try {
      await this.A.signInWithPopup(this.auth, P);
    } catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
        await this.A.signInWithRedirect(this.auth, P);
      } else throw e;
    }
  }
  async signOut() { if (this.online) await this.A.signOut(this.auth); }

  // run: {score, time, place, knocks}; guestName is used when nobody is signed in
  async submit(run, guestName) {
    const localName = cleanName(guestName);
    await this.ready;
    const entry = { ...run, score: Math.round(Math.min(run.score, MAX_SCORE)), time: Math.round(run.time * 100) / 100 };
    // always keep a local copy
    const local = this.localList();
    local.push({ ...entry, name: (this.user && this.user.name) || localName || 'You', at: Date.now() });
    local.sort((a, b) => b.score - a.score);
    store.setItem(LOCAL_KEY, JSON.stringify(local.slice(0, 50)));
    if (!this.online) return { saved: 'local' };
    // not signed in: post as a guest under an anonymous account (one best score per browser)
    let who = this.user;
    if (!who) {
      if (!this.anon) this.anon = (await this.A.signInAnonymously(this.auth)).user;
      who = { uid: this.anon.uid, name: localName, photo: '', provider: 'guest' };
    }
    const { doc, getDoc, setDoc, serverTimestamp } = this.F;
    const ref = doc(this.db, 'scores', who.uid);
    const prev = await getDoc(ref);
    if (prev.exists() && prev.data().score >= entry.score) return { saved: 'kept-best', best: prev.data().score };
    await setDoc(ref, { name: who.name.slice(0, 40), photo: who.photo.slice(0, 500), provider: who.provider, score: entry.score, time: entry.time, place: entry.place, knocks: entry.knocks, updatedAt: serverTimestamp() });
    return { saved: 'online', guest: !this.user };
  }

  localList() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || []; } catch { return []; }
  }

  async top50() {
    await this.ready;
    if (!this.online) return { online: false, rows: this.localList().slice(0, 50) };
    const { collection, query, orderBy, limit, getDocs } = this.F;
    const snap = await getDocs(query(collection(this.db, 'scores'), orderBy('score', 'desc'), limit(50)));
    return { online: true, rows: snap.docs.map((d) => ({ id: d.id, ...d.data() })) };
  }
}

// guest names: letters, numbers, spaces and a few symbols, 2-20 characters
export function cleanName(n) {
  const c = String(n || '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  return c.length >= 2 ? c : 'Guest Driver';
}
