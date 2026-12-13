import assert from "node:assert/strict";
import { test } from "node:test";
import type { EmailMessage } from "../domain/email-provider.js";
import { BrevoEmailProvider } from "./brevo-email-provider.js";

const message: EmailMessage = {
  to: "user@example.com",
  subject: "Your PaySplit verification code",
  text: "Your verification code is 123456.",
};

test("sends through Brevo with the configured sender", async () => {
  let sentInput: object | undefined;
  let receivedApiKey: string | undefined;
  const provider = new BrevoEmailProvider(
    {
      apiKey: "brevo-api-key",
      from: "PaySplit <no-reply@example.com>",
    },
    (apiKey) => {
      receivedApiKey = apiKey;
      return {
        transactionalEmails: {
          async sendTransacEmail(input) {
            sentInput = input;
            return {};
          },
        },
      };
    },
  );

  await provider.send(message);

  assert.equal(receivedApiKey, "brevo-api-key");
  assert.deepEqual(sentInput, {
    subject: message.subject,
    textContent: message.text,
    sender: { name: "PaySplit", email: "no-reply@example.com" },
    to: [{ email: message.to }],
  });
});

test("supports a plain email sender and reports missing credentials", async () => {
  let sentInput: { sender: unknown } | undefined;
  const provider = new BrevoEmailProvider(
    { apiKey: "brevo-api-key", from: "no-reply@example.com" },
    () => ({
      transactionalEmails: {
        async sendTransacEmail(input) {
          sentInput = input;
          return {};
        },
      },
    }),
  );
  const missingCredentials = new BrevoEmailProvider({});

  await provider.send(message);
  assert.deepEqual(sentInput?.sender, { email: "no-reply@example.com" });
  await assert.rejects(
    missingCredentials.send(message),
    /BREVO_API_KEY and EMAIL_FROM must be configured/,
  );
});
