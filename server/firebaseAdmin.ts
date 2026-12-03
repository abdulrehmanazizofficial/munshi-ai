import fs from 'node:fs';
import path from 'node:path';

let adminApp: any = null;
let initAttempted = false;
let initError: string | undefined;

async function getAdminApp(): Promise<any> {
  if (adminApp) return adminApp;
  if (initAttempted) return null;
  initAttempted = true;

  try {
    const { initializeApp, getApps, cert, applicationDefault } = await import('firebase-admin/app');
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
  const app = await getAdminApp();
  if (!app) {
    return {
      configured: false,
      error: initError || 'Firebase Admin SDK is not configured.'
    };
  }

  try {
    const { getAuth } = await import('firebase-admin/auth');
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

