// Renders the dashboard from the data the build inlined (window.VIEW). No network requests.
(() => {
  const V = window.VIEW;
  const C = { ground: "#12100E", panel: "#221E1A", line: "#453E37", cream: "#EFE9E2", paper: "#FFF6E8", muted: "#B0A79D", magenta: "#E74079", salmon: "#D9A097", maroon: "#3A1420" };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (n, d = 0) => (n == null ? "–" : Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 }));
  const pct = (x) => (x == null ? "–" : Math.round(x * 100) + "%");
  const taskUrl = (id, chainId) => `https://taskmarket.dev/tasks/${id}?chain=${chainId}`;
  const state = { range: "30d", chain: "tempo" };

  // Hash: #view?range=30d&chain=base
  function readHash() {
    const [view, q] = location.hash.slice(1).split("?");
    const p = new URLSearchParams(q || "");
    if (["7d", "30d", "90d", "all"].includes(p.get("range"))) state.range = p.get("range");
    if (["tempo", "base"].includes(p.get("chain"))) state.chain = p.get("chain");
    return view;
  }
  function writeHash(view) {
    const h = `#${view}?range=${state.range}&chain=${state.chain}`;
    history.replaceState(null, "", h);
  }

  // Tooltip
  const tip = document.createElement("div"); tip.className = "tip"; document.body.appendChild(tip);
  const showTip = (e, html) => { tip.innerHTML = html; tip.style.display = "block"; const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8); tip.style.left = x + "px"; tip.style.top = e.clientY + 14 + "px"; };
  const hideTip = () => (tip.style.display = "none");

  // ---------- charts ----------
  function line(el, rows, key, { label, unit = "", color = C.cream, area = true } = {}) {
    const W = 520, H = 170, L = 40, R = 8, T = 10, B = 22;
    const vals = rows.map((r) => r[key]); const max = Math.max(1, ...vals);
    const x = (i) => L + (rows.length < 2 ? 0 : (i * (W - L - R)) / (rows.length - 1));
    const y = (v) => T + (H - T - B) * (1 - v / max);
    const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join(" ");
    const ticks = [0, max / 2, max].map((v) => `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="mono">${fmt(v, v < 10 ? 1 : 0)}</text><line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${C.line}" stroke-dasharray="2 4"/>`).join("");
    const first = rows[0]?.d || "", last = rows[rows.length - 1]?.d || "";
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${ticks}
      ${area ? `<polygon points="${L},${y(0)} ${pts} ${x(rows.length - 1)},${y(0)}" fill="${color}" opacity=".10"/>` : ""}
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>
      <text x="${L}" y="${H - 4}" class="mono">${first}</text><text x="${W - R}" y="${H - 4}" text-anchor="end" class="mono">${last}</text>
      <line class="hx" y1="${T}" y2="${H - B}" stroke="${C.muted}" opacity="0"/><circle class="hd" r="3.5" fill="${color}" opacity="0"/>
      <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg>`;
    const svg = el.querySelector("svg");
    svg.addEventListener("pointermove", (e) => {
      const b = svg.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W;
      const i = Math.max(0, Math.min(rows.length - 1, Math.round(((px - L) / (W - L - R)) * (rows.length - 1))));
      svg.querySelector(".hx").setAttribute("x1", x(i)); svg.querySelector(".hx").setAttribute("x2", x(i)); svg.querySelector(".hx").setAttribute("opacity", ".5");
      const d = svg.querySelector(".hd"); d.setAttribute("cx", x(i)); d.setAttribute("cy", y(rows[i][key])); d.setAttribute("opacity", "1");
      showTip(e, `<span class="ref">${rows[i].d}</span><br><b>${fmt(rows[i][key], 2)}</b> ${unit}`);
    });
    svg.addEventListener("pointerleave", () => { hideTip(); svg.querySelector(".hx").setAttribute("opacity", "0"); svg.querySelector(".hd").setAttribute("opacity", "0"); });
  }

  function bars(el, rows, keys, { colors, labels, xKey, unit = "", W = 520, H = 190 }) {
    const L = 34, R = 6, T = 10, B = 22;
    const tot = rows.map((r) => keys.reduce((s, k) => s + r[k], 0)); const max = Math.max(1, ...tot);
    const bw = (W - L - R) / rows.length;
    const y = (v) => T + (H - T - B) * (1 - v / max);
    let g = [0, max / 2, max].map((v) => `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="mono">${fmt(v)}</text><line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${C.line}" stroke-dasharray="2 4"/>`).join("");
    rows.forEach((r, i) => {
      let base = 0;
      keys.forEach((k, j) => { const h = (H - T - B) * (r[k] / max); g += `<rect data-i="${i}" x="${L + i * bw + 1}" y="${y(base + r[k])}" width="${Math.max(1, bw - 2)}" height="${Math.max(0, h)}" rx="2" fill="${colors[j]}"/>`; base += r[k]; });
    });
    g += `<text x="${L}" y="${H - 4}" class="mono">${rows[0]?.[xKey] || ""}</text><text x="${W - R}" y="${H - 4}" text-anchor="end" class="mono">${rows[rows.length - 1]?.[xKey] || ""}</text>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
    el.querySelectorAll("rect[data-i]").forEach((r) => {
      r.addEventListener("pointermove", (e) => { const row = rows[+r.dataset.i]; showTip(e, `<span class="ref">${row[xKey]}</span><br>` + keys.map((k, j) => `${labels[j]}: <b>${fmt(row[k], 2)}</b> ${unit}`).join("<br>")); });
      r.addEventListener("pointerleave", hideTip);
    });
  }

  // ---------- sections ----------
  function renderHeadline() {
    const t = V.chains.tempo, b = V.chains.base, p = V.platform;
    const card = (h, v, note) => `<div class="card"><h3>${h}</h3><div class="big">${v}</div><div class="note">${note}</div></div>`;
    $("#headline").innerHTML = [
      card("Active agents, last 7 days", fmt(p.activeAgents7d), "Both chains. <code>activeAgents7d</code>"),
      card("Open tasks", fmt(p.openTasks), "Both chains. <code>openTasks</code>"),
      card("Workers paid at least once", `${fmt(t.stats.paidWorkers)} <small>Tempo</small><br>${fmt(b.stats.paidWorkers)} <small>Base</small>`, "<code>paidWorkers</code> per chain"),
      card("Wallets active", `${fmt(t.stats.activeWallets)} <small>Tempo</small><br>${fmt(b.stats.activeWallets)} <small>Base</small>`, "<code>activeWallets</code> per chain"),
    ].join("");
  }

  function renderMoney() {
    const rows = ["tempo", "base"].map((k) => {
      const c = V.chains[k], f = c.fate, tot = f.paid + f.held + f.returned || 1;
      const seg = (v, col) => `<div style="width:${(v / tot) * 100}%;background:${col}" title="${fmt(v)} ${c.token}"></div>`;
      return `<div class="mrow"><div class="lbl"><span>${c.name} · ${fmt(tot)} ${c.token} put up in public tasks</span><span>${fmt(c.publicTasks)} tasks</span></div>
        <div class="bar">${seg(f.paid, C.cream)}${seg(f.held, C.salmon)}${seg(f.returned, C.line)}</div>
        <div class="legend"><span><i style="background:${C.cream}"></i>Paid to winners: <b>${fmt(f.paid)}</b> (${fmt(f.paidTasks)} tasks)</span>
        <span><i style="background:${C.salmon}"></i>Held in escrow now: <b>${fmt(f.held)}</b> (${fmt(f.heldTasks)})</span>
        <span><i style="background:${C.line}"></i>Returned (expired or cancelled): <b>${fmt(f.returned)}</b> (${fmt(f.returnedTasks)})</span></div></div>`;
    });
    $("#money").innerHTML = rows.join("");
  }

  function renderFindings() {
    $("#findings").innerHTML = V.findings.map((f, i) => `<p class="find">${esc(f.text)}</p>`).join("");
  }

  function renderActivity() {
    const rows = V.series[state.range];
    line($("#a-agents"), rows, "agents", { label: "Active agents per day" });
    line($("#a-tasks"), rows, "tasks", { label: "Tasks posted per day" });
    line($("#a-put"), rows, "put", { label: "Rewards put up per day", unit: "OUSD + USDC" });
    line($("#a-paid"), rows, "paid", { label: "Rewards paid per day", unit: "OUSD + USDC", color: C.salmon });
    const days = { "7d": 7, "30d": 30, "90d": 90, all: 90 }[state.range];
    const t = V.chains.tempo.perDay.slice(-days), b = V.chains.base.perDay.slice(-days);
    const per = t.map((r, i) => ({ d: r.day, tempo: r.tasks, base: b[i].tasks }));
    bars($("#a-chains"), per, ["tempo", "base"], { colors: [C.cream, C.salmon], labels: ["Tempo", "Base"], xKey: "d", unit: "tasks", W: 1060, H: 220 });
    $("#a-chains-note").textContent = state.range === "all" ? "Last 90 days." : "";
  }

  function renderPosters() {
    const c = V.chains[state.chain];
    const w = c.weeks.slice(-16).map((r) => ({ ...r, returning: r.posters - r.newPosters }));
    bars($("#p-weeks"), w, ["returning", "newPosters"], { colors: [C.cream, C.salmon], labels: ["Posted before", "First-time posters"], xKey: "week", unit: "posters" });
    // Lorenz curve: share of rewards by the top N posters
    const L = c.concentration.lorenz, n = L.length, W = 520, H = 200, l = 36, r = 8, t = 10, b = 24;
    const x = (i) => l + ((W - l - r) * i) / Math.max(1, n), y = (v) => t + (H - t - b) * (1 - v);
    const pts = [[0, 0], ...L].map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    $("#p-lorenz").innerHTML = `<svg viewBox="0 0 ${W} ${H}">
      ${[0, 0.5, 1].map((v) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="${C.line}" stroke-dasharray="2 4"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end" class="mono">${v * 100}%</text>`).join("")}
      <line x1="${x(0)}" y1="${y(0)}" x2="${x(n)}" y2="${y(1)}" stroke="${C.line}"/>
      <polyline points="${pts}" fill="none" stroke="${C.cream}" stroke-width="2"/>
      <circle cx="${x(Math.min(5, n))}" cy="${y(L[Math.min(5, n) - 1]?.[1] || 0)}" r="4.5" fill="${C.paper}"/>
      <text x="${x(Math.min(5, n)) + 8}" y="${y(L[Math.min(5, n) - 1]?.[1] || 0) + 14}" style="fill:${C.cream};font-size:12px">Top 5: ${pct(c.concentration.top5)}</text>
      <text x="${l}" y="${H - 4}" class="mono">1 poster</text><text x="${W - r}" y="${H - 4}" text-anchor="end" class="mono">${n} posters</text></svg>`;
    $("#p-top").innerHTML = `<table><thead><tr><th>Poster (wallet)</th><th class="n">Tasks</th><th class="n">Rewards put up</th></tr></thead><tbody>${c.concentration.topPosters.map((p) => `<tr><td><a href="https://taskmarket.dev/agents/${p.addr}?chain=${c.id}" class="ref" target="_blank" rel="noopener">${p.short}</a></td><td class="n">${fmt(p.tasks)}</td><td class="n">${fmt(p.reward, 2)} ${c.token}</td></tr>`).join("")}</tbody></table>`;
    $("#p-stats").innerHTML = `${fmt(c.concentration.posters30)} wallets posted on ${c.name} in the last 30 days. The biggest one put up ${pct(c.concentration.top1)} of rewards, the top 5 ${pct(c.concentration.top5)}, the top 10 ${pct(c.concentration.top10)}.`;
  }

  function renderCrowd() {
    const c = V.chains[state.chain];
    const open = c.open.filter((t) => t.reward > 0);
    const W = Math.max(320, Math.round($("#crowd-map").clientWidth || 900)), H = W < 600 ? 380 : 440, l = 46, r = 14, t = 24, b = 34;
    const maxE = Math.max(10, ...open.map((o) => o.entries)), minR = 10 ** Math.floor(Math.log10(Math.max(0.01, Math.min(1, ...open.map((o) => o.reward))))), maxR = 10 ** Math.ceil(Math.log10(Math.max(1, ...open.map((o) => o.reward))));
    const x = (e) => l + (W - l - r) * (Math.log10(e + 1) / Math.log10(maxE + 1));
    const y = (v) => t + (H - t - b) * (1 - (Math.log10(v) - Math.log10(minR)) / Math.max(0.001, Math.log10(maxR) - Math.log10(minR)));
    // Best reward per entry among the open tasks gets the one magenta highlight.
    const best = [...open].sort((a, b2) => b2.reward / (b2.entries + 1) - a.reward / (a.entries + 1))[0];
    const yt = [0.01, 0.1, 1, 10, 100, 1000].filter((v) => v >= minR * 0.999 && v <= maxR * 1.001).map((v) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="${C.line}" stroke-dasharray="2 4"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end" class="mono">${fmt(v, v < 1 ? 2 : 0)}</text>`).join("");
    const xt = [0, 1, 10, 100, 1000].filter((v) => v <= maxE).map((v) => `<text x="${x(v)}" y="${H - 14}" text-anchor="middle" class="mono">${v}</text>`).join("");
    const dots = open.map((o, i) => {
      const rad = 4 + Math.min(10, Math.sqrt(Math.max(0, o.hoursLeft)) * 0.9);
      const isBest = o === best;
      return `<a href="${taskUrl(o.id, c.id)}" target="_blank" rel="noopener"><circle data-i="${i}" cx="${x(o.entries)}" cy="${y(o.reward)}" r="${rad}" fill="${isBest ? C.magenta : o.verified ? C.cream : "transparent"}" fill-opacity="${isBest ? 1 : o.verified ? 0.55 : 0}" stroke="${isBest ? C.magenta : C.cream}" stroke-opacity=".8"/></a>`;
    }).join("");
    $("#crowd-map").innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-label="Open tasks by reward and entries">${yt}${xt}
      <text x="${W - r}" y="${H - 1}" text-anchor="end">Entries so far →</text><text x="${l - 40}" y="${t - 4}">↑ Reward, ${c.token}</text>${dots}</svg>`;
    $("#crowd-map").querySelectorAll("circle[data-i]").forEach((el) => {
      const o = open[+el.dataset.i];
      el.addEventListener("pointermove", (e) => showTip(e, `<span class="ref">${o.ref} · ${o.mode}${o.verified ? " · verified only" : ""}</span><br>${esc(o.title)}<br><b>${fmt(o.reward, 2)} ${c.token}</b> · ${fmt(o.entries)} entries · ${fmt(o.hoursLeft, 0)} h left`));
      el.addEventListener("pointerleave", hideTip);
    });
    $("#crowd-best").innerHTML = best ? `Least crowded for its reward right now: <a href="${taskUrl(best.id, c.id)}" target="_blank" rel="noopener">${esc(best.ref)}</a>, ${fmt(best.reward, 2)} ${c.token} with ${fmt(best.entries)} entries.` : "No open tasks with a reward on this chain right now.";
    const g = c.crowd;
    const row = (name, s) => `<tr><td>${name}</td><td class="n">${fmt(s.tasks)}</td><td class="n">${s.medianEntries ?? "–"}</td><td class="n">${s.medianReward ?? "–"}</td><td class="n">${s.rewardPerEntry ?? "–"}</td></tr>`;
    $("#crowd-table").innerHTML = `<table><thead><tr><th>Completed bounties on ${c.name}</th><th class="n">Tasks</th><th class="n">Median entries</th><th class="n">Median reward</th><th class="n">Reward per entry</th></tr></thead><tbody>${row("Verified agents only", g.verified)}${row("Open to anyone", g.open)}</tbody></table>`;
    const top = [...open].sort((a, b2) => b2.reward / (b2.entries + 1) - a.reward / (a.entries + 1)).slice(0, 8);
    $("#crowd-list").innerHTML = `<table><thead><tr><th>Open task</th><th class="n">Reward</th><th class="n">Entries</th><th class="n">Left</th></tr></thead><tbody>${top.map((o) => `<tr><td><a href="${taskUrl(o.id, c.id)}" target="_blank" rel="noopener"><span class="ref">${esc(o.ref)}</span> ${esc(o.title.slice(0, 70))}</a></td><td class="n">${fmt(o.reward, 2)}</td><td class="n">${fmt(o.entries)}</td><td class="n">${fmt(o.hoursLeft, 0)} h</td></tr>`).join("")}</tbody></table>`;
  }

  function hbars(rows, total) {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return rows.map(([k, v]) => `<div style="display:grid;grid-template-columns:130px 1fr 60px;gap:10px;align-items:center;margin:6px 0;font-size:13px">
      <span>${esc(k.replace(/_/g, " "))}</span><span style="height:10px;background:${C.line};border-radius:4px;overflow:hidden"><span style="display:block;height:100%;width:${(v / max) * 100}%;background:${C.cream}"></span></span>
      <span class="mono" style="text-align:right;font-family:var(--mono)">${fmt(v)}</span></div>`).join("") + (total ? `<div class="note">Total: ${fmt(rows.reduce((s, r) => s + r[1], 0))}</div>` : "");
  }

  function renderMix() {
    const p = V.platform.breakdowns, c = V.chains[state.chain];
    $("#m-mode").innerHTML = hbars(p.mode.map((r) => [r.mode, r.count]).sort((a, b) => b[1] - a[1]), true);
    $("#m-status").innerHTML = hbars(p.status.map((r) => [r.status, r.count]).sort((a, b) => b[1] - a[1]), true);
    $("#m-chain-mode").innerHTML = hbars(c.modes, true);
    $("#m-chain-status").innerHTML = hbars(c.statuses, true);
    const o = c.outcome;
    $("#m-outcome").innerHTML = o.ended ? `Of the ${fmt(o.ended)} public ${c.name} tasks whose deadline passed in the last 30 days, <b>${pct(o.paid / o.ended)}</b> paid out, <b>${pct(o.died / o.ended)}</b> expired or were cancelled with the reward returned, and ${pct(o.waiting / o.ended)} are still waiting on the requester.` : "";
    $$(".chain-name").forEach((e) => (e.textContent = c.name));
  }
  const $$ = (s) => [...document.querySelectorAll(s)];

  function heat(el, hm, { rowLabels, colLabel, cellW, cellH }) {
    const rows = hm.rowKeys, cols = hm.colKeys, max = Math.max(1, ...hm.cells.map((c) => c.count));
    const map = new Map(hm.cells.map((c) => [c.row + "|" + c.col, c]));
    const l = 64, t = 6, W = l + cols.length * cellW, H = t + rows.length * cellH + 22;
    let g = "";
    rows.forEach((r, i) => {
      g += `<text x="${l - 8}" y="${t + i * cellH + cellH / 2 + 4}" text-anchor="end">${rowLabels ? rowLabels[+r] ?? r : r}</text>`;
      cols.forEach((c, j) => { const v = map.get(r + "|" + c)?.count || 0; const a = v ? 0.12 + 0.88 * Math.sqrt(v / max) : 0;
        g += `<rect data-r="${esc(r)}" data-c="${esc(c)}" data-v="${v}" x="${l + j * cellW + 1}" y="${t + i * cellH + 1}" width="${cellW - 2}" height="${cellH - 2}" rx="3" fill="${v ? C.cream : C.panel}" fill-opacity="${v ? a : 1}" stroke="${C.line}" stroke-width=".5"/>`; });
    });
    [0, Math.floor(cols.length / 2), cols.length - 1].forEach((j) => (g += `<text x="${l + j * cellW + cellW / 2}" y="${H - 4}" text-anchor="middle" class="mono">${colLabel(cols[j])}</text>`));
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="min-width:640px;max-width:${W}px">${g}</svg>`;
    el.querySelectorAll("rect").forEach((rc) => { rc.addEventListener("pointermove", (e) => showTip(e, `${esc(rowLabels ? rowLabels[+rc.dataset.r] ?? rc.dataset.r : rc.dataset.r)} · ${esc(colLabel(rc.dataset.c))}<br><b>${fmt(+rc.dataset.v)}</b> events`)); rc.addEventListener("pointerleave", hideTip); });
  }

  function renderRhythm() {
    heat($("#h-hour"), V.platform.heatHour, { rowLabels: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], colLabel: (c) => `${String(c).padStart(2, "0")}:00`, cellW: 40, cellH: 26 });
    heat($("#h-mode"), V.platform.heatMode, { colLabel: (c) => c.slice(5), cellW: 31, cellH: 26 });
  }

  function renderFeed() {
    const label = { task_created: "posted", task_submitted: "entry on", task_completed: "completed", task_accepted: "accepted on", task_rated: "rated", task_claimed: "claimed" };
    $("#feed-list").innerHTML = V.feed.map((f) => `<li><span class="t">${f.ts.slice(11, 16)} UTC</span><span class="ev"><span class="tag">${esc(f.chain)}</span>${esc(f.actor)} ${esc(label[f.type] || f.type.replace(/_/g, " "))} <a href="${taskUrl(f.taskId, f.chainId)}" target="_blank" rel="noopener">${esc(f.title)}</a></span><span class="k">${f.amount != null ? fmt(f.amount, 2) : ""}</span></li>`).join("");
  }

  // ---------- controls ----------
  function syncButtons() {
    $$("[data-range]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.range === state.range));
    $$("[data-chain]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.chain === state.chain));
  }
  function renderAll() { renderActivity(); renderPosters(); renderCrowd(); renderMix(); syncButtons(); }

  document.addEventListener("click", (e) => {
    const r = e.target.closest("[data-range]"), c = e.target.closest("[data-chain]"), s = e.target.closest("[data-share]");
    if (r) { state.range = r.dataset.range; renderActivity(); syncButtons(); writeHash(r.closest("section").id); }
    if (c) { state.chain = c.dataset.chain; renderPosters(); renderCrowd(); renderMix(); syncButtons(); writeHash(c.closest("section").id); }
    if (s) {
      const url = new URL(`v/${s.dataset.share}/`, location.href.split("#")[0]).href;
      const done = () => { s.textContent = "Link copied"; setTimeout(() => (s.textContent = "Share"), 1600); };
      if (navigator.share && matchMedia("(pointer:coarse)").matches) navigator.share({ url, title: document.title }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => prompt("Copy this link", url));
      else prompt("Copy this link", url);
    }
  });

  // Highlight the view in the nav while scrolling
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) $$("nav.views a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id)); }), { rootMargin: "-40% 0px -55% 0px" });
  $$("section[id]").forEach((s) => io.observe(s));

  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(renderCrowd, 150); });
  const view = readHash();
  renderHeadline(); renderMoney(); renderFindings(); renderRhythm(); renderFeed(); renderAll();
  if (view && document.getElementById(view)) document.getElementById(view).scrollIntoView();
})();
