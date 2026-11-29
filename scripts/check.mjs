// Sanity checks before deploying: the data is fresh, complete and consistent. A failed check keeps the last good site live.
import { readFile, access } from "node:fs/promises";

const v = JSON.parse(await readFile("data/view.json", "utf8"));
const fail = (m) => { console.error("check failed:", m); process.exit(1); };
const ageMin = (Date.now() - Date.parse(v.fetchedAt)) / 6e4;
if (!(ageMin >= 0 && ageMin < 60)) fail(`data is ${Math.round(ageMin)} minutes old`);
for (const k of ["tempo", "base"]) {
  const c = v.chains[k];
  if (!c || c.publicTasks < 1) fail(`no tasks for ${k}`);
  if (!c.stats || typeof c.stats.paidWorkers !== "number") fail(`no market stats for ${k}`);
  const counted = c.statuses.reduce((s, [, n]) => s + n, 0);
  if (counted !== c.publicTasks) fail(`${k}: status counts ${counted} != tasks ${c.publicTasks}`);
}
for (const r of ["7d", "30d", "90d", "all"]) if (!v.series[r]?.length) fail(`empty series ${r}`);
if (!v.feed.length) fail("empty activity feed");
for (const f of ["dist/index.html", "dist/og/now.png", "dist/v/crowd/index.html"]) await access(f).catch(() => fail(`missing ${f}`));
const html = await readFile("dist/index.html", "utf8");
if (!html.includes("Not an official Taskmarket product")) fail("footer disclaimer missing");
console.log(`ok: data as of ${v.fetchedAt}, ${v.chains.tempo.publicTasks} Tempo and ${v.chains.base.publicTasks} Base public tasks`);
