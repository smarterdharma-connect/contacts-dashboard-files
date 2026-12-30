// Pure logic: parsing files, classifying titles, company keys, filters and rebuilding rows.
import * as XLSX from "xlsx";
import { type Persona, type Pre, compilePers, PERSONAS_DEFAULT } from "./personas";
import type { Doc } from "./api";

export type Row = any[]; // 0 name,1 email,2 phone,3 title,4 company,5 city,6 state,7 role,8 uid,9 manual,10 listId
export type ListInfo = { id: string; name: string; at: number; docs: string[]; n: number; meta?: boolean };
export type Campaign = {
  id: string; name: string; ch: string; at: number; status: "sent" | "scheduled";
  aud?: string; sent?: string; opened?: string; replied?: string;
};
export type Loc = {
  camp: Campaign[];
  docs: Record<string, { t: string; l: string; id?: string; at: number; by?: string }[]>;
  size: Record<string, { emp?: string; sq?: string }>;
  crm: { co: Record<string, number>; ct: Record<string, number> };
  act: Record<string, { type: string; txt: string; at: number }[]>;
  arch: Record<string, number>;
  merge: Record<string, string>;
  cx: Record<string, any>;
};
export const emptyLoc = (): Loc => ({
  camp: [], docs: {}, size: {}, crm: { co: {}, ct: {} }, act: {}, arch: {}, merge: {}, cx: {},
});
export type Profile = Record<string, string>;
export type Filters = {
  sus: string; type: string; role: string; cst: string; sq: string; emp: string;
  std: string; crm: string; prof: string; src: string; cxo: string;
};
export const emptyFilters = (): Filters => ({
  sus: "", type: "", role: "", cst: "", sq: "", emp: "", std: "", crm: "", prof: "", src: "", cxo: "",
});

export const COLS = ["Name", "Email", "Phone", "Designation", "Company", "City", "State", "Role"];
export const SAMPLE = [
  "Priya Sharma", "priya.sharma@example.com", "+91 98765 43210", "Head of Sustainability",
  "Example Developers Pvt Ltd", "Pune", "Maharashtra", "",
];
export const PERSONAL =
  /@(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|rediffmail|icloud|aol|protonmail|proton|gmx)\./i;
export const SQB: [string, string][] = [
  ["", "Any size"], ["s", "Under 50,000"], ["m", "50,000 to 2 lakh"], ["l", "2 to 10 lakh"], ["x", "Over 10 lakh"],
];
export const EMB: [string, string][] = [
  ["", "Any size"], ["s", "Small (up to 50)"], ["m", "Mid (51 to 200)"], ["l", "Large (201+)"],
];
export const CHANNELS = ["Email", "LinkedIn", "WhatsApp", "Event", "Call"];
export const PF: [string, string][] = [
  ["est", "Established"], ["age", "Company age"], ["site", "Website"], ["res", "Residential share"],
  ["com", "Commercial share"], ["std", "Standards followed"], ["profit", "Profit"],
  ["arr", "Annual revenue (ARR)"], ["ceo", "CEO"], ["loc", "Primary location"], ["hot", "Hotspot regions"],
];
const FIELD: Record<string, RegExp> = {
  name: /^(full ?name|name|contact name|contact person|person)$/,
  first: /^first ?name$/,
  last: /^(last|sur) ?name$/,
  email: /e-?mail/,
  phone: /phone|mobile|contact ?(no|number)|tel/,
  title: /title|designation|role|position|job/,
  company: /company|organi[sz]ation|firm|account|business/,
  city: /city|town|location/,
  state: /state|province|region/,
  cat: /categor|segment|type/,
};
const CITY_STATE: Record<string, string> = {
  bengaluru: "Karnataka", bangalore: "Karnataka", mysuru: "Karnataka", mysore: "Karnataka", mangaluru: "Karnataka",
  mumbai: "Maharashtra", pune: "Maharashtra", nagpur: "Maharashtra", thane: "Maharashtra",
  delhi: "Delhi", "new delhi": "Delhi", gurgaon: "Haryana", gurugram: "Haryana",
  noida: "Uttar Pradesh", lucknow: "Uttar Pradesh", chennai: "Tamil Nadu", coimbatore: "Tamil Nadu",
  hyderabad: "Telangana", kochi: "Kerala", trivandrum: "Kerala", ahmedabad: "Gujarat", surat: "Gujarat",
  jaipur: "Rajasthan", kolkata: "West Bengal", indore: "Madhya Pradesh", bhopal: "Madhya Pradesh",
  visakhapatnam: "Andhra Pradesh", vijayawada: "Andhra Pradesh", goa: "Goa", chandigarh: "Chandigarh",
};
[
  "mumbai", "navi mumbai", "thane", "pune", "nagpur", "nashik", "pimpri-chinchwad", "pimpri chinchwad", "kalyan",
  "baramati", "aurangabad", "chhatrapati sambhajinagar", "kolhapur", "solapur", "panvel", "vasai", "virar", "shirur",
  "lonavala", "bhiwandi", "mira road", "satara", "sangli", "ahmednagar", "amravati",
].forEach((c) => (CITY_STATE[c] = "Maharashtra"));
const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab",
  "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

