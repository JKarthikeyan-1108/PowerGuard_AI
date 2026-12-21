import { fromSupabaseUrl } from '@supabase/server';
import {
  createAdminClient,
  createContextClient,
  resolveEnv,
  verifyCredentials,
} from '@supabase/server/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Resolves @supabase/server environment variables cleanly and verifies Supabase user JWTs
 * pinned to this project (`egvgaohplvjrldfkhlkq`) via SUPABASE_JWKS_URL / issuer validation.
 */
export function getSupabaseServerEnv() {
  const result = resolveEnv();
  if (result.error) {
    throw new Error(`Supabase server env error: ${result.error.message}`);
  }
  return result.data;
}

export async function verifySupabaseBearerToken(bearerToken: string) {
  const env = getSupabaseServerEnv();
  const { data, error } = await verifyCredentials(
    { token: bearerToken, apikey: null },
    {
      auth: 'user',
      issuer: fromSupabaseUrl(env.url),
      env,
    }
  );
  if (error || !data) {
    return { userClaims: null, jwtClaims: null, error: error || new Error('Unauthorized') };
  }
  return {
    userClaims: data.userClaims,
    jwtClaims: data.jwtClaims,
    error: null,
  };
}

export function getSupabaseAdminClient() {
  const env = getSupabaseServerEnv();
  return createAdminClient({ env });
}

export function getSupabaseUserClient(token: string) {
  const env = getSupabaseServerEnv();
  return createContextClient({
    env,
    auth: { token },
  });
}

/**
 * Creates a user-scoped Supabase client using the verified inbound JWT (`Authorization: Bearer <jwt>`)
 * and publishable key so Express routes execute under Postgres RLS natively without SUPABASE_SECRET_KEY.
 */
export function createUserScopedSupabaseClient(tokenOrAuthHeader: string): SupabaseClient {
  const env = getSupabaseServerEnv();
  const trimmed = tokenOrAuthHeader.trim();
  const authorization = trimmed.startsWith('Bearer ') ? trimmed : `Bearer ${trimmed}`;
  const publishableKey =
    env.publishableKeys?.default || Object.values(env.publishableKeys || {})[0];
  if (!publishableKey) {
    throw new Error('Supabase server env error: Missing SUPABASE_PUBLISHABLE_KEY');
  }
  return createClient(env.url, publishableKey, {
    global: {
      headers: {
        Authorization: authorization,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
