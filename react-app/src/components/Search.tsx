// Predictive drop-down for the top search box: companies first, then people.
import { useMemo, useRef, useState } from "react";
import { useApp } from "../store";
import { ckey, mkKey, type Row } from "../lib/model";

type Item = { t: "co"; name: string; city: string; n: number } | { t: "ct"; r: Row };

export function Search() {
  const { ALL, loc } = useApp();
  const set = useApp.setState;
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [act, setAct] = useState(-1);
  const box = useRef<HTMLInputElement>(null);
  const cos = useMemo(() => {
    const m: Record<string, { name: string; n: number; city: string }> = {};
    ALL.forEach((r) => {
      const k = mkKey(loc, ckey(r[4]));
      if (!k) return;
      const c = m[k] || (m[k] = { name: (r[4] || "").trim(), n: 0, city: "" });
      c.n++;
      if (!c.city && r[5]) c.city = r[5];
    });
    return Object.values(m);
  }, [ALL, loc]);
  const items = useMemo<Item[]>(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const rank = (n: string) => { n = n.toLowerCase(); return n.startsWith(t) ? 0 : n.split(/[^a-z0-9]+/).some((w) => w.startsWith(t)) ? 1 : n.includes(t) ? 2 : 9; };
    const out: Item[] = cos.map((c) => [rank(c.name), c] as const).filter((x) => x[0] < 9)
      .sort((a, b) => a[0] - b[0] || b[1].n - a[1].n).slice(0, 7).map(([, c]) => ({ t: "co" as const, ...c }));
    const ppl: Item[] = [];
    for (const r of ALL) {
      if (ppl.length >= 5) break;
      if ((r[0] || "").toLowerCase().includes(t) || (r[1] || "").toLowerCase().includes(t)) ppl.push({ t: "ct", r });
    }
    return out.concat(ppl);
  }, [q, cos, ALL]);
  const hl = (t: string) => {
    const s = String(t || ""), x = q.trim().toLowerCase(), i = s.toLowerCase().indexOf(x);
    return i < 0 || !x ? s : <>{s.slice(0, i)}<b>{s.slice(i, i + x.length)}</b>{s.slice(i + x.length)}</>;
  };
  const pick = (it: Item) => {
    const name = it.t === "co" ? it.name : it.r[4];
    setOpen(false); setQ(""); box.current?.blur();
    if (name) set({ v: "company", co: name, menu: false, src: false, editcp: false });
    else set({ v: "contacts", cq: it.t === "ct" ? it.r[0] : "" });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAct((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(-1, a - 1)); }
    else if (e.key === "Escape") { setOpen(false); setAct(-1); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (items[Math.max(act, 0)] && (act >= 0 || items.length)) pick(items[Math.max(act, 0)]);
      else { setOpen(false); set({ v: "contacts", cq: q }); setQ(""); }
    }
  };
  let last = "", i = -1;
  return (
    <div className="relative min-w-0 flex-[0_1_380px]">
      <input ref={box} type="search" id="gs" value={q} placeholder="Find a company…" aria-label="Find a company or contact, then press Enter"
        className="!h-[42px] !rounded-[10px] !bg-soft" autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setAct(-1); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)} onKeyDown={onKey} />
      {open && q.trim() && (
        <div id="sg" role="listbox" className="absolute top-full left-0 z-30 mt-1 max-h-[380px] w-[max(100%,380px)] overflow-auto rounded-xl border border-line bg-card py-1 shadow-lg">
          {items.map((it) => {
            i++;
            const grp = it.t === "co" ? "Companies" : "Contacts";
            const head = grp !== last ? <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-mut uppercase">{(last = grp)}</div> : null;
            const idx = i;
            return (
              <div key={idx}>{head}
                <div role="option" aria-selected={act === idx} onMouseDown={(e) => { e.preventDefault(); pick(it); }}
                  className={"o flex cursor-pointer items-center justify-between gap-3 px-3 py-2 " + (act === idx ? "bg-acc2" : "hover:bg-soft")}>
                  {it.t === "co"
                    ? <><span>{hl(it.name)}</span><small className="text-xs text-mut">{it.city} · {it.n} contact{it.n > 1 ? "s" : ""}</small></>
                    : <><span>{hl(it.r[0] || it.r[1])}<br /><small className="text-xs text-mut">{hl(it.r[1])}</small></span><small className="text-xs text-mut">{[it.r[3], it.r[4]].filter(Boolean).join(" · ")}</small></>}
                </div></div>
            );
          })}
          {!items.length && <div className="px-3 py-2 text-xs text-mut">No match. Press Enter to search contacts for “{q.trim()}”.</div>}
        </div>
      )}
    </div>
  );
}
