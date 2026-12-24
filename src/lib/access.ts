import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export interface AccessConfig {
  /** e.g. "myteam.cloudflareaccess.com" */
  teamDomain: string;
  /** Application Audience (AUD) tag of the Access application */
  audience: string;
}

// Reused between requests so Cloudflare's signing keys are cached.
let cachedKeys: { domain: string; keys: JWTVerifyGetKey } | undefined;

function remoteKeys(domain: string): JWTVerifyGetKey {
  if (cachedKeys?.domain !== domain) {
    cachedKeys = {
      domain,
      keys: createRemoteJWKSet(new URL(`https://${domain}/cdn-cgi/access/certs`)),
    };
  }
  return cachedKeys.keys;
}

/** The signed-in person's email, or null if Cloudflare Access did not vouch for them. */
export async function verifyAccess(
  request: Request,
  { teamDomain, audience }: AccessConfig,
  keys?: JWTVerifyGetKey,
): Promise<string | null> {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !teamDomain || !audience) return null;
  try {
    const { payload } = await jwtVerify(token, keys ?? remoteKeys(teamDomain), {
      issuer: `https://${teamDomain}`,
      audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "email"],
    });
    return typeof payload.email === "string" && payload.email ? payload.email : null;
  } catch {
    return null;
  }
}
