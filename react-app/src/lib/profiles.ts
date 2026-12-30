// Company-profile workbook import: tab detection, profile rows, leadership rows, auto description.
import * as XLSX from "xlsx";
import { ckey, pct, isCXO, readFile, type Row } from "./model";

export const CPF: Record<string, RegExp> = {
  name: /^((company|developer|builder|organi[sz]ation|firm)( name)?|name)$/,
  site: /website|url|web ?site|domain|\bsite\b/,
  est: /establish|founded|since|incorporat/,
  age: /\bage\b|years|experience|vintage/,
  res: /resid/,
  com: /commer/,
  std: /standard|certif|rating|igbc|leed|rera|quality/,
  arr: /arr|annual|revenue|turnover|sales/,
  profit: /profit|pat\b|ebitda|margin/,
  ceo: /ceo|managing director|\bmd\b|founder|promoter/,
  loc: /primary|headquarter|\bhq\b|location|address|based/,
  hot: /hotspot|region|micro|operat|presence/,
  desc: /descri|about|overview|summary|note/,
};
export type Sheet = { name: string; n: number; kind: "contacts" | "developers" | "leadership" | "skip"; aoa: any[][] };

export function toProfiles(a: any[][]) {
  const h = (a[0] || []).map((x) => String(x).trim().toLowerCase()), idx: Record<string, number> = {};
  for (const k in CPF) {
    const i = h.findIndex((x, j) => CPF[k].test(x) && !Object.values(idx).includes(j));
    if (i >= 0) idx[k] = i;
  }
  const out: Record<string, Record<string, string>> = {};
  let n = 0;
  for (const r of a.slice(1)) {
    const g = (k: string) => (idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "");
    const name = g("name");
    if (!name) continue;
    out[ckey(name)] = {
      name, est: g("est"), age: g("age"), site: g("site"), res: pct(g("res")), com: pct(g("com")), std: g("std"),
      arr: g("arr"), profit: g("profit"), ceo: g("ceo"), loc: g("loc"), hot: g("hot"), desc: g("desc"),
    };
    n++;
  }
  return { out, n };
}
export function mergeP(o: any, n: any) {
  const r = { ...(o || {}) };
  for (const k in n) if (n[k] !== "" && n[k] != null) r[k] = n[k];
  return r;
}
export function toLeaders(a: any[][]) {
  const h = (a[0] || []).map((x) => String(x).trim().toLowerCase());
  const ci = h.findIndex((x) => /company|organi[sz]ation|firm|developer/.test(x));
  const pi = h.findIndex((x, j) => j !== ci && /name|leader|person/.test(x));
  const ri = h.findIndex((x, j) => j !== ci && j !== pi && /designation|title|role|position/.test(x));
  const map: Record<string, { n: string; r: string }[]> = {}, names: Record<string, string> = {};
  let n = 0;
  for (const r of a.slice(1)) {
    const c = ci >= 0 ? String(r[ci] ?? "").trim() : "", pn = pi >= 0 ? String(r[pi] ?? "").trim() : "";
    if (!c || !pn) continue;
    const k = ckey(c);
    (map[k] = map[k] || []).push({ n: pn, r: ri >= 0 ? String(r[ri] ?? "").trim() : "" });
    names[k] = c;
    n++;
  }
  return { map, names, n };
}
export function sheetKind(name: string, aoa: any[][]): Sheet["kind"] {
  const n = name.toLowerCase(), h = (aoa[0] || []).join("|").toLowerCase();
  if (/leader|management|promoter|founder|team/.test(n)) return "leadership";
  if (/contact/.test(n)) return "contacts";
  if (/develop|compan|builder|profile/.test(n)) return "developers";
  if (/e-?mail/.test(h)) return "contacts";
  if (/website|profit|residential|commercial|standard/.test(h)) return "developers";
  if (/designation|role|position|title/.test(h)) return "leadership";
  return "skip";
}
export async function readBook(f: File): Promise<{ name: string; aoa: any[][] }[]> {
  if (/\.(xlsx|xls|ods)$/i.test(f.name)) {
    const wb = XLSX.read(await f.arrayBuffer());
    return wb.SheetNames.map((nm) => ({ name: nm, aoa: XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: "" }) as any[][] }));
  }
  return [{ name: f.name.replace(/\.\w+$/, ""), aoa: await readFile(f) }];
}
export function buildDesc(p: Record<string, any>, rows?: Row[]) {
  const L: string[] = [], num = (x: any) => parseFloat(String(x || "").replace(/[^0-9.]/g, "")), r = num(p.res), c = num(p.com);
  L.push(
    p.name + (p.res || p.com || p.std || p.site || p.est || p.age || p.profit || p.loc ? " is a real estate developer" : " appears in your contact database") +
      (p.loc ? " based in " + p.loc : "") + (p.est ? ", established in " + p.est : "") + ".",
  );
  if (p.age) L.push("It has been operating for " + (/^\d+(\.\d+)?$/.test(String(p.age).trim()) ? p.age + " years" : p.age) + ".");
  if (!isNaN(r) || !isNaN(c)) {
    const mix = !isNaN(r) && !isNaN(c) ? p.res + " residential and " + p.com + " commercial" : !isNaN(r) ? p.res + " residential" : p.com + " commercial";
    const kind = !isNaN(r) && r >= 70 ? "a mainly residential developer" : !isNaN(c) && c >= 70 ? "a mainly commercial developer" : "a balanced residential and commercial developer";
    L.push("Its work is " + mix + ", which makes it " + kind + ".");
  }
  if (p.std) L.push("It follows these standards or certifications: " + p.std + ".");
  const fin = [p.profit && "profit " + p.profit, p.arr && "annual revenue " + p.arr].filter(Boolean);
  if (fin.length) L.push("Financials: " + fin.join(", ") + ".");
  const lead = p.leaders?.length ? p.leaders.slice(0, 4).map((x: any) => (x.r ? x.n + " (" + x.r + ")" : x.n)).join(", ") : p.ceo;
  if (lead) L.push("Leadership: " + lead + ".");
  if (p.hot) L.push("Active micro-markets include " + p.hot + ".");
  if (p.site) L.push("Website: " + p.site + ".");
  if (rows?.length) {
    const cx = rows.filter(isCXO).length, ci = [...new Set(rows.map((x) => x[5]).filter(Boolean))].slice(0, 4).join(", ");
    L.push("Your database has " + rows.length + " contacts here" + (cx ? ", " + cx + " at CXO level" : "") + (ci ? ", across " + ci : "") + ".");
  }
  return L.join("\n");
}
