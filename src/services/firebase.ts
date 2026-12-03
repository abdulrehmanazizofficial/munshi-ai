import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, signInWithCustomToken, onAuthStateChanged, type Auth, type UserCredential } from 'firebase/auth';

export const firebaseConfig = {
  apiKey: "AIzaSyBx7HguzUM-ryMsjinbk13aJQ4srwsM6Ko",
  authDomain: "munshi-ai-devfest-343ba.firebaseapp.com",
  projectId: "munshi-ai-devfest-343ba",
  storageBucket: "munshi-ai-devfest-343ba.firebasestorage.app",
  messagingSenderId: "107446680571",
  appId: "1:107446680571:web:6b2fc0db46107f6da4695e",
  measurementId: "G-96G35N44HS"
};

let app: FirebaseApp;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

export const db: Firestore = getFirestore(app);
export const auth: Auth = getAuth(app);

export async function signInWithStoreCustomToken(customToken: string): Promise<UserCredential> {
  return signInWithCustomToken(auth, customToken);
}

// Optional local emulator hook for CI/offline testing
const emulatorHost = typeof process !== 'undefined' && process.env?.FIRESTORE_EMULATOR_HOST;
if (emulatorHost) {
  try {
    const [host, portStr] = emulatorHost.split(':');
    connectFirestoreEmulator(db, host || 'localhost', Number(portStr) || 8080);
    console.log(`[Firebase] Connected to Firestore emulator at ${emulatorHost}`);
  } catch (err: any) {
    console.warn('[Firebase] Emulator connection skipped or already initialized:', err.message);
  }
}

export { app, onAuthStateChanged };
