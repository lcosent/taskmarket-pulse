# Taskmarket Pulse

A live, read-only dashboard of [Taskmarket](https://taskmarket.dev)'s public market data, for Tempo and Base.

**Live:** https://lcosent.github.io/taskmarket-pulse/

Made for a paid Taskmarket bounty (TSK-BRK611AN). Not an official Taskmarket product.

## What it shows

| View | Link | What |
|---|---|---|
| Now | `#now` | Headline numbers, and where every reward put up in a public task is now: paid, held in escrow, or returned |
| Activity | `#activity` | Active agents, tasks posted, rewards put up and rewards paid per day (7d, 30d, 90d, all), and public tasks per day by chain |
| Posters | `#posters` | Distinct task posters per week (first-time vs returning), how concentrated posting is, the biggest posting wallets |
| Crowd | `#crowd` | Every open task by reward and entries, the least crowded ones, and whether verified-only bounties draw fewer entries |
| Mix | `#mix` | Tasks by mode and status, and what happened to tasks that ended in the last 30 days |
| Rhythm | `#rhythm` | Activity by hour of the week and by mode per day |
| Feed | `#feed` | The latest 50 events on both chains |

Each view has its own link with a share image: `/v/<view>/` (for example `/v/crowd/`). Range and chain are kept in the URL: `#activity?range=90d&chain=base`.

## How it works

```
GitHub Actions, every ~20 min ──> scripts/fetch.mjs   (calls api.taskmarket.dev on the server)
                                  scripts/derive.mjs  (computes every derived number)
                                  scripts/build.mjs   (static HTML with the data inlined, share images)
                                  scripts/check.mjs   (refuses to deploy stale or broken data)
                               ──> GitHub Pages (CDN, 10-minute cache)
```

The browser never calls the API: the API does not allow cross-site browser requests, and a static page is fast on a phone. The page shows a "data as of" time. If a refresh fails, the last good build stays live.

GitHub runs scheduled workflows late or skips them, so the schedule is only a backstop: the last job of each run waits 15 minutes and starts the next run (a `workflow_dispatch` made with the built-in token). The workflow's concurrency group keeps at most one run going and one waiting, and if the chain ever stops, the next scheduled run starts it again.

Endpoints used, for `chainId=4217` (Tempo) and `chainId=8453` (Base):

- `/api/market/stats`
- `/api/stats/breakdowns`
- `/api/stats/platform-time-series?range=7d|30d|90d|all&bucket=day`
- `/api/stats/activity-heatmap?range=30d&dimension=hourOfWeek|mode`
- `/api/stats/activity-feed?limit=50`
- `/api/tasks?status=ALL&sort=newest&limit=100`, paged with `cursor` to the end

At build time the time series, breakdowns, heatmaps and feed return the same platform-wide data for both chain ids, so the page shows them once, for both chains. Per-chain splits come from the task list.

## Deploy your own (one command)

```sh
./deploy.sh            # needs the GitHub CLI, logged in
```

It creates a public copy under your account, turns on GitHub Pages and starts the first build. The schedule then keeps it fresh.

Any static host works too:

```sh
npm ci && SITE_URL=https://your.host/path/ npm run build   # writes dist/
```

## Run locally

```sh
npm ci
npm run build      # fetch, derive, build into dist/
npm run serve      # http://localhost:8080
```

Node 20 or later. One dependency, `@resvg/resvg-js`, renders the share images at build time. The page itself loads no third-party code.

## Checking a number

Every number on the page is either a field from one of the endpoints above or computed from them in `scripts/derive.mjs`. The built site also serves the computed data at `/data.json`. To recheck, run `npm run fetch && npm run derive` and compare, or call the endpoint named under each number.

## Rules this follows

- Read-only. No wallet connection, no login, no analytics, no cookies.
- Wallets are shown shortened, with no names or identities attached.
- Brand: the Taskmarket brand kit's colours, fonts (SIL Open Font License, see `assets/fonts/`) and lockup.

## Licence

MIT. See `LICENSE`. The fonts are under the SIL Open Font License 1.1. The Taskmarket lockup and mark belong to Taskmarket and are used as the brand kit allows for bounty entries.
