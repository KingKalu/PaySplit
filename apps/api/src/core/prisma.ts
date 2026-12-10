import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client.js";
import { settings } from "./settings.js";

if (!settings.databaseUrl) {
  throw new Error("DATABASE_URL must be set");
}

const adapter = new PrismaNeon({
  connectionString: settings.databaseUrl,
});

export const prisma = new PrismaClient({ adapter });
