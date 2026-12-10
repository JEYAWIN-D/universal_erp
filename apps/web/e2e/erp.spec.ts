import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Universal ERP Web — E2E & Accessibility', () => {
  test('renders login shell cleanly with zero critical/serious axe violations across desktop & mobile', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByRole('button', { name: /Client ERP Login/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Founder Platform/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign In/i })).toBeVisible();

    // Ensure no horizontal overflow on mobile or desktop
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    // Run WCAG accessibility audit
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(blocking).toEqual([]);
  });

  test('switches between Client ERP and Founder Platform modes and handles offline API error gracefully', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /Founder Platform/i }).click();
    await expect(page.getByText(/Platform Mode — Founder Sign In/i)).toBeVisible();

    await page.getByRole('button', { name: /Client ERP Login/i }).click();
    await expect(page.getByText(/Sign in to Client ERP Workspace/i)).toBeVisible();

    // Submit: either authenticates into Enterprise Role Dashboards (if API is running) or shows accessible alert banner (if offline)
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(
      page.getByRole('heading', { name: /Enterprise Role Dashboards/i }).or(page.getByRole('alert')),
    ).toBeVisible();
  });
});
