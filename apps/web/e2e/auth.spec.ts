import { expect, test } from '@playwright/test';
import { expectDir, expectNoA11yViolations, signIn } from './helpers';
import { createPrismaClient } from '@taskflow/db';
import { LOCK_EMAIL } from './global-setup';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test('sign-in screen is Hebrew RTL by default, switches to English LTR, and passes axe', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expectDir(page, 'rtl', 'he');
  await expect(page.getByRole('heading', { name: 'כניסה לחשבון' })).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expectDir(page, 'ltr', 'en');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('wrong password shows a clear error', async ({ page }) => {
  await signIn(page, 'avi@acme.co.il', 'Wrong-password-1');
  await expect(page.getByRole('alert')).toHaveText('המייל או הסיסמה שגויים');
});

test('an email that was not invited gets a clear message', async ({ page }) => {
  await signIn(page, 'nobody@acme.co.il', 'Some-password-1');
  await expect(page.getByRole('alert')).toHaveText('לא נמצא חשבון עם המייל הזה');
  await expect(page.locator('#lemail')).toHaveAttribute('aria-invalid', 'true');
  await expectNoA11yViolations(page);
});

test('admin signs in, sees the shell in Hebrew, the choice of English is kept for the next sign-in', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(בוקר טוב|צהריים טובים|ערב טוב), /);
  await expectDir(page, 'rtl', 'he');
  await expect(page.getByRole('region', { name: 'ממתין לאישורי' })).toContainText('אין בקשות שממתינות לך');
  await expectNoA11yViolations(page);

  await page.getByRole('group', { name: 'שפה' }).getByRole('button', { name: 'EN', exact: true }).click();
  await expectDir(page, 'ltr', 'en');
  await expect(page.getByRole('region', { name: 'Pending my approval' })).toBeVisible();
  await expectNoA11yViolations(page);

  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.evaluate(() => localStorage.clear());
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Good');
  await expectDir(page, 'ltr', 'en');

  // back to Hebrew from the user menu
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'עברית' }).click();
  await expectDir(page, 'rtl', 'he');
});

test('profile: change name and language, saved for the user', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'תפריט משתמש' }).click();
  await page.getByRole('menuitem', { name: 'פרופיל והעדפות' }).click();
  await expect(page.getByRole('heading', { name: 'פרופיל והעדפות' })).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByLabel('שפת ממשק').selectOption('en');
  await page.getByRole('button', { name: 'שמירת שינויים' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Profile saved' })).toBeVisible();
  await expectDir(page, 'ltr', 'en');
  await page.reload();
  await expectDir(page, 'ltr', 'en');
  await page.getByLabel('Interface language').selectOption('he');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expectDir(page, 'rtl', 'he');
});

test('five wrong passwords lock the account temporarily', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#lemail').fill(LOCK_EMAIL);
  for (let i = 0; i < 5; i++) {
    await page.locator('#lpass').fill(`Wrong-password-${i}`);
    await page.locator('button[type=submit]').click();
    await expect(page.locator('#lpass-err')).toBeVisible();
  }
  await expect(page.getByRole('alert')).toContainText('ננעל זמנית');
  // CHG-1: a countdown (mm:ss) that ticks down
  const countdown = page.getByTestId('lock-countdown');
  await expect(countdown).toContainText(/1[45]:\d\d/);
  const first = await countdown.textContent();
  await expect(countdown).not.toHaveText(first ?? '', { timeout: 3000 });
  await expectNoA11yViolations(page);
});

test('the lock message disappears when the countdown reaches zero', async ({ page }) => {
  const prisma = createPrismaClient(process.env.DATABASE_URL ?? 'postgresql://taskflow:taskflow@localhost:5432/taskflow');
  await prisma.user.update({
    where: { email: LOCK_EMAIL },
    data: { failedSignIns: 5, lockedUntil: new Date(Date.now() + 4000) },
  });
  await prisma.$disconnect();
  await page.goto('/login');
  await page.locator('#lemail').fill(LOCK_EMAIL);
  await page.locator('#lpass').fill('Wrong-password-x');
  await page.locator('button[type=submit]').click();
  await expect(page.getByTestId('lock-countdown')).toContainText(/00:0[0-4]/);
  await expect(page.locator('#lpass-err')).toBeHidden({ timeout: 8000 });
  await expect(page.locator('#lpass')).not.toHaveAttribute('aria-invalid', 'true');
});

test('keyboard: sign in and open the user menu without a mouse', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#lemail').focus();
  await page.keyboard.type('avi@acme.co.il');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Taskflow-Admin-2026');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'תפריט משתמש' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'יציאה' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem', { name: 'יציאה' })).toBeHidden();
});
