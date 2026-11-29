// Fetch every public number the dashboard needs from api.taskmarket.dev and write data/raw.json.
// Runs on the server (GitHub Actions or your machine). The browser never calls the API.
import { writeFile, mkdir } from "node:fs/promises";

const API = process.env.TASKMARKET_API || "https://api.taskmarket.dev";
export const CHAINS = [
  { id: 4217, key: "tempo", name: "Tempo", token: "OUSD" },
  { id: 8453, key: "base", name: "Base", token: "USDC" },
];
const RANGES = ["7d", "30d", "90d", "all"];

async function get(path, tries = 4) {
  const url = API + path;
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "taskmarket-pulse (read-only dashboard)" } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.json();
    } catch (err) {
      if (i >= tries) throw new Error(`GET ${url} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

async function allTasks(chainId) {
  const out = [];
  let cursor = "";
  for (let page = 0; page < 200; page++) {
    const q = `/api/tasks?chainId=${chainId}&status=ALL&sort=newest&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const d = await get(q);
    for (const t of d.tasks) {
      // Keep only the fields the dashboard uses; descriptions are cut to a title line.
      out.push({
        id: t.id, ref: t.referenceCode, requester: (t.requester || "").toLowerCase(),
        title: (t.description || "").split("\n")[0].slice(0, 140),
        reward: t.reward, status: t.status, mode: t.mode, createdAt: t.createdAt, expiryTime: t.expiryTime,
        entries: t.submissionCount || 0, awards: t.awardCount || 0, verified: (t.verifiedBy || []).length > 0,
        winner: t.primaryAward?.workerAddress?.toLowerCase() || null,
      });
    }
    if (!d.hasMore || !d.nextCursor) break;
    cursor = d.nextCursor;
  }
  return out;
}

export async function fetchAll() {
  const fetchedAt = new Date().toISOString();
  const chains = {};
  for (const c of CHAINS) {
    const series = {};
    for (const r of RANGES) series[r] = await get(`/api/stats/platform-time-series?chainId=${c.id}&range=${r}&bucket=day`);
    chains[c.key] = {
      ...c,
      stats: await get(`/api/market/stats?chainId=${c.id}`),
      breakdowns: await get(`/api/stats/breakdowns?chainId=${c.id}`),
      series,
      heatHour: await get(`/api/stats/activity-heatmap?chainId=${c.id}&range=30d&dimension=hourOfWeek`),
      heatMode: await get(`/api/stats/activity-heatmap?chainId=${c.id}&range=30d&dimension=mode`),
      feed: (await get(`/api/stats/activity-feed?chainId=${c.id}&limit=50`)).items || [],
      tasks: await allTasks(c.id),
    };
  }
  return { fetchedAt, api: API, chains };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = await fetchAll();
  await mkdir("data", { recursive: true });
  await writeFile("data/raw.json", JSON.stringify(data));
  for (const c of Object.values(data.chains)) console.log(c.name, "tasks", c.tasks.length, "feed", c.feed.length);
}
