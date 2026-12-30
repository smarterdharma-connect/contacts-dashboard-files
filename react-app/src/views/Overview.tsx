// Overview: cities, India map, density, stats, campaigns, filters and the results table.
import { useMemo } from "react";
import { useApp, view, updLoc, crmSyncCompanies, exportOverview, delCampaign, markSent, campaignsSorted } from "../store";
import {
  ckey, mkKey, ovRows, ovCompanies, num, band, coKind, nst, fdt, ftm, SQB, EMB, KIND_LABEL, emptyFilters, type Filters, type Company,
} from "../lib/model";
import { MAPD } from "../lib/mapdata";
import { Btn, IBtn, Card, CardHead, Link, Note, Seg, Select, Stat, Tag, Table, Empty, Pager, PerPage, Icon, IC, cx } from "../ui";
import { FilterDrawer } from "./FilterDrawer";

const MAPC = ["#e5e7eb", "#dbeafe", "#93c5fd", "#60a5fa", "#1d4ed8"];
const LEG: [string, number][] = [["Very high", 4], ["High", 3], ["Medium", 2], ["Low", 1], ["No data yet", 0]];
const YN = (v: string, a: string, b: string) => (v === "yes" ? a : b);

export const FILTER_LABELS = (list: Record<string, { name: string }>): Record<string, [string, (x: string) => string]> => ({
  sus: ["Sustainability", (x) => YN(x, "Certified", "No signal")],
  std: ["Standard", (x) => x],
  type: ["Project type", (x) => KIND_LABEL[x]],
  sq: ["Built-up", (x) => (SQB.find((a) => a[0] === x) || [])[1] || x],
  emp: ["Size", (x) => (EMB.find((a) => a[0] === x) || [])[1] || x],
  crm: ["CRM", (x) => YN(x, "Synced", "Not synced")],
  prof: ["Profile", (x) => YN(x, "Has profile", "No profile")],
  role: ["Role", (x) => x],
  cst: ["Contact", (x) => ({ em: "Has an email", corp: "Corporate email", ph: "Has a mobile", noem: "No email" } as any)[x]],
  cxo: ["Level", () => "CXO only"],
  src: ["List", (x) => list[x]?.name || x],
});

function IndiaMap({ rows, sel, onPick }: { rows: any[]; sel: string; onPick: (s: string) => void }) {
  const cnt: Record<string, number> = {};
  rows.forEach((r) => { const k = nst(r[6]); cnt[k] = (cnt[k] || 0) + 1; });
  const mx = Math.max(1, ...Object.values(cnt));
  const lv = (n: number) => (!n ? 0 : n / mx > 0.6 ? 4 : n / mx > 0.3 ? 3 : n / mx > 0.1 ? 2 : 1);
  const s = nst(sel);
  const ps = MAPD.map(([c, nm, d]) => ({ c, nm, d, n: cnt[nst(nm)] || 0, on: !!s && nst(nm) === s })).sort((a, b) => +a.on - +b.on);
  return (
    <svg viewBox="0 0 612 696" role="img" aria-label="Map of India, states shaded by number of contacts" className="h-auto max-h-[420px] w-full">
      {ps.map((p) => (
        <path key={p.c} d={p.d} data-mst={p.nm} fill={MAPC[lv(p.n)]} stroke={p.on ? "#111827" : "#fff"} strokeWidth={p.on ? 3 : 1.2}
          strokeLinejoin="round" className="cursor-pointer" onClick={() => onPick(p.nm)}>
          <title>{p.nm}: {p.n} contacts</title>
        </path>
      ))}
    </svg>
  );
}

