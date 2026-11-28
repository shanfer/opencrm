import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private log = new Logger('Mail');
  private tx = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      })
    : null;

  get configured() { return !!this.tx; }

  // Returns the delivery outcome instead of throwing so callers can log it.
  async send(to: string, subject: string, text: string, replyTo?: string): Promise<{ status: 'sent' | 'logged' | 'failed'; error?: string }> {
    if (!this.tx) {
      this.log.warn(`[mail disabled] To: ${to} | ${subject}\n${text}`);
      return { status: 'logged' };
    }
    try {
      await this.tx.sendMail({ from: process.env.MAIL_FROM || 'OpenCRM <no-reply@localhost>', to, subject: subject.replace(/[\r\n]+/g, ' '), text, replyTo });
      return { status: 'sent' };
    } catch (e: any) {
      this.log.error(`Mail send failed: ${e?.message}`);
      return { status: 'failed', error: String(e?.message || e).slice(0, 300) };
    }
  }
}
