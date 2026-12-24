# Visitors now

GitHub Pages serves the static Astro site. Only the Worker adds the activation marker
to the homepage with HTMLRewriter. A direct Pages visit makes no analytics requests.
The Worker passes through the origin response and records eligible page requests in
the background. It never needs a browser beacon. The same-origin aggregate endpoint
is `/api/visitors`. Only the homepage displays it.

## Local preview

With Node 24 and pnpm 11, run these from the repository root. Run the Worker in
another terminal if the preview server stays in the foreground.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run preview --host 127.0.0.1 --port 4321
pnpm --dir visitors-worker install --frozen-lockfile
pnpm --dir visitors-worker run setup
pnpm --dir visitors-worker run dev
```

Visit http://localhost:8787/ through the local Worker. Port 4321 shows the
unchanged static version. The placeholder D1 ID belongs to the local simulator.
Use `pnpm test` for the site, database and browser logic tests and
`pnpm --dir visitors-worker run build` for the separate Worker bundle.

## Data and cost controls

- Counts cover the current UTC minute and the preceding 29 minutes. Country
  comes from Cloudflare. User agents give approximate robot categories.
  A daily keyed digest of the IP and user agent deduplicates visitors and
  page reads. Shared networks, midnight rollover, caching and user agent
  spoofing affect the estimates. No cookies, raw IPs, raw user agents,
  query strings or referrers are written to D1. DNT, GPC and prefetch
  requests are skipped. The public response contains only aggregates.
- The ring holds 30 rows, each with at most 12 events. A thirteenth event
  sets a sampling flag. A five-minute cron removes expired buckets when idle.
  This describes live data. D1's own backup retention still applies.
- At most 18,720 minute-row changes, 1,440 expired rows deleted and 2,000
  snapshot counter updates per UTC day in normal operation. No secondary
  indexes. The last permitted snapshot stops new samples until midnight.
  Each accepted snapshot reads at most 30 buckets. Rejected requests can
  still incur small indexed reads. Cached snapshots last 45 seconds.
- The homepage polls once per minute while visible on screen and stops for
  the page session on a failed or refused response. The Worker uses no paid
  services, external map APIs or log storage.
- **No global pre-limit guarantee.** Worker invocations count before code runs.
  Other Workers and databases share the account quotas. The Worker cannot
  meter unrelated services or GitHub Pages bandwidth. Keep it disabled if a
  guaranteed cutoff before every free limit is required. See
  [Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
  [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and
  [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Production routing

Name.com delegates DNS to Cloudflare. The four apex A records point to
GitHub Pages and the www CNAME points to `luisjg8.github.io`. Keep GitHub
Pages configured for `www.luis-gonzalez.dev` with HTTPS enforced.
Use Full (strict) TLS. When migrating DNS, leave the website records DNS-only
until Universal SSL covers both hostnames, then proxy those five records.

The seven HTTPS routes below are managed in Cloudflare's Workers Routes
dashboard. Check the **Fail open (proceed)** setting after each Worker
deployment. The site must remain accessible when the request budget runs out.

### Verify a release

From the repository root, run `pnpm --dir visitors-worker run verify:live`.
The check sends six page requests with Do Not Track and reads one aggregate
snapshot. A cache miss consumes one snapshot from the daily allowance.
It fails on unexpected redirects, a missing homepage activation marker,
a refused snapshot or invalid aggregates. It runs manually to conserve quota.

To also check the deployed route patterns and request limit behavior, export
the Cloudflare API response for `GET /zones/{zone_id}/workers/routes` to
a local file and pass its absolute path as the last argument. The check accepts
the API envelope or its result array. Keep credentials out of that file.

### Deploy the Worker

There is no automated Worker deployment. Do not enable on a paid account.
The verification flag is an operator acknowledgement, not a billing API.
Verify Workers Free and shared D1 capacity before deploying. The default
local configuration disables production collection. DNS is managed separately.

1. On the verified account, use a dedicated D1 database. Apply
   `migrations/0001_visitors.sql` with `cf d1 migrations apply <database-id>`
   from this directory, reviewing the dry run first.
2. Configure a random secret `VISITOR_KEY` (at least 32 characters) through
   Cloudflare. Supply `VISITORS_D1_ID` and `VISITORS_FREE_VERIFIED=yes` to
   the CLI when building and deploying. Review `cf deploy --dry-run` and
   ensure the existing D1 binding and scheduled cleanup are correct.
3. Use [proxied Worker routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)
   only for the canonical www hostname and the exact paths below. Keep the HTML routes
   **fail open** so Pages remains accessible at the Workers limit. Leave
   workers.dev and preview URLs disabled. No wildcard route over assets.
   Exact routes may skip URLs with query strings.

   ```text
   https://www.luis-gonzalez.dev/
   https://www.luis-gonzalez.dev/blog/
   https://www.luis-gonzalez.dev/experience/
   https://www.luis-gonzalez.dev/talks/
   https://www.luis-gonzalez.dev/projects/
   https://www.luis-gonzalez.dev/projects/galton-board/
   https://www.luis-gonzalez.dev/api/visitors
   ```

To stop invocations, detach the Worker routes and scheduled trigger. To pause
data collection, remove the verification flag and redeploy with the same D1
ID. Clear remaining minute buckets if disabling scheduled cleanup.

The local dot map in `src/visitor-map.json` is derived from the
[public-domain Natural Earth 1:50m Admin 0 country boundaries](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/).
