// Page shell: sidebar, top bar, and the active screen.
import { useEffect } from "react";
import { useApp, boot, signOut, refresh, backupNow } from "./store";
import { Auth } from "./components/Auth";
import { Search } from "./components/Search";
import { Overview } from "./views/Overview";
import { Company } from "./views/Company";
import { SignalsView } from "./views/Signals";
import { ContactsView, ListsView, ImportView, ExportView, TeamView, PersonasView } from "./views/Admin";
import { CampaignModal, AddContactModal } from "./views/Modals";
import { Icon, IC, cx } from "./ui";
import type { Screen } from "./store";

const TITLES: Record<Screen, string> = {
  home: "Overview", lists: "Lists", import: "Import", export: "Export", team: "Team", personas: "Personas", signals: "Signals", contacts: "Contacts", company: "Company profile",
};
const HINTS: Partial<Record<Screen, string>> = {
  signals: "Real estate news for Karnataka and Maharashtra from ET Realty and Google News, matched to your developers.",
  contacts: "Search, filter and open any contact.",
  lists: "Every import is saved as a list. Delete an old list before importing its replacement.",
  import: "Upload a CSV or Excel file. You see a preview before anything is saved.",
  export: "Choose filters, then download a file or open it in Google Sheets.",
  team: "People who can sign in, plus backups.",
  personas: "The job titles that decide each contact’s persona.",
};

function Nav({ k, label, on, icon }: { k?: Screen; label: string; on?: boolean; icon?: string }) {
  const base = "flex min-h-[42px] w-full items-center gap-2.5 rounded-lg border-0 px-3 py-2.5 text-left text-sm";
  if (!k) return <button disabled title="Coming soon" className={cx(base, "cursor-not-allowed bg-transparent text-slate-700 opacity-45 grayscale")}>{icon && <Icon d={icon} />}{label}</button>;
  return <button data-v={k} aria-current={on ? "page" : undefined} onClick={() => useApp.setState({ v: k, msg: "", menu: false, src: false, editcp: false, edit: null, cstate: "", ccompany: "", cq: "" })}
    className={cx(base, "cursor-pointer", on ? "bg-acc2 font-semibold text-accink" : "bg-transparent text-slate-700 hover:bg-soft")}>{icon && <Icon d={icon} />}{label}</button>;
}
const Sec = ({ children }: { children: string }) => <div className="px-3 pt-3.5 pb-1 text-[11px] font-semibold tracking-wider text-mut uppercase">{children}</div>;

export default function App() {
  const s = useApp();
  const { me, v, isOwner, busy, bkbusy, msg, addc, camp, ready } = s;
  useEffect(() => { boot(); }, []);
  if (!me) return ready ? <Auth /> : null;
  const dev = v === "home" || v === "company";
  const body = v === "signals" ? <SignalsView /> : v === "home" ? <Overview /> : v === "company" ? <Company /> : v === "contacts" ? <ContactsView /> : v === "lists" ? <ListsView />
    : v === "import" ? <ImportView /> : v === "export" ? <ExportView /> : v === "personas" ? <PersonasView /> : <TeamView />;
  const crumb = v === "signals" ? <b>Signals</b> : v === "company"
    ? <><button onClick={() => useApp.setState({ v: "home" })}>Database</button> › <button onClick={() => useApp.setState({ v: "home" })}>Developers</button> › <b>{s.co}</b></>
    : dev ? <><button onClick={() => useApp.setState({ v: "home" })}>Database</button> › <b>Developers</b></>
    : <><button onClick={() => useApp.setState({ v: "home" })}>Database</button> › <b>{TITLES[v]}</b></>;
  return (
    <div className="grid min-h-screen grid-cols-[232px_1fr]">
      <aside aria-label="Main" className="sticky top-0 flex h-screen flex-col gap-0.5 overflow-auto border-r border-line bg-card px-3.5 py-[22px]">
        <div className="flex items-center gap-2.5 px-2 pb-[18px] text-base font-bold">
          <i className="flex size-8 items-center justify-center rounded-lg bg-acc text-[13px] font-bold text-white not-italic">MH</i>Marketing Hub</div>
        <Nav label="Home" icon={IC.home} />
        <Sec>Modules</Sec>
        <Nav k="signals" label="Signals" icon={IC.signals} on={v === "signals"} />
        <button data-v="home" onClick={() => useApp.setState({ v: "home" })} className={cx("flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 px-3 py-2.5 text-left text-sm", v === "signals" ? "bg-transparent text-slate-700 hover:bg-soft" : "bg-acc2 font-semibold text-accink")}><Icon d={IC.db} />Database</button>
        <Nav label="Marketing repo" icon={IC.folder} /><Nav label="Knowledge" icon={IC.book} />
        <Sec>Databases</Sec>
        <Nav k="home" label="Developers" on={dev} />
        <Nav label="Architects & consultants" /><Nav label="IGBC APs" />
        <Sec>Tools</Sec>
        {(["contacts", "lists", "import", "export", "team", "personas"] as Screen[]).map((k) => <Nav key={k} k={k} label={TITLES[k]} on={v === k} />)}
        <div className="flex-1" />
        {isOwner && <button data-backup disabled={bkbusy} onClick={backupNow} className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-soft disabled:opacity-45"><Icon d={IC.up} />{bkbusy ? "Backing up…" : "Back up to Drive"}</button>}
        <button data-refresh onClick={refresh} className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-soft"><Icon d={IC.sync} />{busy ? "Refreshing…" : "Refresh"}</button>
        <button data-out onClick={signOut} className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-soft"><Icon d={IC.out} />Sign out</button>
        <div className="px-3 py-1 text-xs text-mut">{me}{isOwner ? " · owner" : " · admin"}</div>
      </aside>
      <main className="min-w-0 pb-12">
        <div className="mb-[22px] flex flex-wrap items-center gap-3.5 border-b border-line bg-card px-7 py-3.5">
          <div className="min-w-[220px] flex-1 text-[13px] text-mut [&_b]:text-ink [&_button]:cursor-pointer [&_button]:border-0 [&_button]:bg-transparent [&_button]:p-0 [&_button]:text-mut">{crumb}</div>
          <Search />
        </div>
        <div className="max-w-[1320px] px-7">
          {!dev && <><h1 className="m-0 mb-1.5 text-[22px] font-bold">{TITLES[v]}</h1><p className="mt-0 mb-4 text-xs text-mut">{HINTS[v]}</p></>}
          {v !== "lists" && v !== "import" && msg && <p role="status" className="text-xs text-mut">{msg}</p>}
          {body}
        </div>
      </main>
      {addc && <AddContactModal />}
      {camp && <CampaignModal />}
    </div>
  );
}
