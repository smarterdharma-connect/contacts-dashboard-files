// Contacts, Lists, Import, Export, Team and Personas screens.
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useApp, saveContactEdit, deleteContact, toggleSel, moveSelected, readBookFile, importBook, deleteList, readPreview, confirmImport, addUser, removeUser, backupNow, savePersonas, refresh } from "../store";
import { fmt, toCSV, download, COLS, type Row } from "../lib/model";
import { PERSONAS_DEFAULT, type Persona } from "../lib/personas";
import { Btn, Card, CardHead, Note, Tag, Table, Empty, Pager, PerPage, Field, Select } from "../ui";

const names = (a: string[]) => a.map((x) => [x, x] as [string, string]);

export function ContactsView() {
  const { ALL, LIST, roles, cq, ccompany, cstate, edit, sel, isOwner, msg } = useApp();
  const set = useApp.setState;
  const [f, setF] = useState({ q: cq, city: "", cat: "", company: ccompany, list: "" });
  const [pg, setPg] = useState(0), [per, setPer] = useState(200), [to, setTo] = useState("Maharashtra");
  const up = (k: string, v: string) => { setF({ ...f, [k]: v }); setPg(0); };
  const base = useMemo(() => ALL.filter((r) => !cstate || r[6] === cstate), [ALL, cstate]);
  const rows = useMemo(() => {
    const q = f.q.toLowerCase();
    return base.filter((r) => (!f.city || r[5] === f.city) && (!f.cat || r[7] === f.cat) && (!f.list || r[10] === f.list)
      && (!f.company || r[4].toLowerCase().includes(f.company.toLowerCase()))
      && (!q || (r[0] + " " + r[1] + " " + r[3] + " " + r[4]).toLowerCase().includes(q)));
  }, [base, f]);
  const cities = [...new Set(base.map((r) => r[5]).filter(Boolean))].sort() as string[];
  const pages = Math.max(1, Math.ceil(rows.length / per)), p = Math.min(pg, pages - 1);
  const ed = edit ? ALL.find((r) => r[8] === edit) : null;
  return (
    <>
      {cstate && <Card><b>Showing only contacts in “{cstate}”.</b> <Btn sm onClick={() => set({ cstate: "" })}>Show all</Btn></Card>}
      {!cstate && ALL.some((r) => r[6] === "Unknown") && (
        <Card className="border-l-4 !border-l-warn"><b>{ALL.filter((r) => r[6] === "Unknown").length} contacts have no state.</b>{" "}
          <Btn sm pri data-unk onClick={() => { set({ cstate: "Unknown", sel: new Set() }); setPg(0); }}>Review and move them</Btn></Card>
      )}
      {ed && <EditContact key={ed[8]} row={ed} />}
      <Card><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Search"><input type="text" value={f.q} placeholder="Name, email, title, company" onChange={(e) => up("q", e.target.value)} /></Field>
        <Field label="City"><Select any="All" value={f.city} options={names(cities)} onChange={(v) => up("city", v)} /></Field>
        <Field label="Job role"><Select any="All" value={f.cat} options={names(roles.cats)} onChange={(v) => up("cat", v)} /></Field>
        <Field label="Company"><input type="text" value={f.company} placeholder="Contains…" onChange={(e) => up("company", e.target.value)} /></Field>
        <Field label="List"><Select any="All" value={f.list} options={Object.keys(LIST).map((x) => [x, LIST[x].name] as [string, string])} onChange={(v) => up("list", v)} /></Field>
      </div></Card>
      <Card>
        <b>Move contacts to a state.</b> Tick contacts below, or{" "}
        <Btn sm onClick={() => set({ sel: new Set(rows.map((r) => r[8])) })}>select all matching</Btn>{" "}
        <Btn sm onClick={() => set({ sel: new Set() })}>clear</Btn>. Selected: <b data-selc>{sel.size}</b>
        <div className="mt-2.5 grid items-end gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="Move selected to state"><input type="text" id="bm_to" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Btn pri data-bmove onClick={() => moveSelected(to)}>Move selected</Btn>
        </div>
        {msg && <p className="mb-0 text-xs text-mut">{msg}</p>}
      </Card>
      <Card>
        <CardHead title={<><b>{rows.length}</b> contacts</>} sub={`page ${p + 1}`}>
          <PerPage value={per} onChange={(n) => { setPer(n); setPg(0); }} />
          <Btn onClick={() => useApp.setState({ addc: true, ad: {}, am: "" })}>+ Add contact</Btn>
        </CardHead>
        <Table head={["", "Name", "Email", "Job title", "Company", "City", "Role", "Phone", ""]}>
          {rows.slice(p * per, p * per + per).map((r: Row) => (
            <tr key={r[8]}>
              <td><input type="checkbox" className="size-4" data-sel={r[8]} checked={sel.has(r[8])} onChange={(e) => toggleSel(r[8], e.target.checked)} /></td>
              <td>{r[0]}</td><td>{r[1]}</td><td>{r[3]}</td><td>{r[4]}</td><td>{r[5]}</td><td><Tag>{r[7]}</Tag></td><td>{r[2]}</td>
              <td className="whitespace-nowrap">
                <Btn sm data-edit={r[8]} onClick={() => set({ edit: r[8] })}>Edit</Btn>{" "}
                <DelBtn disabled={!isOwner} onConfirm={() => deleteContact(r[8])} />
              </td>
            </tr>
          ))}
          {!rows.length && <Empty cols={9}>No contacts match.</Empty>}
        </Table>
        <Pager page={p} pages={pages} per={per} total={rows.length} onPage={setPg} />
      </Card>
    </>
  );
}

