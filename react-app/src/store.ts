// App state (zustand) and every action that changes data.
import { readBook, sheetKind, toProfiles, toLeaders, mergeP, type Sheet } from "./lib/profiles";
import { create } from "zustand";
import { api, db, setToken, getToken, setExpiredHandler, driveUpload, DRIVE_ROOT_LABEL, type Doc } from "./lib/api";
import { PERSONAS_DEFAULT, type Persona } from "./lib/personas";
import {
  type Row, type ListInfo, type Loc, type Profile, type Filters, type Roles, type Campaign,
  emptyLoc, emptyFilters, defaultRoles, rolesFor, buildData, ckey, pkey, mkKey, geo, classify,
  uid, tc, toRecs, readFile, toCSV, download, ovRows, ovCompanies, type View,
} from "./lib/model";

export type Screen = "home" | "company" | "contacts" | "lists" | "import" | "export" | "team" | "personas" | "signals";

export type AppState = {
  me: string | null; isOwner: boolean; ready: boolean; aerr: string; msg: string; busy: boolean;
  CS: Doc[]; LS: Doc[]; US: Doc[]; LG: Doc[];
  CP: Record<string, Profile>; PERS: Persona[]; roles: Roles;
  ALL: Row[]; LIST: Record<string, ListInfo>; DUP: number; loc: Loc;
  BK: any | null; bkbusy: boolean;
  // screen state
  v: Screen; co: string; city: string; mst: string; of: Filters; by: "co" | "ct"; per: number; cpg: number;
  fdr: boolean; campDet: boolean; camp: boolean; cf: Record<string, string>; cm: string;
  addc: boolean; ad: Record<string, string>; am: string;
  menu: boolean; src: boolean; editcp: boolean; dtab: string; mgo: boolean; mg: string;
  ac: { type: string; txt: string };
  preview: null | { name: string; recs: Row[]; skip: string[][]; total: number };
  cq: string;
  edit: string | null; sel: Set<string>; cstate: string; ccompany: string;
  book: null | { file: string; sheets: Sheet[] }; cmsg: string;
};

const initial = (): AppState => ({
  me: null, isOwner: false, ready: false, aerr: "", msg: "", busy: false,
  CS: [], LS: [], US: [], LG: [], CP: {}, PERS: JSON.parse(JSON.stringify(PERSONAS_DEFAULT)), roles: defaultRoles(),
  ALL: [], LIST: {}, DUP: 0, loc: emptyLoc(), BK: null, bkbusy: false,
  v: "home", co: "", city: "", mst: "", of: emptyFilters(), by: "co", per: 200, cpg: 0,
  fdr: false, campDet: false, camp: false, cf: {}, cm: "", addc: false, ad: {}, am: "",
  menu: false, src: false, editcp: false, dtab: "all", mgo: false, mg: "", ac: { type: "Email", txt: "" },
  preview: null, cq: "",
  edit: null, sel: new Set(), cstate: "", ccompany: "", book: null, cmsg: "",
});

export const useApp = create<AppState>(() => initial());
const get = useApp.getState;
const set = useApp.setState;
export const view = (): View => {
  const s = get();
  return { ALL: s.ALL, of: s.of, mst: s.mst, city: s.city, loc: s.loc, cp: s.CP };
};
export const msg = (m: string) => set({ msg: m });
export async function guard(fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e: any) {
    set({ msg: "Action failed: " + (e.message || e.code || "unknown") });
  }
}

// ---------- shared local data (campaigns, sizes, docs, activity ...) ----------
const LOCKEY = "mh_local_v1";
let LOCREV = 0,
  LOCT: ReturnType<typeof setTimeout> | undefined;
