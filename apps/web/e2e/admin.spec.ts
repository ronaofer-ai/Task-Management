import { expect, test, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD, E2E_TEAM_PREFIX, MEMBER_EMAIL, testDb } from './global-setup';
import { expectDir, expectNoA11yViolations, invitationLink, resetOnRetry, signIn } from './helpers';

const PASSWORD = 'Joining-Pass-2026';

test.beforeEach(resetOnRetry);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e')) localStorage.clear();
    sessionStorage.setItem('e2e', '1');
  });
});

/** A failed test must not leave the admin in English for the tests after it. */
test.afterEach(async () => {
  const prisma = testDb();
  await prisma.user.update({ where: { email: ADMIN_EMAIL }, data: { locale: 'he' } });
  await prisma.$disconnect();
});

const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
const toast = (page: Page, text: string) => page.locator('.toast').filter({ hasText: text });

async function openUsers(page: Page) {
  await signIn(page);
  await page.getByRole('link', { name: 'משתמשים וצוותים' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ניהול משתמשים וצוותים' })).toBeVisible();
}

async function invite(page: Page, email: string, name: string) {
  await page.getByRole('button', { name: 'הזמנת משתמש' }).click();
  const dialog = page.getByRole('dialog', { name: 'הזמנת משתמש' });
  await dialog.locator('#in-email').fill(email);
  await dialog.locator('#in-name').fill(name);
  await dialog.getByRole('button', { name: 'שליחת הזמנה' }).click();
  await expect(toast(page, email)).toBeVisible();
  await expect(dialog).toBeHidden();
}

test('invite, join from the email, listed as active, link works once, disabling signs out at once', async ({ page, browser }) => {
  const email = 'e2e-dana@acme.co.il';
  await openUsers(page);
  await expectNoA11yViolations(page);

  // the dialog checks the address, and closes with Escape back to the button that opened it
  await page.getByRole('button', { name: 'הזמנת משתמש' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'שליחת הזמנה' }).click();
  await expect(page.locator('#in-email-err')).toHaveText('יש להזין כתובת מייל תקינה');
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'הזמנת משתמש' })).toBeFocused();

  await invite(page, email, 'דנה בדיקה');
  await expect(row(page, email)).toContainText('הוזמן');
  const link = await invitationLink(email);

  // before joining, the invited person cannot sign in
  const guest = await (await browser.newContext({ locale: 'he-IL' })).newPage();
  await signIn(guest, email, PASSWORD);
  await expect(guest.getByRole('alert')).toContainText('ההזמנה עדיין לא אושרה');

  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: 'הוזמנת להצטרף ל-TASKFLOW' })).toBeVisible();
  await expect(guest.locator('#iv-mail')).toHaveValue(email);
  await expect(guest.locator('#iv-mail')).toHaveAttribute('readonly', '');
  await expect(guest.locator('#iv-fullname')).toHaveValue('דנה בדיקה');
  await expectNoA11yViolations(guest);
  await guest.locator('#iv-pass').fill('short');
  await guest.getByRole('button', { name: 'אישור ההזמנה והצטרפות' }).click();
  await expect(guest.locator('#iv-pass-err')).toHaveText('הסיסמה אינה עומדת בכל הדרישות');
  await guest.locator('#iv-pass').fill(PASSWORD);
  await guest.locator('#iv-confirm').fill(PASSWORD);
  await expect(guest.locator('.reqs li.ok')).toHaveCount(3);
  await expectNoA11yViolations(guest);
  await guest.getByRole('button', { name: 'אישור ההזמנה והצטרפות' }).click();
  await expect(guest.getByRole('heading', { level: 1 })).toContainText('דנה');
  await expect(guest.getByRole('link', { name: 'משתמשים וצוותים' })).toHaveCount(0);

  // the same link cannot be used again
  const again = await (await browser.newContext({ locale: 'he-IL' })).newPage();
  await again.goto(link);
  await expect(again.getByRole('heading', { name: 'ההזמנה כבר אושרה' })).toBeVisible();
  await expectNoA11yViolations(again);

  // the admin sees an active user, then disables them
  await page.reload();
  await expect(row(page, email)).toContainText('פעיל');
  await page.getByRole('button', { name: 'השבתה: דנה בדיקה' }).click();
  await expectNoA11yViolations(page);
  await page.getByRole('dialog').getByRole('button', { name: 'השבתה' }).click();
  await expect(row(page, email)).toContainText('מושבת');
  await expectNoA11yViolations(page);

  // no reload: the next check of the open screen sends the disabled user out
  await expect(guest).toHaveURL(/\/login$/, { timeout: 40_000 });
  await signIn(guest, email, PASSWORD);
  await expect(guest.getByRole('alert')).toContainText('החשבון הושבת');
});

test('an expired link and a wrong link are refused with an explanation', async ({ page }) => {
  const email = 'e2e-late@acme.co.il';
  await openUsers(page);
  await invite(page, email, 'מאחר בדיקה');
  const link = await invitationLink(email);
  const prisma = testDb();
  await prisma.invitation.updateMany({ where: { user: { email } }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await prisma.$disconnect();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'תוקף ההזמנה פג' })).toBeVisible();
  await expectNoA11yViolations(page);
  await page.goto('/login');
  await page.goto('/invite#not-a-real-link');
  await expect(page.getByRole('heading', { name: 'קישור ההזמנה אינו תקין' })).toBeVisible();
});

