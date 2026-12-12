import "dotenv/config";

const corsOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const settings = {
  databaseUrl: process.env.DATABASE_URL,
  directUrl: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  authUrl: process.env.BETTER_AUTH_URL ?? process.env.AUTH_URL,
  frontendUrl:
    process.env.FRONTEND_URL ?? corsOrigins[0] ?? "http://localhost:3000",
  betterAuthSecret: process.env.BETTER_AUTH_SECRET,
  resendApiKey: process.env.RESEND_API_KEY,
  emailFrom: process.env.EMAIL_FROM,
  kycProvider: process.env.KYC_PROVIDER ?? "mock",
  dojahAppId: process.env.DOJAH_APP_ID,
  dojahSecretKey: process.env.DOJAH_SECRET_KEY,
  dojahWebhookSecret: process.env.DOJAH_WEBHOOK_SECRET,
  dojahBaseUrl: process.env.DOJAH_BASE_URL ?? "https://sandbox.dojah.io",
  jwksUrl: process.env.JWKS_URL,
  port: process.env.PORT || 3005,
  nodeEnv: process.env.NODE_ENV ?? "development",
  authProvider: process.env.AUTH_PROVIDER ?? "better-auth",
  corsOrigins,
};
