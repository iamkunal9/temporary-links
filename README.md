# Temporary links

A small URL shortener for your own domain, where links expire. They last 24 hours
unless you keep them alive, and visitors always see where they're going before
they leave.

![The links page, with each short link shown as a parking ticket](docs/images/links.png)

- **Private to create, public to open.** Only the people you choose can make links, so strangers can't use your domain for phishing.
- **Tear off more time.** Add 1, 2 or 7 days, up to 30 days left.
- **A leaving page, never a silent redirect.** It shows the full address and a disclaimer.
- **Easy to retype.** Codes are 5 characters and avoid lookalikes such as `0/o`, `1/l`, `5/s` and `u/v`.
- **Never reused.** Once a link expires or is deleted, its destination is erased and its code is retired for good.

It runs on one Cloudflare Worker with a D1 database, and personal use should fit
in Cloudflare's free plan. Sign-in is handled by Cloudflare Access. Built with
TanStack Start.

## Try it locally

You need [Bun](https://bun.com).

```sh
git clone https://github.com/iamkunal9/temporary-links.git
cd temporary-links
bun install
bun run dev
```

Open the address it prints. Locally there is no sign-in and no Cloudflare account needed.

## Host your own

You need a Cloudflare account with a domain on it. These steps use
`links.example.com`; use your own subdomain instead.

**1. Sign in and create your settings file**

```sh
bunx cf auth login
cp .env.example .env
```

Set `SITE_DOMAIN` in `.env` to your subdomain. Don't add a DNS record for it; deploying does that.

**2. Create the database**

```sh
bunx cf d1 create --name temporary-links
```

Copy the `uuid` it prints into `D1_DATABASE_ID`, then create the table:

```sh
bun run db:remote
```

**3. Choose who can make links**

In the Cloudflare dashboard, open **Zero Trust**. The first time, it asks you to
pick a team name and a plan. Then, under Access, add a **self-hosted application**:

| Setting | Value |
|---|---|
| Domain | `links.example.com` |
| Path | `app` (this also covers everything under `/app`) |
| Policy | Allow, including the email addresses of the people you choose |

Copy two values into `.env`:

- `ACCESS_TEAM_DOMAIN`: your team domain, such as `myteam.cloudflareaccess.com`
- `ACCESS_AUD`: the application's **Audience (AUD) tag**

Set the path to `app`, not the whole subdomain. Otherwise visitors would have to sign in to open your links.

**4. Add a contact address (optional)**

`REPORT_EMAIL` appears publicly as "Report this link". Cloudflare Email Routing
can forward an address on your domain to your inbox for free.

**5. Deploy**

```sh
bun run deploy
```

**6. Check it**

In a private window, `/app` should ask you to sign in. Sign in, make a link, and
open that link in another private window. It should show the leaving page without
asking for sign-in.

To change who has access later, edit the Access policy. You don't need to redeploy.

### Deploy on every push (optional)

Cloudflare can deploy your fork whenever you push to `main`. Do the steps above once first, then open your
Worker in the dashboard, go to **Settings > Builds > Connect**, pick the repository, and set:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `bun run typecheck && bun run test` |
| Deploy command | `bun run deploy` |
| Build variables | The same names and values as your `.env` |
| Preview builds for other branches | Off |

A failed type check or test stops the deploy. New database migrations are not
applied automatically: run `bun run db:remote` before you push one.

### If something is wrong

| You see | Likely cause |
|---|---|
| "This part is private" after signing in | `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD` is wrong. Fix `.env` and deploy again. |
| "This part is private" with no sign-in page | The Access application's domain or path doesn't match. |
| Visitors must sign in to open links | The Access application covers the whole subdomain instead of the path `app`. |
| An error when opening a short link | The table is missing. Run `bun run db:remote`. |

## Good to know

- Everyone you allow shares one list and can extend or delete any link in it.
- Each link's creator email is stored in your database. It is never shown to visitors.
- Destinations aren't scanned for malware. Only allow people you trust.

## Development

| Command | What it does |
|---|---|
| `bun run dev` | Local site and database |
| `bun run test` | Tests |
| `bun run typecheck` | Type check |
| `bun run db:remote` | Apply new migrations to the live database |

`bun run preview` serves the production build, so `/app` refuses everyone there. That is expected.

### How private pages stay private

`src/gate.ts` sees every request that isn't a static file. It verifies the signed
Access token before anything reaches TanStack Start, including its server
functions, which live at `/app/_fn`. If the Access settings are blank or wrong,
`/app` refuses everyone.

If you change the code:

- Keep `serverFns.base` and any new private routes under `/app`.
- If you add `src/start.ts`, add TanStack's `createCsrfMiddleware()` to it. The automatic cross-site protection turns off once that file exists.

## License

[MIT](LICENSE). The bundled fonts, Barlow Condensed and Red Hat Mono, are under
the SIL Open Font License; see `public/fonts`.
