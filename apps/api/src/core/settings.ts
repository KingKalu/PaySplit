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
  emailProvider: process.env.EMAIL_PROVIDER ?? "resend",
  resendApiKey: process.env.RESEND_API_KEY,
  brevoApiKey: process.env.BREVO_API_KEY,
  emailFrom: process.env.EMAIL_FROM,
  smtpHost: process.env.SMTP_HOST ?? "smtp.zeptomail.com",
  smtpPort: Number(process.env.SMTP_PORT ?? 465),
  smtpUser: process.env.SMTP_USER,
  smtpPassword: process.env.SMTP_PASSWORD,
  kycProvider: process.env.KYC_PROVIDER ?? "mock",
  dojahAppId: process.env.DOJAH_APP_ID,
  dojahSecretKey: process.env.DOJAH_SECRET_KEY,
  dojahBaseUrl: process.env.DOJAH_BASE_URL ?? "https://sandbox.dojah.io",
  kycIdentifierHmacSecret: process.env.KYC_IDENTIFIER_HMAC_SECRET,
  hepaidSecretKey: process.env.HEPAID_SECRET_KEY,
  hepaidWebhookSecret: process.env.HEPAID_WEBHOOK_SECRET,
  hepaidBaseUrl:
    process.env.HEPAID_BASE_URL ??
    "https://hepaid-be-dev-14573850302.europe-west1.run.app/v1",
  jwksUrl: process.env.JWKS_URL,
  port: process.env.PORT || 3005,
  nodeEnv: process.env.NODE_ENV ?? "development",
  authProvider: process.env.AUTH_PROVIDER ?? "better-auth",
  corsOrigins,
};
