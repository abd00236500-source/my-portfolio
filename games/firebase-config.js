import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAGyO0x90khI2HIcJpR5EmD4SGpzeZ47RA",
  authDomain: "abdo-xo.firebaseapp.com",
  databaseURL: "https://abdo-xo-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "abdo-xo",
  storageBucket: "abdo-xo.firebasestorage.app",
  messagingSenderId: "1068342503508",
  appId: "1:1068342503508:web:ad10668f71bb3d2b1ea5c1"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export { signInAnonymously };
