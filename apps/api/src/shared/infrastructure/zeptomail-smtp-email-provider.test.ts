import assert from "node:assert/strict";
import { test } from "node:test";
import type { EmailMessage } from "../domain/email-provider.js";
import { ZeptoMailSmtpEmailProvider } from "./zeptomail-smtp-email-provider.js";

const message: EmailMessage = {
  to: "user@example.com",
  subject: "Your PaySplit verification code",
  text: "Your verification code is 123456.",
};

test("sends through ZeptoMail using authenticated SSL on port 465", async () => {
  let transportOptions: object | undefined;
  let sentMessage: object | undefined;
  let transportCreations = 0;
  const provider = new ZeptoMailSmtpEmailProvider(
    {
      host: "smtp.zeptomail.com",
      port: 465,
      user: "smtp-user",
      password: "smtp-password",
      from: "PaySplit <no-reply@example.com>",
    },
    (options) => {
      transportOptions = options;
      transportCreations += 1;
      return {
        async sendMail(email) {
          sentMessage = email;
          return {};
        },
      };
    },
  );

  await provider.send(message);
  await provider.send(message);

  assert.deepEqual(transportOptions, {
    host: "smtp.zeptomail.com",
    port: 465,
    secure: true,
    requireTLS: false,
    auth: { user: "smtp-user", pass: "smtp-password" },
  });
  assert.deepEqual(sentMessage, {
    ...message,
    from: "PaySplit <no-reply@example.com>",
  });
  assert.equal(transportCreations, 1);
});

test("requires TLS when using SMTP port 587", async () => {
  let transportOptions: object | undefined;
  const provider = new ZeptoMailSmtpEmailProvider(
    {
      host: "smtp.zeptomail.com",
      port: 587,
      user: "smtp-user",
      password: "smtp-password",
      from: "PaySplit <no-reply@example.com>",
    },
    (options) => {
      transportOptions = options;
      return { async sendMail() {} };
    },
  );

  await provider.send(message);

  assert.deepEqual(transportOptions, {
    host: "smtp.zeptomail.com",
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: "smtp-user", pass: "smtp-password" },
  });
});

test("reports missing SMTP credentials and unsupported ports", async () => {
  const missingCredentials = new ZeptoMailSmtpEmailProvider({
    host: "smtp.zeptomail.com",
    port: 465,
    from: "PaySplit <no-reply@example.com>",
  });
  const unsupportedPort = new ZeptoMailSmtpEmailProvider({
    host: "smtp.zeptomail.com",
    port: 2525,
    user: "smtp-user",
    password: "smtp-password",
    from: "PaySplit <no-reply@example.com>",
  });

  await assert.rejects(
    missingCredentials.send(message),
    /SMTP_USER and SMTP_PASSWORD must be configured/,
  );
  await assert.rejects(
    unsupportedPort.send(message),
    /SMTP_PORT must be 465 \(SSL\) or 587 \(TLS\)/,
  );
});
