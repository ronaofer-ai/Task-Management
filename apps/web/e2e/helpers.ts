import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import globalSetup, { ADMIN_EMAIL, ADMIN_PASSWORD } from './global-setup';

export { ADMIN_EMAIL, ADMIN_PASSWORD };

/** A retry starts clean: the failed attempt may have left users, teams and projects behind. */
export async function resetOnRetry() {
  if (test.info().retry > 0) await globalSetup();
}

export async function signIn(page: Page, email = ADMIN_EMAIL, password = ADMIN_PASSWORD) {
  await page.goto('/login');
  await page.locator('#lemail').fill(email);
  await page.locator('#lpass').fill(password);
  await page.locator('button[type=submit]').click();
}

const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';

/** The join link from the newest email Mailpit caught for this address. */
export async function invitationLink(email: string): Promise<string> {
  const search = `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`;
  let id = '';
  await expect
    .poll(async () => {
      const { messages } = (await (await fetch(search)).json()) as { messages: { ID: string }[] };
      id = messages[0]?.ID ?? '';
      return id;
    })
    .not.toBe('');
  const mail = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as { Text: string };
  const link = /http\S+\/invite#[\w-]+/.exec(mail.Text)?.[0];
  if (!link) throw new Error('No join link in the invitation email');
  return link;
}

/** axe-core with the WCAG 2.1 A/AA rule sets (ת״י 5568). */
export async function expectNoA11yViolations(page: Page) {
  // colours are measured after fade-ins end, not in the middle of them
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => null)),
    ).then(() => undefined),
  );
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const found = results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} (${n.failureSummary ?? ''})`).join(', ')}`,
  );
  expect(found).toEqual([]);
}

export async function expectDir(page: Page, dir: 'rtl' | 'ltr', lang: 'he' | 'en') {
  await expect(page.locator('html')).toHaveAttribute('dir', dir);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}
