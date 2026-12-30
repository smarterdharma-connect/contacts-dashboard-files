// One company: intel, contacts, activity, and the documents drawer (files live in Google Drive).
import { useState, type ReactNode } from "react";
import {
  useApp, updLoc, coKeyOf, crmSyncCompanies, addActivity, delActivity, uploadDocs, removeDoc, mergeCompany, unmerge,
  toggleArchive, saveProfile, refresh,
} from "../store";
import { ckey, pkey, mkKey, coKind, KIND_LABEL, PF, PERSONAL, fdt, ftm, num, toCSV, download, slug, type Row } from "../lib/model";
import { buildDesc } from "../lib/profiles";
import { DRIVE_ROOT_LABEL } from "../lib/api";
import { CompanyNews } from "./Signals";
import { Btn, IBtn, Card, CardHead, Note, Tag, Table, Empty, Drawer, Icon, IC, cx } from "../ui";

const status = (r: Row): ReactNode =>
  r[1] && !PERSONAL.test(r[1]) ? <Tag tone="g">Corporate email</Tag> : r[1] || r[2] ? <Tag tone="a">To verify</Tag> : <Note>No email</Note>;

function EditProfile({ name, p, size, rows }: { name: string; p: Record<string, any>; size: { emp?: string; sq?: string }; rows: Row[] }) {
  const [v, setV] = useState<Record<string, string>>({ ...p, emp: size.emp || "", sq: size.sq || "" });
  const set = useApp.setState;
  const up = (k: string, x: string) => setV({ ...v, [k]: x });
  return (
    <>
      <Btn sm className="mb-3.5" onClick={() => set({ editcp: false })}>← Back</Btn>
      <Card>
        <h2 className="mt-0 text-base font-semibold">{p.name || name} · Edit profile</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {PF.map(([k, l]) => <div key={k}><label htmlFor={"c_" + k}>{l}</label><input type="text" id={"c_" + k} value={v[k] || ""} onChange={(e) => up(k, e.target.value)} /></div>)}
          <div><label htmlFor="c_emp">Company size (people)</label><input type="text" id="c_emp" value={v.emp} onChange={(e) => up("emp", e.target.value)} /></div>
          <div><label htmlFor="c_sq">Built-up area (sq ft)</label><input type="text" id="c_sq" value={v.sq} onChange={(e) => up("sq", e.target.value)} /></div>
        </div>
        <label htmlFor="c_desc" className="mt-3">Description (5 to 10 lines)</label>
        <textarea id="c_desc" rows={7} value={v.desc || ""} onChange={(e) => up("desc", e.target.value)} />
        <div className="mt-3 flex gap-2">
          <Btn data-gendesc onClick={() => setV({ ...v, desc: buildDesc({ ...p, ...v, name: p.name || name }, rows) })}>Write description from details</Btn>
          <Btn pri onClick={() => { const { emp, sq, ...rest } = v; saveProfile({ ...rest, name: p.name || name }, { emp, sq }); }}>Save</Btn>
          <Btn onClick={() => set({ editcp: false })}>Cancel</Btn>
        </div>
      </Card>
    </>
  );
}

