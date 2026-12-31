import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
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

// Cloud Firestore with modern persistent cache (avoids deprecated enableIndexedDbPersistence & Analytics/Installations 403)
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

export const analytics = null;
