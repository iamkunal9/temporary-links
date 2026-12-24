import app from "@tanstack/react-start/server-entry";
import { handleRequest } from "./gate";
import { verifyAccess } from "./lib/access";
import { cleanUp } from "./lib/store";

export default {
  fetch(request: Request, env: AppEnv) {
    return handleRequest(request, {
      db: env.DB,
      reportEmail: env.REPORT_EMAIL,
      now: Date.now(),
      // `import.meta.env.DEV` is compiled to `false` in production builds.
      identify: import.meta.env.DEV
        ? async () => "dev@localhost"
        : (req) =>
            verifyAccess(req, {
              teamDomain: env.ACCESS_TEAM_DOMAIN,
              audience: env.ACCESS_AUD,
            }),
      app: (req) => app.fetch(req),
    });
  },

  async scheduled(_event: unknown, env: AppEnv) {
    await cleanUp(env.DB, Date.now());
  },
};
