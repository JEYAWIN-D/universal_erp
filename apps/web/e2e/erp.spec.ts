import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Universal ERP Web — E2E & Accessibility', () => {
  test('renders login shell cleanly with zero critical/serious axe violations across desktop & mobile', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByText('Sign in to Universal ERP')).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign In/i })).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();

    const severe = accessibilityScanResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe).toEqual([]);
  });

  test('authenticates or handles offline API error gracefully on single-tenant sign-in', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();

    // Submit: either authenticates into Enterprise Role Dashboards (if API is running) or shows accessible alert banner (if offline)
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(
      page.getByRole('heading', { name: /Enterprise Role Dashboards/i }).or(page.getByRole('alert')),
    ).toBeVisible();
  });
});
