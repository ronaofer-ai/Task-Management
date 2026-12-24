import { expect, test, type Locator, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD, E2E_PROJECT_PREFIX, MEMBER_EMAIL, testDb } from './global-setup';
import { expectDir, expectNoA11yViolations, resetOnRetry, signIn } from './helpers';

test.beforeEach(resetOnRetry);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});
test.afterEach(async () => {
  const prisma = testDb();
  await prisma.user.update({ where: { email: ADMIN_EMAIL }, data: { locale: 'he' } });
  await prisma.$disconnect();
});

const toast = (page: Page, text: string) => page.locator('.toast').filter({ hasText: text });
const column = (page: Page, name: string) => page.getByRole('region', { name });
const card = (page: Page, title: string) => page.getByRole('article').filter({ hasText: title });
const people = (drawer: Locator, name: string) => drawer.getByRole('group', { name, exact: true });

/** A private project managed by the admin, with the member user, one colleague and a milestone in it. */
async function setUp(key: string, name: string) {
  const prisma = testDb();
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });
  const member = await prisma.user.findUniqueOrThrow({ where: { email: MEMBER_EMAIL } });
  const { orgId } = admin;
  const colleague = await prisma.user.create({ data: { orgId, email: `e2e-${key.toLowerCase()}@acme.co.il`, name: `נועה ${key}`, status: 'active' } });
  const project = await prisma.project.create({
    data: {
      orgId, key, name: `${E2E_PROJECT_PREFIX}${name}`, color: 'blue',
      members: { create: [{ userId: admin.id, orgId, role: 'manager' }, { userId: colleague.id, orgId }] },
      milestones: { create: { orgId, name: 'בטא פנימית', dueDate: new Date('2099-06-30') } },
    },
  });
  await prisma.$disconnect();
  return { orgId, project, admin, member, colleague, url: `/projects/${project.id}` };
}

async function signedIn(page: Page, email = ADMIN_EMAIL) {
  await signIn(page, email, ADMIN_PASSWORD);
  await expect(page).not.toHaveURL(/login/);
}

