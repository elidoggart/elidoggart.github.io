# Tools

`/tools/` is the tool menu; each tool has its own folder and tile. The menu uses the arcade's shared styles and Escape-hold navigation. Credit card rewards lives at `/tools/credit-cards/` and bundles from React source during the normal portfolio build. Only this tool loads React; the portfolio and menu remain static.

Add future tiles in `index.html`. Keep tool-specific code in its own directory and add any bundle entry to `scripts/build.mjs`. Rewards logic and catalog tests run with `npm test`. Catalog source URLs and the date of the default data are in the rewards modules. Selections and edited rates stay in the visitor's browser storage.

## Weekend Planner ski reports

The Pages workflow checks public OnTheSnow tables and dated resort snowfall reports at 05:23, 13:23 and 21:23 UTC. It runs `node scripts/weekend-refresh.mjs` in the checkout before building the site. Regular releases reuse the last published check for up to eight hours. No generated data is pushed to Git.

The planner checks `/tools/weekend/open.json` and keeps a dated copy in the bundle. A failed check leaves the previous timestamp intact. Status expires after 36 hours. Individual snowfall totals expire after 24 hours and fall back to labeled estimates when available. Partial reports omit unverified areas. The mountain directory remains available during an outage.

To investigate a missed update, check the **Refresh ski conditions for the Pages build** log and the published JSON's `checked` and `missing` fields. Run `node --test tools/weekend/tests/*.test.mjs` for offline tests. The normal preview server also refreshes resort status on demand.
