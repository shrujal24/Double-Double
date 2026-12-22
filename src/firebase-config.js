// Firebase web app config for the online leaderboard and sign-in (project "double-double-game", free Spark plan).
// These values are meant to be public: what players may read or write is decided by firestore.rules.
// Set this to null to keep the leaderboard on this device only.
export const firebaseConfig = {
  apiKey: 'AIzaSyBptd-1NYKWSeW_GIf6pZ3PlMGg6jOyPxo',
  authDomain: 'double-double-game.firebaseapp.com',
  projectId: 'double-double-game',
  storageBucket: 'double-double-game.firebasestorage.app',
  messagingSenderId: '195822252339',
  appId: '1:195822252339:web:d8c9a4e86c825d52098e46',
};

// Turn on once the X (Twitter) provider is enabled in Firebase Authentication; until then its button is hidden.
export const xSignIn = false;
