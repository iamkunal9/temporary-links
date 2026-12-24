// Applies migrations to the local database, or the live one with --remote.
import { $ } from "bun";

const remote = process.argv.includes("--remote");
const id = process.env.D1_DATABASE_ID;
if (remote && !id) {
  console.error("Set D1_DATABASE_ID in .env first (see README).");
  process.exit(1);
}
// Same fallback as cloudflare.config.ts, so local development needs no setup.
await $`bunx cf d1 migrations apply ${id || "11111111-1111-4111-8111-111111111111"} ${remote ? [] : ["--local"]}`;
