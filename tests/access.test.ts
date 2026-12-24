import { expect, test } from "bun:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { verifyAccess } from "../src/lib/access";

const config = { teamDomain: "team.cloudflareaccess.com", audience: "our-app" };
const ours = await generateKeyPair("RS256");
const theirs = await generateKeyPair("RS256");
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(ours.publicKey)), alg: "RS256" }] });
const seconds = Math.floor(Date.now() / 1000);

interface Options { key?: CryptoKey; iss?: string; aud?: string; exp?: number | null; nbf?: number; claims?: Record<string, unknown> }
function sign({ key = ours.privateKey, iss = "https://team.cloudflareaccess.com", aud = "our-app", exp = seconds + 600, nbf = seconds - 5, claims = { email: "me@example.com" } }: Options = {}) {
  const jwt = new SignJWT(claims).setProtectedHeader({ alg: "RS256" }).setIssuer(iss).setAudience(aud).setNotBefore(nbf);
  if (exp !== null) jwt.setExpirationTime(exp);
  return jwt.sign(key);
}
const check = (token?: string, c = config) =>
  verifyAccess(new Request("https://to.example.com/app", { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} }), c, keys);

test("accepts a valid token", async () => {
  expect(await check(await sign())).toBe("me@example.com");
});

test.each<[string, Options]>([
  ["signed by someone else", { key: theirs.privateKey }],
  ["expired", { exp: seconds - 60 }],
  ["without an expiry", { exp: null }],
  ["not valid yet", { nbf: seconds + 300 }],
  ["for another app", { aud: "other-app" }],
  ["from another team", { iss: "https://evil.cloudflareaccess.com" }],
  ["without an email", { claims: {} }],
])("refuses a token %s", async (_, options) => {
  expect(await check(await sign(options))).toBeNull();
});

test("refuses missing, garbage and unsigned tokens", async () => {
  expect(await check()).toBeNull();
  expect(await check("garbage")).toBeNull();
  const [, body] = (await sign()).split(".");
  expect(await check(`${btoa('{"alg":"none"}').replace(/=/g, "")}.${body}.`)).toBeNull();
});

test("refuses everyone when Access is not configured", async () => {
  const token = await sign();
  expect(await check(token, { teamDomain: "", audience: "our-app" })).toBeNull();
  expect(await check(token, { teamDomain: config.teamDomain, audience: "" })).toBeNull();
});
