import https from 'https';
import jwt, { JwtHeader, JwtPayload } from 'jsonwebtoken';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  phoneNumber?: string;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache = { certs: {}, expiresAt: 0 };

function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'powerguard-3ef68'
  );
}

function parseMaxAgeSeconds(cacheControl?: string): number {
  if (!cacheControl) return 3600;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  return match ? Math.max(60, parseInt(match[1], 10)) : 3600;
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(certCache.certs).length > 0 && now < certCache.expiresAt) {
    return certCache.certs;
  }

  return new Promise((resolve, reject) => {
    const req = https.get(GOOGLE_CERTS_URL, { timeout: 5000 }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`Failed to fetch Google public keys (HTTP ${res.statusCode})`));
        res.resume();
        return;
      }

      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        raw += chunk;
      });
      res.on('end', () => {
        try {
          const certs = JSON.parse(raw) as Record<string, string>;
          const maxAgeSec = parseMaxAgeSeconds(res.headers['cache-control']);
          certCache = { certs, expiresAt: Date.now() + maxAgeSec * 1000 };
          resolve(certs);
        } catch (err) {
          reject(err);
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Timed out fetching Firebase signing certificates'));
    });
    req.on('error', reject);
  });
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken> {
  const decodedComplete = jwt.decode(token, { complete: true }) as
    | { header: JwtHeader; payload: JwtPayload }
    | null;

  if (!decodedComplete || !decodedComplete.header?.kid || decodedComplete.header.alg !== 'RS256') {
    throw new jwt.JsonWebTokenError('Not a valid Firebase RS256 ID token');
  }

  const kid = decodedComplete.header.kid;
  let certs = await fetchGooglePublicCerts(false);
  if (!certs[kid]) {
    certs = await fetchGooglePublicCerts(true);
  }
  const publicCert = certs[kid];
  if (!publicCert) {
    throw new jwt.JsonWebTokenError('Firebase signing key ID not found');
  }

  const projectId = getFirebaseProjectId();
  const payload = jwt.verify(token, publicCert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  }) as JwtPayload & { email?: string; phone_number?: string; auth_time?: number };

  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new jwt.JsonWebTokenError('Invalid Firebase token subject');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new jwt.JsonWebTokenError('Firebase token auth_time is in the future');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    phoneNumber: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
  };
}

export function isDatabaseUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: string; code?: string; message?: string };
  if (err.name === 'PrismaClientInitializationError') return true;
  if (err.code === 'P1001' || err.code === 'P1002' || err.code === 'P1003' || err.code === 'ECONNREFUSED') {
    return true;
  }
  const msg = err.message || '';
  return (
    msg.includes("Can't reach database server") ||
    msg.includes('Connection refused') ||
    msg.includes('ECONNREFUSED')
  );
}
