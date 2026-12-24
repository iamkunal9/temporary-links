import { $ } from "bun";
import { settingsProblems } from "./settings";

const problems = settingsProblems(process.env);
if (problems.length > 0) {
  console.error(`Not deploying. Fix these in .env (see README):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
await $`bunx vite build`;
await $`bunx cf deploy --prebuilt`;
