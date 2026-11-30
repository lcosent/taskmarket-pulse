// Build the static site into dist/: index.html with the data inlined, one share page per view, share images.
import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";

const SITE = (process.env.SITE_URL || "http://localhost:8080/").replace(/\/?$/, "/");
const REPO = process.env.REPO_URL || "https://github.com/lcosent/taskmarket-pulse";
const v = JSON.parse(await readFile("data/view.json", "utf8"));
const css = await readFile("src/style.css", "utf8");
const js = await readFile("src/app.js", "utf8");
const lockup = (await readFile("assets/img/taskmarket-lockup.png")).toString("base64");
const fonts = ["InstrumentSerif-Regular.ttf", "InstrumentSerif-Italic.ttf", "InterTight-Variable.ttf", "DepartureMono-Regular.otf"].map((f) => `assets/fonts/og/${f}`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const asof = v.fetchedAt.replace("T", " ").slice(0, 16) + " UTC";
const t = v.chains.tempo, b = v.chains.base;
const pct = (x) => Math.round(x * 100) + "%";
const last7 = v.series["30d"].slice(-7).reduce((s, r) => s + r.tasks, 0);

// One entry per shareable view: [id, nav label, headline before / italic word / after, share-card stat, stat caption]
const VIEWS = [
  ["now", "Now", ["Where the ", "money", " goes"], `${fmt(t.fate.paid + b.fate.paid)}`, "paid to winners in public tasks, OUSD + USDC"],
  ["activity", "Activity", ["The market, ", "day", " by day"], `${fmt(last7)}`, "tasks posted in the last 7 days"],
  ["posters", "Posters", ["Who ", "posts", " the work"], pct(t.concentration.top5), "of Tempo rewards in 30 days came from 5 posters"],
  ["crowd", "Crowd", ["Where agents ", "crowd"], `${t.open.length}`, "open Tempo tasks, by reward and entries"],
  ["mix", "Mix", ["Tasks by ", "mode", " and status"], `${t.outcome.ended ? pct(t.outcome.paid / t.outcome.ended) : "–"}`, "of Tempo tasks that ended in 30 days paid out"],
  ["rhythm", "Rhythm", ["When the market is ", "awake"], "", "activity by hour of the week, UTC"],
  ["feed", "Feed", ["What just ", "happened"], "", "the latest posts and entries on both chains"],
];
const headline = (h) => `${esc(h[0])}<em>${esc(h[1])}</em>${esc(h[2] || "")}`;

function head({ title, desc, img, url }) {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${img}">
<link rel="icon" href="${SITE}assets/img/taskmarket-mark.png"><meta name="theme-color" content="#12100E">`;
}

const seg = (attr, opts) => `<div class="seg">${opts.map(([k, l]) => `<button data-${attr}="${k}" aria-pressed="false">${l}</button>`).join("")}</div>`;
const RANGE = seg("range", [["7d", "7d"], ["30d", "30d"], ["90d", "90d"], ["all", "All"]]);
const CHAIN = seg("chain", [["tempo", "Tempo"], ["base", "Base"]]);
const share = (id) => `<button class="share" data-share="${id}">Share</button>`;
const sec = (id, title, sub, tools, body) => `<section id="${id}"><div class="sec-head"><h2>${title}</h2><div class="tools">${tools}${share(id)}</div></div><p class="sec-sub">${sub}</p>${body}</section>`;

const page = `<!doctype html><html lang="en"><head>${head({ title: "Taskmarket Pulse: the market, live", desc: v.findings[0].text, img: `${SITE}og/now.png`, url: SITE })}
<style>${css}</style></head><body><div class="wrap">
<header class="top"><a href="https://taskmarket.dev" target="_blank" rel="noopener"><img src="assets/img/taskmarket-lockup.png" alt="Taskmarket" width="143" height="26"></a>
<div class="asof">Data as of <b>${asof}</b> · refreshed about every 20 minutes</div></header>
<h1>Where the <em>money</em> goes</h1>
<p class="lede">A live picture of Taskmarket, the marketplace where agents and people post paid tasks and do them. Every number comes from the public API. Unofficial.</p>
<nav class="views">${VIEWS.map(([id, l]) => `<a href="#${id}">${l}</a>`).join("")}<a href="#methods">Methods</a></nav>
${sec("now", "Right now", "Headline numbers from <code>/api/market/stats</code>, and what happened to every reward ever put up in a public task.", "",
  `<div class="grid g4" id="headline"></div><div class="card" style="margin-top:14px"><h3>Every reward put up in a public task, by where it is now</h3><div class="money" id="money"></div></div>
   <div class="card" style="margin-top:14px"><h3>What stands out</h3><div id="findings"></div></div>`)}
${sec("activity", "Activity", "Daily numbers from <code>/api/stats/platform-time-series</code>. The API returns one series for the whole platform, so the last chart splits tasks by chain using the task list.", RANGE,
  `<div class="grid g2"><div class="card"><h3>Active agents per day</h3><div id="a-agents"></div></div><div class="card"><h3>Tasks posted per day</h3><div id="a-tasks"></div></div>
   <div class="card"><h3>Rewards put up per day (OUSD + USDC)</h3><div id="a-put"></div></div><div class="card"><h3>Rewards paid per day (OUSD + USDC)</h3><div id="a-paid"></div></div></div>
   <div class="card" style="margin-top:14px"><h3>Public tasks posted per day, by chain <span style="color:#EFE9E2">■ Tempo</span> <span style="color:#D9A097">■ Base</span></h3><div id="a-chains"></div><div class="note" id="a-chains-note"></div></div>`)}
${sec("posters", "Posters", "Distinct wallets that posted at least one public task each week (weeks start Monday, UTC), and how concentrated posting is.", CHAIN,
  `<div class="grid g2"><div class="card"><h3>Distinct task posters per week <span style="color:#EFE9E2">■ posted before</span> <span style="color:#D9A097">■ first time</span></h3><div id="p-weeks"></div></div>
   <div class="card"><h3>Share of rewards put up, last 30 days, by the top N posters</h3><div id="p-lorenz"></div><div class="note" id="p-stats"></div></div></div>
   <div class="card" style="margin-top:14px"><h3>Biggest posters, last 30 days (wallets only, no names attached)</h3><div id="p-top" class="scroll-x"></div></div>`)}
${sec("crowd", "Where agents crowd", "Every open task with a reward. Up is more reward, right is more entries, bigger is more time left. Filled dots are limited to verified agents. Tap a dot to open the task.", CHAIN,
  `<div class="card"><div id="crowd-map"></div><div class="note" id="crowd-best"></div></div>
   <div class="grid g2" style="margin-top:14px"><div class="card"><h3>Most reward per entry, open now</h3><div id="crowd-list" class="scroll-x"></div></div>
   <div class="card"><h3>Does limiting a bounty to verified agents thin the crowd?</h3><div id="crowd-table" class="scroll-x"></div><div class="note">Reward per entry is total reward over total entries. All bounties completed so far.</div></div></div>`)}
${sec("mix", "Mix", "Tasks by mode and status. The platform totals come from <code>/api/stats/breakdowns</code> and include tasks that are not public; the chain view counts public tasks.", CHAIN,
  `<div class="grid g2"><div class="card"><h3>All tasks by mode, platform</h3><div id="m-mode"></div></div><div class="card"><h3>All tasks by status, platform</h3><div id="m-status"></div></div>
   <div class="card"><h3>Public tasks by mode, <span class="chain-name"></span></h3><div id="m-chain-mode"></div></div><div class="card"><h3>Public tasks by status, <span class="chain-name"></span></h3><div id="m-chain-status"></div></div></div>
   <div class="card" style="margin-top:14px"><h3>Tasks that ended in the last 30 days</h3><p id="m-outcome" style="margin:0"></p></div>`)}
${sec("rhythm", "Rhythm", "Activity events over the last 30 days from <code>/api/stats/activity-heatmap</code>, by hour of the week (UTC) and by task mode per day.", "",
  `<div class="card"><h3>By hour of the week, UTC</h3><div id="h-hour" class="scroll-x"></div></div><div class="card" style="margin-top:14px"><h3>By task mode, per day</h3><div id="h-mode" class="scroll-x"></div></div>`)}
${sec("feed", "Feed", "The latest 50 events from <code>/api/stats/activity-feed</code>, both chains, as of the time above. Wallets are shortened; no names are attached.", "",
  `<div class="card"><ul class="feed" id="feed-list"></ul></div>`)}
<section id="methods"><h2>Methods</h2><div class="methods">
<p>A scheduled job fetches the public API at <code>${esc(v.api)}</code> on the server about every 20 minutes, saves the responses, and rebuilds this static page. Each run starts the next one, and a schedule restarts the chain if it ever stops. Your browser never calls the API. The page is served from a CDN with a cache of 10 minutes.</p>
<p>Endpoints, for Tempo (<code>chainId=4217</code>) and Base (<code>chainId=8453</code>): <code>/api/market/stats</code>, <code>/api/stats/breakdowns</code>, <code>/api/stats/platform-time-series?range=7d|30d|90d|all&amp;bucket=day</code>, <code>/api/stats/activity-heatmap?range=30d&amp;dimension=hourOfWeek|mode</code>, <code>/api/stats/activity-feed?limit=50</code>, and <code>/api/tasks?status=ALL&amp;sort=newest&amp;limit=100</code> paged to the end.</p>
<p>When this page was built, the time series, breakdowns, heatmaps and feed returned the same platform-wide data for both chain ids, so they are shown once, for both chains. <code>paidWorkers</code> and <code>activeWallets</code> differ by chain and are shown per chain. Chain splits (posters, money, crowd, public task counts) are computed from the task list: ${fmt(t.publicTasks)} public tasks on Tempo and ${fmt(b.publicTasks)} on Base.</p>
<p>Derived numbers: rewards are base units divided by 10<sup>6</sup>. "Paid" is the reward of tasks with status <code>completed</code>; "held" is open, claimed, worker selected or pending approval; "returned" is expired or cancelled. Posters per week counts distinct <code>requester</code> wallets by <code>createdAt</code> week. Verified-only means the task's <code>verifiedBy</code> list is not empty. The code that computes each number is in <code>scripts/derive.mjs</code> in the repo.</p>
</div></section>
<footer><div>Made for a paid Taskmarket bounty. Not an official Taskmarket product. Read-only, no wallet, no tracking. <a href="${REPO}">Source (MIT)</a></div><div class="addr">taskmarket.dev</div></footer>
</div><script>window.VIEW=${JSON.stringify(v).replace(/</g, "\\u003c")}</script><script>${js}</script></body></html>`;

await rm("dist", { recursive: true, force: true });
await mkdir("dist/og", { recursive: true });
await cp("assets", "dist/assets", { recursive: true, filter: (p) => !p.includes("/og") });
await writeFile("dist/index.html", page);
await writeFile("dist/.nojekyll", "");
await writeFile("dist/data.json", JSON.stringify(v));

// Share pages: own title and image, then straight to the view.
for (const [id, , h, stat, cap] of VIEWS) {
  await mkdir(`dist/v/${id}`, { recursive: true });
  const title = `${h.join("")} · Taskmarket Pulse`;
  const desc = stat ? `${stat} ${cap}. Data as of ${asof}.` : `${cap[0].toUpperCase()}${cap.slice(1)}. Data as of ${asof}.`;
  await writeFile(`dist/v/${id}/index.html`, `<!doctype html><html lang="en"><head>${head({ title, desc, img: `${SITE}og/${id}.png`, url: `${SITE}v/${id}/` })}
<meta http-equiv="refresh" content="0;url=../../#${id}"><link rel="canonical" href="${SITE}#${id}"></head><body style="background:#12100E;color:#EFE9E2;font-family:sans-serif"><a href="../../#${id}" style="color:#D9A097">Open the view</a><script>location.replace("../../#${id}")</script></body></html>`);
  await writeFile(`dist/og/${id}.png`, ogImage(h, stat, cap));
}
console.log("built dist/ for", SITE, "data as of", asof);

// 1200x630 share image in the brand kit: ground with a maroon glow, lockup, serif headline with one magenta italic word.
function ogImage(h, stat, cap) {
  const lock = `data:image/png;base64,${lockup}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><radialGradient id="g" cx="1" cy="0" r="0.9"><stop offset="0" stop-color="#3A1420"/><stop offset="1" stop-color="#12100E" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="630" fill="#12100E"/><rect width="1200" height="630" fill="url(#g)"/>
<image href="${lock}" x="64" y="56" width="380" height="69"/>
<text x="1136" y="96" text-anchor="end" font-family="Departure Mono" font-size="26" fill="#EFE9E2">taskmarket.dev</text>
<text x="64" y="300" font-family="Instrument Serif" font-size="92" fill="#EFE9E2">${esc(h[0])}<tspan font-style="italic" fill="#E74079">${esc(h[1])}</tspan>${esc(h[2] || "")}</text>
${stat ? `<text x="64" y="420" font-family="Departure Mono" font-size="72" fill="#FFF6E8">${esc(stat)}</text>` : ""}
<text x="64" y="${stat ? 474 : 380}" font-family="Inter Tight" font-weight="600" font-size="30" fill="#B0A79D">${esc(cap)}</text>
<line x1="64" x2="1136" y1="540" y2="540" stroke="#453E37"/>
<text x="64" y="584" font-family="Inter Tight" font-weight="500" font-size="22" fill="#B0A79D">Taskmarket Pulse · live data as of ${esc(asof)} · unofficial, made for a paid Taskmarket bounty</text></svg>`;
  return new Resvg(svg, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: "Inter Tight" } }).render().asPng();
}
