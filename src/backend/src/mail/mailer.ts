import { createTransport } from 'nodemailer';
import type { AppConfig } from '../config.js';

const TIMEOUT_MS = 10_000;

export interface Email {
  to: string | string[];
  cc?: string[];
  /** Where an answer goes, when it is not to us. */
  replyTo?: { name: string; address: string };
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

export function createSmtpMailer(config: AppConfig): Mailer {
  const transport = createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
    // Contents are ours alone: nothing may be read from the disk or the network.
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(config.SMTP_USER &&
      config.SMTP_PASSWORD && {
        auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
        // Credentials never travel in clear.
        requireTLS: !config.SMTP_SECURE,
      }),
  });

  return {
    async send(email) {
      await transport.sendMail({ from: config.MAIL_FROM, ...email });
    },
  };
}

/** What may be logged of a delivery failure: server messages often quote the recipient. */
export function describeMailError(error: unknown): { code?: unknown; responseCode?: unknown } {
  if (typeof error !== 'object' || error === null) return {};
  const { code, responseCode } = error as { code?: unknown; responseCode?: unknown };
  return { code, responseCode };
}