function DocsDrawer({ name, K, rows }: { name: string; K: string; rows: Row[] }) {
  const s = useApp();
  const { loc, dtab, mgo, mg, ALL } = s;
  const set = useApp.setState;
  const docs = loc.docs[K] || [];
  const ext = (n: string) => (String(n).split(".").pop() || "").toLowerCase();
  const type = (n: string) => (/^(csv|xlsx?)$/.test(ext(n)) ? "src" : /^(pdf|pptx?)$/.test(ext(n)) ? "prop" : /^(docx?|txt|md)$/.test(ext(n)) ? "note" : "x");
  const shown = docs.map((x, i) => [x, i] as const).filter(([x]) => dtab === "all" || type(x.t) === dtab);
  const merged = Object.entries(loc.merge).filter(([, b]) => b === K);
  const names = [...new Set(ALL.map((r) => (r[4] || "").trim()).filter(Boolean))].sort();
  return (
    <Drawer label={"Documents for " + name} onClose={() => set({ menu: false })}>
      <div className="flex items-start justify-between">
        <div><div className="text-[11px] font-semibold tracking-wider text-mut">DOCUMENTS</div><h2 className="m-0 text-lg font-semibold">{name}</h2></div>
        <IBtn aria-label="Close" onClick={() => set({ menu: false })}>×</IBtn>
      </div>
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line bg-soft p-5 text-center hover:border-acc">
        <Icon d={IC.up} size={22} /><b>Upload documents</b><Note>Or drop files here: brochures, proposals, notes</Note>
        <input type="file" multiple className="hidden" data-dmfile onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; if (f.length) uploadDocs(f); }} />
      </label>
      <div className="flex gap-1.5">
        {([["all", "All"], ["src", "Source files"], ["prop", "Proposals"], ["note", "Notes"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => set({ dtab: k })} className={cx("cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold", dtab === k ? "border-acc bg-acc2 text-accink" : "border-line bg-card")}>{l}</button>
        ))}
      </div>
      <div>
        {shown.map(([x, i]) => (
          <div key={i} className="dfile flex items-center gap-3 border-b border-line py-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-acc2 text-[10px] font-bold text-accink">{ext(x.t).slice(0, 3).toUpperCase() || "FILE"}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px]">{x.l ? <a href={x.l} target="_blank" rel="noopener">{x.t}</a> : x.t}</div>
              <Note>Uploaded by {String(x.by || s.me || "").split("@")[0]} · {fdt(x.at)}</Note></div>
            <IBtn aria-label="Remove from this list" title="Remove from this list (the file stays in Drive)" onClick={() => removeDoc(i)}>⋯</IBtn>
          </div>
        ))}
        {!shown.length && <p className="text-xs text-mut">No documents yet.</p>}
      </div>
      <p className="m-0 text-xs text-mut">Files are stored in Google Drive ({DRIVE_ROOT_LABEL} / {name}). Removing one here only takes it off this list.</p>
      <div className="mt-auto">
        <button className="block w-full cursor-pointer rounded-lg border-0 bg-transparent px-2 py-2.5 text-left hover:bg-soft" onClick={() => set({ mgo: !mgo })}>Merge with another company</button>
        {mgo && (
          <div className="py-2">
            <input type="text" list="colist" id="mg_t" value={mg} placeholder="Start typing a company name" onChange={(e) => set({ mg: e.target.value })} />
            <datalist id="colist">{names.map((n) => <option key={n} value={n} />)}</datalist>
            <Btn sm pri className="mt-2" onClick={mergeCompany}>Merge into that company</Btn>
          </div>
        )}
        {merged.map(([a]) => <div key={a} className="px-1 py-1.5 text-xs text-mut">Merged in: {a} <Btn sm onClick={() => unmerge(a)}>Undo</Btn></div>)}
        <button className="block w-full cursor-pointer rounded-lg border-0 bg-transparent px-2 py-2.5 text-left hover:bg-soft"
          onClick={() => download(slug(name) + "-contacts.csv", toCSV(rows))}>Export this company (CSV)</button>
        <button className="block w-full cursor-pointer rounded-lg border-0 bg-transparent px-2 py-2.5 text-left text-warn hover:bg-soft" data-arch onClick={toggleArchive}>
          {loc.arch[K] ? "Restore from archive" : "Archive company"}</button>
      </div>
    </Drawer>
  );
}

