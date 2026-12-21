export interface SupabaseEnvConfig {
  url: string;
  key: string;
}

/**
 * Resolves public Supabase URL and publishable/anon key from environment variables.
 * Supports both NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and legacy NEXT_PUBLIC_SUPABASE_ANON_KEY.
 */
export function getSupabaseConfig(): SupabaseEnvConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return null;
  }

  return { url, key };
}

/**
 * Validates post-auth redirect targets to safe app-relative paths only.
 * Rejects protocol-relative URLs, backslashes, and ASCII control characters.
 */
export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback = '/iot-monitor'
): string {
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return fallback;
  }

  for (let i = 0; i < nextPath.length; i++) {
    const code = nextPath.charCodeAt(i);
    // Reject ASCII control chars (0x00..0x1F, 0x7F) and backslash (0x5C)
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return fallback;
    }
  }

  try {
    const parsed = new URL(nextPath, 'http://localhost');
    if (parsed.origin !== 'http://localhost' || !parsed.pathname.startsWith('/')) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

const VALID_HOST_PATTERN = /^[a-z0-9.-]+(?::\d+)?$/;

/**
 * Builds the explicit allowlist of trusted hosts for OAuth callback redirects.
 */
export function getAllowedRedirectHosts(requestHost: string): Set<string> {
  const allowed = new Set<string>();
  const normalizedReqHost = requestHost.trim().toLowerCase();
  if (VALID_HOST_PATTERN.test(normalizedReqHost)) {
    allowed.add(normalizedReqHost);
  }

  const appUrlRaw = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrlRaw) {
    try {
      const appHost = new URL(appUrlRaw).host.toLowerCase();
      if (VALID_HOST_PATTERN.test(appHost)) {
        allowed.add(appHost);
      }
    } catch {
      // Ignore malformed NEXT_PUBLIC_APP_URL
    }
  }

  const extraHosts = process.env.ALLOWED_REDIRECT_HOSTS;
  if (extraHosts) {
    for (const rawEntry of extraHosts.split(',')) {
      const candidate = rawEntry.trim().toLowerCase();
      if (candidate && VALID_HOST_PATTERN.test(candidate)) {
        allowed.add(candidate);
      }
    }
  }

  return allowed;
}

/**
 * Validates `x-forwarded-host` against the explicit host allowlist.
 * Returns the validated host or `null` if untrusted/absent.
 */
export function resolveAllowedForwardedHost(
  forwardedHostHeader: string | null,
  requestHost: string
): string | null {
  if (!forwardedHostHeader) return null;
  const candidate = forwardedHostHeader.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!candidate || !VALID_HOST_PATTERN.test(candidate)) {
    return null;
  }
  const allowedHosts = getAllowedRedirectHosts(requestHost);
  return allowedHosts.has(candidate) ? candidate : null;
}
