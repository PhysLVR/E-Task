import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import type { AppState } from '../types';
import { mergeStates } from './store';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY?.trim() || 'AIzaSyAkzrQmV4oEYCOm4lkJ9W7mKSbiXV7-dPc',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || 'e-task-76452.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() || 'e-task-76452',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || 'e-task-76452.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '197299856163',
  appId: env.VITE_FIREBASE_APP_ID?.trim() || '1:197299856163:web:61eb986e10db6c2b8f2296',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);
}

function getFirebase() {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase is not configured yet');
  }
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
  }
  if (!dbInstance) {
    dbInstance = getFirestore(appInstance);
  }
  return { app: appInstance, auth: authInstance, db: dbInstance };
}

function toCloudUser(user: User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

export function subscribeCloudAuth(cb: (user: CloudUser | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    cb(null);
    return () => {};
  }
  const { auth } = getFirebase();
  return onAuthStateChanged(auth, (user) => cb(toCloudUser(user)));
}

export async function signInWithGoogle(): Promise<CloudUser> {
  const { auth } = getFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const user = toCloudUser(cred.user);
  if (!user) throw new Error('Sign-in returned no user');
  return user;
}

export async function signOutCloud(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const { auth } = getFirebase();
  await signOut(auth);
}

export async function syncStateWithCloud(uid: string, localState: AppState): Promise<AppState> {
  const { db } = getFirebase();
  const ref = doc(db, 'users', uid, 'etask', 'state');
  const snap = await getDoc(ref);

  let merged = localState;
  if (snap.exists()) {
    const data = snap.data() as { payload?: AppState };
    if (data?.payload) {
      merged = mergeStates(localState, data.payload);
    }
  }

  const now = new Date().toISOString();
  const payload: AppState = {
    ...merged,
    updatedAt: now,
    settings: {
      ...merged.settings,
      driveLastSyncAt: now,
    },
  };

  // Strip undefined values so Firestore accepts the document cleanly
  const cleanPayload = JSON.parse(JSON.stringify(payload)) as AppState;
  await setDoc(ref, { payload: cleanPayload, updatedAt: now });
  return cleanPayload;
}
