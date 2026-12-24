import { expect, test } from '@playwright/test';
import { ADMIN_EMAIL, E2E_PROJECT_PREFIX, testDb } from './global-setup';
import { expectDir, expectNoA11yViolations, resetOnRetry, signIn } from './helpers';

test.beforeEach(resetOnRetry);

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

test('mobile: project list, board and settings fit the width and pass axe', async ({ page }) => {
  const name = `${E2E_PROJECT_PREFIX}נייד`;
  await signIn(page);
  const check = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectNoA11yViolations(page);
  };
  await page.getByRole('button', { name: 'תפריט', exact: true }).click();
  await page.getByRole('link', { name: 'פרויקטים' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'פרויקטים' })).toBeVisible();
  await page.getByRole('button', { name: 'פרויקט חדש' }).click();
  await page.locator('#np-name').fill(name);
  await page.locator('#np-key').fill('QM');
  await check();
  await page.getByRole('button', { name: 'יצירת פרויקט' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await check();
  await page.getByRole('navigation', { name: 'לשוניות הפרויקט' }).getByRole('link', { name: 'הגדרות פרויקט' }).click();
  for (const tab of ['כללי', 'חברים', 'אבני דרך', 'הגדרות סיכון']) {
    await page.getByRole('tab', { name: tab }).click();
    await check();
  }
  await page.getByRole('link', { name: 'פרויקטים', exact: true }).click();
  await expect(page.getByRole('article', { name })).toBeVisible();
  await check();
});

test('mobile: one board column at a time, and a full-width drawer', async ({ page }) => {
  const prisma = testDb();
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });
  const { orgId } = admin;
  const date = new Date('2099-06-10');
  const project = await prisma.project.create({
    data: {
      orgId, key: 'QN', name: `${E2E_PROJECT_PREFIX}בורד נייד`, color: 'blue', nextTaskNumber: 3,
      members: { create: { userId: admin.id, orgId, role: 'manager' } },
      tasks: {
        create: (['todo', 'prog'] as const).map((status, i) => ({
          orgId, number: i + 1, title: `משימה ${status}`, status, startDate: date, dueDate: date,
          assignments: { create: { userId: admin.id, orgId, role: 'owner' } },
        })),
      },
    },
  });
  await prisma.$disconnect();
  await signIn(page);
  await expect(page).not.toHaveURL(/login/);
  await page.goto(`/projects/${project.id}`);
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await expect(page.getByRole('link', { name: 'משימה todo' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'משימה prog' })).toBeHidden();
  expect(await noSideScroll()).toBe(true);
  await expectNoA11yViolations(page);
  await page.getByRole('group', { name: 'עמודות הבורד' }).getByRole('button', { name: /בביצוע/ }).click();
  await page.getByRole('link', { name: 'משימה prog' }).click();
  const drawer = page.getByRole('dialog', { name: 'משימה prog' });
  await expect(drawer).toBeVisible();
  expect((await drawer.boundingBox())!.width).toBeCloseTo(await page.evaluate(() => window.innerWidth));
  expect(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expectNoA11yViolations(page);
});
