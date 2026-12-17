import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';

let cachedProjectId = '';

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    cachedProjectId = raw.projectId || '';
  }
  return cachedProjectId;
}

function getAdminAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('firebase-applet-config.json missing projectId.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
  gmailAccessToken?: string;
}

/**
 * Verifies the officer's Firebase Auth ID token (distinct from any Gmail OAuth token).
 * Does not require IAM permissions — verifyIdToken runs locally against Google's public keys.
 */
export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const idToken = req.header('X-Firebase-Id-Token')?.trim();
  if (!idToken) {
    res.status(401).json({
      error: 'Authentication required. Missing X-Firebase-Id-Token header.',
      code: 'AUTH_MISSING',
    });
    return;
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    req.firebaseUser = decoded;
    next();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid Firebase ID token.';
    res.status(401).json({
      error: `Session verification failed: ${message}`,
      code: 'AUTH_INVALID',
    });
  }
}

/**
 * Extracts the separate Gmail OAuth Access Token for Gmail API proxy endpoints.
 * Keeps CivicPulse login identity strictly separated from the connected Gmail mailbox.
 */
export function requireGmailToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const gmailToken = req.header('X-Gmail-Access-Token')?.trim();
  if (!gmailToken) {
    res.status(401).json({
      error: 'Gmail is not connected in this session. Connect a Gmail account to continue.',
      code: 'GMAIL_TOKEN_MISSING',
    });
    return;
  }
  req.gmailAccessToken = gmailToken;
  next();
}
