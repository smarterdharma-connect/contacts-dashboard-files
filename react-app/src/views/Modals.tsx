// Plan-a-campaign and add-contact forms.
import { useApp, saveCampaign, addContact } from "../store";
import { CHANNELS, COLS, SAMPLE, download, sampleXlsx } from "../lib/model";
import { Btn, Field, Modal, Note, Icon, IC } from "../ui";

export function CampaignModal() {
  const { cf: c, cm } = useApp();
  const set = useApp.setState;
  const up = (k: string, v: string) => set({ cf: { ...c, [k]: v } });
  const inp = (k: string, label: string, ph = "") => (
    <Field label={label}><input type="text" id={"cf_" + k} value={c[k] ?? ""} placeholder={ph} onChange={(e) => up(k, e.target.value)} /></Field>
  );
  return (
    <Modal title="Plan a campaign" sub="Shared with your team" onClose={() => set({ camp: false })}
      foot={<><Btn onClick={() => set({ camp: false })}>Cancel</Btn><Btn pri onClick={saveCampaign}>Save campaign</Btn></>}>
      <div className="p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Campaign name *"><input type="text" id="cf_name" value={c.name ?? ""} onChange={(e) => up("name", e.target.value)} /></Field>
          <Field label="Channel"><select id="cf_ch" value={c.ch || "Email"} onChange={(e) => up("ch", e.target.value)}>{CHANNELS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Date"><input type="date" id="cf_at" value={c.at ?? ""} onChange={(e) => up("at", e.target.value)} /></Field>
          <Field label="Status"><select id="cf_st" value={c.status || "scheduled"} onChange={(e) => up("status", e.target.value)}>
            <option value="scheduled">Scheduled</option><option value="sent">Already sent</option></select></Field>
          {inp("aud", "Audience", "e.g. Karnataka developers")}{inp("sent", "Sent (count)")}{inp("opened", "Opened (count)")}{inp("replied", "Replied (count)")}
        </div>
        <p className="mt-3 mb-0 text-warn">{cm}</p>
      </div>
    </Modal>
  );
}

export function AddContactModal() {
  const { ad: a, am, v, co } = useApp();
  const set = useApp.setState;
  const inCo = v === "company";
  const up = (k: string, val: string) => set({ ad: { ...a, [k]: val } });
  const inp = (k: string, label: string, type: string, ph: string) => (
    <Field label={label}><input type={type} id={"ad" + k} value={a[k] || ""} placeholder={ph} onChange={(e) => up(k, e.target.value)} /></Field>
  );
  const sel = (k: string, label: string, opts: string[], d: string) => (
    <Field label={label}><select id={"ad" + k} value={a[k] || d} onChange={(e) => up(k, e.target.value)}>{opts.map((x) => <option key={x}>{x}</option>)}</select></Field>
  );
  const close = () => set({ addc: false, ad: {}, am: "" });
  return (
    <Modal wide title="Add contact" sub={inCo ? "To " + co : "Saved to the list “Added by hand”"} onClose={close}
      foot={<><Btn onClick={close}>Cancel</Btn><Btn data-addsave="2" onClick={() => addContact(true)}>Save and add another</Btn><Btn pri data-addsave="1" onClick={() => addContact(false)}>Save contact</Btn></>}>
      <div className="grid gap-6 p-6 md:grid-cols-[1.4fr_1fr]">
        <div>
          <h3 className="mb-3 text-sm font-semibold">Add one person</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {inp("0", "Full name *", "text", "e.g. Priya Sharma")}{inp("3", "Job title", "text", "e.g. Head, Sustainability")}
            {sel("br", "Role in buying", ["Decision maker", "Influencer", "Evaluator", "User", "Gatekeeper"], "Decision maker")}
            {sel("dept", "Department", ["Projects", "Sustainability", "Design", "Procurement", "MEP / Engineering", "Management", "Marketing"], "Projects")}
            {inp("1", "Work email", "email", "name@company.com")}{inp("2", "Phone", "tel", "+91")}
            {inp("li", "LinkedIn profile", "text", "linkedin.com/in/…")}{inp("5", "City", "text", "e.g. Bengaluru")}
            {!inCo && inp("4", "Company", "text", "Company name")}
            {sel("src", "Source", ["Manual entry", "Event", "Referral", "Website"], "Manual entry")}
            {sel("st", "Status", ["To verify", "Verified", "Do not contact"], "To verify")}
          </div>
          <label htmlFor="adnt" className="mt-3.5">Notes</label>
          <textarea id="adnt" rows={3} value={a.nt || ""} placeholder="Where you met, what they care about…" onChange={(e) => up("nt", e.target.value)} />
          <p className="mt-3 mb-0 text-warn">{am}</p>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-sm font-semibold">Or import many</h3>
          <p className="m-0 text-xs text-mut">Fill in our template so the columns match, then upload it. Each row becomes a contact.</p>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => download("contacts-sample.csv", [COLS, SAMPLE].map((r) => r.map((v) => `"${v}"`).join(",")).join("\r\n"))}><Icon d={IC.dl} size={16} />Sample CSV</Btn>
            <Btn onClick={sampleXlsx}><Icon d={IC.dl} size={16} />Sample XLSX</Btn>
          </div>
          <button onClick={() => { close(); set({ v: "import" }); }} className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line bg-soft p-5 text-center hover:border-acc">
            <Icon d={IC.up} size={22} /><b>Upload filled file</b><Note>.csv or .xlsx</Note></button>
          <div className="text-xs text-mut"><b className="text-ink">Template columns</b><br />{COLS.join(", ")}</div>
        </div>
      </div>
    </Modal>
  );
}
