import { directionOf, type Locale } from '@taskflow/domain';
import { en, he } from '@taskflow/i18n';
import type { MailMessage } from './mailer.js';

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const fill = (template: string, values: Record<string, string>) => template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? '');

export function invitationMail(input: { to: string; locale: Locale; orgName: string; inviterName: string; url: string }): MailMessage {
  const m = (input.locale === 'he' ? he : en).mail.invitation;
  // Names are typed by people; a line break must not reach the subject header.
  const values = { org: input.orgName.replace(/\s+/g, ' '), inviter: input.inviterName.replace(/\s+/g, ' ') };
  const body = fill(m.body, values);
  const url = escapeHtml(input.url);
  return {
    to: input.to,
    subject: fill(m.subject, values),
    text: [m.title, body, `${m.action}: ${input.url}`, m.validity, m.ignore].join('\n\n'),
    html: `<!doctype html><html lang="${input.locale}" dir="${directionOf(input.locale)}"><body style="margin:0;padding:24px;background:#f3f5f9;font-family:Heebo,Arial,sans-serif;color:#121a33">
<div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e1e5ee;border-radius:8px">
<p style="margin:0 0 16px;font-weight:700;color:#0e1a3a">TASKFLOW</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(m.title)}</h1>
<p>${escapeHtml(body)}</p>
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;padding:11px 18px;background:#2b5ce6;color:#ffffff;border-radius:6px;text-decoration:none">${escapeHtml(m.action)}</a></p>
<p style="font-size:13px;color:#64708d">${escapeHtml(m.validity)}<br>${escapeHtml(m.ignore)}</p>
</div></body></html>`,
  };
}