try {
  const x = JSON.parse(localStorage.getItem(LOCKEY) || "{}");
  set({ loc: { ...emptyLoc(), ...x } });
} catch {}
const locCache = () => {
  try {
    localStorage.setItem(LOCKEY, JSON.stringify(get().loc));
  } catch {}
};
async function locPush() {
  if (!get().me) return;
  try {
    LOCREV = Date.now();
    await db.doc("settings/hub").set({ rev: LOCREV, loc: JSON.stringify(get().loc) });
  } catch (e: any) {
    msg("Could not save shared changes: " + (e.message || e));
  }
}
// Change shared data: update state, keep a copy in this browser, send to the database a moment later.
export function updLoc(fn: (l: Loc) => void) {
  const l: Loc = structuredClone(get().loc);
  fn(l);
  set({ loc: l });
  locCache();
  clearTimeout(LOCT);
  LOCT = setTimeout(locPush, 800);
}
function locFromServer(s: Doc) {
  const l = get().loc;
  if (!s.exists) {
    if (Object.keys(l.size).length || l.camp.length || Object.keys(l.docs).length) locPush();
    return;
  }
  const x = s.data();
  if (x.rev === LOCREV) return;
  try {
    LOCREV = x.rev;
    set({ loc: { ...emptyLoc(), ...JSON.parse(x.loc || "{}") } });
    locCache();
  } catch {}
}

// ---------- rows ----------
export function rebuild() {
  const s = get();
  const r = buildData(s.CS, s.LS, s.roles);
  set({ ALL: r.ALL, LIST: r.LIST, DUP: r.DUP });
}
export async function refresh() {
  set({ busy: true });
  try {
    const [a, b, c] = await Promise.all([
      db.collection("contacts").get(), db.collection("lists").get(), db.collection("users").get(),
    ]);
    set({ CS: a.docs, LS: b.docs, US: c.docs });
    rebuild();
    msg("Refreshed: " + get().ALL.length + " contacts.");
  } catch (e: any) {
    msg("Refresh failed: " + (e.message || e.code));
  }
  set({ busy: false });
}
async function saveList(id: string) {
  const s = get(),
    rows = s.ALL.filter((r) => r[10] === id).map((r) => r.slice(0, 10)),
    ids = (s.LIST[id]?.docs || []).slice(),
    n = Math.ceil(rows.length / 500),
    col = db.collection("contacts");
  for (let i = 0; i < n; i++)
    await col.doc(ids[i] || `${id}_${String(i).padStart(3, "0")}`).set({
      list: id, json: JSON.stringify(rows.slice(i * 500, i * 500 + 500)),
    });
  for (let i = n; i < ids.length; i++) await col.doc(ids[i]).delete();
}
export async function importRecs(recs: Row[], name: string) {
  const id = "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
  const rows = recs.map((r) => { r[10] = id; return r; });
  set((s) => ({
    ALL: s.ALL.concat(rows),
    LIST: { ...s.LIST, [id]: { id, name, at: Date.now(), docs: [], n: rows.length } },
  }));
  await saveList(id);
  await db.collection("lists").doc(id).set({ name, at: Date.now(), n: rows.length });
  return rows.length;
}
export async function deleteList(id: string) {
  if (!get().isOwner) return;
  await guard(async () => {
    const L = get().LIST[id];
    for (const d of L.docs) await db.collection("contacts").doc(d).delete();
    await db.collection("lists").doc(id).delete();
    set((s) => {
      const LIST = { ...s.LIST };
      delete LIST[id];
      return { ALL: s.ALL.filter((r) => r[10] !== id), LIST, msg: `Deleted list “${L.name}”.` };
    });
  });
}
export async function readPreview(f: File) {
  await guard(async () => {
    const aoa = await readFile(f);
    const s = get();
    const r = toRecs(aoa, new Set(s.ALL.map((x) => (x[1] || "").toLowerCase()).filter(Boolean)), s.roles);
    set({ preview: { name: f.name.replace(/\.\w+$/, ""), ...r }, msg: "" });
  });
}
export async function confirmImport(name: string) {
  const p = get().preview;
  if (!p) return;
  await guard(async () => {
    const n = await importRecs(p.recs, name.trim() || p.name);
    set({ preview: null, v: "lists", msg: `Imported ${n} contacts into “${name.trim() || p.name}”.` });
  });
}
export async function addContact(again: boolean) {
  const s = get(), a = s.ad, g = (i: string) => String(a[i] || "").trim();
  const name = g("0"), email = g("1").toLowerCase(), title = g("3");
  const company = s.v === "company" ? s.co : g("4");
  if (!name && !email) return set({ am: "Enter at least a name or an email." });
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return set({ am: "That email doesn’t look right." });
  if (email && s.ALL.some((r) => (r[1] || "").toLowerCase() === email))
    return set({ am: "A contact with this email is already in the database." });
  const [city, state] = geo(g("5"), "");
  const id = "lmanual", isNew = !s.LIST[id];
  const row: Row = [name, email, g("2"), title, company, city, state, classify(title, s.roles), uid(), 0, id];
  set({ am: "" });
  await guard(async () => {
    set((st) => ({
      ALL: st.ALL.concat([row]),
      LIST: { ...st.LIST, [id]: st.LIST[id] || { id, name: "Added by hand", at: Date.now(), docs: [], n: 0 } },
    }));
    if (a.br || a.dept || a.li || a.src || a.st || a.nt)
      updLoc((l) => {
        l.cx[row[8]] = {
          br: a.br || "Decision maker", dept: a.dept || "Projects", li: a.li || "", src: a.src || "Manual entry",
          st: a.st || "To verify", nt: a.nt || "",
        };
      });
    set((st) => ({ LIST: { ...st.LIST, [id]: { ...st.LIST[id], n: st.LIST[id].n + 1 } } }));
    await saveList(id);
    await db.collection("lists").doc(id).set(
      isNew ? { name: "Added by hand", at: get().LIST[id].at, n: get().LIST[id].n } : { n: get().LIST[id].n },
      { merge: true },
    );
    set({
      msg: `Added ${name || email}${company ? " to " + company : ""}.`,
      ad: again ? (company && s.v !== "company" ? { 4: company } : {}) : {},
      addc: again,
    });
  });
}