export function Company() {
  const s = useApp();
  const { ALL, CP, LIST, loc, co, menu, src, editcp, ac } = s;
  const set = useApp.setState;
  const ck = ckey(co), K = mkKey(loc, ck), key = pkey(CP, co) || ck, p = CP[key];
  const rows = ALL.filter((r) => mkKey(loc, ckey(r[4])) === K);
  const z = loc.size[K] || {};
  const back = <Btn sm className="mb-3.5" onClick={() => set({ v: "home", editcp: false, menu: false, src: false })}>← Back</Btn>;
  if (editcp) return <EditProfile name={co} p={p || { name: co }} size={z} rows={rows} />;

  const name = p?.name || co;
  const ini = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "CO";
  const cc: Record<string, number> = {};
  rows.forEach((r) => { if (r[5]) cc[r[5]] = (cc[r[5]] || 0) + 1; });
  const cities = Object.entries(cc).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const sts = [...new Set(rows.map((r) => r[6]).filter(Boolean))];
  const seg = KIND_LABEL[coKind(p)] || "";
  const site = p?.site ? <a href={/^https?:\/\//i.test(p.site) ? p.site : "https://" + p.site} target="_blank" rel="noopener">{p.site}</a> : null;
  const sub = [seg, [cities[0], sts[0]].filter(Boolean).join(", ")].filter(Boolean);
  const ls: Record<string, number> = {};
  rows.forEach((r) => (ls[r[10]] = (ls[r[10]] || 0) + 1));
  const lsE = Object.entries(ls).sort((a, b) => (LIST[a[0]]?.at || 0) - (LIST[b[0]]?.at || 0));
  const std = String(p?.std || "").split(/[;,]/).map((x) => x.trim()).filter(Boolean);
  const synced = loc.crm.co[K];
  const acts = loc.act[K] || [];
  const listNames = lsE.slice(0, 2).map(([id]) => LIST[id]?.name || id).join(", ") || "—";
  const fx: [string, ReactNode][] = [
    ["Company type", "Developer"], ["Head office", p?.loc || cities[0] || "—"], ["Size", z.emp ? z.emp + " people" : "—"],
    ["Operating in", cities.slice(0, 4).join(", ") || "—"], ["Data source", listNames], ["Verified by", "—"], ["CRM record", "—"], ["CRM owner", "—"],
    ["CRM sync", synced ? <><span className="text-ok">●</span> In sync · {ftm(synced)}</> : "Not synced"],
    ...(z.sq ? [["Built-up area", num(z.sq).toLocaleString("en-IN") + " sq ft"] as [string, ReactNode]] : []),
    ...PF.filter(([k]) => !["site", "loc", "std"].includes(k) && p?.[k]).map(([k, l]) => [l, p![k]] as [string, ReactNode]),
  ];
  const nco = new Set(ALL.map((r) => mkKey(loc, ckey(r[4]))).filter(Boolean)).size;
  const miss = ALL.filter((r) => !r[1] && !r[2]).length;
  const lu = Math.max(0, ...Object.values(LIST).map((l) => l.at || 0));
  const snap: [string, ReactNode, boolean?][] = [
    ["Accounts", nco], ["Contacts", ALL.length], ["Verified records", "—", true], ["Missing contact info", miss], ["Last updated", lu ? fdt(lu) : "—"],
  ];
  const dis = "pointer-events-none opacity-50 grayscale";
  return (
    <>
      {back}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[22px] font-bold">Developers · Snapshot</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          {[["State", sts[0]], ["City", cities[0]], ["Segment", seg]].map(([l, v]) => <span key={l} className="rounded-full border border-line bg-card px-3 py-1">{l}: {v || "All"}</span>)}
        </div>
      </div>
      <div className="mb-[18px] grid grid-cols-2 gap-3 md:grid-cols-5">
        {snap.map(([l, v, d]) => <div key={l} className={cx("rounded-xl border border-line bg-card p-4", d && dis)}><span className="text-[12.5px] text-mut">{l}</span><b className="mt-1 block text-[22px] font-bold">{v}</b></div>)}
      </div>
      <div className="grid gap-[18px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="relative">
          <div className="mb-4 flex flex-wrap items-center gap-3.5">
            <div aria-hidden className="flex size-12 items-center justify-center rounded-xl bg-acc text-base font-bold text-white">{ini}</div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold tracking-wider text-mut uppercase">Company intel</div>
              <h2 className="m-0 text-lg font-semibold">{name}</h2>
              <div className="text-xs text-mut">{sub.length || site ? <>{sub.join(" · ")}{site && <> {sub.length ? "· " : ""}{site}</>}</> : "No location yet"}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <IBtn info on={src} aria-label="Where this record came from" aria-expanded={src} onClick={() => set({ src: !src })}>i</IBtn>
              <Btn title="Dummy sync: nothing is sent anywhere yet" data-crmco onClick={() => crmSyncCompanies([K], rows.map((r) => r[8]))}><Icon d={IC.sync} size={16} />Sync to CRM</Btn>
              <Btn onClick={() => set({ editcp: true })}>Edit</Btn>
              <IBtn aria-label="More: documents and actions" onClick={() => set({ menu: true })}>⋯</IBtn>
            </div>
            {src && (
              <div role="dialog" aria-label="Where this record came from" className="pop2 absolute top-20 right-5 z-10 w-80 rounded-xl border border-line bg-card p-4 shadow-lg">
                <div className="mb-2 flex items-center justify-between"><b>Where this record came from</b><IBtn aria-label="Close" onClick={() => set({ src: false })}>×</IBtn></div>
                {([["Source file", lsE.map(([id]) => LIST[id]?.name || id).join(", ") || "—"], ["Row in file", "—"], ["Collected via", lsE.length ? "Imported list" : "—"]] as const).map(([l, v]) => (
                  <div key={l} className="flex justify-between gap-3 border-b border-line py-1.5 text-[13px] last:border-0"><Note>{l}</Note><b className="font-medium">{v}</b></div>
                ))}
                <p className="mt-2.5 mb-0 text-xs text-mut">Each contact keeps its own source too.</p>
              </div>
            )}
          </div>
          {(p as any)?.leaders?.length > 0 && <p className="mb-3 text-sm"><span className="text-xs text-mut">Leadership</span><br /><b className="font-semibold">{(p as any).leaders.slice(0, 6).map((x: any) => (x.r ? `${x.n} (${x.r})` : x.n)).join(", ")}</b></p>}
          <div className="facts mb-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            {fx.map(([l, v]) => <div key={l}><div className="text-xs text-mut">{l}</div><b className="font-semibold">{v}</b></div>)}
          </div>
          <h3 className="mb-2.5 text-sm font-semibold">Sustainability evidence</h3>
          <div className="mb-4 flex flex-wrap gap-2">{std.map((x) => <Tag key={x} tone="g">{x}</Tag>)}{!std.length && <Note>None recorded yet.</Note>}</div>
          <div className={dis}><h3 className="mb-2.5 text-sm font-semibold">Projects</h3>
            <Table head={["Project", "City", "Stage", "Green rating"]}><Empty cols={4}>No project data yet</Empty></Table></div>
          <div className={cx("mt-4", dis)}><div className="mb-1.5 flex justify-between"><h3 className="m-0 text-sm font-semibold">In the news · from Signals</h3><Note>Open in Signals</Note></div><Note>No linked headlines yet.</Note></div>
        </Card>

        <div>
          <Card>
            <CardHead title={<>Contacts <Note>({rows.length})</Note></>}>
              <IBtn aria-label="Refresh" onClick={refresh}><Icon d={IC.sync} size={16} /></IBtn>
              <Btn pri onClick={() => set({ addc: true, ad: {}, am: "" })}>+ Add contact</Btn>
            </CardHead>
            <Table head={["Name", "Reach", "Status"]}>
              {rows.slice(0, 200).map((r) => (
                <tr key={r[8]}><td><button data-cedit={r[8]} className="cursor-pointer border-0 bg-transparent p-0 text-left font-bold whitespace-nowrap text-ink hover:text-accink" onClick={() => useApp.setState({ edit: r[8], v: "contacts", ccompany: r[4], cq: "", cstate: "", menu: false, src: false })}>{r[0] || "—"}</button><div className="text-xs text-mut">{r[3]}</div></td>
                  <td>{r[1] || "—"}<div className="text-xs text-mut">{r[2]}</div></td><td>{status(r)}</td></tr>
              ))}
              {!rows.length && <Empty cols={3}>No contacts yet.</Empty>}
            </Table>
          </Card>
          <CompanyNews name={name} />
          <Card dis><h2 className="mt-0 text-base font-semibold">Linked firms</h2><Note>No linked architects or consultants yet.</Note></Card>
          <Card>
            <h2 className="mt-0 text-base font-semibold">Activity</h2>
            {acts.map((x, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-line py-2">
                <Note className="min-w-[76px]">{fdt(x.at)}</Note><span className="flex-1">{x.type}: {x.txt}</span>
                <IBtn aria-label="Remove" className="!size-7" onClick={() => delActivity(i)}>×</IBtn></div>
            ))}
            {!acts.length && <Note>Nothing logged yet.</Note>}
            <div className="mt-3 flex gap-2">
              <select aria-label="Type" className="!w-28" value={ac.type} onChange={(e) => set({ ac: { ...ac, type: e.target.value } })}>
                {["Email", "Call", "Meeting", "Note"].map((x) => <option key={x}>{x}</option>)}</select>
              <input type="text" id="ac_txt" value={ac.txt} placeholder="What happened?" onChange={(e) => set({ ac: { ...ac, txt: e.target.value } })}
                onKeyDown={(e) => e.key === "Enter" && addActivity()} />
              <Btn onClick={addActivity}>Add</Btn>
            </div>
          </Card>
        </div>
      </div>
      {menu && <DocsDrawer name={name} K={K} rows={rows} />}
    </>
  );
}
