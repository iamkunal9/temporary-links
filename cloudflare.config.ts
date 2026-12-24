import { existsSync } from "node:fs";
import { bindings, defineConfig, triggers } from "cf/config";

// Vite and cf run on Node, which does not load .env by itself. See .env.example.
if (existsSync(".env")) process.loadEnvFile(".env");

const {
  SITE_DOMAIN,
  D1_DATABASE_ID,
  ACCESS_TEAM_DOMAIN = "",
  ACCESS_AUD = "",
  REPORT_EMAIL = "",
} = process.env;

export default defineConfig({
  worker: {
    name: "temporary-links",
    entrypoint: "src/server.ts",
    compatibilityDate: "2026-12-24",
    compatibilityFlags: ["nodejs_compat"],
    domains: SITE_DOMAIN ? [SITE_DOMAIN] : [],
    // Only the custom domain may serve this Worker.
    workersDev: false,
    previewUrls: false,
    observability: { enabled: true },
    // Daily cleanup of expired links, 03:17 UTC
    triggers: [triggers.scheduled({ schedule: "17 3 * * *" })],
    env: {
      DB: bindings.d1({
        name: "temporary-links",
        // The fallback is only ever used by local development.
        id: D1_DATABASE_ID || "11111111-1111-4111-8111-111111111111",
      }),
      // If these two are blank or wrong, /app refuses everyone.
      ACCESS_TEAM_DOMAIN: bindings.text(ACCESS_TEAM_DOMAIN),
      ACCESS_AUD: bindings.text(ACCESS_AUD),
      // Shown on the leaving page. Blank hides the report link.
      REPORT_EMAIL: bindings.text(REPORT_EMAIL),
    },
  },
});
