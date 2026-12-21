import nodemailer from 'nodemailer';
import type { AppConfig } from '../config.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
export const MAILER = Symbol('MAILER');

/** SMTP delivery: Mailpit locally and on staging, Amazon SES in production (architecture §8). */
export function createMailer(config: AppConfig): Mailer {
  const transport = nodemailer.createTransport(config.SMTP_URL);
  return {
    async send(message) {
      await transport.sendMail({ from: config.MAIL_FROM, ...message });
    },
  };
}
