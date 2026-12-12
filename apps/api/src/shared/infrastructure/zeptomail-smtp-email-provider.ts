import nodemailer from "nodemailer";
import type { EmailMessage, IEmailProvider } from "../domain/email-provider.js";

type ZeptoMailSmtpProviderConfig = {
  host: string;
  port: number;
  user?: string;
  password?: string;
  from?: string;
};

type SmtpTransportOptions = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  auth: {
    user: string;
    pass: string;
  };
};

type SmtpTransport = {
  sendMail(message: EmailMessage & { from: string }): Promise<unknown>;
};

type SmtpTransportFactory = (options: SmtpTransportOptions) => SmtpTransport;

const createSmtpTransport: SmtpTransportFactory = (options) =>
  nodemailer.createTransport(options);

export class ZeptoMailSmtpEmailProvider implements IEmailProvider {
  private transport: SmtpTransport | undefined;

  constructor(
    private readonly config: ZeptoMailSmtpProviderConfig,
    private readonly transportFactory: SmtpTransportFactory = createSmtpTransport,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    if (!this.config.from) {
      throw new Error("EMAIL_FROM must be configured");
    }
    if (!this.config.user || !this.config.password) {
      throw new Error("SMTP_USER and SMTP_PASSWORD must be configured");
    }
    if (this.config.port !== 465 && this.config.port !== 587) {
      throw new Error("SMTP_PORT must be 465 (SSL) or 587 (TLS)");
    }
    if (!this.config.host.trim()) {
      throw new Error("SMTP_HOST must be configured");
    }

    this.transport ??= this.transportFactory({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.port === 465,
      requireTLS: this.config.port === 587,
      auth: {
        user: this.config.user,
        pass: this.config.password,
      },
    });

    await this.transport.sendMail({ ...message, from: this.config.from });
  }
}
