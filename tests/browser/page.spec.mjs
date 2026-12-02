import { expect, test } from '@playwright/test';

test('the page loads, with its title and build tag', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('random-quote');
  await expect(page.locator('meta[name="build"]')).toHaveAttribute('content', /\S+/);
});