test('create tasks from the drawer and from a column, assign people, edit, and read the history', async ({ page }) => {
  const { url, colleague, admin } = await setUp('TA', 'משימות');
  await signedIn(page);
  await page.goto(url);
  await page.getByRole('button', { name: 'משימה ראשונה' }).click();
  const create = page.getByRole('dialog', { name: 'משימה חדשה' });
  await expect(create.getByLabel('כותרת המשימה')).toBeFocused();
  await create.getByRole('button', { name: 'יצירת משימה' }).click();
  await expect(create.getByText('יש להזין כותרת למשימה')).toBeVisible();
  await expect(create.getByText('יש לבחור תאריך יעד')).toBeVisible();
  await expectNoA11yViolations(page);

  await create.getByLabel('כותרת המשימה').fill('מסך התחברות');
  await create.locator('#nt-due').fill('2099-06-10');
  await create.getByRole('button', { name: /שדות נוספים/ }).click();
  await create.getByRole('button', { name: 'הוספת מבצעים' }).click();
  await page.getByLabel('חיפוש משתמש…').fill(colleague.name);
  await page.getByRole('button', { name: colleague.name }).click();
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  // the same person cannot be a watcher too, and the list says why
  await create.getByRole('button', { name: 'הוספת גורמי לידיעה' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`${colleague.name}.*כבר מבצע/ת`) })).toHaveAttribute('aria-disabled', 'true');
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await create.locator('#nt-milestone').selectOption({ label: 'בטא פנימית' });
  await create.getByRole('button', { name: 'יצירת משימה' }).click();
  await expect(toast(page, 'המשימה TA-1 נוצרה')).toBeVisible();
  await expect(card(page, 'מסך התחברות')).toContainText('TA-1');
  await expect(card(page, 'מסך התחברות')).toContainText(`לביצוע: ${colleague.name}`);

  // quick create: Escape cancels, Enter creates in this column
  await page.getByRole('button', { name: 'יצירה מהירה בעמודה "בביצוע"' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('כותרת המשימה')).toHaveCount(0);
  await page.getByRole('button', { name: 'יצירה מהירה בעמודה "בביצוע"' }).click();
  await page.getByLabel('כותרת המשימה').fill('דוח שבועי');
  await expect(page.getByLabel('תאריך יעד')).toHaveValue('');
  await page.keyboard.press('Enter');
  await expect(page.getByText('יש לבחור תאריך יעד')).toBeVisible();
  await expect(column(page, 'בביצוע').getByRole('article')).toHaveCount(0);
  await expectNoA11yViolations(page);
  await page.getByLabel('תאריך יעד').fill('2099-05-20');
  await page.getByLabel('כותרת המשימה').press('Enter');
  await expect(toast(page, 'TA-2 נוצרה · את/ה ה-Owner')).toBeVisible();
  await expect(column(page, 'בביצוע').getByRole('article')).toHaveCount(1);
  await expect(column(page, 'הושלם').getByRole('button')).toHaveCount(0);

  // the drawer: edit the title, the description, the due date with a reason, and two assignees in a row
  await card(page, 'דוח שבועי').getByRole('link').click();
  const drawer = page.getByRole('dialog');
  const title = drawer.getByLabel('כותרת המשימה');
  await title.fill('טעות');
  await page.keyboard.press('Escape');
  await expect(title).toHaveValue('דוח שבועי');
  await title.fill('דוח חודשי');
  await page.keyboard.press('Enter');
  await expect(toast(page, 'המשימה עודכנה')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'תיאור' }).fill('שורה ראשונה\nשורה שנייה');
  await drawer.getByRole('button', { name: 'שינוי תאריך יעד' }).click();
  const dueDialog = page.getByRole('dialog', { name: 'שינוי תאריך יעד' });
  await dueDialog.getByRole('button', { name: 'עדכון תאריך' }).click();
  await expect(dueDialog.getByText('יש להזין סיבה')).toBeVisible();
  await expectNoA11yViolations(page);
  await dueDialog.getByLabel('תאריך יעד חדש').fill('2099-07-01');
  await dueDialog.getByLabel('סיבה').fill('ממתינים לספק');
  await dueDialog.getByRole('button', { name: 'עדכון תאריך' }).click();
  await expect(drawer).toContainText(/1 ב?יולי 2099/);
  await drawer.getByRole('button', { name: 'הוספת מבצעים' }).click();
  await page.getByRole('button', { name: colleague.name }).click();
  await page.getByRole('button', { name: admin.name }).last().click();
  await page.keyboard.press('Escape');
  await expect(people(drawer, 'לביצוע').locator('.pchip')).toHaveCount(2);
  await expectNoA11yViolations(page);
  await drawer.getByRole('tab', { name: 'היסטוריה' }).click();
  const history = drawer.getByRole('list', { name: 'היסטוריה' });
  await expect(history.getByRole('listitem')).toHaveCount(6);
  await expect(history).toContainText('ממתינים לספק');
  await expect(history).toContainText('דוח שבועי');
  await expect(history.getByRole('listitem').last()).toContainText('יצר/ה את המשימה');
  await expect(history.getByRole('listitem').first()).toContainText('בתפקיד Owner');
  await expectNoA11yViolations(page);

  // hand it over; an unsaved description is saved by closing
  await people(drawer, 'אחראי (Owner)').getByRole('button', { name: 'החלפה של ה-Owner' }).click();
  await page.getByRole('button', { name: colleague.name }).last().click();
  await expect(toast(page, `${colleague.name} ה-Owner של המשימה מעכשיו`)).toBeVisible();
  await drawer.getByRole('tab', { name: 'תיאור' }).click();
  await drawer.getByRole('textbox', { name: 'תיאור' }).fill('נשמר בסגירה');
  await page.mouse.click(1200, 400); // beside the drawer, which is on the left in Hebrew
  await expect(drawer).toHaveCount(0);
  await card(page, 'דוח חודשי').getByRole('link').click();
  await expect(drawer.getByRole('textbox', { name: 'תיאור' })).toHaveValue('נשמר בסגירה');
});

