import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';

export const firebaseConfig = {
  apiKey: 'AIzaSyBBGPLaHp8F41-zLIzkgbo6dwQ2acX4uDI',
  authDomain: 'networld-virtual.firebaseapp.com',
  databaseURL: 'https://networld-virtual-default-rtdb.firebaseio.com',
  projectId: 'networld-virtual',
  storageBucket: 'networld-virtual.firebasestorage.app',
  messagingSenderId: '788399629690',
  appId: '1:788399629690:web:873270d61747d25dfc62c3',
  measurementId: 'G-NEJ034N23P',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const rtdb = getDatabase(firebaseApp);

export let analytics: ReturnType<typeof getAnalytics> | null = null;
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) analytics = getAnalytics(firebaseApp);
    })
    .catch(() => {});
}

export interface NetWorldUserProfile {
  id: string;
  email: string;
  display_name: string;
  avatar_style: string;
  avatar_colors: string;
  profession: string;
  bio: string;
  skills: string;
}

function formatFirebaseError(err: any): string {
  const code = err?.code || '';
  if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') {
    return 'Enable Google / Email sign-in in Firebase Console → Authentication → Sign-in method (project networld-virtual).';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Add this domain under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup blocked by browser — switching to redirect sign-in...';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  return err?.message || 'Authentication failed';
}

export async function firebaseSignIn(email: string, password: string): Promise<{ user: NetWorldUserProfile; token: string }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const uid = cred.user.uid;
    let profile: Partial<NetWorldUserProfile> = {};
    try {
      const snap = await withTimeout(getDoc(doc(db, 'users', uid)), 1800);
      if (snap.exists()) profile = snap.data() as Partial<NetWorldUserProfile>;
    } catch {
      // Never block sign-in if Firestore hangs
    }
    const user: NetWorldUserProfile = {
      id: uid,
      email: cred.user.email || email.trim(),
      display_name: profile.display_name || cred.user.displayName || email.split('@')[0],
      avatar_style: profile.avatar_style || 'architect',
      avatar_colors: profile.avatar_colors || JSON.stringify(['#283645', '#d4a373']),
      profession: profile.profession || 'Explorer',
      bio: profile.bio || '',
      skills: profile.skills || '',
    };
    return { user, token: `fb:${uid}` };
  } catch (err: any) {
    throw new Error(formatFirebaseError(err));
  }
}

export async function firebaseRegister(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: NetWorldUserProfile; token: string }> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const uid = cred.user.uid;
    const cleanName = displayName.trim() || email.split('@')[0];
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    const user: NetWorldUserProfile = {
      id: uid,
      email: cred.user.email || email.trim(),
      display_name: cleanName,
      avatar_style: 'architect',
      avatar_colors: JSON.stringify(['#283645', '#d4a373']),
      profession: 'Explorer',
      bio: '',
      skills: '',
    };
    void setDoc(doc(db, 'users', uid), { ...user, created_at: new Date().toISOString() }, { merge: true }).catch(() => {});
    return { user, token: `fb:${uid}` };
  } catch (err: any) {
    throw new Error(formatFirebaseError(err));
  }
}

export function firebaseUpdateProfile(uid: string, patch: Partial<NetWorldUserProfile>) {
  // Fire-and-forget: NEVER block UI/character picker if Firestore isn't initialized or is slow
  void setDoc(doc(db, 'users', uid), { ...patch, updated_at: new Date().toISOString() }, { merge: true }).catch(() => {});
}

function withTimeout<T>(p: Promise<T>, ms = 2500): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export async function buildProfileFromFirebaseUser(fbUser: FirebaseUser): Promise<{ user: NetWorldUserProfile; token: string }> {
  const uid = fbUser.uid;
  const baseUser: NetWorldUserProfile = {
    id: uid,
    email: fbUser.email || '',
    display_name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Explorer',
    avatar_style: 'architect',
    avatar_colors: JSON.stringify(['#283645', '#d4a373']),
    profession: 'Explorer',
    bio: '',
    skills: '',
  };

  // NEVER block login forever on Firestore if DB isn't created yet — 1.8s fast timeout + background sync!
  try {
    const snap = await withTimeout(getDoc(doc(db, 'users', uid)), 1800);
    if (snap.exists()) {
      const existing = snap.data() as Partial<NetWorldUserProfile>;
      if (existing.display_name) baseUser.display_name = existing.display_name;
      if (existing.avatar_style) baseUser.avatar_style = existing.avatar_style;
      if (existing.avatar_colors) baseUser.avatar_colors = existing.avatar_colors;
      if (existing.profession) baseUser.profession = existing.profession;
      if (existing.bio) baseUser.bio = existing.bio;
      if (existing.skills) baseUser.skills = existing.skills;
    }
  } catch {
    // Proceed immediately with Google Auth profile!
  }

  // Persist profile in background without blocking entry into The Solarium
  void setDoc(
    doc(db, 'users', uid),
    { ...baseUser, photo_url: fbUser.photoURL || '', updated_at: new Date().toISOString() },
    { merge: true }
  ).catch(() => {});

  return { user: baseUser, token: `fb:${uid}` };
}

export async function firebaseGoogleSignIn(): Promise<{ user: NetWorldUserProfile; token: string } | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return await buildProfileFromFirebaseUser(cred.user);
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
      // Seamless redirect fallback for browsers blocking popups!
      await signInWithRedirect(auth, provider);
      return null;
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google sign-in popup was closed. Please try again.');
    }
    throw new Error(formatFirebaseError(err));
  }
}

export async function handleGoogleRedirectResult(): Promise<{ user: NetWorldUserProfile; token: string } | null> {
  try {
    const res = await getRedirectResult(auth);
    if (res?.user) return await buildProfileFromFirebaseUser(res.user);
  } catch {
    // ignore when no pending redirect
  }
  return null;
}