// ---------- campaigns, CRM (dummy), activity, merge, archive, docs ----------
export function saveCampaign() {
  const c = get().cf, name = (c.name || "").trim();
  if (!name) return set({ cm: "Give the campaign a name." });
  const at = c.at ? new Date(c.at + "T09:00:00").getTime() : Date.now();
  updLoc((l) => {
    l.camp.push({
      id: "c" + Date.now().toString(36), name, ch: c.ch || "Email", at, status: (c.status as any) || "scheduled",
      aud: c.aud || "", sent: c.sent || "", opened: c.opened || "", replied: c.replied || "",
    });
  });
  set({ camp: false, cm: "", cf: {} });
}
export const delCampaign = (id: string) => updLoc((l) => { l.camp = l.camp.filter((c) => c.id !== id); });
export const markSent = (id: string) =>
  updLoc((l) => { const c = l.camp.find((x) => x.id === id); if (c) { c.status = "sent"; c.at = Date.now(); } });
export function crmSyncCompanies(keys: string[], contactIds: string[]) {
  const now = Date.now();
  updLoc((l) => {
    keys.forEach((k) => (l.crm.co[k] = now));
    contactIds.forEach((i) => (l.crm.ct[i] = now));
  });
  msg("Dummy sync done. No CRM is connected, so nothing was sent.");
}
export const coKeyOf = (name: string) => mkKey(get().loc, ckey(name));
export function addActivity() {
  const s = get(), K = coKeyOf(s.co);
  if (!s.ac.txt.trim()) return;
  updLoc((l) => { (l.act[K] = l.act[K] || []).unshift({ type: s.ac.type, txt: s.ac.txt.trim(), at: Date.now() }); });
  set({ ac: { type: s.ac.type, txt: "" } });
}
export const delActivity = (i: number) => updLoc((l) => { l.act[coKeyOf(get().co)].splice(i, 1); });
export function mergeCompany() {
  const s = get(), K = coKeyOf(s.co), t = s.mg.trim(), tk = mkKey(s.loc, ckey(t));
  if (!tk || tk === K) return msg("Pick a different company to merge into.");
  updLoc((l) => {
    l.merge[K] = tk;
    Object.keys(l.merge).forEach((a) => { if (l.merge[a] === K) l.merge[a] = tk; });
  });
  set({ v: "home", mgo: false, menu: false, mg: "", msg: "Merged. The company now appears under " + t + "." });
}
export const unmerge = (a: string) => updLoc((l) => { delete l.merge[a]; });
export function toggleArchive() {
  const K = coKeyOf(get().co);
  const was = !!get().loc.arch[K];
  updLoc((l) => { if (l.arch[K]) delete l.arch[K]; else l.arch[K] = 1; });
  set({ menu: false, v: was ? get().v : "home", msg: was ? "Company restored." : "Company archived. It is hidden from lists and counts." });
}
export async function uploadDocs(files: File[]) {
  const s = get(), K = coKeyOf(s.co), company = s.CP[pkey(s.CP, s.co) || ""]?.name || s.co;
  await guard(async () => {
    msg(`Uploading ${files.length} file${files.length > 1 ? "s" : ""} to Google Drive…`);
    let n = 0;
    for (const f of files) {
      const r = await driveUpload(f, company);
      updLoc((l) => { (l.docs[K] = l.docs[K] || []).push({ t: f.name, l: r.link, id: r.id, at: Date.now(), by: get().me || "" }); });
      n++;
    }
    msg(`Uploaded ${n} file${n > 1 ? "s" : ""} to Google Drive (${DRIVE_ROOT_LABEL} / ${company}).`);
  });
}
export const removeDoc = (i: number) => updLoc((l) => { l.docs[coKeyOf(get().co)].splice(i, 1); });
export async function saveProfile(p: Profile, size: { emp: string; sq: string }) {
  const s = get(), key = pkey(s.CP, s.co) || ckey(s.co), K = coKeyOf(s.co);
  await guard(async () => {
    const CP = { ...s.CP, [key]: { ...(s.CP[key] || {}), ...p } };
    set({ CP, editcp: false });
    updLoc((l) => { l.size[K] = { emp: size.emp.trim(), sq: size.sq.trim() }; });
    await db.doc("settings/companies").set({ json: JSON.stringify(CP), at: Date.now() });
    msg("Company profile saved.");
  });
}

