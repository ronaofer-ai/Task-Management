import { expect, test, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD, E2E_PROJECT_PREFIX, E2E_TEAM_PREFIX, MEMBER_EMAIL, testDb } from './global-setup';
import { expectDir, expectNoA11yViolations, resetOnRetry, signIn } from './helpers';

test.beforeEach(resetOnRetry);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});
/** A failed test must not leave the admin in English for the tests after it. */
test.afterEach(async () => {
  const prisma = testDb();
  await prisma.user.update({ where: { email: ADMIN_EMAIL }, data: { locale: 'he' } });
  await prisma.$disconnect();
});

const toast = (page: Page, text: string) => page.locator('.toast').filter({ hasText: text });
const card = (page: Page, name: string) => page.getByRole('article', { name });
const settingsTab = (page: Page) => page.getByRole('navigation', { name: 'לשוניות הפרויקט' }).getByRole('link', { name: 'הגדרות פרויקט' });

async function openProjects(page: Page) {
  await page.getByRole('link', { name: 'פרויקטים', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'פרויקטים' })).toBeVisible();
}

async function createProject(page: Page, name: string, key: string, visibility = 'private') {
  await openProjects(page);
  await page.getByRole('button', { name: 'פרויקט חדש' }).click();
  await page.locator('#np-name').fill(name);
  await page.locator('#np-key').fill(key);
  await page.locator('#np-vis').selectOption(visibility);
  await page.getByRole('button', { name: 'יצירת פרויקט' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function memberPage(page: Page) {
  const other = await (await page.context().browser()!.newContext({ locale: 'he-IL' })).newPage();
  await signIn(other, MEMBER_EMAIL, ADMIN_PASSWORD);
  await expect(other.getByRole('heading', { level: 1 })).toBeVisible();
  return other;
}

test('create a project, add a whole team, roles, milestones; it shows in the list', async ({ page }) => {
  const name = `${E2E_PROJECT_PREFIX}פורטל לקוחות`;
  const team = `${E2E_TEAM_PREFIX}פיתוח`;
  const prisma = testDb();
  const { orgId, id: memberId } = await prisma.user.findUniqueOrThrow({ where: { email: MEMBER_EMAIL } });
  const noa = await prisma.user.create({ data: { orgId, email: 'e2e-noa-p@acme.co.il', name: 'נועה פרויקט', status: 'active' } });
  await prisma.team.create({ data: { orgId, name: team, members: { create: [memberId, noa.id].map((userId) => ({ userId, orgId })) } } });
  await prisma.$disconnect();

  await signIn(page);
  await openProjects(page);
  await page.getByRole('button', { name: 'פרויקט חדש' }).click();
  await page.getByRole('button', { name: 'יצירת פרויקט' }).click();
  await expect(page.locator('#np-name-err')).toBeVisible();
  await expect(page.locator('#np-key-err')).toHaveText('2–4 אותיות באנגלית');
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await createProject(page, name, 'qa');

  // the empty board
  await expect(page.getByText('אין עדיין משימות בפרויקט')).toBeVisible();
  await expect(page.getByRole('button', { name: 'משימה ראשונה' })).toBeDisabled();
  await expectNoA11yViolations(page);

  // members: a whole team, then one of them becomes a consultant
  await settingsTab(page).click();
  await page.getByRole('tab', { name: 'חברים' }).click();
  await page.getByLabel('בחירת צוות…').selectOption({ label: `${team} (2)` });
  await page.getByRole('button', { name: 'הוספת צוות' }).click();
  await expect(toast(page, 'חברים שנוספו מהצוות: 2')).toBeVisible();
  const role = page.getByLabel('התפקיד של נועה פרויקט בפרויקט');
  await role.selectOption('consultant');
  await expect(toast(page, 'יועץ/ת')).toBeVisible();
  await expect(role).toHaveValue('consultant');
  // the only manager cannot step down
  const admin = page.locator('tr').filter({ has: page.locator('select').filter({ has: page.locator('option:checked[value=manager]') }) }).getByRole('combobox');
  await admin.selectOption('member');
  await expect(toast(page, 'לפחות מנהל/ת אחד/ת')).toBeVisible();
  await expect(admin).toHaveValue('manager');
  await expectNoA11yViolations(page);
  await page.getByRole('button', { name: 'הסרה: נועה פרויקט' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'הסרה' }).click();
  await expect(role).toHaveCount(0);
  await expect(toast(page, 'הוסר/ה מהפרויקט')).toBeVisible();
  // one person; the message is next to the top of the screen, where it is noticed
  await page.getByLabel('בחירת משתמש…').selectOption({ label: 'נועה פרויקט' });
  await page.getByRole('button', { name: 'הוספת משתמש' }).click();
  const added = toast(page, 'נועה פרויקט נוסף/ה לפרויקט');
  await expect(added).toBeVisible();
  expect((await added.boundingBox())!.y).toBeLessThan(250);

  // milestones, sorted by date
  await page.getByRole('tab', { name: 'אבני דרך' }).click();
  await page.getByRole('button', { name: 'הוספה' }).click();
  await expect(page.getByRole('alert')).toHaveText('יש להזין שם ותאריך');
  for (const [title, date] of [['עלייה לאוויר', '2099-05-01'], ['בטא פנימית', '2099-02-01'], ['התנעה', '2020-01-01']] as const) {
    await page.getByLabel('שם אבן הדרך').fill(title);
    await page.getByLabel('תאריך יעד').fill(date);
    await page.getByRole('button', { name: 'הוספה' }).click();
    await expect(page.getByRole('row').filter({ hasText: title })).toBeVisible();
    await expect(toast(page, 'אבן הדרך נוספה').first()).toBeVisible();
  }
  await expect(page.getByRole('row').nth(1)).toContainText('התנעה');
  await expect(page.getByRole('row').nth(1)).toContainText('עבר');
  await expectNoA11yViolations(page);
  await page.getByRole('button', { name: 'מחיקת אבן הדרך התנעה' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'התנעה' })).toHaveCount(0);

  // risk settings are kept
  await page.getByRole('tab', { name: 'הגדרות סיכון' }).click();
  await page.locator('#ps-stuck').fill('31');
  await expect(page.locator('#ps-stuck-err')).toBeVisible();
  await expectNoA11yViolations(page);
  await page.locator('#ps-stuck').fill('3');
  await page.getByRole('button', { name: 'שמירת הגדרות סיכון' }).click();
  await expect(toast(page, 'הגדרות הפרויקט נשמרו')).toBeVisible();
  await page.reload();
  await page.getByRole('tab', { name: 'הגדרות סיכון' }).click();
  await expect(page.locator('#ps-stuck')).toHaveValue('3');

  // the list shows it; the whole card opens it, and so does the project picker
  await openProjects(page);
  await expect(card(page, name)).toContainText('בטא פנימית');
  await expect(card(page, name)).toContainText('פרטי');
  await expectNoA11yViolations(page);
  await page.getByRole('searchbox').fill('no such project');
  await expect(page.getByText('לא נמצאו פרויקטים')).toBeVisible();
  await page.getByRole('searchbox').fill('qa');
  await card(page, name).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.locator('.psel').click();
  await expectNoA11yViolations(page);
  await page.getByRole('dialog').getByRole('link', { name: 'כל הפרויקטים' }).click();
  await expect(page).toHaveURL(/\/projects$/);
});

test('a private project is closed to non-members, an open one is read-only, an archived one can be restored', async ({ page }) => {
  const name = `${E2E_PROJECT_PREFIX}סודי`;
  await signIn(page);
  await createProject(page, name, 'QB');
  const url = page.url();
  const id = url.split('/').at(-1)!;

  const other = await memberPage(page);
  await openProjects(other);
  await expect(other.getByRole('button', { name: 'פרויקט חדש' })).toHaveCount(0);
  await other.getByRole('button', { name: 'כל הפתוחים' }).click();
  await expect(card(other, name)).toHaveCount(0);
  await other.goto(url);
  await expect(other.getByText('אין לך גישה לפרויקט הזה')).toBeVisible();
  await expectNoA11yViolations(other);
  expect((await other.request.get(`/api/v1/projects/${id}`)).status()).toBe(403);

  // open to the organization: everyone can view, nobody outside can change
  await settingsTab(page).click();
  await page.getByRole('button', { name: /פתוח לארגון/ }).click();
  await page.getByRole('button', { name: 'שמירת שינויים' }).click();
  await expect(toast(page, 'הגדרות הפרויקט נשמרו')).toBeVisible();
  await expectNoA11yViolations(page);
  await other.reload();
  await expect(other.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(other.getByRole('button', { name: 'משימה ראשונה' })).toHaveCount(0);
  await expect(settingsTab(other)).toHaveCount(0);
  await other.goto(`${url}/settings`);
  await expect(other.getByText('ההגדרות פתוחות למנהלי הפרויקט בלבד')).toBeVisible();

  // archived: gone from the regular lists, read-only, restored from the banner
  await page.getByRole('button', { name: 'העברה לארכיון' }).click();
  await expectNoA11yViolations(page);
  await page.getByRole('dialog').getByRole('button', { name: 'העברה לארכיון' }).click();
  await expect(page.getByText('הפרויקט בארכיון ומוצג לקריאה בלבד.')).toBeVisible();
  await expect(page.locator('#ps-name')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'שמירת שינויים' })).toHaveCount(0);
  await expectNoA11yViolations(page);
  await openProjects(page);
  await expect(card(page, name)).toHaveCount(0);
  await page.getByRole('button', { name: 'בארכיון' }).click();
  await card(page, name).getByRole('link').click();
  await page.getByRole('button', { name: 'שחזור מהארכיון' }).click();
  await expect(toast(page, 'הפרויקט שוחזר מהארכיון')).toBeVisible();
  await expect(page.getByRole('button', { name: 'משימה ראשונה' })).toBeVisible();
  await openProjects(page);
  await expect(card(page, name)).toBeVisible();
});

test('projects in English, left to right, with the keyboard', async ({ page }) => {
  const name = `${E2E_PROJECT_PREFIX}Campaign`;
  await signIn(page);
  await createProject(page, name, 'QC', 'org');
  await page.getByRole('group', { name: 'שפה' }).getByRole('button', { name: 'EN', exact: true }).click();
  await expectDir(page, 'ltr', 'en');
  await expect(page.getByText('No tasks in this project yet')).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByRole('navigation', { name: 'Project tabs' }).getByRole('link', { name: 'Project settings' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('tab', { name: 'General' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
  await expectNoA11yViolations(page);
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click();
  await card(page, name).getByRole('link').focus();
  await expectNoA11yViolations(page);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
});
