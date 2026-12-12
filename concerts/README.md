# Weekend Planner concerts

The static site works with the checked venue listings by default. The optional
Cloudflare Worker serves the All indoors and Concerts views. No scheduled job runs.

## Usage and freshness

One Durable Object owns the regional cache and **900 metered calls per JamBase
billing month** across all visitors. The server asks [JamBase for account usage](https://data.jambase.com/faq)
before a refresh, never on a fresh cache hit. That quota check is unmetered.
A lower plan allowance wins. Each page of 100 shows or changes reserves a call in
persistent storage **before** the request, including failed attempts. An unavailable
quota, exhausted allowance or incomplete refresh leaves the last complete results
in place. The planner marks stale data and falls back to the checked venue list for
days without coverage. Only a confirmed new billing period resets the counter.

Use one production Worker for this account. Other apps or a separate local
preview can spend the shared account quota independently between checks.
The planner cannot cap those clients. Do not clear the production counter
or change the Durable Object name during a billing period.

Searches share one-degree cells and a 50-mile buffer. The browser filters by
actual starting point, distance and interests. Each date, even an empty one,
is reusable for narrower searches. Adjacent dates share a request when they
need the same kind of refresh. The server evaluates dates in Eastern time.

| Days away | Refresh on next view after |
| --- | --- |
| Today or tomorrow | 6 hours |
| 2–7 | 24 hours |
| 8–14 | 3 days |
| 15 or more | 7 days |

The first query seeds a date. Subsequent requests use [JamBase changes](https://data.jambase.com/api/docs/bulk-ingest)
with a five-minute overlap. Each complete batch replaces changed identifiers,
including cancellations, moves and [removals](https://data.jambase.com/api/docs/deleted-items).
A wider radius or incomplete removal history needs a fresh search.
A reschedule outside the queried dates can only be detected when the new listing
or a removal appears in a response.

## Test locally

Run `node --test tools/weekend/tests/jambase.test.mjs` for offline tests.
Run `npm run build` then `npm run dev` for the site. Without a key there
are no JamBase requests. A local server with `JAMBASE_API_KEY` or `JBD_API_KEY`
in its environment makes real, metered requests and keeps its own preview cache
in `.local/concerts.json`. Run only one preview process with that file.

## Enable the published site

1. From this directory, deploy the Worker using `wrangler deploy`. The binding
   uses a SQLite-backed Durable Object and the origin in `wrangler.jsonc`.
2. Run `wrangler secret put JAMBASE_API_KEY` and enter the key at the private
   prompt. Keep the key out of Pages, the client bundle and version control.
3. Set the GitHub Actions repository **variable** `WEEKEND_CONCERT_ENDPOINT` to
   the public Worker URL ending in `/events`. Run the Pages build. Clearing this
   variable and rebuilding restores the snapshot-only site.
4. Check the Indoors board for the linked JamBase credit, then repeat a search
   and confirm the account usage stays unchanged. If ending the subscription,
   remove saved provider data from the Worker and all preview caches.
