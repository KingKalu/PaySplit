import { defineConfig, env } from "prisma/config";
import { settings } from "./src/core/settings.js";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: settings.directUrl ?? env("DATABASE_URL"),
  },
});
