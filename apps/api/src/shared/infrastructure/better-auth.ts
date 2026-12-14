import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins";
import { prisma } from "../../core/prisma.js";
import { settings } from "../../core/settings.js";
import type { IEmailProvider } from "../domain/email-provider.js";
import type { IAuthProvider } from "../domain/interfaces.js";

const resolveCallbackURL = (callbackURL?: string): string =>
  new URL(callbackURL ?? "/", settings.frontendUrl).toString();

const createBetterAuth = (
  baseURL: string,
  secret: string,
  emailProvider: IEmailProvider,
) => {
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
      minPasswordLength: 12,
      maxPasswordLength: 128,
      async sendResetPassword({ user, url }) {
        await emailProvider.send({
          to: user.email,
          subject: "Reset your PaySplit password",
          text: [
            `Hello ${user.name},`,
            "",
            "Use the link below to reset your PaySplit password:",
            url,
            "",
            "If you did not request a password reset, you can ignore this email.",
          ].join("\n"),
        });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
    },

    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        storeOTP: "hashed",
        overrideDefaultEmailVerification: true,
        rateLimit: { window: 60, max: 3 },
        async sendVerificationOTP({ email, otp }) {
          await emailProvider.send({
            to: email,
            subject: "Your PaySplit verification code",
            text: [
              `Your PaySplit verification code is: ${otp}`,
              "",
              "Enter this code in PaySplit to verify your email address.",
              "This code expires in 5 minutes. If you did not create this account, you can ignore this email.",
            ].join("\n"),
          });
        },
      }),
    ],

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
      defaultCookieAttributes:
        new URL(baseURL).protocol === "https:"
          ? { sameSite: "none", secure: true }
          : { sameSite: "lax" },
      database: {
        generateId: "uuid",
      },
    },
  });
};

type BetterAuthInstance = ReturnType<typeof createBetterAuth>;

export class BetterAuthProvider implements IAuthProvider {
  private readonly auth: BetterAuthInstance;

  constructor(emailProvider: IEmailProvider) {
    if (!settings.authUrl) {
      throw new Error("AUTH_URL or BETTER_AUTH_URL must be set");
    }

    if (!settings.betterAuthSecret) {
      throw new Error("BETTER_AUTH_SECRET must be set");
    }

    this.auth = createBetterAuth(
      settings.authUrl,
      settings.betterAuthSecret,
      emailProvider,
    );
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

  signIn(
    email: string,
    password: string,
    rememberMe?: boolean,
  ): Promise<Response> {
    return this.auth.api.signInEmail({
      body: {
        email,
        password,
        ...(rememberMe === undefined ? {} : { rememberMe }),
      },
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

  requestPasswordReset(email: string, redirectTo: string): Promise<Response> {
    return this.auth.api.requestPasswordReset({
      body: { email, redirectTo: resolveCallbackURL(redirectTo) },
      asResponse: true,
    });
  }

  resetPassword(token: string, newPassword: string): Promise<Response> {
    return this.auth.api.resetPassword({
      body: { token, newPassword },
      asResponse: true,
    });
  }

  changePassword(
    headers: Headers,
    currentPassword: string,
    newPassword: string,
  ): Promise<Response> {
    return this.auth.api.changePassword({
      headers,
      body: { currentPassword, newPassword, revokeOtherSessions: true },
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

  verifyEmail(email: string, otp: string): Promise<Response> {
    return this.auth.api.verifyEmailOTP({
      body: { email, otp },
      asResponse: true,
    });
  }
}
