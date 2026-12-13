import { BrevoClient } from "@getbrevo/brevo";
import type { EmailMessage, IEmailProvider } from "../domain/email-provider.js";

type BrevoEmailProviderConfig = {
  apiKey?: string;
  from?: string;
};

type BrevoSendInput = {
  subject: string;
  textContent: string;
  sender: { name?: string; email: string };
  to: Array<{ email: string }>;
};

type BrevoTransactionalEmailClient = {
  transactionalEmails: {
    sendTransacEmail(input: BrevoSendInput): Promise<unknown>;
  };
};

type BrevoClientFactory = (apiKey: string) => BrevoTransactionalEmailClient;

const createBrevoClient: BrevoClientFactory = (apiKey) =>
  new BrevoClient({ apiKey });

const parseSender = (from: string): { name?: string; email: string } => {
  const match = from.match(/^(.+?)\s*<([^<>]+)>$/);
  if (!match) {
    return { email: from.trim() };
  }

  return { name: match[1].trim(), email: match[2].trim() };
};

export class BrevoEmailProvider implements IEmailProvider {
  private client: BrevoTransactionalEmailClient | undefined;

  constructor(
    private readonly config: BrevoEmailProviderConfig,
    private readonly clientFactory: BrevoClientFactory = createBrevoClient,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    if (!this.config.apiKey || !this.config.from) {
      throw new Error("BREVO_API_KEY and EMAIL_FROM must be configured");
    }

    this.client ??= this.clientFactory(this.config.apiKey);

    await this.client.transactionalEmails.sendTransacEmail({
      subject: message.subject,
      textContent: message.text,
      sender: parseSender(this.config.from),
      to: [{ email: message.to }],
    });
  }
}