// ---------- exports ----------
export function exportOverview() {
  const s = get(), v = view(), rows = ovRows(v, true), cos = ovCompanies(v, rows);
  if (s.by === "ct") download("contacts-" + (s.city || s.mst || "all") + ".csv", toCSV(rows));
  else {
    const q = (x: any) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const out = [["Company", "City", "State", "Contacts", "CXOs", "Contacts with email"], ...cos.map((c) => [c.name, c.city, c.state, c.n, c.cxo, c.em])];
    download("companies-" + (s.city || s.mst || "all") + ".csv", out.map((r) => r.map(q).join(",")).join("\r\n"));
  }
}

// ---------- team, backup, personas ----------
export async function addUser(email: string) {
  const e = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e)) return msg("Enter a valid Google email address.");
  await guard(async () => {
    await db.collection("users").doc(e).set({ email: e, at: Date.now() });
    let drive = "";
    try {
      await api("/drive/share", { method: "POST", body: { email: e } });
      drive = " They can now open the company documents in Drive.";
    } catch (x: any) {
      drive = " Drive sharing was skipped: " + (x.message || x) + " Share the Company Documents folder with them in Drive when ready.";
    }
    set((s) => ({ US: s.US.filter((u) => u.id !== e).concat([{ id: e, exists: true, data: () => ({ email: e, at: Date.now() }) }]) }));
    msg(`Added ${e}. They can sign in with that Google account.` + drive);
  });
}
export async function removeUser(id: string) {
  if (!get().isOwner) return;
  await guard(async () => {
    await db.collection("users").doc(id).delete();
    set((s) => ({ US: s.US.filter((u) => u.id !== id) }));
  });
}
export async function backupNow() {
  if (!get().isOwner || get().bkbusy) return;
  set({ bkbusy: true });
  msg("Backing up to Google Drive…");
  try {
    const r = await api("/backup", { method: "POST" });
    set({ BK: r });
    msg(`Backup saved to Google Drive: Marketing Hub / Backups / ${r.folder} (${r.contacts.toLocaleString("en-IN")} contacts).`);
  } catch (e: any) {
    msg("Backup failed: " + (e.message || e));
  }
  set({ bkbusy: false });
}
export async function savePersonas(p: Persona[]) {
  await guard(async () => {
    const PERS = p.map((x) => ({ name: x.name.trim() || "Untitled", titles: x.titles.map((t) => t.trim()).filter(Boolean) }));
    set({ PERS, roles: rolesFor(PERS) });
    await db.doc("settings/personas").set({ list: PERS });
    rebuild();
    msg("Personas saved. Contacts re-grouped.");
  });
}
export const csvOfAll = () => toCSV(get().ALL);

