// Online leaderboard (Firebase Auth + Firestore) with a local fallback when Firebase isn't configured.
import { store } from './store.js';
import { firebaseConfig } from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1';
const LOCAL_KEY = 'ddd_local_scores';
export const MAX_SCORE = 9000000; // also enforced in firestore.rules

// profile pictures are only taken from Google and X, same as in firestore.rules
const PHOTO = /^https:\/\/(lh[0-9]+\.googleusercontent\.com|pbs\.twimg\.com)\//;
const toUser = (u) => (u ? { uid: u.uid, name: u.displayName || 'Anonymous Hoser', photo: u.photoURL || '', provider: (u.providerData[0] || {}).providerId || '' } : null);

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
      this.user = toUser(u);
      this.listeners.forEach((f) => f(this.user));
    });
  }

  onUser(f) { this.listeners.push(f); f(this.user); }

  async signIn(which) {
    await this.ready;
    if (!this.online) throw new Error('Online leaderboard is not set up yet (see README).');
    const P = which === 'twitter' ? new this.A.TwitterAuthProvider() : new this.A.GoogleAuthProvider();
    if (which !== 'twitter') P.setCustomParameters({ prompt: 'select_account' }); // always show the list of signed-in Google accounts
    try {
      this.user = toUser((await this.A.signInWithPopup(this.auth, P)).user);
    } catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
        await this.A.signInWithRedirect(this.auth, P);
      } else throw e;
    }
  }
  photo(u) { return PHOTO.test(u.photo) && u.photo.length <= 500 ? u.photo : ''; }
  async signOut() { if (this.online) await this.A.signOut(this.auth); }

  // run: {score, time, place, knocks}; guestName is used when nobody is signed in
  async submit(run, guestName, school = '') {
    const localName = cleanName(guestName);
    await this.ready;
    const entry = { ...run, score: Math.round(Math.min(run.score, MAX_SCORE)), time: Math.round(run.time * 100) / 100 };
    // always keep a local copy
    const local = this.localList();
    // (signing in after a run saves that run again: keep one local row for it)
    const again = local.findIndex((r) => r.score === entry.score && r.time === entry.time);
    if (again >= 0) local.splice(again, 1);
    local.push({ ...entry, ...(school && { school }), name: (this.user && this.user.name) || localName || 'You', at: Date.now() });
    local.sort((a, b) => b.score - a.score);
    store.setItem(LOCAL_KEY, JSON.stringify(local.slice(0, 50)));
    if (!this.online) return { saved: 'local' };
    // the online board holds one best score per signed-in player
    const who = this.user; if (!who) return { saved: 'local' };
    const { doc, getDoc, setDoc, serverTimestamp } = this.F;
    const ref = doc(this.db, 'scores', who.uid);
    const prev = await getDoc(ref);
    if (prev.exists() && prev.data().score >= entry.score) return { saved: 'kept-best', best: prev.data().score };
    const row = { name: who.name.slice(0, 40), photo: this.photo(who), provider: who.provider, score: entry.score, time: entry.time, place: entry.place, knocks: entry.knocks, updatedAt: serverTimestamp() };
    // a score must never be lost because of the school beside it
    if (school) await setDoc(ref, { ...row, school }).catch((e) => { if (e.code !== 'permission-denied') throw e; return setDoc(ref, row); });
    else await setDoc(ref, row);
    this.board = null;
    return { saved: 'online' };
  }

  localList() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || []; } catch { return []; }
  }

  async top50() {
    await this.ready;
    if (!this.online) return { online: false, rows: this.localList().slice(0, 50) };
    if (this.board && Date.now() - this.board.at < 60000) return this.board; // opening it again within a minute costs nothing
    const { collection, query, orderBy, limit, getDocs } = this.F;
    const snap = await getDocs(query(collection(this.db, 'scores'), orderBy('score', 'desc'), limit(50)));
    return (this.board = { online: true, at: Date.now(), rows: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  }
}

// guest names: letters, numbers, spaces and a few symbols, 2-20 characters
export function cleanName(n) {
  const c = String(n || '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  return c.length >= 2 ? c : 'Guest Driver';
}
