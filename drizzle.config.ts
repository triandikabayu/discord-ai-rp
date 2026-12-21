import { databaseUrl } from "./src/bot/environment.ts";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/*/infrastructure/persistence/schemas/*.schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: databaseUrl(),
  },
});
