import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma.js";
import { settings } from "./settings.js";

if (!settings.authUrl) {
  throw new Error("AUTH_URL or BETTER_AUTH_URL must be set");
}

if (!settings.betterAuthSecret) {
  throw new Error("BETTER_AUTH_SECRET must be set");
}

export const auth = betterAuth({
  baseURL: settings.authUrl,
  secret: settings.betterAuthSecret,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
});
