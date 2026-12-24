const REQUIRED = ["SITE_DOMAIN", "D1_DATABASE_ID", "ACCESS_TEAM_DOMAIN", "ACCESS_AUD"];

/** Problems that would make a deploy broken or unreachable. */
export function settingsProblems(env: Record<string, string | undefined>): string[] {
  const problems = REQUIRED.filter((name) => !env[name]).map((name) => `${name} is missing`);
  if (env.SITE_DOMAIN?.endsWith("example.com")) {
    problems.push("SITE_DOMAIN is still the example value");
  }
  for (const name of ["SITE_DOMAIN", "ACCESS_TEAM_DOMAIN"]) {
    if (env[name]?.includes("/")) problems.push(`${name} should be only a domain, without https:// or a path`);
  }
  return problems;
}
