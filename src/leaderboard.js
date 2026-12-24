// Online leaderboard (Firebase Auth + Firestore) with a local fallback when Firebase isn't configured.
import { store } from './store.js';
import { firebaseConfig } from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1';
const LOCAL_KEY = 'ddd_local_scores', GUEST_KEY = 'ddd_guest', NAME_KEY = 'ddd_name', IN_KEY = 'ddd_signed_in';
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
      store.setItem(IN_KEY, u ? '1' : ''); this.user = toUser(u); if (u) this.moving = this.moveGuest(this.user).catch((e) => console.warn('guest score', e));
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

  // ---------- guests: the name they typed, or Guest 1, Guest 2 ... They have a sign-in of their own, beside the real one, so that
  // everywhere else in the game "signed in" still means a Google player. ----------
  get guest() { try { return JSON.parse(store.getItem(GUEST_KEY)); } catch { return null; } } // { uid, n, on }
  get name() { return store.getItem(NAME_KEY) || ''; }
  get guestLabel() { return this.name || (this.guest?.n ? `Guest ${+this.guest.n}` : ''); }
  // ask for a name once, and never while a Google player is still being signed in again
  get asksName() { return this.online && !this.user && store.getItem(IN_KEY) !== '1' && store.getItem(NAME_KEY) === null; }
  async setName(name) {
    store.setItem(NAME_KEY, name); const g = this.guest; if (!g?.on || this.user) return;
    await this.ready; const { db } = await this.guestSide(), { doc, updateDoc, serverTimestamp } = this.F; // a score that is on the board already
    await updateDoc(doc(db, 'scores', g.uid), { name: name || `Guest ${(await this.guestNumber()).n}`, updatedAt: serverTimestamp() }); this.board = null;
  }
  async guestSide() {
    this.G ||= (async () => {
      const app = this.app2 ||= (await import(`${FB}/firebase-app.js`)).initializeApp(firebaseConfig, 'guest'), auth = this.A.getAuth(app); await auth.authStateReady();
      return { auth, db: this.F.getFirestore(app) };
    })().catch((e) => { this.G = null; throw e; });
    return this.G;
  }
  async guestId() {
    const { auth } = await this.guestSide(), uid = (auth.currentUser || (await this.A.signInAnonymously(auth)).user).uid;
    if (this.guest?.uid !== uid) store.setItem(GUEST_KEY, JSON.stringify({ uid })); return this.guest;
  }
  async guestNumber() {
    let g = await this.guestId(); if (g.n) return g; const { db } = await this.guestSide(), { doc, runTransaction } = this.F, { uid } = g;
    const take = () => runTransaction(db, async (t) => {
      const mine = doc(db, 'guests', uid), counter = doc(db, 'meta', 'guests'), had = await t.get(mine); if (had.exists()) return had.data().n;
      const next = ((await t.get(counter)).data()?.n || 0) + 1; t.set(counter, { n: next }); t.set(mine, { n: next }); return next;
    });
    // two guests can reach for the same number at once: the slower one is refused and tries again
    let n; for (let i = 0; ; i++) { try { n = await take(); break; } catch (e) { if (i >= 5 || e.code !== 'permission-denied') throw e; await new Promise((r) => setTimeout(r, 150 + Math.random() * 500 * (i + 1))); } }
    g = { ...g, n }; store.setItem(GUEST_KEY, JSON.stringify(g)); return g;
  }
  // whoever signs in takes their guest score along
  async moveGuest(user) {
    const g = this.guest; if (!g?.on) return; const { auth, db } = await this.guestSide(), { doc, getDoc, deleteDoc } = this.F;
    if (auth.currentUser?.uid === g.uid) {
      const ref = doc(db, 'scores', g.uid), d = (await getDoc(ref)).data();
      if (d) { await this.write(this.db, user.uid, { ...d, name: user.name, photo: this.photo(user), provider: user.provider }, d.school); await deleteDoc(ref); }
    }
    store.setItem(GUEST_KEY, JSON.stringify({ ...g, on: false })); this.board = null;
  }

  // one best score per player
  async write(db, uid, entry, school) {
    const { doc, getDoc, setDoc, serverTimestamp } = this.F, ref = doc(db, 'scores', uid), prev = (await getDoc(ref)).data();
    if (prev && prev.score >= entry.score) return prev.score === entry.score && prev.time === entry.time ? { saved: 'online' } : { saved: 'kept-best', best: prev.score };
    const row = { name: entry.name.slice(0, 40), photo: entry.photo, provider: entry.provider, score: entry.score, time: entry.time, place: entry.place, knocks: entry.knocks, updatedAt: serverTimestamp() };
    // a score must never be lost because of the school beside it
    if (school) await setDoc(ref, { ...row, school }).catch((e) => { if (e.code !== 'permission-denied') throw e; return setDoc(ref, row); });
    else await setDoc(ref, row);
    this.board = null;
    return { saved: 'online' };
  }

  // run: {score, time, place, knocks}
  async submit(run, school = '') {
    await this.ready;
    const entry = { ...run, score: Math.round(Math.min(run.score, MAX_SCORE)), time: Math.round(run.time * 100) / 100 };
    // always keep a local copy
    const local = this.localList();
    // (signing in after a run saves that run again: keep one local row for it)
    const again = local.findIndex((r) => r.score === entry.score && r.time === entry.time);
    if (again >= 0) local.splice(again, 1);
    local.push({ ...entry, ...(school && { school }), name: (this.user && this.user.name) || this.name || 'You', at: Date.now() });
    local.sort((a, b) => b.score - a.score);
    store.setItem(LOCAL_KEY, JSON.stringify(local.slice(0, 50)));
    if (!this.online) return { saved: 'local' };
    await this.moving;
    const who = this.user; if (who) return this.write(this.db, who.uid, { ...entry, name: who.name, photo: this.photo(who), provider: who.provider }, school);
    try {
      const send = async (g, name) => {
        const r = await this.write((await this.guestSide()).db, g.uid, { ...entry, name, photo: '', provider: 'guest' }, school);
        store.setItem(GUEST_KEY, JSON.stringify({ ...this.guest, on: true })); return { ...r, guest: name };
      };
      if (this.name) try { return await send(await this.guestId(), this.name); } catch (e) { if (e.code !== 'permission-denied') throw e; } // the rules refuse this name: use a number
      const g = await this.guestNumber(); return await send(g, `Guest ${g.n}`);
    } catch (e) { console.warn('guest', e); return { saved: 'local' }; } // it stays on this device, and signing in still saves it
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

// Names that guests type: 2 to 20 letters, numbers, spaces and . _ ' - . Everyone in Canada can read them, so rude words are refused,
// also when they are s.p.a.c.e.d out or written w1th numb3rs. firestore.rules checks the same: change both together.
const RUDE = /f+u+c+k|c+u+n+t|n+i+g+g+(e+r|a)|f+a+g+o+t|b+i+t+c+h|w+h+o+r+e|a+s+h+o+l+e|p+u+s+y|m+a+d+a+r+c+h+o+d|b+(h+e+|e+h*e*)n+c+h+o+d|c+h+u+t+i+y+a|h+i+t+l+e+r|e+n+c+u+l+e|s+a+l+o+p+e/;
const RUDE_WORD = /(^|[^a-z])(s+h+i+t+(ty|s)?|c+o+c+k+s?|p+e+n+i+s|n+a+z+i+s?|p+o+r+n+o?|r+a+p+e+(d|r|s)?|s+e+x+y?|s+l+u+t+s?|t+w+a+t|p+u+t+e|r+e+t+a+r+d)([^a-z]|$)/;
const DIGITS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's' };
export const tidyName = (n) => String(n || '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
// why a name cannot be used, or '' when it is fine
export function nameTrouble(n) {
  if ([...n].length < 2 || n.length > 20) return 'Use 2 to 20 letters.';
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u.test(n)) return 'Use only letters, numbers and spaces.';
  const plain = n.toLowerCase().replace(/[01345]/g, (d) => DIGITS[d]);
  if (/^guest/.test(plain)) return 'That name is taken. Try another one.';
  return RUDE.test(plain.replace(/[ ._'-]/g, '')) || RUDE_WORD.test(plain) ? 'Please pick a friendlier name.' : '';
}
