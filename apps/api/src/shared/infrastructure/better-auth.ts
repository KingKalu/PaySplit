import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { Resend } from "resend";
import { prisma } from "../../core/prisma.js";
import { settings } from "../../core/settings.js";
import type { IAuthProvider } from "../domain/interfaces.js";

const resolveCallbackURL = (callbackURL?: string): string =>
  new URL(callbackURL ?? "/", settings.frontendUrl).toString();

const createBetterAuth = (baseURL: string, secret: string) => {
  let resendClient: Resend | undefined;

  return betterAuth({
    basePath: "/auth",
    baseURL,
    secret,
    trustedOrigins: [
      ...new Set([
        new URL(baseURL).origin,
        new URL(settings.frontendUrl).origin,
        ...settings.corsOrigins.map((origin) => new URL(origin).origin),
      ]),
    ],

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
    },

    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: async ({ user, url }) => {
        if (!settings.resendApiKey || !settings.emailFrom) {
          throw new Error("RESEND_API_KEY and EMAIL_FROM must be configured");
        }

        resendClient ??= new Resend(settings.resendApiKey);

        const generatedUrl = new URL(url, baseURL);
        const verificationUrl = new URL("/api/v1/auth/verify-email", baseURL);
        verificationUrl.search = generatedUrl.search;

        const email = {
          from: settings.emailFrom,
          to: user.email,
          subject: "Verify your PaySplit email",
          text: [
            `Hello ${user.name},`,
            "",
            "Verify your email address by opening this link:",
            verificationUrl.toString(),
            "",
            "If you did not create this account, you can ignore this email.",
          ].join("\n"),
        };
        const idempotencyKey = randomUUID();

        for (let attempt = 0; attempt < 4; attempt += 1) {
          const { error } = await resendClient.emails.send(email, {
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

          await new Promise((resolve) =>
            setTimeout(resolve, 500 * 2 ** attempt),
          );
        }
      },
    },

    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "CUSTOMER",
          input: false,
        },
      },
    },

    database: prismaAdapter(prisma, {
      provider: "postgresql",
    }),

    advanced: {
      database: {
        generateId: "uuid",
      },
    },
  });
};

type BetterAuthInstance = ReturnType<typeof createBetterAuth>;

export class BetterAuthProvider implements IAuthProvider {
  private readonly auth: BetterAuthInstance;

  constructor() {
    if (!settings.authUrl) {
      throw new Error("AUTH_URL or BETTER_AUTH_URL must be set");
    }

    if (!settings.betterAuthSecret) {
      throw new Error("BETTER_AUTH_SECRET must be set");
    }

    this.auth = createBetterAuth(settings.authUrl, settings.betterAuthSecret);
  }

  signUp(name: string, email: string, password: string): Promise<Response> {
    return this.auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
        callbackURL: resolveCallbackURL(settings.frontendUrl),
      },
      asResponse: true,
    });
  }

  signIn(email: string, password: string): Promise<Response> {
    return this.auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
    });
  }

  signOut(headers: Headers): Promise<Response> {
    return this.auth.api.signOut({
      headers,
      asResponse: true,
    });
  }

  getSession(headers: Headers): Promise<Response> {
    return this.auth.api.getSession({
      headers,
      asResponse: true,
    });
  }

  sendVerificationEmail(
    email: string,
    callbackURL?: string,
  ): Promise<Response> {
    return this.auth.api.sendVerificationEmail({
      body: { email, callbackURL: resolveCallbackURL(callbackURL) },
      asResponse: true,
    });
  }

  verifyEmail(token: string, callbackURL?: string): Promise<Response> {
    return this.auth.api.verifyEmail({
      query: { token, callbackURL: resolveCallbackURL(callbackURL) },
      asResponse: true,
    });
  }
}
