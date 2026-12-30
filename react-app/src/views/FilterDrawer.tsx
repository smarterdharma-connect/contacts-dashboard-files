// Filter panel: every metric, and whether the list is companies or contacts.
import { useApp } from "../store";
import { SQB, EMB, KIND_LABEL, emptyFilters, type Company, type Filters, type Row } from "../lib/model";
import { Btn, Drawer, IBtn, Note, Select, Seg } from "../ui";

export function FilterDrawer({ states, cityList, rows, cos }: { states: string[]; cityList: [string, number][]; rows: Row[]; cos: Company[] }) {
  const { of: f, mst, city, by, CP, LIST, roles } = useApp();
  const set = useApp.setState;
  const close = () => set({ fdr: false });
  const setF = (k: keyof Filters, v: string) => set({ of: { ...f, [k]: v }, cpg: 0 });
  const stds = [...new Set(Object.values(CP).flatMap((q) => String(q.std || "").split(/[;,]/).map((x) => x.trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b));
  const yn: [string, string][] = [["yes", "Yes"], ["no", "No"]];
  const L = (t: string) => <h3 className="mb-2.5 text-sm font-semibold">{t}</h3>;
  const fld = (id: string, label: string, el: React.ReactNode) => <div><label htmlFor={id}>{label}</label>{el}</div>;
  return (
    <Drawer label="Filters" onClose={close}>
      <div className="flex items-center justify-between"><h2 className="m-0 text-lg font-semibold">Filters</h2><IBtn aria-label="Close" onClick={close}>×</IBtn></div>
      <div>
        <label>Filter by</label>
        <Seg label="Filter by" value={by} options={[["co", "Companies"], ["ct", "Contacts"]]} onChange={(x) => set({ by: x as any, cpg: 0 })} />
        <p className="mt-2 mb-0 text-xs text-mut">{by === "co"
          ? "Build a list of companies, for example for a campaign that goes to the company."
          : "Build a list of people, for example only architects at certified companies."}</p>
      </div>
      <div>{L("Location")}
        <div className="grid gap-3">
          {fld("fd_st", "State", <select id="fd_st" value={mst} onChange={(e) => set({ mst: e.target.value, city: "", cpg: 0 })}><option value="">All of India</option>{states.map((x) => <option key={x}>{x}</option>)}</select>)}
          {fld("fd_city", "City / area", <select id="fd_city" value={city} onChange={(e) => set({ city: e.target.value, cpg: 0 })}><option value="">All areas</option>{cityList.map((x) => x[0]).sort().map((x) => <option key={x}>{x}</option>)}</select>)}
        </div></div>
      <div>{L("Company")}
        <div className="grid gap-3">
          {fld("fd_sus", "Sustainability intent", <Select id="fd_sus" any="Any" value={f.sus} options={[["yes", "Certified"], ["no", "No signal"]]} onChange={(x) => setF("sus", x)} />)}
          {fld("fd_std", "Standard followed", <Select id="fd_std" any="Any" value={f.std} options={stds.map((x) => [x, x] as [string, string])} onChange={(x) => setF("std", x)} />)}
          {fld("fd_type", "Project type", <Select id="fd_type" any="All" value={f.type} options={Object.entries(KIND_LABEL)} onChange={(x) => setF("type", x)} />)}
          <div className="grid grid-cols-2 gap-3">
            {fld("fd_sq", "Built-up area (sq ft)", <Select id="fd_sq" any="Any size" value={f.sq} options={SQB.slice(1)} onChange={(x) => setF("sq", x)} />)}
            {fld("fd_emp", "Company size", <Select id="fd_emp" any="Any size" value={f.emp} options={EMB.slice(1)} onChange={(x) => setF("emp", x)} />)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {fld("fd_crm", "In CRM", <Select id="fd_crm" any="Any" value={f.crm} options={yn} onChange={(x) => setF("crm", x)} />)}
            {fld("fd_prof", "Has company profile", <Select id="fd_prof" any="Any" value={f.prof} options={yn} onChange={(x) => setF("prof", x)} />)}
          </div>
        </div></div>
      <div>{L("Contacts")}
        <div className="grid gap-3">
          {fld("fd_role", "Job role", <Select id="fd_role" any="All roles" value={f.role} options={roles.cats.map((x) => [x, x] as [string, string])} onChange={(x) => setF("role", x)} />)}
          {fld("fd_cst", "Contact details", <Select id="fd_cst" any="Any" value={f.cst} onChange={(x) => setF("cst", x)}
            options={[["em", "Has an email"], ["corp", "Has a corporate email"], ["ph", "Has a mobile number"], ["noem", "No email"]]} />)}
          {fld("fd_src", "Imported list", <Select id="fd_src" any="All lists" value={f.src} options={Object.keys(LIST).map((x) => [x, LIST[x]?.name || x] as [string, string])} onChange={(x) => setF("src", x)} />)}
          <label className="m-0 flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="size-4" checked={!!f.cxo} onChange={(e) => setF("cxo", e.target.checked ? "1" : "")} /> CXO level only</label>
        </div></div>
      <div className="sticky -bottom-6 mt-auto -mx-6 flex flex-wrap items-center justify-between gap-2 border-t border-line bg-card px-6 py-4">
        <b>{cos.length} companies · {rows.length} contacts match</b>
        <div className="flex gap-2">
          <Btn onClick={() => set({ of: emptyFilters(), mst: "", city: "", cpg: 0 })}>Reset all</Btn>
          <Btn pri onClick={close}>Show {by === "co" ? cos.length + " companies" : rows.length + " contacts"}</Btn>
        </div>
      </div>
      <Note className="hidden">.</Note>
    </Drawer>
  );
}
