import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  enableIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDP0OsQuq1X7oPPCI8-nWtgv2v2wv1L8co",
  authDomain: "menyoo-notes.firebaseapp.com",
  projectId: "menyoo-notes",
  storageBucket: "menyoo-notes.firebasestorage.app",
  messagingSenderId: "114146753736",
  appId: "1:146146753736:web:29766b925cb0ca50ef39fd",
  measurementId: "G-7LRHF043VT"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);

// Firebase Authentication
export const auth = getAuth(app);

// Cloud Firestore
export const db = getFirestore(app);

// Enable offline persistence (best-effort)
enableIndexedDbPersistence(db).catch((err) => {
  console.warn("Firestore offline persistence unavailable:", err?.code || err);
});

// Optional Firebase Analytics (only in supported browsers)
export let analytics = null;
isSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch(() => {});
