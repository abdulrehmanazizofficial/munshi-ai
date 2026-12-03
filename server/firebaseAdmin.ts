import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, cert, applicationDefault, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

let adminApp: App | null = null;
let initAttempted = false;
let initError: string | undefined;

function getAdminApp(): App | null {
  if (adminApp) return adminApp;
  if (initAttempted) return null;
  initAttempted = true;

  try {
    if (getApps().length > 0) {
      adminApp = getApps()[0];
      return adminApp;
    }

    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
    const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

    if (rawServiceAccount) {
      const parsed = rawServiceAccount.trim().startsWith('{')
        ? JSON.parse(rawServiceAccount)
        : JSON.parse(fs.readFileSync(path.resolve(rawServiceAccount), 'utf8'));
      if (parsed.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      adminApp = initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || 'munshi-ai-devfest-343ba'
      });
      return adminApp;
    }

    if (gacPath && fs.existsSync(gacPath)) {
      const resolvedPath = path.resolve(gacPath);
      const parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
      adminApp = initializeApp({
        credential: parsed.private_key && parsed.client_email ? cert(parsed) : applicationDefault(),
        projectId: parsed.project_id || 'munshi-ai-devfest-343ba'
      });
      return adminApp;
    }

    initError =
      'Firebase Admin SDK service account not configured (set FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS).';
    return null;
  } catch (err: any) {
    initError = err?.message || 'Failed to initialize Firebase Admin SDK';
    return null;
  }
}

export async function mintFirebaseCustomToken(verifiedStoreId: string): Promise<{
  configured: boolean;
  token?: string;
  error?: string;
}> {
  const app = getAdminApp();
  if (!app) {
    return {
      configured: false,
      error: initError || 'Firebase Admin SDK is not configured.'
    };
  }

  try {
    // Only mint for the backend-verified storeId; attach storeId as custom claim
    const customToken = await getAuth(app).createCustomToken(verifiedStoreId, {
      storeId: verifiedStoreId
    });
    return { configured: true, token: customToken };
  } catch (err: any) {
    return {
      configured: true,
      error: err?.message || 'Failed to mint Firebase custom token'
    };
  }
}
