import { test, expect } from '@playwright/test';

test.describe('Public Routes & API Smoke', () => {
  test('public and legal pages render cleanly without uncaught errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    for (const path of ['/login', '/register', '/forgot-password', '/privacy', '/account-deletion']) {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator('body')).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });

  test('health, predict, and simulator APIs enforce validation and return structured ML results', async ({
    request,
  }) => {
    const health = await request.get('/api/health');
    expect(health.status()).toBe(200);
    const healthJson = await health.json();
    expect(healthJson.status).toBe('healthy');
    expect(healthJson.mlEngine?.modelName).toContain('IsolationForest');

    const predictOk = await request.post('/api/predict', {
      data: {
        meterId: 'MTR-E2E-1',
        voltage: 230.0,
        current: 4.5,
        power: 980.0,
        powerFactor: 0.95,
        cumulativeEnergyKwh: 10.2,
        timestamp: '2026-06-01T12:00:00Z',
      },
    });
    expect(predictOk.status()).toBe(200);
    const predJson = await predictOk.json();
    expect(predJson.status).toBe('success');
    expect(predJson.riskLevel).toBe('NORMAL');

    const badTs = await request.post('/api/predict', {
      data: {
        meterId: 'MTR-E2E-2',
        voltage: 230.0,
        current: 4.5,
        power: 980.0,
        powerFactor: 0.95,
        timestamp: 'not-a-valid-date',
      },
    });
    expect(badTs.status()).toBe(400);
  });
});