test('teams: create, add a member, one lead at a time, rename', async ({ page }) => {
  const team = `${E2E_TEAM_PREFIX}מוצר`;
  await openUsers(page);
  await invite(page, 'e2e-noa@acme.co.il', 'נועה בדיקה');
  await page.getByRole('tab', { name: 'צוותים' }).click();
  await page.getByRole('button', { name: 'צוות חדש' }).click();
  await page.locator('#nt-name').fill(team);
  await page.getByRole('button', { name: 'יצירה' }).click();
  const card = page.getByRole('region', { name: team });
  await expect(card).toContainText('אין חברים בצוות');
  for (const name of ['נועה בדיקה', 'חבר בדיקה']) {
    await card.getByLabel(`הוספת חבר/ה לצוות ${team}`).selectOption({ label: name });
    await card.getByRole('button', { name: `הוספה לצוות ${team}` }).click();
    await expect(card.locator('.mem').filter({ hasText: name })).toBeVisible();
  }
  await card.getByRole('button', { name: `סימון כראש צוות: נועה בדיקה, ${team}` }).click();
  await expect(card.locator('.mem').filter({ hasText: 'נועה בדיקה' }).locator('.chip.blue')).toHaveText('ראש צוות');
  await card.getByRole('button', { name: `סימון כראש צוות: חבר בדיקה, ${team}` }).click();
  await expect(card.locator('.mem').filter({ hasText: 'חבר בדיקה' }).locator('.chip.blue')).toBeVisible();
  await expect(card.locator('.chip.blue')).toHaveCount(1);
  await expectNoA11yViolations(page);
  await card.getByRole('button', { name: `ביטול ראש צוות: חבר בדיקה, ${team}` }).click();
  await expect(card.locator('.chip.blue')).toHaveCount(0);

  await card.getByRole('button', { name: `שינוי שם: ${team}` }).click();
  await page.getByLabel('שם הצוות').fill(`${team} חדש`);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: `${team} חדש` })).toBeVisible();

  // the same change from the users table
  await page.getByRole('tab', { name: 'משתמשים' }).click();
  await page.getByRole('searchbox').fill('e2e-noa');
  await page.getByRole('button', { name: 'שיוך נועה בדיקה לצוותים' }).click();
  const option = page.getByRole('button', { name: `${team} חדש` });
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await expectNoA11yViolations(page);
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(row(page, 'e2e-noa').locator('.chip')).toHaveCount(0);
});

test('organization settings: working days, hours and a holiday are saved and kept', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'הגדרות ארגון' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'הגדרות ארגון' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'ראש השנה' }).first()).toBeAttached();
  await expectNoA11yViolations(page);
  const save = page.getByRole('button', { name: 'שמירה' });
  const friday = page.getByRole('button', { name: 'יום שישי' });
  await expect(save).toBeDisabled();
  await expect(friday).toHaveAttribute('aria-pressed', 'false');

  await page.getByLabel('שעת סיום').fill('07:00');
  await expect(page.getByRole('alert')).toHaveText('שעת הסיום צריכה להיות אחרי שעת ההתחלה');
  await expect(save).toBeDisabled();
  await page.getByLabel('שעת סיום').fill('18:00');

  await friday.click();
  await page.getByLabel('תאריך החג').fill('2027-08-15');
  await page.getByLabel('שם החג / יום החופש').fill('יום חופש בדיקה');
  await page.getByRole('button', { name: 'הוספה' }).click();
  await expect(page.getByText('יש שינויים שלא נשמרו')).toBeVisible();
  await save.click();
  await expect(toast(page, 'הגדרות הארגון נשמרו')).toBeVisible();
  await page.reload();
  await expect(friday).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, 'יום חופש בדיקה')).toBeAttached();

  // back to how it was
  await friday.click();
  await row(page, 'יום חופש בדיקה').getByRole('button').click();
  await save.click();
  await expect(save).toBeDisabled();
  await expect(friday).toHaveAttribute('aria-pressed', 'false');
});

test('a user without the admin role gets no management links, a locked screen and 403', async ({ page }) => {
  await signIn(page, MEMBER_EMAIL, ADMIN_PASSWORD);
  await expect(page.getByRole('region', { name: 'ממתין לאישורי' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'הגדרות ארגון' })).toHaveCount(0);
  for (const path of ['/admin', '/admin/organization']) {
    await page.goto(path);
    await expect(page.getByText('המסך פתוח למנהלי מערכת בלבד')).toBeVisible();
  }
  await expectNoA11yViolations(page);
  for (const path of ['users', 'teams', 'org/settings']) {
    expect((await page.request.get(`/api/v1/${path}`)).status()).toBe(403);
  }
});

test('the management screens in English, left to right', async ({ page }) => {
  await openUsers(page);
  await page.getByRole('group', { name: 'שפה' }).getByRole('button', { name: 'EN', exact: true }).click();
  await expectDir(page, 'ltr', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'User & team management' })).toBeVisible();
  await expectNoA11yViolations(page);
  // tabs move with the arrow keys
  await page.getByRole('tab', { name: 'Users' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Teams' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: 'Organization settings' }).click();
  await expect(page.getByRole('button', { name: 'Fri', exact: true })).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'עב', exact: true }).click();
  await expectDir(page, 'rtl', 'he');
});