// ---------- small helpers ----------
export const tc = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
export const fmt = (t?: number) =>
  t ? new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—";
export const fdt = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const ftm = (t: number) =>
  new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const num = (x: any) => parseFloat(String(x || "").replace(/[^0-9.]/g, ""));
export const nst = (s: any) =>
  String(s || "").toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();
export const slug = (s: string) =>
  String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "all";
export const uid = () => Math.random().toString(36).slice(2, 9);
export const pct = (v: any) => {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const n = parseFloat(s.replace(/[^0-9.]/g, ""));
  if (isNaN(n)) return s;
  const x = !s.includes("%") && n > 0 && n <= 1 ? n * 100 : n;
  return Math.round(x) + "%";
};

export function ckey(n: any): string {
  return String(n || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["pvt", "ltd", "private", "limited", "llp", "inc", "the", "and"].includes(w))
    .join(" ");
}
export function pkey(cp: Record<string, Profile>, name: string): string | null {
  const k = ckey(name);
  if (!k) return null;
  if (cp[k]) return k;
  const kt = k.split(" ");
  for (const c in cp) {
    if (c.length >= 4 && k.length >= 4 && (c.includes(k) || k.includes(c))) return c;
    const ct = c.split(" "),
      i = kt.filter((w) => ct.includes(w)).length;
    if (i >= 2 && i / new Set([...kt, ...ct]).size >= 0.6) return c;
  }
  return null;
}
export const mkKey = (loc: Loc, k: string) => loc.merge[k] || k;

export function isCXO(r: Row) {
  return (
    r[7] === "Company Leadership" ||
    /\b(ceo|cto|coo|cfo|cdo|cso|chief)\b|managing director|\bmd\b/i.test(r[3] || "")
  );
}
function classifyRx(t: string): string {
  t = (t || "").toLowerCase();
  if (/founder|owner|partner|chairman|chairperson|managing director|\bmd\b|joint md|executive director|\bceo\b|proprietor|president/.test(t)) return "Company Leadership";
  if (/\besg\b|responsible business/.test(t)) return "ESG";
  if (/sustainab|green building|building performance|\bcso\b/.test(t)) return "Sustainability & Green Buildings";
  if (/\bbim\b|digital|design technology|innovation/.test(t)) return "Digital Design & Technology";
  if (/\bmep\b|building services|hvac|plumbing|electrical/.test(t)) return "MEP & Building Services";
  if (/procure|purchas|contracts?\b|commercial|vendor/.test(t)) return "Procurement & Commercial";
  if (/architect|design|interior/.test(t)) return "Design & Architecture";
  if (/\bcto\b|technical|engineer/.test(t)) return "Engineering & Technical";
  if (/project|development|developer/.test(t)) return "Projects & Development";
  if (/\bcoo\b|operation|business unit|regional head/.test(t)) return "Operations";
  if (/\bdirector\b/.test(t)) return "Company Leadership";
  return "Other";
}
export type Roles = { cats: string[]; pre: Pre[] };
export const defaultRoles = (): Roles => compilePers(PERSONAS_DEFAULT);
export const rolesFor = (p: Persona[]): Roles => compilePers(p);
export function classify(t: string, roles: Roles): string {
  const s = (t || "").toLowerCase();
  for (const p of roles.pre) if (p.r.some((r) => r.test(s))) return p.n;
  const x = classifyRx(t);
  return roles.cats.includes(x) ? x : "Other";
}
export function geo(city: string, state: string): [string, string] {
  let parts = (city || "").split(",").map((x) => x.trim()).filter(Boolean),
    st = state ? tc(state) : "";
  const isSt = (p: string) => STATES.some((s) => s.toLowerCase() === p.toLowerCase());
  const i = parts.findIndex(isSt);
  if (i >= 0 && !st) st = STATES.find((s) => s.toLowerCase() === parts[i].toLowerCase())!;
  parts = parts.filter((p) => p.toLowerCase() !== "india" && !isSt(p));
  let c = parts.length > 1 ? parts[parts.length - 1] : parts[0] || "";
  c = c.replace(/ metropolitan region/i, "");
  c = c ? tc(c) : "";
  if (!st || st === "Unknown") st = CITY_STATE[c.toLowerCase()] || st || "Unknown";
  return [c, st];
}

