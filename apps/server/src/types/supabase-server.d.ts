declare module '@supabase/server' {
  export function fromSupabaseUrl(url: string): string;
}

declare module '@supabase/server/core' {
  import type { SupabaseClient } from '@supabase/supabase-js';

  export interface SupabaseEnv {
    url: string;
    publishableKeys: Record<string, string>;
    secretKeys: Record<string, string>;
    jwks: Record<string, unknown> | URL | null;
  }

  export interface Credentials {
    token: string | null;
    apikey: string | null;
  }

  export interface UserClaims {
    id: string;
    email?: string;
    role?: string;
    appMetadata?: Record<string, unknown>;
    userMetadata?: Record<string, unknown>;
  }

  export interface AuthResult {
    authMode: 'user' | 'publishable' | 'secret' | 'none';
    token: string | null;
    userClaims: UserClaims | null;
    jwtClaims: Record<string, unknown> | null;
    keyName?: string | null;
  }

  export function resolveEnv(
    overrides?: Partial<SupabaseEnv>
  ): { data: SupabaseEnv; error: null } | { data: null; error: Error };

  export function extractCredentials(request: Request): Credentials;

  export function verifyCredentials(
    credentials: Credentials,
    options: {
      auth?: string | string[];
      audience?: string | string[];
      issuer?: string | string[];
      env?: Partial<SupabaseEnv>;
    }
  ): Promise<{ data: AuthResult; error: null } | { data: null; error: Error }>;

  export function createContextClient<Database = any>(options?: {
    env?: Partial<SupabaseEnv>;
    auth?: { token?: string | null; keyName?: string };
  }): SupabaseClient<Database>;

  export function createAdminClient<Database = any>(options?: {
    env?: Partial<SupabaseEnv>;
    auth?: { keyName?: string };
  }): SupabaseClient<Database>;
}
