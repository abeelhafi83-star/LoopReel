import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  OAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export { isAppleRelayEmail, normalizeAuthIdentity, shouldUseRedirectForOAuth } from './data/authIdentity';

const app = initializeApp(firebaseConfig);

// Explicitly bind to the provisioned named Firestore database
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
    ],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
}
export const auth = authInstance;

export const authPersistenceReady: Promise<void> = (async () => {
  try {
    await setPersistence(auth, indexedDBLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      // Restricted storage environment: retain initializeAuth fallback hierarchy.
    }
  }
  const maybeReady = (auth as Auth & { authStateReady?: () => Promise<void> }).authStateReady;
  if (typeof maybeReady === 'function') {
    await maybeReady.call(auth).catch(() => undefined);
  }
})();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function createAppleProvider(): OAuthProvider {
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  return provider;
}
export const appleProvider = createAppleProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle() {
  await authPersistenceReady;
  return signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
}

export async function signInWithApple() {
  await authPersistenceReady;
  return signInWithPopup(auth, createAppleProvider(), browserPopupRedirectResolver);
}

/**
 * Redirect fallback for browsers that block the Google popup or WebViews. Callers must
 * persist any in-progress wizard state before invoking this; Firebase returns
 * to the same page and App resumes from that versioned snapshot.
 */
export async function signInWithGoogleRedirect(): Promise<void> {
  await authPersistenceReady;
  await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
}

export async function signInWithAppleRedirect(): Promise<void> {
  await authPersistenceReady;
  await signInWithRedirect(auth, createAppleProvider(), browserPopupRedirectResolver);
}

/** Generic redirect result for Google and Apple OAuth returns. */
export async function getOAuthRedirectSignInResult(): Promise<UserCredential | null> {
  await authPersistenceReady;
  return getRedirectResult(auth, browserPopupRedirectResolver);
}

export async function getGoogleRedirectSignInResult(): Promise<UserCredential | null> {
  return getOAuthRedirectSignInResult();
}

export function isOAuthPopupBlockedError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  return code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request';
}

export function isGooglePopupBlockedError(error: unknown): boolean {
  return isOAuthPopupBlockedError(error);
}

export async function signInOrCreateWithEmailPassword(
  email: string,
  password: string,
  mode: 'sign-in' | 'create-account'
): Promise<UserCredential> {
  await authPersistenceReady;
  const cleanEmail = email.trim();
  if (mode === 'create-account') {
    try {
      return await createUserWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        try {
          return await signInWithEmailAndPassword(auth, cleanEmail, password);
        } catch {
          throw err;
        }
      }
      throw err;
    }
  }
  return signInWithEmailAndPassword(auth, cleanEmail, password);
}

export async function sendEmailPasswordReset(email: string): Promise<void> {
  await authPersistenceReady;
  await sendPasswordResetEmail(auth, email.trim());
}

export function friendlyAuthError(error: unknown, providerLabel: 'Google' | 'Apple' | 'Email' = 'Google'): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/popup-blocked':
      return `Your browser blocked the ${providerLabel} popup. We can continue with ${providerLabel} redirect instead.`;
    case 'auth/argument-error':
      return `${providerLabel} sign-in hit a configuration snag. Please retry or use Email sign-in below.`;
    case 'auth/operation-not-allowed':
      return providerLabel === 'Apple'
        ? 'Apple sign-in is not enabled yet. Continue with Google to unlock your free video.'
        : 'Email/password sign-in is not enabled yet. Continue with Google to unlock your free video.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Sign in with that method first, then your video choices will restore.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google sign-in yet. Use Email sign-in below or try from tryloopreel.com.';
    case 'auth/invalid-oauth-provider':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return providerLabel === 'Apple'
        ? 'Apple sign-in could not be verified. Your video choices are saved; please retry or continue with Google.'
        : 'That sign-in did not match. Check your email/password or use Continue with Google.';
    case 'auth/email-already-in-use':
      return 'That email already has an account. Switch to Sign in below or Continue with Google.';
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email/password did not match. Check it or create a free account.';
    case 'auth/weak-password':
      return 'Choose a password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support@tryloopreel.com for help.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment, then try again — your video is saved.';
    case 'auth/network-request-failed':
    case 'auth/internal-error':
      return 'Network error during sign-in. Your video choices are saved; please retry.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Sign-in did not complete. Your video choices are still saved.';
  }
}

export async function signOutUser() {
  return signOut(auth);
}

// Startup Firestore connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
