import { test, expect, type Page } from '@playwright/test';

async function signInDemo(page: Page, email: string, password: string, expectedPath: RegExp) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(expectedPath, { timeout: 15000 });
}

test.describe('All Web Portals Feature & Route Verification', () => {
  test.beforeEach(() => {
    test.setTimeout(120000);
  });

  test('Consumer demo login, all Consumer & Profile pages, and RBAC guards work cleanly', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(`${page.url()}: ${err.message}`));

    await signInDemo(page, 'consumer@powerguard.io', 'password123', /\/consumer$/);

    const consumerRoutes = [
      '/consumer',
      '/consumer/usage',
      '/consumer/monitoring',
      '/consumer/billing',
      '/consumer/alerts',
      '/consumer/recommendations',
      '/consumer/reports',
      '/consumer/settings',
      '/profile',
    ];

    for (const route of consumerRoutes) {
      const res = await page.goto(route);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator('body')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(route.replace(/\//g, '\\/') + '$'));
    }

    // Verify interactive controls on Consumer pages
    await page.goto('/consumer/alerts');
    const markAllBtn = page.getByRole('button', { name: /mark all as read/i });
    await expect(markAllBtn).toBeEnabled();
    await markAllBtn.click();
    await expect(markAllBtn).toBeDisabled();

    await page.goto('/consumer/recommendations');
    await page.getByRole('button', { name: /i'll do this/i }).first().click();
    await expect(page.getByRole('button', { name: /applied/i }).first()).toBeDisabled();

    await page.goto('/consumer/settings');
    await expect(page.getByRole('link', { name: /view privacy policy/i })).toHaveAttribute('href', '/privacy');
    await expect(page.getByRole('link', { name: /request data deletion/i })).toHaveAttribute('href', '/account-deletion');

    // RBAC checks: Consumer must be redirected away from higher-privilege portals
    for (const restricted of ['/utility', '/admin', '/super-admin']) {
      await page.goto(restricted);
      await expect(page).toHaveURL(/\/consumer$/);
    }

    expect(pageErrors).toEqual([]);
  });

  test('Utility Officer demo login and all Utility pages render without uncaught errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(`${page.url()}: ${err.message}`));

    await signInDemo(page, 'utility@powerguard.io', 'password123', /\/utility$/);

    const utilityRoutes = [
      '/utility',
      '/utility/analytics',
      '/utility/consumers',
      '/utility/forecast',
      '/utility/heatmap',
      '/utility/meters/register',
      '/utility/reports',
      '/utility/theft',
      '/utility/transformers',
    ];

    for (const route of utilityRoutes) {
      const res = await page.goto(route);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator('body')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(route.replace(/\//g, '\\/') + '$'));
    }

    // Verify interactive Utility controls
    await page.goto('/utility/consumers');
    await page.getByRole('button', { name: /filter consumers by status/i }).click();
    await expect(page.getByText('ACTIVE').first()).toBeVisible();
    await page.goto('/utility/theft');
    await page.getByRole('button', { name: /dispatch inspectors/i }).click();

    expect(pageErrors).toEqual([]);
  });

  test('Admin demo login and all Admin pages (including /admin/demo & /admin/digital-twin) work cleanly', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(`${page.url()}: ${err.message}`));

    await signInDemo(page, 'admin@powerguard.io', 'admin123', /\/admin$/);

    const adminRoutes = [
      '/admin',
      '/admin/ai-models',
      '/admin/areas',
      '/admin/audit',
      '/admin/billing',
      '/admin/demo',
      '/admin/digital-twin',
      '/admin/incidents',
      '/admin/maintenance',
      '/admin/meters',
      '/admin/monitoring',
      '/admin/reports',
      '/admin/settings',
      '/admin/system',
      '/admin/transformers',
      '/admin/users',
    ];

    for (const route of adminRoutes) {
      const res = await page.goto(route);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator('body')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(route.replace(/\//g, '\\/') + '$'));
    }

    // Verify interactive Admin controls
    await page.goto('/admin/ai-models');
    const retrainBtn = page.getByRole('button', { name: /^retrain$/i }).first();
    await expect(retrainBtn).toBeEnabled();
    await retrainBtn.click();
    await expect(retrainBtn).toBeDisabled();

    await page.goto('/admin/users');
    await page.getByRole('button', { name: /toggle status for alice admin/i }).click();
    await expect(page.getByText('SUSPENDED').first()).toBeVisible();

    await page.goto('/admin/audit');
    await page.getByRole('button', { name: /filter audit logs by severity/i }).click();
    await expect(page.getByText('CRITICAL').first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Login tabs render cleanly, Super Admin portal works, and session sign-out clears access', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(`${page.url()}: ${err.message}`));

    // 1. Verify all three auth tabs render cleanly on /login
    await page.goto('/login');
    await page.getByRole('button', { name: /phone/i }).click();
    await expect(page.getByLabel(/phone number/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /send otp/i })).toBeVisible();

    await page.getByRole('button', { name: /google/i }).click();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();

    await page.getByRole('button', { name: /email/i }).click();
    await expect(page.getByLabel(/email/i)).toBeVisible();

    // 2. Super Admin session cookie via /api/auth/session
    const sessRes = await page.request.post('/api/auth/session', {
      data: {
        id: 'usr-super-1',
        email: 'superadmin@powerguard.io',
        role: 'SUPER_ADMIN',
      },
    });
    expect(sessRes.status()).toBe(200);
    const superRes = await page.goto('/super-admin');
    expect(superRes?.status()).toBeLessThan(400);
    await expect(page).toHaveURL(/\/super-admin$/);

    // 3. Clearing session blocks protected routes again
    const delRes = await page.request.delete('/api/auth/session');
    expect(delRes.status()).toBe(200);
    await page.goto('/super-admin');
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fsuper-admin/);

    expect(pageErrors).toEqual([]);
  });
});
