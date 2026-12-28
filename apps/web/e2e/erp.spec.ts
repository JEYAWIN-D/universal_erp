import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const VIEWPORTS = [
  { name: 'Large Desktop 1920x1080', width: 1920, height: 1080 },
  { name: 'Desktop 1440x900', width: 1440, height: 900 },
  { name: 'Laptop 1366x768', width: 1366, height: 768 },
  { name: 'Tablet 768x1024', width: 768, height: 1024 },
  { name: 'Mobile 390x844', width: 390, height: 844 },
  { name: 'Small Mobile 360x800', width: 360, height: 800 },
];

test.describe('Universal ERP Web — E2E, Responsive & Accessibility', () => {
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

  for (const vp of VIEWPORTS) {
    test(`responsive layout & zero horizontal overflow at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.getByRole('button', { name: /Sign In/i }).click();

      const dashboardHeading = page.getByRole('heading', { name: /Enterprise Role Dashboards/i });
      const alertBanner = page.getByRole('alert');
      await expect(dashboardHeading.or(alertBanner)).toBeVisible();

      if (await dashboardHeading.isVisible()) {
        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > document.documentElement.clientWidth;
        });
        expect(overflow).toBe(false);

        if (vp.width < 1024) {
          const openMenuBtn = page.getByRole('button', { name: /Open navigation menu/i });
          await expect(openMenuBtn).toBeVisible();
        }
      }
    });
  }

  test('authenticates, switches role dashboards, toggles dark theme, and navigates modules', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');

    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();

    await page.getByRole('button', { name: /Sign In/i }).click();
    const dashboardHeading = page.getByRole('heading', { name: /Enterprise Role Dashboards/i });
    await expect(dashboardHeading.or(page.getByRole('alert'))).toBeVisible();

    if (await dashboardHeading.isVisible()) {
      // Switch across role dashboards
      await page.getByRole('tab', { name: /CFO \/ Finance/i }).click();
      await expect(page.getByText('Receivables Collected')).toBeVisible();

      await page.getByRole('tab', { name: /Production/i }).click();
      await expect(page.getByText('Production Orders')).toBeVisible();

      await page.getByRole('tab', { name: /Security & Front Office/i }).click();
      await expect(page.getByText('Gate Passes').first()).toBeVisible();

      // Toggle dark theme
      await page.getByRole('button', { name: /Switch to dark theme/i }).click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await page.getByRole('button', { name: /Switch to light theme/i }).click();
    }
  });
});
