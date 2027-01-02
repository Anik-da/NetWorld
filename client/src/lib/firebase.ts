import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  updatePassword,
  verifyBeforeUpdateEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirestore, doc, setDoc } from 'firebase/firestore';
import { getDatabase, ref as rtdbRef, get as rtdbGet, set as rtdbSet, update as rtdbUpdate } from 'firebase/database';
import { resolveExclusiveGroup } from './characters';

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
  headline?: string;
  bio: string;
  skills: string;
  linkedin_url?: string;
  instagram_url?: string;
  exclusive_role?: string;
}

/** Validates and normalizes an optional LinkedIn profile URL (returns '' if blank or invalid). */
export function normalizeLinkedInUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^javascript:/i.test(s) || /^data:/i.test(s)) return '';
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return '';
    return u.toString();
  } catch {
    return '';
  }
}

/** Validates and normalizes an optional Instagram handle or URL (returns '' if blank or invalid). */
export function normalizeInstagramUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^javascript:/i.test(s) || /^data:/i.test(s)) return '';
  // Allow simple "@handle" or "handle"
  if (!s.includes('/') && !s.includes('.')) {
    const handle = s.replace(/^@+/, '').trim();
    if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return '';
    return `https://www.instagram.com/${handle}/`;
  }
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return '';
    return u.toString();
  } catch {
    return '';
  }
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
    return 'Invalid email or password. If you signed in with Google before, click "Continue with Google" above — or click "Set / Forgot password?" below.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Please enter your current password to confirm this security change.';
  }
  return err?.message || 'Authentication failed';
}

function stripUndefined<T extends Record<string, any>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(obj) as Array<keyof T>) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

function safeFirestoreMerge(uid: string, data: Record<string, any>) {
  try {
    void setDoc(doc(db, 'users', uid), stripUndefined(data), { merge: true }).catch(() => {});
  } catch {
    // Never block login if Firestore is offline or rejects a field
  }
}

/**
 * Hydrates profile & permanently binds Founder / Co-Founder exclusive roles to the Firebase UID in RTDB.
 * Even if the user changes their email later, they keep their exclusive role & characters!
 */
async function hydrateProfileAndRole(
  fbUser: FirebaseUser,
  fallbackName?: string
): Promise<NetWorldUserProfile> {
  const uid = fbUser.uid;
  const email = fbUser.email || '';

  let storedProfile: Partial<NetWorldUserProfile> = {};
  let storedRole: string | undefined;

  try {
    const [pSnap, rSnap] = await withTimeout(
      Promise.all([rtdbGet(rtdbRef(rtdb, `profiles/${uid}`)), rtdbGet(rtdbRef(rtdb, `roles/${uid}`))]),
      1800
    );
    if (pSnap.exists()) storedProfile = pSnap.val() as Partial<NetWorldUserProfile>;
    if (rSnap.exists()) storedRole = (rSnap.val()?.roleId as string) || undefined;
  } catch {
    // Never block login on slow RTDB read
  }

  const group = resolveExclusiveGroup(email, storedRole);
  const exclusiveRole = group?.id || storedRole;

  if (group && !storedRole) {
    void rtdbSet(rtdbRef(rtdb, `roles/${uid}`), {
      roleId: group.id,
      boundAt: Date.now(),
    }).catch(() => {});
  }

  const displayName =
    storedProfile.display_name ||
    group?.displayName ||
    fallbackName ||
    fbUser.displayName ||
    email.split('@')[0] ||
    'Explorer';

  // Keep Firebase Auth displayName synced for named co-founders (e.g. Meghana)
  if (group?.displayName && fbUser.displayName !== displayName && !storedProfile.display_name) {
    void updateProfile(fbUser, { displayName }).catch(() => {});
  }

  // Exact role rule: anikda9945@gmail.com = Founder, all other exclusive-character members = Co-Founder, rest = Explorer!
  const effectiveProfession = group ? group.badgeLabel : 'Explorer';

  const user: NetWorldUserProfile = {
    id: uid,
    email,
    display_name: displayName,
    avatar_style: storedProfile.avatar_style || 'architect',
    avatar_colors: storedProfile.avatar_colors || JSON.stringify(['#283645', '#d4a373']),
    profession: effectiveProfession,
    headline: storedProfile.headline || '',
    bio: storedProfile.bio || '',
    skills: storedProfile.skills || '',
    linkedin_url: storedProfile.linkedin_url || '',
    instagram_url: storedProfile.instagram_url || '',
    ...(exclusiveRole ? { exclusive_role: exclusiveRole } : {}),
  };

  try {
    void rtdbUpdate(
      rtdbRef(rtdb, `profiles/${uid}`),
      stripUndefined({
        display_name: user.display_name,
        avatar_style: user.avatar_style,
        avatar_colors: user.avatar_colors,
        profession: user.profession,
        headline: user.headline || '',
        bio: user.bio || '',
        skills: user.skills || '',
        linkedin_url: user.linkedin_url || '',
        instagram_url: user.instagram_url || '',
        updated_at: Date.now(),
      })
    ).catch(() => {});
  } catch {
    // ignore
  }

  return user;
}