// ---------- files ----------
export function toRecs(a: any[][], existing: Set<string>, roles: Roles) {
  const h = (a[0] || []).map((x) => String(x).trim().toLowerCase()),
    idx: Record<string, number> = {},
    recs: Row[] = [],
    skip: string[][] = [];
  for (const k in FIELD) {
    const i = h.findIndex((x, j) => FIELD[k].test(x) && !Object.values(idx).includes(j));
    if (i >= 0) idx[k] = i;
  }
  const seen = new Set(existing);
  for (const r of a.slice(1)) {
    const g = (k: string) => (idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "");
    const name = g("name") || [g("first"), g("last")].filter(Boolean).join(" "),
      email = g("email").toLowerCase(),
      company = g("company");
    if (!name && !email && !company) { skip.push(["", "", "", "Empty row"]); continue; }
    if (email && seen.has(email)) {
      skip.push([name, email, company, "Duplicate email (in file or already in database)"]);
      continue;
    }
    if (email) seen.add(email);
    const title = g("title");
    const [city2, state] = geo(g("city"), g("state"));
    const c0 = roles.cats.find((x) => x.toLowerCase() === g("cat").toLowerCase());
    recs.push([name, email, g("phone"), title, company, city2, state, c0 || classify(title, roles), uid(), c0 ? 1 : 0]);
  }
  return { recs, skip, total: Math.max(a.length - 1, 0) };
}
const sheetRows = (wb: XLSX.WorkBook) =>
  XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
export async function readFile(f: File): Promise<any[][]> {
  const n = f.name.toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(n)) return sheetRows(XLSX.read(await f.arrayBuffer()));
  if (/\.(csv|tsv|txt)$/.test(n)) return sheetRows(XLSX.read(await f.text(), { type: "string" }));
  throw new Error("This file type can’t be read here yet. Save it as CSV or Excel first.");
}
export const toCSV = (rows: Row[]) => {
  const q = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [COLS, ...rows.map((r) => r.slice(0, 8))].map((r) => r.map(q).join(",")).join("\r\n");
};
export function download(name: string, data: BlobPart, type = "text/csv") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
export function sampleXlsx() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([COLS, SAMPLE]), "Contacts");
  XLSX.writeFile(wb, "contacts-sample.xlsx");
}

// ---------- rebuilding rows from stored lists ----------
export function buildData(CS: Doc[], LS: Doc[], roles: Roles) {
  const ALL: Row[] = [],
    LIST: Record<string, ListInfo> = {},
    SEEN = new Set<string>(),
    DL = new Set<string>();
  let DUP = 0;
  for (const l of LS) {
    const x = l.data();
    LIST[l.id] = { id: l.id, name: x.name || l.id, at: x.at || 0, docs: [], n: 0, meta: true };
  }
  for (const d of CS.slice().sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const x = d.data(),
      id = x.list || "legacy";
    const L =
      LIST[id] ||
      (LIST[id] = { id, name: id === "legacy" ? "Earlier import" : id, at: 0, docs: [], n: 0 });
    L.docs.push(d.id);
    for (const r of x.json ? JSON.parse(x.json) : x.rows || []) {
      const row = r.slice(0, 10);
      row[8] = row[8] || id + "_" + ALL.length;
      if (!row[9] || !roles.cats.includes(row[7])) row[7] = classify(row[3], roles);
      row[10] = id;
      if (!row[6] || row[6] === "Unknown") {
        const g2 = geo(row[5], "");
        if (g2[1] !== "Unknown") { row[6] = g2[1]; row[5] = g2[0]; }
      }
      const ek = (row[1] || "").toLowerCase();
      if (ek) {
        if (SEEN.has(ek)) { DUP++; DL.add(id); continue; }
        SEEN.add(ek);
      }
      ALL.push(row);
      L.n++;
    }
  }
  return { ALL, LIST, DUP, DL };
}