function DelBtn({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const [sure, setSure] = useState(false);
  return <Btn sm del disabled={disabled} title={disabled ? "Only the owner can delete" : ""} onClick={() => (sure ? onConfirm() : setSure(true))}>{sure ? "Confirm?" : "Delete"}</Btn>;
}

function EditContact({ row }: { row: Row }) {
  const { roles } = useApp();
  const [v, setV] = useState<string[]>(() => row.slice(0, 8).map(String));
  const up = (i: number, x: string) => setV(v.map((y, j) => (j === i ? x : y)));
  return (
    <Card>
      <h2 className="mt-0 text-base font-semibold">Edit contact</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([["Name", 0], ["Email", 1], ["Phone", 2], ["Designation", 3], ["Company", 4], ["City", 5], ["State", 6]] as const).map(([l, i]) => (
          <Field key={i} label={l}><input type="text" id={"e" + i} value={v[i]} onChange={(e) => up(i, e.target.value)} /></Field>
        ))}
        <Field label="Role"><Select value={v[7]} options={names(roles.cats)} onChange={(x) => up(7, x)} /></Field>
      </div>
      <p className="mb-0 flex gap-2"><Btn pri data-save onClick={() => saveContactEdit(v)}>Save</Btn><Btn onClick={() => useApp.setState({ edit: null })}>Cancel</Btn></p>
    </Card>
  );
}

export function ListsView() {
  const { LIST, isOwner, msg } = useApp();
  const ls = Object.values(LIST).sort((a, b) => b.at - a.at);
  return (
    <>
      {msg && <p className="text-xs text-mut">{msg}</p>}
      <Card>
        <h2 className="mt-0 text-base font-semibold">Imported lists</h2>
        <Table head={["List name", "Added", "Contacts", ""]}>
          {ls.map((l) => (
            <tr key={l.id}><td>{l.name}</td><td>{fmt(l.at)}</td><td>{l.n}</td>
              <td><Btn sm del disabled={!isOwner} title={isOwner ? "" : "Only the owner can delete"} onClick={() => confirm(`Delete “${l.name}” and its ${l.n} contacts?`) && deleteList(l.id)}>Delete list</Btn></td></tr>
          ))}
          {!ls.length && <Empty cols={4}>No lists yet.</Empty>}
        </Table>
      </Card>
    </>
  );
}

