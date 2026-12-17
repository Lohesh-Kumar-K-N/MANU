import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  signOut,
  inMemoryPersistence,
  setPersistence,
  User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Primary Firebase App for CivicPulse Officer Authentication & Firestore
const primaryApp = getApps().some((a) => a.name === '[DEFAULT]')
  ? getApp('[DEFAULT]')
  : initializeApp(firebaseConfig);

export const auth = getAuth(primaryApp);
export const db = getFirestore(primaryApp, firebaseConfig.firestoreDatabaseId);

// Secondary isolated Firebase App strictly for connecting ANY Gmail account via Google OAuth
// without altering or replacing the officer's primary CivicPulse Firebase login session.
const gmailConnectorApp = getApps().some((a) => a.name === 'gmail-connector')
  ? getApp('gmail-connector')
  : initializeApp(firebaseConfig, 'gmail-connector');

const gmailConnectorAuth = getAuth(gmailConnectorApp);
void setPersistence(gmailConnectorAuth, inMemoryPersistence);

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

// In-memory Gmail OAuth token cache ONLY (never persisted to localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
let cachedGmailEmail: string | null = null;

export function getInMemoryGmailToken(): string | null {
  return cachedGmailAccessToken;
}

export function getInMemoryGmailEmail(): string | null {
  return cachedGmailEmail;
}

export function clearInMemoryGmailToken(): void {
  cachedGmailAccessToken = null;
  cachedGmailEmail = null;
  void gmailConnectorAuth.signOut().catch(() => {});
}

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
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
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
  throw new Error(errInfo.error);
}

export async function testFirestoreConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Firestore connection check failed: client is offline.');
      return { ok: false, error: 'Firestore client is offline. Check Firebase configuration.' };
    }
    // Permission denied on /test/connection simply confirms server connectivity is live
    return { ok: true };
  }
}

export async function signInOfficerWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function registerOfficerWithEmail(params: {
  email: string;
  password: string;
  displayName: string;
}): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
  if (params.displayName.trim()) {
    await updateProfile(cred.user, { displayName: params.displayName.trim() });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function loginOfficerWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function resendOfficerVerification(): Promise<void> {
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function logoutOfficer(): Promise<void> {
  clearInMemoryGmailToken();
  await signOut(auth);
}

/**
 * Connects ANY chosen Google/Gmail account independently of the officer's Firebase login.
 * Uses a secondary in-memory Firebase Auth instance with prompt='select_account consent'.
 */
export async function connectSeparateGmailAccount(): Promise<{
  accessToken: string;
  selectedEmail: string;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of GMAIL_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account consent',
  });

  const result = await signInWithPopup(gmailConnectorAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google authorization did not return a Gmail access token.');
  }
  cachedGmailAccessToken = credential.accessToken;
  cachedGmailEmail = result.user.email || '';
  return {
    accessToken: credential.accessToken,
    selectedEmail: result.user.email || '',
  };
}