export async function firebaseSignIn(email: string, password: string): Promise<{ user: NetWorldUserProfile; token: string }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const user = await hydrateProfileAndRole(cred.user);
    return { user, token: `fb:${cred.user.uid}` };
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
    const group = resolveExclusiveGroup(cred.user.email || email.trim());
    const cleanName = group?.displayName || displayName.trim() || email.split('@')[0];
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    const user = await hydrateProfileAndRole(cred.user, cleanName);
    return { user, token: `fb:${cred.user.uid}` };
  } catch (err: any) {
    throw new Error(formatFirebaseError(err));
  }
}

export function firebaseUpdateProfile(uid: string, patch: Partial<NetWorldUserProfile>) {
  // Persist live to Realtime Database (works immediately on networld-virtual!) + Firestore best-effort
  try {
    void rtdbUpdate(rtdbRef(rtdb, `profiles/${uid}`), stripUndefined({ ...patch, updated_at: Date.now() })).catch(() => {});
  } catch {
    // ignore
  }
  safeFirestoreMerge(uid, { ...patch, updated_at: new Date().toISOString() });
  if (patch.display_name && auth.currentUser) {
    void updateProfile(auth.currentUser, { displayName: patch.display_name }).catch(() => {});
  }
}

export async function firebaseResetPassword(email: string): Promise<void> {
  const clean = email.trim();
  if (!clean) throw new Error('Enter your email address first.');
  try {
    await sendPasswordResetEmail(auth, clean);
  } catch (err: any) {
    throw new Error(formatFirebaseError(err));
  }
}

export async function firebaseChangePassword(currentPassword: string, newPassword: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) throw new Error('Sign in with your account first to change your password.');
  try {
    if (currentPassword) {
      const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
    }
    await updatePassword(fbUser, newPassword);
  } catch (err: any) {
    throw new Error(formatFirebaseError(err));
  }
}

export async function firebaseChangeEmail(currentPassword: string, newEmail: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) throw new Error('Sign in with your account first to change your email.');
  try {
    if (currentPassword) {
      const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
    }
    await verifyBeforeUpdateEmail(fbUser, newEmail.trim());
  } catch (err: any) {
    throw new Error(formatFirebaseError(err));
  }
}

function withTimeout<T>(p: Promise<T>, ms = 2500): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export async function buildProfileFromFirebaseUser(fbUser: FirebaseUser): Promise<{ user: NetWorldUserProfile; token: string }> {
  const user = await hydrateProfileAndRole(fbUser);
  safeFirestoreMerge(fbUser.uid, { ...user, photo_url: fbUser.photoURL || '', updated_at: new Date().toISOString() });
  return { user, token: `fb:${fbUser.uid}` };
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

export async function firebaseSignOut(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // ignore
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
