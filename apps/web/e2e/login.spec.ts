import { test, expect } from '@playwright/test';

test('login page has title and login form', async ({ page }) => {
  await page.goto('/login');

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/PowerGuard/);

  // Expect PowerGuard branding, navigation links, and form fields to be visible
  await expect(page.getByAltText('PowerGuard Emblem').first()).toBeVisible();
  await expect(page.getByText(/VoltGuard/i)).toHaveCount(0);
  await expect(page.getByLabel(/email/i)).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Consumer' })).toBeVisible();
});

test('shows error on invalid credentials', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel(/email/i).fill('invalid@test.com');
  await page.getByLabel('Password', { exact: true }).fill('wrongpass');
  await page.getByRole('button', { name: /sign in/i }).click();

  // Expect form error or toast notification for invalid credentials
  await expect(page.getByText(/invalid email or password/i).first()).toBeVisible();
});