// ---------- sign-in and live data ----------
let UNSUBS: (() => void)[] = [];
function subscribe() {
  UNSUBS.forEach((f) => f());
  UNSUBS = [];
  const err = (m?: string) => () => { set((s) => ({ ready: true, msg: m || s.msg })); };
  const isOwner = get().isOwner;
  UNSUBS.push(db.collection("lists").onSnapshot((s) => { set({ LS: s.docs }); rebuild(); }, err()));
  UNSUBS.push(db.doc("settings/companies").onSnapshot((s) => {
    let cp = {};
    try { cp = s.exists && s.data().json ? JSON.parse(s.data().json) : {}; } catch {}
    set({ CP: cp });
  }, err()));
  UNSUBS.push(db.doc("settings/personas").onSnapshot((s) => {
    if (s.exists && Array.isArray(s.data().list)) { set({ PERS: s.data().list, roles: rolesFor(s.data().list) }); rebuild(); }
  }, err()));
  UNSUBS.push(db.doc("settings/hub").onSnapshot(locFromServer, err()));
  UNSUBS.push(db.collection("users").onSnapshot((s) => set({ US: s.docs }), err()));
  if (isOwner) {
    UNSUBS.push(db.collection("logins").onSnapshot((s) => set({ LG: s.docs }), err()));
    UNSUBS.push(db.doc("settings/backup").onSnapshot((s) => set({ BK: s.exists ? s.data() : null }), err()));
  }
  UNSUBS.push(db.collection("contacts").onSnapshot((s) => {
    set({ CS: s.docs, ready: true });
    rebuild();
  }, err("No access yet. Ask the owner to add your email.")));
}
function onUser(email: string, owner: boolean) {
  set({ me: email, isOwner: owner, ready: false, msg: "", aerr: "" });
  subscribe();
}
export function clearSession() {
  UNSUBS.forEach((f) => f());
  UNSUBS = [];
  const loc = get().loc;
  set({ ...initial(), loc, ready: true });
}
export function signOut() {
  setToken("");
  try { (window as any).google?.accounts?.id?.disableAutoSelect(); } catch {}
  clearSession();
}
export async function onCredential(resp: { credential: string }) {
  try {
    const j = await api("/session", { method: "POST", body: { credential: resp.credential } });
    setToken(j.token);
    onUser(j.email, j.owner);
  } catch (x: any) {
    set({ aerr: x.message || "Sign-in failed. Try again." });
  }
}
let booted = false;
export async function boot() {
  if (booted) return;
  booted = true;
  setExpiredHandler(() => {
    if (!get().me) return;
    setToken("");
    clearSession();
    set({ aerr: "Your session ended. Please sign in again." });
  });
  setTimeout(() => { if (!get().ready && get().me) set({ ready: true }); }, 10000);
  if (getToken()) {
    try {
      const j = await api("/me");
      onUser(j.email, j.owner);
      return;
    } catch (e: any) {
      if (e.code === "network") set({ aerr: "Network problem. Reload to try again." });
      setToken("");
    }
  }
  set({ ready: true });
}
export const campaignsSorted = (loc: Loc) => ({
  sent: loc.camp.filter((c: Campaign) => c.status === "sent").sort((a, b) => b.at - a.at),
  upc: loc.camp.filter((c: Campaign) => c.status === "scheduled").sort((a, b) => a.at - b.at),
});


