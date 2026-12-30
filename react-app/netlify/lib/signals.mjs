// Signals: fetch real estate news (ET Realty RSS + Google News), tag it, store it in Neon.
// Used by the scheduled function (every 3 hours) and by the "Fetch latest" button.
import crypto from "node:crypto";

// ---------- what we read ----------
const ET = "https://realty.economictimes.indiatimes.com/rss/";
export const ET_FEEDS = [
  ["ET Realty: Top stories", ET + "topstories"],
  ["ET Realty: Residential", ET + "residential"],
  ["ET Realty: Commercial", ET + "commercial"],
  ["ET Realty: Regulatory", ET + "regulatory"],
  ["ET Realty: Industry", ET + "industry"],
  ["ET Realty: RERA", ET + "rera"],
];
const gn = (q) => "https://news.google.com/rss/search?hl=en-IN&gl=IN&ceid=IN:en&q=" + encodeURIComponent(q + " when:14d");
// [label, query, state hint]
export const GN_QUERIES = [
  ["Google News: Karnataka RERA", "Karnataka RERA real estate", "KA"],
  ["Google News: Bengaluru developers", "Bengaluru real estate developer", "KA"],
  ["Google News: Bengaluru launches", "Bengaluru residential project launch", "KA"],
  ["Google News: Karnataka policy", "Karnataka building bylaws OR BBMP OR BDA real estate", "KA"],
  ["Google News: Karnataka green building", "Karnataka green building OR ECBC OR IGBC", "KA"],
  ["Google News: MahaRERA", "MahaRERA", "MH"],
  ["Google News: Mumbai developers", "Mumbai real estate developer", "MH"],
  ["Google News: Pune developers", "Pune real estate developer", "MH"],
  ["Google News: Maharashtra policy", "Maharashtra real estate policy OR stamp duty OR FSI", "MH"],
  ["Google News: Mumbai redevelopment", "Mumbai redevelopment MMRDA OR BMC OR MHADA developer", "MH"],
  ["Google News: Maharashtra green building", "Maharashtra green building OR ECBC OR IGBC", "MH"],
].map(([label, q, st]) => ({ label, url: gn(q), state: st }));

// ---------- text helpers ----------
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: "-", mdash: "-", hellip: "..." };
const decode = (s) =>
  String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const plain = (s) => decode(decode(s)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
export const ckey = (n) =>
  String(n || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/)
    .filter((w) => w && !["pvt", "ltd", "private", "limited", "llp", "inc", "the", "and"].includes(w)).join(" ");
const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).slice(0, 12).join(" ");
const idOf = (title) => crypto.createHash("sha1").update(norm(title)).digest("hex").slice(0, 20);

// ---------- RSS reading ----------
const tag = (x, n) => {
  const m = x.match(new RegExp("<" + n + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + n + ">", "i"));
  return m ? m[1] : "";
};
export function parseFeed(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const x = m[0];
    let title = plain(tag(x, "title"));
    const src = plain(tag(x, "source"));
    if (src && title.toLowerCase().endsWith(" - " + src.toLowerCase())) title = title.slice(0, -(src.length + 3)).trim();
    const link = plain(tag(x, "link")) || (x.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || "";
    const desc = plain(tag(x, "description") || tag(x, "content:encoded"));
    const d = new Date(plain(tag(x, "pubDate")) || plain(tag(x, "dc:date")));
    if (title && /^https?:/.test(link)) out.push({ title, url: link, desc, source: src, date: d });
  }
  return out;
}

// ---------- tagging ----------
const KA = /\b(karnataka|bengaluru|bangalore|mysuru|mysore|mangaluru|mangalore|hubballi|hubli|belagavi|belgaum|bbmp|bda|k-?rera|whitefield|sarjapur|devanahalli|yelahanka|electronic city|hebbal)\b/i;
const MH = /\b(maharashtra|mumbai|pune|thane|navi mumbai|nagpur|nashik|aurangabad|mmr|mmrda|bmc|maha-?rera|mhada|panvel|kalyan|dharavi|bandra|worli|lonavala|andheri|powai|bkc)\b/i;
const NATIONAL = /\b(rera|ecbc|green building|igbc|gst|stamp duty|repo rate|rbi|pmay|affordable housing|housing policy|fdi|real estate bill|reit)\b/i;
const TOPICS = [
  ["policy", /\b(rera|policy|regulat\w*|bylaws?|notification|ministry|stamp duty|gst|ecbc|circular|cabinet|government|tax|fsi|tdr|rules?|norms)\b/i],
  ["launch", /\b(launch\w*|unveil\w*|new project|inaugurat\w*|phase \w+|pre-?launch)\b/i],
  ["funding", /\b(raise[sd]?|fund\w*|invest\w*|ipo|qip|stake|acqui\w+|joint venture|jv|loan|debt|nclt|reit|capital)\b/i],
  ["legal", /\b(court|nclt|tribunal|penalt\w+|fine[sd]?|notice|ed raid|fraud|complaint|arrest\w*|probe|scam)\b/i],
  ["sustainability", /\b(green building|igbc|leed|griha|sustainab\w+|net[- ]zero|solar|energy[- ]efficien\w*|ecbc|carbon)\b/i],
  ["land", /\b(land|acres?|auction|redevelopment|slum|plot|township)\b/i],
  ["market", /\b(sales|prices?|demand|housing sales|leasing|rental|quarter|q[1-4]|report|supply|inventory|absorption)\b/i],
];
const BRAND_STOP = new Set(["shree","shri","sri","sai","real","urban","green","royal","global","new","modern","india","indian","prime","grand","golden","silver","star","sky","city","home","homes","house","land","lands","universal","national","first","best","blue","white","north","south","east","west","central","maha","jai","om","ganesh","krishna","lakshmi","raj"]);

