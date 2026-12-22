// Which copy of the game this is. This one is the game's own site. tools/crazygames.mjs puts tools/portal/edition.js
// in its place when it builds the copies for other sites. QUICK: the home page opens first and the road is prepared behind it.
// PACKED: see unpack.js.
export const PORTAL = false, QUICK = false, PACKED = false;
export const portal = { state() {}, loaded() {}, happy() {}, onMute() {}, best() {}, onSleep() {}, awake: () => null };
