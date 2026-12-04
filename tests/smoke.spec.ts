import { expect, test } from '@playwright/test';
import { centroidLonLat, expectClean, lotUrl, open, routeLocal } from '../e2e/helpers';

// Task 1.5: each page loads with a clean console and no request outside the site.
// Pages open on "domcontentloaded" and wait for the app's own ready element, not for every sheet image.
const startHeading = (page: import('@playwright/test').Page) => page.getByRole('heading', { name: /What was under your lot\?/i });

test.describe('pages load clean', () => {
  test('map shows the start card and the figures from the data', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/');
    await expect(startHeading(page)).toBeVisible();
    await expect(page.getByText(/buildings read/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Check' })).toBeVisible();
    expectClean(local);
  });

  test('3D viewer page', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/viewer.html?city=new-orleans&id=c11s-1951-24');
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('body')).toContainText('Dry cleaner with solvent tank', { timeout: 30_000 });
    expectClean(local);
  });

  test('report page without a lot', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/report.html?city=new-orleans');
    await expect(page.locator('body')).toContainText(/Pick a lot first/i);
    expectClean(local);
  });

  test('verification page', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/verify.html?city=new-orleans');
    await expect(page.getByRole('heading', { name: /Verify the readings/i })).toBeVisible();
    expectClean(local);
  });

  test('About view opens from the hash', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/?city=new-orleans#about');
    await expect(page.getByRole('heading', { name: /A lot's use history/i })).toBeVisible();
    expectClean(local);
  });

  test('a lot URL opens the card without the reveal, and Report without a lot falls back to Map', async ({ page }) => {
    const local = await routeLocal(page);
    const [lon, lat] = centroidLonLat('new-orleans', 'c11s-1951-24');
    await open(page, lotUrl('new-orleans', lon, lat, '3042 St Claude Ave'));
    await expect(page.locator('#card .stamp')).toContainText('Risk on site');
    await open(page, '/?city=new-orleans#report');
    await expect(startHeading(page)).toBeVisible();
    expectClean(local);
  });
});
