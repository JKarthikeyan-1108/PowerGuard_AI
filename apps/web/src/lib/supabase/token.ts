/**
 * Generates a cryptographically random plain-text ESP32 device token (`pgd_...`)
 * and hashes it with SHA-256 so only `device_token_hash` is stored in PostgreSQL.
 */
export function generatePlainDeviceToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `pgd_${hex}`;
}

export async function sha256Hex(rawToken: string): Promise<string> {
  const encoded = new TextEncoder().encode(rawToken);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