// ---------- overview filters ----------
export const band = (v: any, c: "sq" | "emp") => {
  const n = num(v);
  if (isNaN(n)) return "";
  return c === "sq" ? (n < 5e4 ? "s" : n < 2e5 ? "m" : n < 1e6 ? "l" : "x") : n <= 50 ? "s" : n <= 200 ? "m" : "l";
};
export function coKind(p?: Profile) {
  if (!p) return "";
  const r = num(p.res), c = num(p.com);
  return r >= 70 ? "res" : c >= 70 ? "com" : !isNaN(r) || !isNaN(c) ? "mix" : "";
}
export const KIND_LABEL: Record<string, string> = { res: "Residential", com: "Commercial", mix: "Mixed use" };
export function cstOk(r: Row, c: string) {
  return (
    !c ||
    (c === "em" ? !!r[1] : c === "corp" ? !!r[1] && !PERSONAL.test(r[1]) : c === "ph" ? !!r[2] : c === "noem" ? !r[1] : true)
  );
}
export type View = {
  ALL: Row[]; of: Filters; mst: string; city: string; loc: Loc; cp: Record<string, Profile>;
};
export function coOk(v: View, name: string) {
  const f = v.of, k = mkKey(v.loc, ckey(name));
  if (f.sq || f.emp) {
    const z = v.loc.size[k] || {};
    if (f.sq && band(z.sq, "sq") !== f.sq) return false;
    if (f.emp && band(z.emp, "emp") !== f.emp) return false;
  }
  if (f.crm && !!v.loc.crm.co[k] !== (f.crm === "yes")) return false;
  const p = v.cp[pkey(v.cp, name) || ""];
  if (f.prof && !!p !== (f.prof === "yes")) return false;
  if (f.std && !String(p?.std || "").split(/[;,]/).map((x) => x.trim().toLowerCase()).includes(f.std.toLowerCase())) return false;
  if (f.sus && (f.sus === "yes") !== !!(p && String(p.std || "").trim())) return false;
  if (f.type && coKind(p) !== f.type) return false;
  return true;
}
export function ovRows(v: View, geoOn: boolean) {
  const f = v.of, memo: Record<string, boolean> = {};
  return v.ALL.filter((r) => {
    if (geoOn && v.mst && r[6] !== v.mst) return false;
    if (geoOn && v.city && r[5] !== v.city) return false;
    if (f.role && r[7] !== f.role) return false;
    if (!cstOk(r, f.cst)) return false;
    if (f.cxo && !isCXO(r)) return false;
    if (f.src && r[10] !== f.src) return false;
    const k = ckey(r[4]);
    if (!(k in memo)) memo[k] = coOk(v, r[4]) && !v.loc.arch[mkKey(v.loc, k)];
    return memo[k];
  });
}
export type Company = {
  k: string; name: string; n: number; cxo: number; em: number; city: string; state: string;
  p?: Profile; crm?: number; arch: boolean;
};
export function ovCompanies(v: View, rows: Row[]): Company[] {
  const m: Record<string, any> = {};
  for (const r of rows) {
    const k0 = ckey(r[4]);
    if (!k0) continue;
    const k = mkKey(v.loc, k0);
    const c = m[k] || (m[k] = { k, name: (r[4] || "").trim(), n: 0, cxo: 0, em: 0, cities: {}, states: {} });
    c.n++;
    if (k0 === k) c.name = (r[4] || "").trim();
    if (isCXO(r)) c.cxo++;
    if (r[1]) c.em++;
    if (r[5]) c.cities[r[5]] = (c.cities[r[5]] || 0) + 1;
    if (r[6]) c.states[r[6]] = (c.states[r[6]] || 0) + 1;
  }
  const top = (o: Record<string, number>) => (Object.entries(o).sort((a, b) => b[1] - a[1])[0] || [""])[0];
  return Object.values(m)
    .map((c: any) => ({
      ...c, city: top(c.cities), state: top(c.states),
      p: v.cp[pkey(v.cp, c.name) || ""], crm: v.loc.crm.co[c.k], arch: !!v.loc.arch[c.k],
    }))
    .sort((a, b) => b.n - a.n);
}