test('filters stay in the link, also through sign-in, and old completed tasks are folded', async ({ page, browser }) => {
  const { orgId, project, admin, colleague, url } = await setUp('TB', 'סינונים');
  const prisma = testDb();
  const milestone = await prisma.milestone.findFirstOrThrow({ where: { projectId: project.id } });
  const task = (number: number, title: string, ownerId: string, change: object = {}) =>
    prisma.task.create({
      data: {
        orgId, projectId: project.id, number, title, startDate: new Date('2026-01-01'), dueDate: new Date('2099-06-10'), ...change,
        assignments: { create: { userId: ownerId, orgId, role: 'owner' } },
      },
    });
  await task(1, 'באחריותי', admin.id, { milestoneId: milestone.id });
  await task(2, 'של נועה', colleague.id, { dueDate: new Date('2026-02-01') });
  await task(3, 'הושלמה עכשיו', admin.id, { status: 'done', completedAt: new Date() });
  await task(4, 'הושלמה מזמן', admin.id, { status: 'done', completedAt: new Date(Date.now() - 20 * 86_400_000) });
  await prisma.$disconnect();

  await signedIn(page);
  await page.goto(url);
  await expect(card(page, 'של נועה')).toContainText('באיחור');
  await expect(card(page, 'הושלמה מזמן')).toHaveCount(0);
  await expectNoA11yViolations(page);
  await page.getByRole('button', { name: 'הצגת הכל (1 נוספות)' }).click();
  await expect(card(page, 'הושלמה מזמן')).toBeVisible();

  await page.getByRole('button', { name: 'שאני Owner' }).click();
  await expect(card(page, 'של נועה')).toHaveCount(0);
  await page.getByLabel('סינון לפי אבן דרך').selectOption({ label: 'בטא פנימית' });
  await expect(page.getByRole('article')).toHaveCount(1);
  await expectNoA11yViolations(page);
  const link = page.url();
  expect(link).toContain('mine=owner');
  await page.getByRole('button', { name: 'ניקוי' }).click();
  await page.getByLabel('סינון לפי איש/אשת צוות').selectOption({ label: colleague.name });
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(card(page, 'של נועה')).toBeVisible();

  // two quick changes, the second before the board redraws: the cleared filter must not come back
  await page.getByRole('button', { name: 'שאני Owner' }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.evaluate(async (personId) => {
    const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
    const person = document.querySelector<HTMLSelectElement>('.toolbar select')!;
    button('ניקוי').click();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    person.value = personId;
    person.dispatchEvent(new Event('change', { bubbles: true }));
  }, colleague.id);
  await expect(card(page, 'של נועה')).toBeVisible();
  expect(page.url()).not.toContain('mine=');

  const other = await (await browser.newContext({ locale: 'he-IL' })).newPage();
  await other.goto(link);
  await other.locator('#lemail').fill(ADMIN_EMAIL);
  await other.locator('#lpass').fill(ADMIN_PASSWORD);
  await other.locator('button[type=submit]').click();
  await expect(other).toHaveURL(link);
  await expect(other.getByRole('article')).toHaveCount(1);
  await expect(card(other, 'באחריותי')).toBeVisible();

  // the milestone shows the progress of its own tasks
  await page.goto(`${url}/settings`);
  await page.getByRole('tab', { name: 'אבני דרך' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'בטא פנימית' })).toContainText('0/1');
});