export function ImportView() {
  const { preview: p, msg } = useApp();
  const [name, setName] = useState("");
  return (
    <>
      <BookCard />
      <Card>
        <h2 className="mt-0 text-base font-semibold">Import contacts from a single tab</h2>
        <p className="text-xs text-mut">CSV, TSV, TXT or Excel (.xlsx, .xls). First row = headers (Name, Email, Phone, Designation, Company, City, State). For Google Sheets use File → Download → CSV. Each import is saved as its own named list.</p>
        <input type="file" id="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setName(f.name.replace(/\.\w+$/, "")); readPreview(f); } }} />
        <p className="text-warn">{msg}</p>
      </Card>
      {p && (
        <Card>
          <h2 className="mt-0 text-base font-semibold">Preview</h2>
          <label>List name</label><input type="text" id="lname" value={name} onChange={(e) => setName(e.target.value)} />
          <p><b>{p.total}</b> rows in file → <b className="text-ok">{p.recs.length} will be imported</b>, <b className={p.skip.length ? "text-warn" : ""}>{p.skip.length} skipped</b>.</p>
          {p.skip.length > 0 && (
            <>
              <div className="max-h-56 overflow-auto"><Table head={["Name", "Email", "Company", "Reason"]}>
                {p.skip.slice(0, 100).map((s, i) => <tr key={i}>{s.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</Table></div>
              <p><Btn sm onClick={() => download("skipped-rows.csv", [["Name", "Email", "Company", "Reason"], ...p.skip].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n"))}>Download skipped rows</Btn></p>
            </>
          )}
          <div className="flex gap-2"><Btn pri onClick={() => confirmImport(name)}>Import {p.recs.length} contacts</Btn><Btn onClick={() => useApp.setState({ preview: null })}>Cancel</Btn></div>
        </Card>
      )}
    </>
  );
}

export function ExportView() {
  const { ALL, LIST, roles } = useApp();
  const [e, setE] = useState({ state: "", city: "", cat: "", list: "", email: false });
  const rows = ALL.filter((r) => (!e.state || r[6] === e.state) && (!e.city || r[5] === e.city) && (!e.cat || r[7] === e.cat) && (!e.list || r[10] === e.list) && (!e.email || r[1]));
  const states = [...new Set(ALL.map((r) => r[6]))].sort() as string[];
  const cities = [...new Set(ALL.filter((r) => !e.state || r[6] === e.state).map((r) => r[5]).filter(Boolean))].sort() as string[];
  const xlsx = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([COLS, ...rows.map((r) => r.slice(0, 8))]), "Contacts");
    XLSX.writeFile(wb, "contacts.xlsx");
  };
  return (
    <Card>
      <h2 className="mt-0 text-base font-semibold">Export contacts</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="State"><Select any="All" value={e.state} options={names(states)} onChange={(v) => setE({ ...e, state: v, city: "" })} /></Field>
        <Field label="City"><Select any="All" value={e.city} options={names(cities)} onChange={(v) => setE({ ...e, city: v })} /></Field>
        <Field label="Job role"><Select any="All" value={e.cat} options={names(roles.cats)} onChange={(v) => setE({ ...e, cat: v })} /></Field>
        <Field label="List"><Select any="All" value={e.list} options={Object.keys(LIST).map((x) => [x, LIST[x].name] as [string, string])} onChange={(v) => setE({ ...e, list: v })} /></Field>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="size-4" checked={e.email} onChange={(x) => setE({ ...e, email: x.target.checked })} />Only contacts with an email</label>
      <p><b>{rows.length}</b> contacts match. <Btn pri disabled={!rows.length} data-export onClick={() => download("contacts.csv", toCSV(rows))}>Download CSV</Btn> <Btn disabled={!rows.length} onClick={xlsx}>Download Excel</Btn></p>
    </Card>
  );
}

export function TeamView() {
  const { isOwner, US, LG, BK, bkbusy } = useApp();
  const [email, setEmail] = useState("");
  const logins = LG.slice().sort((a, b) => b.data().at - a.data().at).slice(0, 30);
  return (
    <>
      {isOwner && (
        <>
          <Card>
            <h2 className="mt-0 text-base font-semibold">Add a team member</h2>
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
              <Field label="Google email"><input type="email" id="nu_e" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Btn pri data-adduser onClick={() => { addUser(email); setEmail(""); }}>Add member</Btn>
            </div>
            <p className="mb-0 text-xs text-mut">They sign in with that Google account. Send them the website link. Adding them also lets them open the company documents in Drive.</p>
          </Card>
          <Card>
            <h2 className="mt-0 text-base font-semibold">Backup to Google Drive</h2>
            <p className="text-xs text-mut">Saves all contacts, lists, company profiles and team settings as one JSON file, plus every contact as a CSV, into Marketing Hub / Backups in your Google Drive.</p>
            <Btn pri data-backup disabled={bkbusy} onClick={backupNow}>{bkbusy ? "Backing up…" : "Back up now"}</Btn>
            <p className="mb-0 text-xs text-mut">{BK ? <>Last backup: {fmt(BK.at)} by {BK.by} · {(BK.contacts || 0).toLocaleString("en-IN")} contacts · <a href={BK.link} target="_blank" rel="noopener">Open folder in Drive</a></> : "No backup yet."}</p>
          </Card>
          <Card>
            <h2 className="mt-0 text-base font-semibold">Recent logins</h2>
            {logins.map((x) => <div key={x.id} className="flex justify-between border-b border-line py-1.5 last:border-0"><span>✅ <b>{x.data().email}</b> logged in</span><Note>{fmt(x.data().at)}</Note></div>)}
            {!logins.length && <Note>No logins yet.</Note>}
          </Card>
        </>
      )}
      <Card>
        <h2 className="mt-0 text-base font-semibold">Team accounts</h2>
        <Table head={["Email", "Added", ""]}>
          {US.map((u) => <tr key={u.id}><td>{u.data().email}</td><td>{fmt(u.data().at)}</td>
            <td><Btn sm del disabled={!isOwner} title={isOwner ? "" : "Only the owner can remove"} onClick={() => removeUser(u.id)}>Remove</Btn></td></tr>)}
          {!US.length && <Empty cols={3}>No team members yet.</Empty>}
        </Table>
        <p className="mb-0 text-xs text-mut">Removing a member stops them signing in. They keep any Drive access you already gave them until you remove it in Drive.</p>
      </Card>
    </>
  );
}

export function PersonasView() {
  const { PERS } = useApp();
  const [l, setL] = useState<Persona[]>(() => JSON.parse(JSON.stringify(PERS)));
  const mv = (i: number, d: number) => { const a = l.slice(); const [x] = a.splice(i, 1); a.splice(i + d, 0, x); setL(a); };
  return (
    <>
      <p className="text-xs text-mut">Each persona groups contacts by job title. Titles are matched in this order, so keep the most important persona first. One title per line. Titles that match no persona fall back to built-in keyword rules, then Other. Saving re-groups every contact.</p>
      {l.map((p, i) => (
        <Card key={i}>
          <div className="mb-2 flex items-center gap-2">
            <input type="text" aria-label="Persona name" value={p.name} onChange={(e) => setL(l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <Btn sm disabled={!i} onClick={() => mv(i, -1)}>↑</Btn><Btn sm disabled={i === l.length - 1} onClick={() => mv(i, 1)}>↓</Btn>
            <Btn sm del onClick={() => setL(l.filter((_, j) => j !== i))}>Remove</Btn>
          </div>
          <textarea rows={5} aria-label="Titles" value={p.titles.join("\n")} onChange={(e) => setL(l.map((x, j) => (j === i ? { ...x, titles: e.target.value.split("\n") } : x)))} />
        </Card>
      ))}
      <div className="flex gap-2">
        <Btn onClick={() => setL([...l, { name: "New persona", titles: [] }])}>+ Add persona</Btn>
        <Btn onClick={() => setL(JSON.parse(JSON.stringify(PERSONAS_DEFAULT)))}>Reset to default</Btn>
        <Btn pri data-psave onClick={() => savePersonas(l)}>Save personas</Btn>
        <Btn onClick={refresh}>Refresh</Btn>
      </div>
    </>
  );
}

function BookCard() {
  const { book, cmsg, CP } = useApp();
  const kinds: [string, string][] = [["contacts", "Contacts"], ["developers", "Developers (company details)"], ["leadership", "Leadership"], ["skip", "Skip"]];
  return (
    <Card>
      <h2 className="mt-0 text-base font-semibold">Import a Google Sheet with several tabs</h2>
      <p className="text-xs text-mut">Download your Google Sheet as Excel (File → Download → Microsoft Excel .xlsx) and upload it here. Each tab is detected as Contacts, Developers (company details) or Leadership. You can change what each tab is before importing.</p>
      <input type="file" id="mfile" accept=".xlsx,.xls,.ods,.csv,.tsv,.txt" onChange={(e) => { const f = e.target.files?.[0]; if (f) readBookFile(f); }} />
      {book && (
        <>
          <div className="mt-3 overflow-auto"><Table head={["Tab", "Rows", "Use as"]}>
            {book.sheets.map((x, i) => (
              <tr key={i}><td>{x.name}</td><td>{x.n}</td><td>
                <select data-sk={i} value={x.kind} onChange={(e) => useApp.setState({ book: { ...book, sheets: book.sheets.map((y, j) => (j === i ? { ...y, kind: e.target.value as any } : y)) } })}>
                  {kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select></td></tr>
            ))}
          </Table></div>
          <p className="flex gap-2"><Btn pri data-mgo onClick={importBook}>Import selected tabs</Btn><Btn onClick={() => useApp.setState({ book: null })}>Cancel</Btn></p>
        </>
      )}
      <p className="text-xs text-mut">{cmsg}</p>
      <p className="mb-0 text-xs text-mut">{Object.keys(CP).length} company profiles saved.</p>
    </Card>
  );
}
