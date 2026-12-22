import { describe, expect, it } from 'vitest';
import { invitationMail } from './invitation-mail.js';

const input = { to: 'new@acme.test', locale: 'he' as const, orgName: 'Acme', inviterName: 'אבי <b>שרון</b>', url: 'http://localhost:5173/invite#abc' };

describe('invitation mail', () => {
  it('names the inviter and organization, links to the join screen and is RTL in Hebrew', () => {
    const mail = invitationMail(input);
    expect(mail.subject).toContain('Acme');
    expect(mail.text).toContain(input.url);
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).toContain(`href="${input.url}"`);
  });
  it('escapes names in the HTML part', () => {
    expect(invitationMail(input).html).not.toContain('<b>שרון</b>');
  });
  it('is LTR in English and keeps the subject on one line', () => {
    const mail = invitationMail({ ...input, locale: 'en', orgName: 'Acme\r\nBcc: x@y.z' });
    expect(mail.html).toContain('dir="ltr"');
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });
});