test('an assignee sees a locked due date, and a watcher outside the project sees only their task', async ({ page }) => {
  const { orgId, project, admin, member, url } = await setUp('TC', 'הרשאות');
  const prisma = testDb();
  const task = (number: number, title: string, role: 'assignee' | 'watcher') =>
    prisma.task.create({
      data: {
        orgId, projectId: project.id, number, title, startDate: new Date('2026-01-01'), dueDate: new Date('2099-06-10'),
        assignments: { create: [{ userId: admin.id, orgId, role: 'owner' }, { userId: member.id, orgId, role }] },
      },
    });
  const watched = await task(1, 'לידיעה', 'watcher');
  const assigned = await task(2, 'לביצוע', 'assignee');

  await signedIn(page, MEMBER_EMAIL);
  await page.goto(url);
  await expect(page.getByText('אין לך גישה לפרויקט הזה')).toBeVisible();
  await page.goto(`/tasks/${watched.id}`);
  const drawer = page.getByRole('dialog', { name: 'לידיעה' });
  await expect(drawer).toContainText('את/ה לידיעה במשימה זו');
  await expect(drawer.locator('input, textarea, select')).toHaveCount(0);
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);

  await prisma.projectMember.create({ data: { projectId: project.id, userId: member.id, orgId } });
  await prisma.$disconnect();
  await page.goto(`/tasks/${assigned.id}`);
  await expect(page).toHaveURL(new RegExp(`${url}\\?task=`));
  const mine = page.getByRole('dialog', { name: 'לביצוע' });
  await expect(mine).toContainText('נעול – רק Owner משנה');
  await expect(mine.getByRole('button', { name: 'הוספת מבצעים' })).toHaveCount(0);
  await expectNoA11yViolations(page);
  const res = await page.request.patch(`/api/v1/tasks/${assigned.id}`, { data: { title: 'x', updatedAt: assigned.updatedAt } });
  expect(res.status()).toBe(403);
});

test('the board and the drawer in English, left to right, with the keyboard', async ({ page }) => {
  const { url } = await setUp('TD', 'Board');
  await signedIn(page);
  await page.getByRole('group', { name: 'שפה' }).getByRole('button', { name: 'EN', exact: true }).click();
  await expectDir(page, 'ltr', 'en');
  await page.goto(url);
  await page.getByRole('link', { name: 'New task' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'New task' }).getByLabel('Task title')).toBeFocused();
  await page.keyboard.type('Landing page');
  await page.getByLabel('Due date').fill('2099-06-10');
  await page.keyboard.press('Enter');
  await expect(toast(page, 'Task TD-1 created')).toBeVisible();
  const link = card(page, 'Landing page').getByRole('link');
  await link.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Landing page' });
  await expect(drawer).toBeVisible();
  await drawer.getByLabel('Alert point').selectOption('hours');
  await expect(toast(page, 'Task updated')).toBeVisible();
  await drawer.getByRole('tab', { name: 'Description' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(drawer.getByRole('list', { name: 'Activity' })).toContainText('24 working hours before due');
  await expectNoA11yViolations(page);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(link).toBeFocused();
  await expectNoA11yViolations(page);
});

test('someone with open tasks leaves the project only after they are reassigned', async ({ page }) => {
  const { orgId, project, admin, colleague, url } = await setUp('TE', 'הסרה');
  const prisma = testDb();
  await prisma.task.create({
    data: {
      orgId, projectId: project.id, number: 1, title: 'להכין מצגת', startDate: new Date('2026-01-01'), dueDate: new Date('2099-06-10'),
      assignments: { create: { userId: colleague.id, orgId, role: 'owner' } },
    },
  });
  await prisma.$disconnect();
  await signedIn(page);
  const remove = async () => {
    await page.goto(`${url}/settings`);
    await page.getByRole('tab', { name: 'חברים' }).click();
    await page.getByRole('button', { name: `הסרה: ${colleague.name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'הסרה' }).click();
  };
  await remove();
  await expect(page.getByRole('dialog')).toContainText('לא ניתן עדיין להסיר');
  await expectNoA11yViolations(page);
  await page.getByRole('dialog').getByRole('link', { name: /TE-1/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'החלפה של ה-Owner' }).click();
  await page.getByRole('button', { name: admin.name }).last().click();
  await expect(toast(page, 'ה-Owner של המשימה מעכשיו')).toBeVisible();
  await remove();
  await expect(toast(page, 'הוסר/ה מהפרויקט')).toBeVisible();
});
