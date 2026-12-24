import dotenv from 'dotenv';
import path from 'path';

// Load repo-root .env first (shared config), then app-local .env overrides it.
// dotenv.config does NOT override already-set env vars, so the last call wins
// for any vars not already in the environment.
// We use { override: true } on the local .env so it takes precedence.
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });                    // repo root fallback
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });         // apps/server/.env (highest priority)

export function resolveServerPort(env: NodeJS.ProcessEnv = process.env): number {
  const prod = (env.NODE_ENV || 'development') === 'production';
  if (prod) {
    return Number(env.PORT) || 3000;
  }
  return Number(env.PORT) || Number(env.SERVER_PORT) || 3000;
}

export function parseCorsOrigins(rawOrigin?: string, prod = isProduction): string | string[] {
  const configuredRaw =
    rawOrigin ||
    (prod ? process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || '' : 'http://localhost:3000');

  const parts = configuredRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return prod ? [] : 'http://localhost:3000';
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return parts;
}

export function resolveStartupFeatures(env: NodeJS.ProcessEnv = process.env) {
  const prod = (env.NODE_ENV || 'development') === 'production';
  const mqttUrl = (env.MQTT_BROKER_URL || '').trim();
  const enableMqtt =
    env.ENABLE_MQTT !== undefined
      ? env.ENABLE_MQTT === 'true'
      : Boolean(mqttUrl && (!prod || mqttUrl !== 'mqtt://localhost:1883'));

  const enableLegacyScheduler =
    env.ENABLE_LEGACY_SCHEDULER !== undefined
      ? env.ENABLE_LEGACY_SCHEDULER === 'true'
      : !prod;

  return { enableMqtt, enableLegacyScheduler };
}

const isProduction = (process.env.NODE_ENV || 'development') === 'production';
const startupFeatures = resolveStartupFeatures(process.env);

const DEV_JWT_SECRET = 'dev-secret-change-in-production';
const DEV_JWT_REFRESH_SECRET = 'dev-refresh-secret';
const DEV_CSRF_SECRET = 'dev-csrf-secret-change-in-production';

export function resolveRequiredSecret(
  name: string,
  envValue: string | undefined,
  devFallback: string,
  prod = isProduction
): string {
  const value = (envValue || '').trim();
  if (prod) {
    if (!value || value === devFallback) {
      throw new Error(`Missing or insecure required production environment variable: ${name}`);
    }
    return value;
  }
  return value || devFallback;
}

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: resolveServerPort(process.env),
  
  database: {
    url: process.env.DATABASE_URL || '',
  },

  jwt: {
    secret: resolveRequiredSecret('JWT_SECRET', process.env.JWT_SECRET, DEV_JWT_SECRET),
    refreshSecret: resolveRequiredSecret('JWT_REFRESH_SECRET', process.env.JWT_REFRESH_SECRET, DEV_JWT_REFRESH_SECRET),
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
    domain: process.env.COOKIE_DOMAIN || undefined,
    accessTokenMaxAge: 15 * 60 * 1000,        // 15 minutes in ms
    refreshTokenMaxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
  },

  csrf: {
    secret: resolveRequiredSecret('CSRF_SECRET', process.env.CSRF_SECRET, DEV_CSRF_SECRET),
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    verifyServiceSid: process.env.TWILIO_VERIFY_SERVICE_SID || '',
  },

  ai: {
    serviceUrl: (process.env.AI_SERVICE_URL || (isProduction ? '' : 'http://localhost:8000')).replace(/\/+$/, ''),
  },

  mqtt: {
    brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
    username: process.env.MQTT_USERNAME || '',
    password: process.env.MQTT_PASSWORD || '',
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },

  logging: {
    level: process.env.LOG_LEVEL || 'debug',
    dir: process.env.LOG_DIR || './logs',
  },

  features: startupFeatures,

  cors: {
    origin: parseCorsOrigins(process.env.CORS_ORIGIN),
  },
} as const;

export default config;