export function tagItem(it, hintState, companies) {
  const text = it.title + " " + it.desc;
  const states = [];
  if (KA.test(text)) states.push("KA");
  if (MH.test(text)) states.push("MH");
  if (!states.length && hintState) states.push(hintState);
  if (!states.length && NATIONAL.test(text)) states.push("IN");
  const topics = TOPICS.filter(([, re]) => re.test(text)).map(([n]) => n);
  if (!topics.length) topics.push("general");
  const hay = " " + ckey(text) + " ";
  const hit = [];
  for (const c of companies) {
    if (c.key.length < 4) continue;
    if (hay.includes(" " + c.key + " ") || (c.brand && hay.includes(" " + c.brand + " "))) hit.push(c);
    if (hit.length >= 5) break;
  }
  return { states, topics, companies: hit.map((c) => c.key), names: hit.map((c) => c.name) };
}

// ---------- the developer list (from your contacts) ----------
export async function loadCompanies(sql) {
  const rows = await sql.query("select data from docs where col='contacts'");
  const by = new Map();
  for (const r of rows) {
    let list = [];
    try { list = r.data.json ? JSON.parse(r.data.json) : r.data.rows || []; } catch {}
    for (const c of list) {
      const name = String(c[4] || "").trim(), st = String(c[6] || "");
      if (!name || !/karnataka|maharashtra/i.test(st)) continue;
      const key = ckey(name);
      if (!key) continue;
      const e = by.get(key) || { key, name, n: 0, ka: 0, mh: 0 };
      e.n++;
      if (/karnataka/i.test(st)) e.ka++; else e.mh++;
      by.set(key, e);
    }
  }
  const all = [...by.values()].sort((a, b) => b.n - a.n);
  const firstCount = new Map();
  for (const c of all) { const f = c.key.split(" ")[0]; firstCount.set(f, (firstCount.get(f) || 0) + 1); }
  for (const c of all) {
    const toks = c.key.split(" "), f = toks[0];
    c.brand = toks.length >= 2 && f.length >= 6 && !BRAND_STOP.has(f) && firstCount.get(f) === 1 ? f : "";
  }
  return all;
}
const top = (list, st, n) => list.filter((c) => (st === "KA" ? c.ka : c.mh) > 0).sort((a, b) => (st === "KA" ? b.ka - a.ka : b.mh - a.mh)).slice(0, n);

// ---------- fetching ----------
async function get(url, ms = 7000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { "user-agent": "Mozilla/5.0 (compatible; MarketingHubSignals/1.0)", accept: "application/rss+xml, application/xml, text/xml, */*" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}
async function pool(jobs, n, deadline) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < jobs.length) {
      const j = jobs[i++];
      if (Date.now() > deadline) { out.push({ label: j.label, ok: false, n: 0, err: "skipped (time limit)" }); continue; }
      try {
        const items = parseFeed(await (j.fetch ? j.fetch() : get(j.url)));
        out.push({ label: j.label, ok: true, n: items.length, items, state: j.state });
      } catch (e) { out.push({ label: j.label, ok: false, n: 0, err: String(e.message || e).slice(0, 120) }); }
    }
  }));
  return out;
}

export async function ensureSignals(sql) {
  await sql.query(`create table if not exists signals (
    id text primary key, title text not null, url text not null, source text, feed text, published timestamptz not null,
    snippet text, states text[] not null default '{}', topics text[] not null default '{}',
    companies text[] not null default '{}', company_names text[] not null default '{}',
    saved boolean not null default false, fetched_at timestamptz not null default now())`);
  await sql.query("create index if not exists signals_pub on signals (published desc)");
  await sql.query("create index if not exists signals_co on signals using gin (companies)");
}

