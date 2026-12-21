import { describe, expect, it } from 'vitest';
import { generatePlainDeviceToken, sha256Hex } from '@/lib/supabase/token';

describe('Supabase ESP32 Device Token Utilities', () => {
  it('generates prefixed 48-char hex plain tokens with consistent SHA-256 hashes', async () => {
    const t1 = generatePlainDeviceToken();
    const t2 = generatePlainDeviceToken();

    expect(t1).toMatch(/^pgd_[0-9a-f]{48}$/);
    expect(t2).toMatch(/^pgd_[0-9a-f]{48}$/);
    expect(t1).not.toBe(t2);

    const h1a = await sha256Hex(t1);
    const h1b = await sha256Hex(t1);
    expect(h1a).toMatch(/^[0-9a-f]{64}$/);
    expect(h1a).toBe(h1b);
  });
});
