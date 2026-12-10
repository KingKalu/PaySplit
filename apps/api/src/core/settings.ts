import "dotenv/config";

export const settings = {
  databaseUrl: process.env.DATABASE_URL,
  directUrl: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  authUrl: process.env.BETTER_AUTH_URL ?? process.env.AUTH_URL,
  betterAuthSecret: process.env.BETTER_AUTH_SECRET,
  jwksUrl: process.env.JWKS_URL,
  port: process.env.PORT || 8000,
  authProvider: process.env.AUTH_PROVIDER ?? "better-auth",
};
