import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_FROM);
export const emailEnabled = smtpConfigured || env.NODE_ENV !== 'production';

const transport = smtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : null;

/** Messages "sent" while NODE_ENV=test. Tests read this; real SMTP is never used in tests. */
export const testOutbox: Mail[] = [];

export async function sendMail(mail: Mail): Promise<void> {
  if (env.NODE_ENV === 'test') {
    testOutbox.push(mail);
    return;
  }
  if (!transport) {
    // No SMTP configured (development): show the message in the server console instead.
    console.log(`\n--- Email (SMTP not configured) ---\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n-----------------------------------\n`);
    return;
  }
  await transport.sendMail({ from: env.MAIL_FROM, ...mail });
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function passwordResetEmail(to: string, name: string, link: string, minutes: number): Mail {
  const text = `Hello ${name},\n\nWe received a request to reset your Aurelia Cove Resort password.\nUse this link within ${minutes} minutes:\n\n${link}\n\nIf you did not ask for this, you can ignore this email. Your password will not change.`;
  const html = `<p>Hello ${escapeHtml(name)},</p><p>We received a request to reset your Aurelia Cove Resort password.</p><p><a href="${escapeHtml(link)}">Reset your password</a></p><p>This link works for ${minutes} minutes. If you did not ask for this, you can ignore this email. Your password will not change.</p>`;
  return { to, subject: 'Reset your Aurelia Cove Resort password', text, html };
}
