// Signals: real estate news for Karnataka and Maharashtra (ET Realty + Google News), tagged by developer and topic.
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { useApp } from "../store";
import { ckey } from "../lib/model";
import { Btn, Card, CardHead, Note, Tag, Seg, Select, cx } from "../ui";

export type Sig = { id: string; title: string; url: string; source: string; at: string; snippet: string; states: string[]; topics: string[]; companies: string[]; names: string[]; saved: boolean };
type Status = { at: number; added: number; seen: number; tracked: number; sources: { label: string; ok: boolean; n: number; err: string }[] } | null;

const ST: Record<string, string> = { KA: "Karnataka", MH: "Maharashtra", IN: "India" };
const TOPICS: [string, string][] = [["policy", "Policy"], ["launch", "Launches"], ["funding", "Funding & deals"], ["legal", "Legal"], ["sustainability", "Sustainability"], ["land", "Land & redevelopment"], ["market", "Market"], ["general", "General"]];
const label = (t: string) => TOPICS.find(([k]) => k === t)?.[1] || t;
const ago = (iso: string) => {
  const m = Math.max(0, (Date.now() - new Date(iso).getTime()) / 6e4);
  if (m < 60) return Math.round(m) + " min ago";
  if (m < 1440) return Math.round(m / 60) + " h ago";
  if (m < 43200) return Math.round(m / 1440) + " d ago";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

function Item({ s, onSave, hideCo }: { s: Sig; onSave: (s: Sig) => void; hideCo?: boolean }) {
  return (
    <article data-sig className="border-b border-line py-3.5 last:border-b-0">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-[14.5px] leading-snug font-semibold text-ink hover:text-accink">{s.title}</a>
          {s.snippet && s.snippet.toLowerCase() !== s.title.toLowerCase() && <p className="m-0 mt-1 line-clamp-2 text-[13px] text-slate-600">{s.snippet}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Note>{s.source} · {ago(s.at)}</Note>
            {s.states.map((x) => <Tag key={x}>{ST[x] || x}</Tag>)}
            {s.topics.filter((t) => t !== "general").map((t) => <span key={t} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-slate-600">{label(t)}</span>)}
            {!hideCo && s.names.map((n, i) => (
              <button key={s.companies[i]} onClick={() => useApp.setState({ v: "company", co: n })} title="Open company"
                className="cursor-pointer rounded-full border-0 bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">{n}</button>
            ))}
          </div>
        </div>
        <button aria-label={s.saved ? "Remove from saved" : "Save"} title={s.saved ? "Saved" : "Save for later"} onClick={() => onSave(s)}
          className={cx("cursor-pointer rounded-lg border border-line bg-card px-2.5 py-1 text-xs", s.saved ? "font-semibold text-accink" : "text-mut hover:bg-soft")}>{s.saved ? "★ Saved" : "☆ Save"}</button>
      </div>
    </article>
  );
}

function useFeed(extra: Record<string, string>, deps: unknown[]) {
  const [items, setItems] = useState<Sig[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [load, setLoad] = useState(true);
  const [err, setErr] = useState("");
  const qs = (before?: string) => new URLSearchParams({ limit: "30", ...extra, ...(before ? { before } : {}) }).toString();
  const run = useCallback(async (more = false) => {
    setLoad(true); setErr("");
    try {
      const r = await api<{ items: Sig[]; next: string | null; status: Status }>("/signals?" + qs(more ? next || undefined : undefined));
      setItems((p) => (more ? [...p, ...r.items] : r.items)); setNext(r.next); setStatus(r.status);
    } catch (e: any) { setErr(e.message || "Could not load news."); }
    setLoad(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, ...deps]);
  useEffect(() => { run(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, deps);
  const save = async (s: Sig) => {
    setItems((p) => p.map((x) => (x.id === s.id ? { ...x, saved: !x.saved } : x)));
    try { await api("/signals/" + s.id, { method: "PUT", body: { saved: !s.saved } }); } catch { setItems((p) => p.map((x) => (x.id === s.id ? { ...x, saved: s.saved } : x))); }
  };
  return { items, next, status, load, err, run, save };
}

export function SignalsView() {
  const [st, setSt] = useState(""), [topic, setTopic] = useState(""), [q, setQ] = useState(""), [qq, setQq] = useState(""), [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(""), [showSrc, setShowSrc] = useState(false);
  useEffect(() => { const t = setTimeout(() => setQq(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  const f = useFeed({ ...(st ? { state: st } : {}), ...(topic ? { topic } : {}), ...(qq ? { q: qq } : {}), ...(saved ? { saved: "1" } : {}) }, [st, topic, qq, saved]);
  const fetchNow = async () => {
    setBusy(true); setNote("Fetching the latest news. This takes up to half a minute.");
    try {
      const r = await api<{ added: number; sources: { ok: boolean }[] }>("/signals/refresh", { method: "POST" });
      const bad = r.sources.filter((x) => !x.ok).length;
      setNote(`${r.added} new ${r.added === 1 ? "story" : "stories"} added${bad ? ` · ${bad} of ${r.sources.length} sources did not answer` : ""}.`);
      await f.run(false);
    } catch (e: any) { setNote("Could not fetch: " + (e.message || "unknown error")); }
    setBusy(false);
  };
  const s = f.status;
  const bad = s?.sources.filter((x) => !x.ok) || [];
  return (
    <>
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div><label>State</label><Seg label="State" value={st} onChange={setSt} options={[["", "Both"], ["KA", "Karnataka"], ["MH", "Maharashtra"]]} /></div>
          <div><label htmlFor="sg_t">Topic</label><Select id="sg_t" any="All topics" value={topic} onChange={setTopic} options={TOPICS.map(([k, l]) => [k, l] as [string, string])} /></div>
          <div className="min-w-[200px] flex-1"><label htmlFor="sg_q">Search</label><input id="sg_q" type="text" placeholder="Developer, place or keyword" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Btn sm onClick={() => setSaved(!saved)} className={saved ? "border-acc bg-acc2 text-accink" : ""}>{saved ? "★ Saved only" : "☆ Saved"}</Btn>
          <Btn pri sm disabled={busy} onClick={fetchNow} data-fetch>{busy ? "Fetching…" : "Fetch latest"}</Btn>
        </div>
        <p role="status" className="mt-3 mb-0 text-xs text-mut">
          {note || (s ? `Last fetched ${ago(new Date(s.at).toISOString())} · refreshes every 3 hours · watching ${s.tracked} developers in Karnataka and Maharashtra.` : "No news fetched yet. Press Fetch latest.")}
          {bad.length > 0 && !note && <> <button className="cursor-pointer border-0 bg-transparent p-0 text-xs text-accink underline" onClick={() => setShowSrc(!showSrc)}>{bad.length} source{bad.length > 1 ? "s" : ""} did not answer</button></>}
        </p>
        {showSrc && <ul className="mt-2 mb-0 text-xs text-mut">{bad.map((b) => <li key={b.label}>{b.label}: {b.err}</li>)}</ul>}
      </Card>
      <Card>
        <CardHead title="News feed" sub={f.items.length ? `${f.items.length}${f.next ? "+" : ""} stories` : undefined} />
        {f.err && <p className="text-xs text-red-700">{f.err}</p>}
        {f.items.map((x) => <Item key={x.id} s={x} onSave={f.save} />)}
        {!f.items.length && !f.load && !f.err && <p className="text-[13px] text-mut">{saved ? "Nothing saved yet." : "No stories match. Press Fetch latest, or clear the filters."}</p>}
        {f.load && <p className="text-xs text-mut">Loading…</p>}
        {f.next && !f.load && <Btn className="mt-3" onClick={() => f.run(true)}>Show older</Btn>}
      </Card>
    </>
  );
}

// Latest stories about one developer, shown on the company page.
export function CompanyNews({ name }: { name: string }) {
  const k = ckey(name);
  const f = useFeed({ company: k }, [k]);
  if (!k) return null;
  return (
    <Card>
      <CardHead title="News" sub="Latest stories that mention this developer" />
      {f.load && <p className="text-xs text-mut">Loading…</p>}
      {f.items.slice(0, 8).map((x) => <Item key={x.id} s={x} onSave={f.save} hideCo />)}
      {!f.items.length && !f.load && <Note>{f.err || "No recent stories yet."}</Note>}
    </Card>
  );
}
