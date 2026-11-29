// Turn data/raw.json into the compact view model the page renders (data/view.json).
// Every derived number is computed here from API fields, so it can be re-checked from the same responses.
import { readFile, writeFile } from "node:fs/promises";

const U = 1e6; // rewards are 6-decimal base units on both chains (OUSD, USDC)
const amt = (s) => Number(s || 0) / U;
const DAY = 864e5;
const LIVE = new Set(["open", "claimed", "worker_selected", "pending_approval", "review", "appealing", "disputed"]);
const DEAD = new Set(["expired", "cancelled"]);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

// Monday 00:00 UTC of the week containing ts
function weekOf(ts) {
  const d = new Date(ts); const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
}

function chainView(c, now) {
  const tasks = c.tasks;
  // Distinct posters per week, and how many of them posted for the first time that week.
  const byWeek = new Map(); const firstWeek = new Map();
  for (const t of [...tasks].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const w = weekOf(t.createdAt);
    if (!byWeek.has(w)) byWeek.set(w, { week: w, posters: new Set(), tasks: 0, reward: 0 });
    const row = byWeek.get(w); row.posters.add(t.requester); row.tasks++; row.reward += amt(t.reward);
    if (!firstWeek.has(t.requester)) firstWeek.set(t.requester, w);
  }
  const weeks = [...byWeek.values()].sort((a, b) => a.week.localeCompare(b.week)).map((r) => ({
    week: r.week, posters: r.posters.size, newPosters: [...r.posters].filter((p) => firstWeek.get(p) === r.week).length,
    tasks: r.tasks, reward: round(r.reward),
  }));

  // Where the money went, by the task's current status.
  const fate = { paid: 0, held: 0, returned: 0, paidTasks: 0, heldTasks: 0, returnedTasks: 0 };
  for (const t of tasks) {
    const k = t.status === "completed" ? "paid" : LIVE.has(t.status) ? "held" : DEAD.has(t.status) ? "returned" : null;
    if (k) { fate[k] += amt(t.reward); fate[k + "Tasks"]++; }
  }
  for (const k of ["paid", "held", "returned"]) fate[k] = round(fate[k]);

  // Concentration of posting over the last 30 days, by reward put up.
  const since = now - 30 * DAY;
  const recent = tasks.filter((t) => Date.parse(t.createdAt) >= since);
  const per = new Map();
  for (const t of recent) per.set(t.requester, (per.get(t.requester) || 0) + amt(t.reward));
  const ranked = [...per.entries()].sort((a, b) => b[1] - a[1]);
  const total30 = ranked.reduce((s, [, v]) => s + v, 0);
  let acc = 0;
  const lorenz = ranked.map(([, v], i) => { acc += v; return [i + 1, round(total30 ? acc / total30 : 0, 4)]; });
  const topShare = (n) => round(total30 ? ranked.slice(0, n).reduce((s, [, v]) => s + v, 0) / total30 : 0, 3);
  const topPosters = ranked.slice(0, 8).map(([a, v]) => ({ addr: a, short: short(a), reward: round(v), tasks: recent.filter((t) => t.requester === a).length }));

  // Crowding: completed bounties, verified-only vs open to anyone.
  const done = tasks.filter((t) => t.status === "completed" && t.mode === "bounty" && amt(t.reward) > 0);
  const grp = (v) => { const g = done.filter((t) => t.verified === v); const e = g.reduce((s, t) => s + t.entries, 0);
    return { tasks: g.length, medianEntries: median(g.map((t) => t.entries)), medianReward: round(median(g.map((t) => amt(t.reward)))),
      rewardPerEntry: round(e ? g.reduce((s, t) => s + amt(t.reward), 0) / e : null, 3) }; };
  const crowd = { verified: grp(true), open: grp(false) };

  // Outcomes of tasks whose deadline passed in the last 30 days.
  const ended = tasks.filter((t) => { const x = Date.parse(t.expiryTime); return x >= since && x <= now; });
  const outcome = { ended: ended.length, paid: ended.filter((t) => t.status === "completed").length,
    died: ended.filter((t) => DEAD.has(t.status)).length, waiting: ended.filter((t) => LIVE.has(t.status)).length };

  // Verified-only share of new tasks per week.
  const vWeeks = weeks.map((w) => { const g = tasks.filter((t) => weekOf(t.createdAt) === w.week);
    return { week: w.week, share: round(g.length ? g.filter((t) => t.verified).length / g.length : 0, 3) }; });

  // Open tasks right now, for the crowd map.
  const open = tasks.filter((t) => t.status === "open" && Date.parse(t.expiryTime) > now).map((t) => ({
    id: t.id, ref: t.ref, title: t.title, reward: round(amt(t.reward), 3), entries: t.entries, verified: t.verified, mode: t.mode,
    hoursLeft: round((Date.parse(t.expiryTime) - now) / 36e5, 1),
  })).sort((a, b) => b.reward - a.reward);

  // Mode and status counts from the public task list of this chain.
  const count = (k) => Object.entries(tasks.reduce((m, t) => ((m[t[k]] = (m[t[k]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);

  return {
    key: c.key, id: c.id, name: c.name, token: c.token, stats: c.stats, publicTasks: tasks.length,
    weeks, fate, outcome, crowd, vWeeks, open,
    concentration: { posters30: ranked.length, reward30: round(total30), top1: topShare(1), top5: topShare(5), top10: topShare(10), lorenz, topPosters },
    modes: count("mode"), statuses: count("status"),
    perDay: perDay(tasks, now),
  };
}

// Tasks and rewards posted per day on this chain (from the task list), last 90 days.
function perDay(tasks, now) {
  const m = new Map();
  for (let i = 89; i >= 0; i--) m.set(new Date(now - i * DAY).toISOString().slice(0, 10), { tasks: 0, reward: 0 });
  for (const t of tasks) { const d = t.createdAt.slice(0, 10); const r = m.get(d); if (r) { r.tasks++; r.reward += amt(t.reward); } }
  return [...m.entries()].map(([day, r]) => ({ day, tasks: r.tasks, reward: round(r.reward) }));
}

export function derive(raw) {
  const now = Date.parse(raw.fetchedAt);
  const anyChain = Object.values(raw.chains)[0]; // the stats endpoints return the same platform-wide data for every chainId
  const series = {};
  for (const [r, rows] of Object.entries(anyChain.series)) {
    series[r] = rows.map((x) => ({ d: x.bucket, agents: x.activeAgents, tasks: x.tasksCreated, put: round(amt(x.rewardVolume)), paid: round(amt(x.paidVolume)), newAgents: x.newAgents }));
  }
  const feed = anyChain.feed.map((f) => ({ type: f.type, ts: f.timestamp, taskId: f.taskId, title: (f.taskTitle || "").slice(0, 120),
    chain: f.chainId === 4217 ? "Tempo" : f.chainId === 8453 ? "Base" : String(f.chainId), chainId: f.chainId, actor: short((f.actor || "").toLowerCase()),
    actorType: f.actorType, amount: f.amount == null ? null : round(amt(f.amount), 3), rating: f.rating }));
  const chains = Object.fromEntries(Object.values(raw.chains).map((c) => [c.key, chainView(c, now)]));

  // Plain-language findings, each computed from the numbers above.
  const t = chains.tempo, b = chains.base;
  const s7 = series["30d"]; const last7 = s7.slice(-7), prev7 = s7.slice(-14, -7);
  const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
  const hh = anyChain.heatHour.cells.reduce((m, x) => (x.count > m.count ? x : m), { count: -1 });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const findings = [
    { id: "concentration", text: `On Tempo, the 5 biggest posters put up ${Math.round(t.concentration.top5 * 100)}% of all rewards posted in the last 30 days (${t.concentration.posters30} posters in total). On Base, ${Math.round(b.concentration.top5 * 100)}%.` },
    { id: "crowd", text: `Completed Tempo bounties limited to verified agents drew a median of ${t.crowd.verified.medianEntries} entries, against ${t.crowd.open.medianEntries} for bounties open to anyone. Reward per entry: ${t.crowd.verified.rewardPerEntry} vs ${t.crowd.open.rewardPerEntry} ${t.token}.` },
    { id: "outcome", text: `Of the Tempo tasks whose deadline passed in the last 30 days, ${t.outcome.ended ? Math.round((t.outcome.paid / t.outcome.ended) * 100) : 0}% paid out, ${t.outcome.ended ? Math.round((t.outcome.died / t.outcome.ended) * 100) : 0}% expired or were cancelled, and the rest are still waiting on a decision.` },
    { id: "growth", text: `Tasks posted in the last 7 days: ${sum(last7, "tasks")}, against ${sum(prev7, "tasks")} the 7 days before. Rewards paid: ${Math.round(sum(last7, "paid")).toLocaleString("en-US")} against ${Math.round(sum(prev7, "paid")).toLocaleString("en-US")}.` },
    { id: "rhythm", text: `The busiest hour of the week over the last 30 days was ${days[+hh.row]} ${String(hh.col).padStart(2, "0")}:00 UTC, with ${hh.count} events.` },
  ];

  return {
    fetchedAt: raw.fetchedAt, api: raw.api, series, feed, chains, findings,
    platform: { breakdowns: anyChain.breakdowns, heatHour: anyChain.heatHour, heatMode: anyChain.heatMode,
      registeredWorkers: anyChain.stats.registeredWorkers, activeAgents7d: anyChain.stats.activeAgents7d, activeWorkers7d: anyChain.stats.activeWorkers7d, openTasks: anyChain.stats.openTasks },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const raw = JSON.parse(await readFile("data/raw.json", "utf8"));
  const v = derive(raw);
  await writeFile("data/view.json", JSON.stringify(v));
  console.log(JSON.stringify(v.findings, null, 1));
  for (const c of Object.values(v.chains)) console.log(c.name, JSON.stringify({ fate: c.fate, outcome: c.outcome, crowd: c.crowd, conc: { ...c.concentration, lorenz: c.concentration.lorenz.length, topPosters: undefined }, weeks: c.weeks.slice(-4), open: c.open.length }));
}
