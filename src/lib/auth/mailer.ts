import "server-only";
import nodemailer from "nodemailer";
import { db } from "@/lib/db";

export function appUrl(path = ""): string {
  return `${process.env.APP_URL ?? "http://localhost:3000"}${path}`;
}

/**
 * Sends an email via SMTP when configured; always records it in EmailLog.
 * Without SMTP (local development) the message is printed to the server console.
 */
export async function sendEmail(to: string, subject: string, body: string) {
  let delivered = false;
  if (process.env.SMTP_HOST) {
    try {
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });
      await transport.sendMail({ from: process.env.SMTP_FROM, to, subject, text: body });
      delivered = true;
    } catch (e) {
      console.error("[mailer] SMTP delivery failed", e);
    }
  } else {
    console.info(`\n[mailer] To: ${to}\nSubject: ${subject}\n${body}\n`);
  }
  await db.emailLog.create({ data: { to, subject, body, delivered } });
}
