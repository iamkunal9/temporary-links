import { expect, test } from "bun:test";
import { settingsProblems } from "../scripts/settings";

const good = {
  SITE_DOMAIN: "to.mysite.dev",
  D1_DATABASE_ID: "id",
  ACCESS_TEAM_DOMAIN: "team.cloudflareaccess.com",
  ACCESS_AUD: "aud",
};

test("accepts complete settings; the report address is optional", () => {
  expect(settingsProblems(good)).toEqual([]);
});

test("stops a deploy with missing, example or malformed settings", () => {
  expect(settingsProblems({})).toHaveLength(4);
  expect(settingsProblems({ ...good, ACCESS_AUD: "" })).toEqual(["ACCESS_AUD is missing"]);
  expect(settingsProblems({ ...good, SITE_DOMAIN: "links.example.com" })).toHaveLength(1);
  expect(settingsProblems({ ...good, ACCESS_TEAM_DOMAIN: "https://team.cloudflareaccess.com" })).toHaveLength(1);
});
