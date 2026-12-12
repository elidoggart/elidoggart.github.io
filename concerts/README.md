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

## Venue calendars

The planner requests `calendars=1` to supplement the regional search with
[Club Passim](https://www.passim.org/live-music/),
[City Winery Boston](https://citywinery.com/pages/events/boston),
[Space Ballroom](https://spaceballroom.com/),
[College Street Music Hall](https://collegestreetmusichall.com/) and
[Infinity Hall](https://www.infinityhall.com/Events/) in Hartford and Norfolk.
Each public calendar has a fixed URL and a shared 24-hour cache across dates
and regions. Only nearby calendars are read. An unsuccessful refresh backs
off for eight hours and can reuse a calendar up to 72 hours old. Changes to
the venues’ page formats can temporarily interrupt coverage.

The importer keeps the individual set times, separate rooms and reported
sellouts. City Winery supplies timestamps with offsets, which the importer
converts to Eastern time. The other calendars label the venue's local time.
When the bill also appears on JamBase, keep the JamBase identifier, tracking
link and credit. Preserve additional performer names for interest matching.
Venue-only days carry a limited listings flag. Neither calendar refreshes nor
artist lookups spend JamBase calls.

## Dates and artist matching

Select up to five days through the same calendar date three months ahead.
The final day clamps to month end. Only the first 16 days can receive weather.

After displaying the shows, the client asks for artist statistics in pages of
60 cached shows, starting near the regional center. Only public artist names
go to [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API/Search), in
groups of up to 12 with at least 1.5 seconds between searches. We use the
first headliner or first billed artist. We normalize spelling differences
such as accents and apostrophes and accept artist-name aliases. A match must
resolve to one identifier. Under load we respect provider cooldowns and
limit retries. We retain matched IDs for up to 90 days and batch them for
[ListenBrainz](https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html)
to read the all-time unique user count. Results are shared for 30 days,
unmatched names for seven days, and temporary failures for eight hours.

### Concert capacity estimates

Only shows without a listener count use the capacity fallback. The browser
first matches a specific room and town in `tools/weekend/lib/venue-sizes.mjs`
and `concert-rooms.mjs`. Listings link to venue operators, promoters, press,
booking directories and [Venue Coalition](https://venuecoalition.com/).
For arenas, prefer concert layouts such as the 180° end stage over sports
attendance. Label assumptions when a venue has multiple layouts. Keep
separately billed rooms distinct. A building name alone may be insufficient.

When the town list misses, `regional-rooms.mjs` provides a local snapshot of
[Wikidata](https://www.wikidata.org/wiki/Property:P1083) maximum capacities
([CC0](https://www.wikidata.org/wiki/Wikidata:Licensing)) within 1,000
great-circle miles of Boston. This requires exactly one matching normalized
room name within 0.35 miles of the event coordinates. These are estimates of
room size, independent of ticket sales. Shows with neither measure keep 25
popularity points. Capacity matching adds no requests to any service.

#### Refreshing the regional snapshot

Export JSON results from the [Wikidata Query Service](https://query.wikidata.org/)
once for the US (`Q30`) and once for Canada (substitute `Q16`).

```sparql
SELECT ?place ?placeLabel ?townLabel ?loc ?cap ?typeLabel WHERE {
  ?place wdt:P1083 ?cap; wdt:P17 wd:Q30; wdt:P625 ?loc; wdt:P31 ?type .
  FILTER (?cap >= 35)
  FILTER NOT EXISTS { ?place wdt:P576 ?closed }
  OPTIONAL { ?place wdt:P131 ?town }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,fr". }
}
```

Run `node scripts/weekend-rooms.mjs path/to/us.json path/to/ca.json`.
Review new and changed records for historic venues and non-concert layouts,
then run `node --test tools/weekend/tests/venue-sizes.test.mjs`. The build
uses the checked-in snapshot and requires no data downloads.

## Test locally

Run `node --test tools/weekend/tests/*.test.mjs` for offline tests.
For a preview of public calendars without a JamBase key, run `npm run build`
then `WEEKEND_VENUES=1 npm run dev`. The local store is
`.local/venue-preview.json`. Only the selected calendars and any preloaded
cached regional results are available in this mode.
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
