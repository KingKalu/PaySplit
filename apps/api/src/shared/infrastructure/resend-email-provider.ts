import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import type { EmailMessage, IEmailProvider } from "../domain/email-provider.js";

type ResendEmailProviderConfig = {
  apiKey?: string;
  from?: string;
};

export class ResendEmailProvider implements IEmailProvider {
  private client: Resend | undefined;

  constructor(private readonly config: ResendEmailProviderConfig) {}

  async send(message: EmailMessage): Promise<void> {
    if (!this.config.apiKey || !this.config.from) {
      throw new Error("RESEND_API_KEY and EMAIL_FROM must be configured");
    }

    this.client ??= new Resend(this.config.apiKey);
    const email = { ...message, from: this.config.from };
    const idempotencyKey = randomUUID();

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const { error } = await this.client.emails.send(email, {
        idempotencyKey,
      });

      if (!error) {
        return;
      }

      if (error.statusCode !== null && error.statusCode < 500) {
        throw new Error(
          `Resend failed to send verification email: ${error.message}`,
        );
      }

      if (attempt === 3) {
        throw new Error(
          `Resend failed to send verification email after retries: ${error.message}`,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
}
