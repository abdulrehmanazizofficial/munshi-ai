import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface ServiceAccountConfig {
  client_email: string;
  private_key: string;
  project_id?: string;
}

let cachedServiceAccount: ServiceAccountConfig | null = null;
let serviceAccountError: string | null = null;

function loadServiceAccount(): ServiceAccountConfig | null {
  if (cachedServiceAccount) return cachedServiceAccount;
  if (serviceAccountError) return null;

  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

    let parsed: any = null;

    if (raw) {
      parsed = raw.trim().startsWith('{')
        ? JSON.parse(raw)
        : JSON.parse(fs.readFileSync(path.resolve(raw), 'utf8'));
    } else if (gacPath && fs.existsSync(gacPath)) {
      parsed = JSON.parse(fs.readFileSync(path.resolve(gacPath), 'utf8'));
    }

    if (!parsed || !parsed.client_email || !parsed.private_key) {
      serviceAccountError =
        'Firebase service account not configured. Set FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS.';
      return null;
    }

    if (typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }

    cachedServiceAccount = {
      client_email: parsed.client_email,
      private_key: parsed.private_key,
      project_id: parsed.project_id || 'munshi-ai-devfest-343ba'
    };
    return cachedServiceAccount;
  } catch (err: any) {
    serviceAccountError = err?.message || 'Failed to parse Firebase service account credentials';
    return null;
  }
}

/**
 * Mints an RFC-compliant Firebase Custom Token signed with the service account private key (RS256).
 * Native Node.js crypto implementation - zero external dependencies, 100% serverless safe.
 */
export async function mintFirebaseCustomToken(verifiedStoreId: string): Promise<{
  configured: boolean;
  token?: string;
  error?: string;
}> {
  const sa = loadServiceAccount();
  if (!sa) {
    return {
      configured: false,
      error: serviceAccountError || 'Firebase service account credentials not configured.'
    };
  }

  try {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const payload = {
      iss: sa.client_email,
      sub: sa.client_email,
      aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
      iat: now,
      exp: now + 3600,
      uid: verifiedStoreId,
      claims: {
        storeId: verifiedStoreId
      }
    };

    const toBase64Url = (obj: any) =>
      Buffer.from(JSON.stringify(obj)).toString('base64url');

    const unsigned = `${toBase64Url(header)}.${toBase64Url(payload)}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    const signature = signer.sign(sa.private_key, 'base64url');
    const token = `${unsigned}.${signature}`;

    return {
      configured: true,
      token
    };
  } catch (err: any) {
    return {
      configured: true,
      error: err?.message || 'Failed to sign Firebase custom token'
    };
  }
}