// ---------- contact edit, delete, bulk move ----------
export async function saveContactEdit(v: string[]) {
  const s = get(), r = s.ALL.find((x) => x[8] === s.edit);
  if (!r) return;
  for (let i = 0; i < 8; i++) r[i] = (v[i] || "").trim();
  r[1] = r[1].toLowerCase();
  r[9] = 1;
  const id = r[10];
  set({ edit: null, ALL: s.ALL.slice() });
  await guard(() => saveList(id));
}
export async function deleteContact(uid: string) {
  const s = get(), r = s.ALL.find((x) => x[8] === uid);
  if (!r || !s.isOwner) return;
  const id = r[10];
  set({ ALL: s.ALL.filter((x) => x !== r) });
  await guard(() => saveList(id));
}
export function toggleSel(uid: string, on: boolean) {
  const sel = new Set(get().sel);
  on ? sel.add(uid) : sel.delete(uid);
  set({ sel });
}
export async function moveSelected(toRaw: string) {
  const s = get(), to = tc(toRaw.trim());
  if (!to || !s.sel.size) return msg("Tick some contacts and enter a state first.");
  const ids = new Set<string>();
  const rows = s.ALL.filter((r) => s.sel.has(r[8]));
  rows.forEach((r) => { r[6] = to; r[5] = geo(r[5], to)[0]; ids.add(r[10]); });
  set({ sel: new Set(), ALL: s.ALL.slice(), msg: `Moved ${rows.length} contacts to ${to}.`,
    cstate: s.cstate && !s.ALL.some((r) => r[6] === s.cstate) ? "" : s.cstate });
  await guard(async () => { for (const id of ids) await saveList(id); });
}

// ---------- company-profile workbook import ----------
export async function readBookFile(f: File) {
  await guard(async () => {
    const sheets = (await readBook(f)).map((x) => ({ ...x, n: Math.max(0, x.aoa.length - 1), kind: sheetKind(x.name, x.aoa) }));
    set({ book: { file: f.name.replace(/\.\w+$/, ""), sheets }, cmsg: "" });
  });
}
export async function importBook() {
  const b = get().book;
  if (!b) return;
  const out: string[] = [];
  await guard(async () => {
    const CP = { ...get().CP } as Record<string, any>;
    for (const sh of b.sheets.filter((x) => x.kind === "developers")) {
      const r = toProfiles(sh.aoa);
      for (const k in r.out) CP[k] = mergeP(CP[k], r.out[k]);
      out.push(`${r.n} companies from “${sh.name}”` + (r.n ? "" : " (columns found: " + (sh.aoa[0] || []).join(", ") + ")"));
    }
    for (const sh of b.sheets.filter((x) => x.kind === "leadership")) {
      const r = toLeaders(sh.aoa);
      for (const k in r.map) { CP[k] = CP[k] || { name: r.names[k] }; CP[k].leaders = r.map[k]; }
      out.push(`${r.n} leaders from “${sh.name}”`);
    }
    if (b.sheets.some((x) => x.kind === "developers" || x.kind === "leadership")) {
      set({ CP });
      await db.doc("settings/companies").set({ json: JSON.stringify(CP), at: Date.now() });
    }
    for (const sh of b.sheets.filter((x) => x.kind === "contacts")) {
      const s = get();
      const r = toRecs(sh.aoa, new Set(s.ALL.map((x) => (x[1] || "").toLowerCase()).filter(Boolean)), s.roles);
      if (!r.recs.length) { out.push(`no new contacts in “${sh.name}” (${r.skip.length} skipped)`); continue; }
      await importRecs(r.recs, b.file + " – " + sh.name);
      out.push(`${r.recs.length} contacts from “${sh.name}” (${r.skip.length} skipped)`);
    }
    const s = get();
    if (Object.keys(CP).length) {
      const cs = [...new Set(s.ALL.map((r) => ckey(r[4])).filter(Boolean))];
      out.push(`${cs.filter((k) => pkey(s.CP, k)).length} of ${cs.length} contact companies matched a profile`);
    }
    set({ cmsg: "Imported: " + (out.join("; ") || "nothing selected") + ".", book: null });
  });
}
