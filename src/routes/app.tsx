import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Ticket } from "../Ticket";
import { addLink, getLinks } from "../functions";

export const Route = createFileRoute("/app")({
  loader: () => getLinks(),
  component: Home,
  errorComponent: () => (
    <main className="public">
      <article className="ticket notice">
        <h1>Your links didn’t load</h1>
        <p>Your sign-in may have expired. Reload to sign in again.</p>
        <a className="button" href="/app">Reload</a>
      </article>
    </main>
  ),
});

/** Server time plus time elapsed here, so a wrong device clock can't skew countdowns. */
function useNow(serverNow: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(serverNow);
    const start = performance.now();
    const tick = () => setNow(serverNow + performance.now() - start);
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [serverNow]);
  return now;
}

function Home() {
  const { now: serverNow, host, links } = Route.useLoaderData();
  const now = useNow(serverNow);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [printed, setPrinted] = useState<string>();

  const live = links.filter((link) => link.expiresAt > now);
  const fresh = live.find((link) => link.slug === printed);
  const older = live.filter((link) => link !== fresh);

  const refresh = () => router.invalidate();
  const focusInput = () => input.current?.focus();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setOffline(false);
    try {
      const result = await addLink({ data: { url } });
      if (result.link) {
        await refresh();
        setPrinted(result.link.slug);
        setUrl("");
      } else {
        setError(result.error);
        focusInput();
      }
    } catch {
      setOffline(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="home">
      <h1>Links that expire</h1>
      <form className="slot" onSubmit={submit} noValidate>
        <label className="sr-only" htmlFor="url">Long link</label>
        <input
          ref={input}
          id="url"
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          placeholder="Paste a long link"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setError("");
          }}
          aria-invalid={Boolean(error)}
          aria-describedby="url-message"
        />
        <button className="button" disabled={busy}>{busy ? "Printing…" : "Shorten"}</button>
      </form>
      <p id="url-message" className="message" role="status">
        {offline ? (
          <>That didn’t go through. Your sign-in may have expired. <a href="/app">Reload the page</a></>
        ) : (
          error || "Lasts 24 hours. You can add time after."
        )}
      </p>

      {fresh && (
        <div className="printer" key={fresh.slug}>
          <div>
            <Ticket link={fresh} host={host} now={now} fresh refresh={refresh} onRemoved={focusInput} />
          </div>
        </div>
      )}

      {older.length > 0 && (
        <section className="older" aria-label="Active links">
          {older.map((link) => (
            <Ticket key={link.slug} link={link} host={host} now={now} refresh={refresh} onRemoved={focusInput} />
          ))}
        </section>
      )}
    </main>
  );
}
