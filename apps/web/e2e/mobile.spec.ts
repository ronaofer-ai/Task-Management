import { expect, test } from '@playwright/test';
import { expectDir, expectNoA11yViolations, signIn } from './helpers';

test('mobile: hamburger menu, language in the user menu, no axe violations', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/login');
  await expectNoA11yViolations(page);
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const sidebar = page.locator('#sidebar');
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'תפריט', exact: true }).click();
  await expect(sidebar).toBeVisible();
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'תפריט משתמש' }).click();
  await page.getByRole('menuitem', { name: 'English' }).click();
  await expectDir(page, 'ltr', 'en');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'עברית' }).click();
  await expectDir(page, 'rtl', 'he');
});

test('mobile: management screens fit the width and pass axe', async ({ page }) => {
  await signIn(page);
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  for (const [link, heading] of [
    ['משתמשים וצוותים', 'ניהול משתמשים וצוותים'],
    ['הגדרות ארגון', 'הגדרות ארגון'],
  ] as const) {
    await page.getByRole('button', { name: 'תפריט', exact: true }).click();
    await page.getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.locator('#sidebar')).toBeHidden();
    expect(await noSideScroll()).toBe(true);
    await expectNoA11yViolations(page);
  }
});
