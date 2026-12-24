/// <reference types="vite/client" />
interface AppEnv {
  DB: import("@cloudflare/workers-types").D1Database;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  REPORT_EMAIL: string;
}

declare module "cloudflare:workers" {
  export const env: AppEnv;
}
