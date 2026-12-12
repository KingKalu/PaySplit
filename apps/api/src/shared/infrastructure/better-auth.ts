import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "../../core/prisma.js";
import { settings } from "../../core/settings.js";
import type { IAuthProvider } from "../domain/interfaces.js";

const createBetterAuth = (baseURL: string, secret: string) =>
  betterAuth({
    basePath: "/auth",
    baseURL,
    secret,

    emailAndPassword: {
      enabled: true,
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
      body: { name, email, password },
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
}