export async function refreshSignals(sql, { fetcher } = {}) {
  await ensureSignals(sql);
  const t0 = Date.now(), deadline = t0 + 22000;
  const companies = await loadCompanies(sql);
  // company searches rotate so every developer is covered over a day
  const slot = Math.floor(Date.now() / 36e5 / 3);
  const cq = [];
  for (const st of ["KA", "MH"]) {
    const pick = top(companies, st, 30);
    for (let k = 0; k < 6; k++) {
      const c = pick[(slot * 6 + k) % Math.max(pick.length, 1)];
      if (c) cq.push({ label: "Google News: " + c.name, url: gn('"' + c.name + '" real estate'), state: st });
    }
  }
  const jobs = [...ET_FEEDS.map(([label, url]) => ({ label, url })), ...GN_QUERIES, ...cq];
  if (fetcher) for (const j of jobs) j.fetch = () => fetcher(j.url);
  const res = await pool(jobs, 8, deadline);
  const seen = new Map();
  for (const r of res) for (const it of r.items || []) {
    const id = idOf(it.title);
    if (seen.has(id)) continue;
    const tg = tagItem(it, r.state, companies);
    if (!tg.states.length && !tg.companies.length) continue; // not about Karnataka, Maharashtra or a tracked developer
    const d = it.date instanceof Date && !isNaN(it.date) && it.date.getTime() < Date.now() + 864e5 ? it.date : new Date();
    seen.set(id, { id, ...it, ...tg, feed: r.label, date: d });
  }
  const all = [...seen.values()];
  let added = 0;
  for (let i = 0; i < all.length; i += 40) {
    const part = all.slice(i, i + 40);
    const rows = await sql.query(
      `insert into signals(id,title,url,source,feed,published,snippet,states,topics,companies,company_names)
       select x.id,x.title,x.url,x.source,x.feed,x.published::timestamptz,x.snippet,x.states,x.topics,x.companies,x.company_names
       from jsonb_to_recordset($1::jsonb) as x(id text,title text,url text,source text,feed text,published text,snippet text,
         states text[],topics text[],companies text[],company_names text[])
       on conflict (id) do nothing returning id`,
      [JSON.stringify(part.map((p) => ({ id: p.id, title: p.title.slice(0, 300), url: p.url, source: p.source || p.feed.replace(/^[^:]+: /, ""),
        feed: p.feed, published: p.date.toISOString(), snippet: p.desc.slice(0, 320), states: p.states, topics: p.topics,
        companies: p.companies, company_names: p.names })))],
    );
    added += rows.length;
  }
  await sql.query("delete from signals where published < now() - interval '120 days' and not saved");
  const status = { at: Date.now(), ms: Date.now() - t0, added, seen: all.length, tracked: companies.length,
    sources: res.map((r) => ({ label: r.label, ok: r.ok, n: r.n, err: r.err || "" })) };
  await sql.query(
    "insert into docs(col,id,data) values('signals_meta','status',$1) on conflict (col,id) do update set data=excluded.data, updated_at=now()",
    [JSON.stringify(status)],
  );
  return status;
}

// ---------- reading ----------
export async function listSignals(sql, q) {
  await ensureSignals(sql);
  const w = [], p = [];
  const add = (sqlText, v) => { p.push(v); w.push(sqlText.replace("?", "$" + p.length)); };
  if (q.state) add("states @> array[?]::text[]", q.state);
  if (q.topic) add("topics @> array[?]::text[]", q.topic);
  if (q.company) add("companies @> array[?]::text[]", q.company);
  if (q.q) add("(title ilike ? or snippet ilike ?)".replace("?", "$" + (p.length + 1)).replace("?", "$" + (p.length + 1)), "%" + q.q.replace(/[%_]/g, " ") + "%");
  if (q.saved) w.push("saved");
  if (q.before) add("published < ?::timestamptz", q.before);
  const lim = Math.min(Math.max(parseInt(q.limit) || 30, 1), 60);
  const rows = await sql.query(
    `select id,title,url,source,feed,published,snippet,states,topics,companies,company_names,saved from signals
     ${w.length ? "where " + w.join(" and ") : ""} order by published desc limit ${lim + 1}`, p);
  const more = rows.length > lim;
  const items = rows.slice(0, lim).map((r) => ({ id: r.id, title: r.title, url: r.url, source: r.source, feed: r.feed,
    at: new Date(r.published).toISOString(), snippet: r.snippet, states: r.states, topics: r.topics,
    companies: r.companies, names: r.company_names, saved: r.saved }));
  return { items, next: more ? items[items.length - 1].at : null };
}
