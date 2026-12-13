import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createEmailProvider,
  type EmailProviderFactories,
} from "./email-provider-factory.js";
import type { IEmailProvider } from "../domain/email-provider.js";

const provider: IEmailProvider = {
  async send() {},
};

test("creates the configured email provider", () => {
  let created = false;
  const providers: EmailProviderFactories = {
    zeptomail: () => {
      created = true;
      return provider;
    },
  };

  assert.equal(createEmailProvider(providers, "zeptomail"), provider);
  assert.equal(created, true);
});

test("creates Brevo when selected", () => {
  const providers: EmailProviderFactories = {
    brevo: () => provider,
  };

  assert.equal(createEmailProvider(providers, "brevo"), provider);
});

test("rejects an unsupported email provider", () => {
  assert.throws(
    () => createEmailProvider({}, "unknown"),
    /Unsupported email provider: unknown/,
  );
});