export function Overview() {
  const s = useApp();
  const { ALL, LIST, loc, CP, of: f, mst, city, by, per, ready, isOwner } = s;
  const v = view();
  const set = useApp.setState;
  const setF = (k: keyof Filters, val: string) => set({ of: { ...f, [k]: val }, cpg: 0 });

  const d = useMemo(() => {
    const geoRows = ovRows(v, false), rows = ovRows(v, true), cos = ovCompanies(v, rows);
    const cco: Record<string, Set<string>> = {}, allSet = new Set<string>();
    ALL.forEach((r) => {
      if (!mst || r[6] === mst) {
        const k = mkKey(loc, ckey(r[4]));
        if (k) allSet.add(k);
        if (r[5] && k) (cco[r[5]] = cco[r[5]] || new Set()).add(k);
      }
    });
    const cityList = Object.entries(cco).map(([c, x]) => [c, x.size] as [string, number]).sort((a, b) => b[1] - a[1]);
    const chips = cityList.slice(0, 7);
    if (city && !chips.some((c) => c[0] === city)) chips.push([city, (cco[city] || new Set()).size]);
    const dc: Record<string, Set<string>> = {};
    geoRows.forEach((r) => {
      const k = mkKey(loc, ckey(r[4]));
      if (r[5] && k && (!mst || r[6] === mst)) (dc[r[5]] = dc[r[5]] || new Set()).add(k);
    });
    const dens = Object.entries(dc).map(([c, x]) => [c, x.size] as [string, number]).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const stRows = mst ? geoRows.filter((r) => r[6] === mst) : geoRows;
    return {
      geoRows, rows, cos, cityList, chips, dens, dm: Math.max(1, ...dens.map((x) => x[1])), allN: allSet.size,
      stN: stRows.length, stC: ovCompanies(v, stRows).length,
      states: [...new Set(ALL.map((r) => r[6]).filter(Boolean))].sort() as string[],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ALL, loc, CP, f, mst, city]);
  const { rows, cos, cityList, chips, dens, dm, states } = d;

  if (!ready) return <div className="py-10 text-center text-mut">Loading contacts…</div>;
  if (!ALL.length)
    return (
      <Card className="py-10 text-center text-mut">No contacts yet.<br />
        {isOwner ? "Open Import to add your first list." : "The owner hasn’t imported a list yet."}
        <p><Btn pri onClick={() => set({ addc: true, ad: {}, am: "" })}>+ Add a contact</Btn></p>
      </Card>
    );

  const total = by === "ct" ? rows.length : cos.length;
  const pages = Math.max(1, Math.ceil(total / per)), pg = Math.min(s.cpg, pages - 1);
  const { sent, upc } = campaignsSorted(loc);
  const last = sent[0];
  const r90 = sent.filter((c) => Date.now() - c.at < 90 * 864e5).reduce((a, c) => a + (num(c.sent) || 0), 0);
  const lastSync = Math.max(0, ...Object.values(loc.crm.co || {}));
  const withStd = cos.filter((c) => c.p && String(c.p.std || "").trim()).length;
  const FL = FILTER_LABELS(LIST);
  const active: [string, string][] = [
    ...(mst ? [["st", "State: " + mst] as [string, string]] : []),
    ...(city ? [["city", "City: " + city] as [string, string]] : []),
    ...Object.entries(f).filter(([k, val]) => val && FL[k]).map(([k, val]) => [k, FL[k][0] + ": " + FL[k][1](val)] as [string, string]),
  ];
  const clearF = (k: string) => {
    if (k === "st") set({ mst: "", city: "", cpg: 0 });
    else if (k === "city") set({ city: "", cpg: 0 });
    else set({ of: { ...f, [k]: "" }, cpg: 0 });
  };
  const place = city || mst || "All India";
  const sl = (by === "ct" ? rows : cos).slice(pg * per, pg * per + per) as any[];
  const segOf = (c: Company) => KIND_LABEL[coKind(c.p)] || "—";
  const szOf = (c: Company) => { const b = band((loc.size[c.k] || {}).emp, "emp"); return b ? ({ s: "Small", m: "Mid", l: "Large" } as any)[b] : "—"; };
  const sqOf = (c: Company) => { const x = num((loc.size[c.k] || {}).sq); return isNaN(x) ? "—" : x.toLocaleString("en-IN") + " sq ft"; };
  const open = (name: string, extra: object = {}) => set({ v: "company", co: name, menu: false, src: false, editcp: false, ...extra });
  const syncAll = () => crmSyncCompanies(cos.map((c) => c.k), rows.map((r) => r[8]));
  const cdet = (c: any) => `${c.ch} · ${fdt(c.at)}${c.aud ? " · " + c.aud : ""}`;
  const cityOpts = (x: string) => set({ city: x, cpg: 0 });

  return (
    <>
      {s.ALL.some((r) => r[6] === "Unknown") && (
        <Card className="mb-4 border-l-4 !border-l-warn"><b>{s.ALL.filter((r) => r[6] === "Unknown").length} contacts have no state.</b>{" "}
          <Btn sm pri onClick={() => set({ v: "contacts", cstate: "Unknown", ccompany: "", cq: "", sel: new Set() })}>Review and move them</Btn></Card>
      )}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="m-0 text-[22px] font-bold">Developers</h1>
          <p className="m-0 text-mut">Pick a city or region, narrow it down, then open or export the companies.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-xs text-mut">
            <i className="size-2 rounded-full bg-ok" />CRM connected · last sync {lastSync ? ftm(lastSync) : "—"}</span>
          <Btn title="Dummy sync: nothing is sent anywhere yet" disabled={!cos.length} onClick={syncAll}><Icon d={IC.sync} size={16} />Sync to CRM</Btn>
          <Btn onClick={() => set({ v: "import" })}>+ Import companies</Btn>
        </div>
      </div>

      <div role="group" aria-label="City" className="mb-4 flex flex-wrap gap-2.5">
        <button className={cx("cityb min-w-[130px] cursor-pointer rounded-xl border bg-card px-3.5 py-2.5 text-left", !city ? "border-acc bg-acc2" : "border-line")}
          aria-pressed={!city} onClick={() => cityOpts("")}>
          <b className="block">{mst || "All India"}</b><span className="text-xs text-mut">{d.allN} companies</span></button>
        {chips.map(([c, n]) => (
          <button key={c} className={cx("cityb min-w-[130px] cursor-pointer rounded-xl border bg-card px-3.5 py-2.5 text-left", city === c ? "border-acc bg-acc2" : "border-line")}
            aria-pressed={city === c} onClick={() => cityOpts(c)}><b className="block">{c}</b><span className="text-xs text-mut">{n} companies</span></button>
        ))}
      </div>

      <div className="grid gap-[18px] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <Card>
            <CardHead title="Where they are">{mst && <Btn sm onClick={() => set({ mst: "", city: "", cpg: 0 })}>Show all of India</Btn>}</CardHead>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div><label htmlFor="o_sus">Sustainability intent</label>
                <Select id="o_sus" any="Any" value={f.sus} options={[["yes", "Certified"], ["no", "No signal"]]} onChange={(x) => setF("sus", x)} /></div>
              <div><label htmlFor="o_sq">Built-up area (sq ft)</label>
                <Select id="o_sq" value={f.sq} options={SQB} onChange={(x) => setF("sq", x)} /></div>
              <div><label htmlFor="o_type">Project type</label>
                <Select id="o_type" any="All" value={f.type} options={Object.entries(KIND_LABEL)} onChange={(x) => setF("type", x)} /></div>
            </div>
            <div className="mt-3 grid items-center gap-4 sm:grid-cols-[1fr_190px]">
              <IndiaMap rows={d.geoRows} sel={mst} onPick={(nm) => set({ mst: mst === nm ? "" : nm, city: "", cpg: 0 })} />
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1 text-xs text-mut">
                  <b className="text-[12.5px] text-ink">Developers per state</b>
                  {LEG.map(([l, i]) => <span key={l} className="flex items-center gap-2"><i className="size-3 rounded-sm" style={{ background: MAPC[i] }} />{l}</span>)}
                </div>
                <div className="rounded-xl border border-line bg-soft p-3">
                  <Note>Selected</Note><b className="block">{mst || "All India"}</b>
                  <Note>{d.stC} companies · {d.stN} contacts</Note></div>
              </div>
            </div>
            <div className="mt-3 max-w-[260px]"><label htmlFor="o_st">State</label>
              <select id="o_st" value={mst} onChange={(e) => set({ mst: e.target.value, city: "", cpg: 0 })}>
                <option value="">All of India</option>{states.map((x) => <option key={x}>{x}</option>)}</select></div>
            <p className="mt-2.5 mb-0 text-[11px] text-mut">Map outline: MapSVG, CC BY 4.0</p>
          </Card>
          <Card>
            <CardHead title={"Density by city" + (mst ? " · " + mst : "")} />
            {dens.map(([c, n]) => (
              <button key={c} onClick={() => cityOpts(c)} className={cx("mb-1 grid w-full cursor-pointer grid-cols-[110px_1fr_36px] items-center gap-3 rounded-lg border-0 bg-transparent px-2 py-1.5 text-left hover:bg-soft", city === c && "bg-acc2")}>
                <span>{c}</span>
                <span className="h-3 overflow-hidden rounded border border-line bg-soft"><i className="block h-full bg-blue-300" style={{ width: (n / dm) * 100 + "%" }} /></span>
                <b className="text-right">{n}</b></button>
            ))}
            {!dens.length && <Note>No city data.</Note>}
          </Card>
        </div>

        <div>
          <div className="mb-[18px] grid grid-cols-2 gap-3">
            <Stat label="Total companies" value={cos.length} /><Stat label="Contacts" value={rows.length} />
            <Stat label="With sustainability intent" value={withStd} /><Stat label="Reached in last 90 days" value={r90 || "—"} />
          </div>
          <Card>
            <CardHead title="Last campaign sent"><Btn sm onClick={() => set({ campDet: !s.campDet })}>Details</Btn></CardHead>
            {last ? <div><b>{last.name}</b><div className="text-xs text-mut">{cdet(last)}</div></div>
              : <div><b>[Campaign name]</b><div className="text-xs text-mut">[Email] · Sent [date] · to [Segment / list]</div></div>}
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Stat label="Sent" value={last?.sent || "—"} /><Stat label="Opened" value={last?.opened || "—"} /><Stat label="Replied" value={last?.replied || "—"} />
            </div>
            {s.campDet && (
              <div className="mt-3.5">
                {loc.camp.slice().sort((a, b) => b.at - a.at).map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                    <span><b>{c.name}</b><br /><Note>{c.status === "sent" ? "Sent" : "Scheduled"} · {cdet(c)}</Note></span>
                    <IBtn aria-label="Remove campaign" onClick={() => delCampaign(c.id)}>×</IBtn></div>
                ))}
                {!loc.camp.length && <Note>No campaigns saved yet.</Note>}
              </div>
            )}
          </Card>
          <Card>
            <CardHead title="Upcoming campaigns"><Btn sm onClick={() => set({ camp: true, cf: {}, cm: "" })}>Plan one</Btn></CardHead>
            {upc.map((c) => (
              <div key={c.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
                <Note className="min-w-[76px]">{fdt(c.at)}</Note>
                <span className="flex-1"><b>{c.name}</b><br /><Note>{c.ch}{c.aud ? " · " + c.aud : ""}</Note></span>
                <Btn sm onClick={() => markSent(c.id)}>Mark sent</Btn>
                <IBtn aria-label="Remove campaign" onClick={() => delCampaign(c.id)}>×</IBtn></div>
            ))}
            {!upc.length && <Note>Nothing planned yet.</Note>}
          </Card>
        </div>
      </div>

      <Card className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,1fr)_auto]">
        <h2 className="m-0 text-sm font-semibold sm:col-span-2 lg:col-span-4">Filter companies</h2>
        <div><label htmlFor="o_city">Area / locality</label>
          <select id="o_city" value={city} onChange={(e) => cityOpts(e.target.value)}>
            <option value="">All areas</option>{cityList.map((x) => x[0]).sort().map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="o_emp">Company size</label><Select id="o_emp" value={f.emp} options={EMB} onChange={(x) => setF("emp", x)} /></div>
        <div><label htmlFor="o_cst">Contact status</label>
          <Select id="o_cst" any="Any" value={f.cst} onChange={(x) => setF("cst", x)}
            options={[["em", "Has an email"], ["corp", "Has a corporate email"], ["ph", "Has a mobile number"], ["noem", "No email"]]} /></div>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => set({ fdr: true })}><Icon d={IC.filter} size={16} />Filters{active.length ? ` (${active.length})` : ""}</Btn>
          <Btn pri onClick={() => set({ cpg: 0 })}>Apply filters</Btn>
          <Btn onClick={() => set({ of: emptyFilters(), mst: "", city: "", cpg: 0 })}>Reset</Btn>
        </div>
      </Card>

      {active.length > 0 && (
        <div aria-label="Active filters" className="mb-4 flex flex-wrap gap-2">
          {active.map(([k, l]) => (
            <button key={k} aria-label={"Remove filter " + l} onClick={() => clearF(k)}
              className="cursor-pointer rounded-full border border-acc bg-acc2 px-3 py-1 text-xs font-semibold text-accink">{l} ×</button>
          ))}
        </div>
      )}
      {s.fdr && <FilterDrawer states={states} cityList={cityList} rows={rows} cos={cos} />}

      <Card>
        <CardHead title="Filtered companies" sub={`${place} · ${total} ${by === "ct" ? "contacts" : "companies"}`}>
          <Seg label="View by" value={by} options={[["co", "Companies"], ["ct", "Contacts"]]} onChange={(x) => set({ by: x as any, cpg: 0 })} />
          <PerPage value={per} onChange={(n) => set({ per: n, cpg: 0 })} />
          <Btn title="Dummy sync: nothing is sent anywhere yet" disabled={!cos.length} onClick={syncAll}><Icon d={IC.sync} size={16} />Sync filtered to CRM</Btn>
          <Btn disabled={!total} data-ovexp onClick={exportOverview}><Icon d={IC.dl} size={16} />Export {by === "ct" ? "contacts" : "companies"} CSV</Btn>
        </CardHead>
        {by === "ct" ? (
          <Table head={["Name", "Job title", "Role", "Company", "City", "Email", "Phone", "Status"]}>
            {(sl as any[]).map((r) => (
              <tr key={r[8]}>
                <td><Link className="whitespace-nowrap no-underline" onClick={() => open(r[4])}>{r[0] || "—"}</Link></td>
                <td>{r[3] || "—"}</td><td><Tag>{r[7]}</Tag></td>
                <td><Link onClick={() => open(r[4])}>{r[4] || "—"}</Link></td>
                <td>{r[5] || "—"}</td><td>{r[1] || "—"}</td><td>{r[2] || "—"}</td>
                <td>{loc.crm.ct[r[8]] ? <Tag tone="g">In CRM</Tag> : <Note>Not synced</Note>}</td></tr>
            ))}
            {!sl.length && <Empty cols={8}>No contacts match these filters.</Empty>}
          </Table>
        ) : (
          <Table head={["Company", "City", "Segment", "Size", "Sustainability intent", "Built-up area", "Contacts", ""]}>
            {(sl as Company[]).map((c) => {
              const std = c.p && String(c.p.std || "").trim();
              return (
                <tr key={c.k}>
                  <td><Link onClick={() => open(c.name)}>{c.name}</Link></td><td>{c.city || "—"}</td><td>{segOf(c)}</td><td>{szOf(c)}</td>
                  <td>{std ? <Tag tone="g" title={std}>Certified</Tag> : <Note>No signal</Note>}</td><td>{sqOf(c)}</td><td>{c.n}</td>
                  <td><div className="flex gap-1.5">
                    <IBtn info aria-label={`Where ${c.name} came from`} onClick={() => open(c.name, { src: true })}>i</IBtn>
                    <IBtn aria-label={`Documents for ${c.name}`} onClick={() => open(c.name, { menu: true })}>⋯</IBtn></div></td></tr>
              );
            })}
            {!sl.length && <Empty cols={8}>No companies match these filters.</Empty>}
          </Table>
        )}
        <Pager page={pg} pages={pages} per={per} total={total} onPage={(p) => set({ cpg: p })} />
      </Card>
    </>
  );
}
