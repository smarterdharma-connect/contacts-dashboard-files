// Talks to the server (/api). Offers a small document-store interface:
// db.collection(c).get / onSnapshot / doc(id).set / delete, plus db.doc("col/id").
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) || "";
const API = BASE + "/api";

let TOKEN = "";
try {
  TOKEN = localStorage.getItem("mh_sess") || "";
} catch {}
export const getToken = () => TOKEN;
export function setToken(t: string) {
  TOKEN = t || "";
  try {
    if (t) localStorage.setItem("mh_sess", t);
    else localStorage.removeItem("mh_sess");
  } catch {}
}

let onExpired: () => void = () => {};
export const setExpiredHandler = (f: () => void) => (onExpired = f);

export class ApiError extends Error {
  code: string | number;
  constructor(m: string, code: string | number) {
    super(m);
    this.code = code;
  }
}

export async function api<T = any>(
  path: string,
  opt: { method?: string; body?: unknown } = {},
): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method: opt.method || "GET",
      headers: {
        ...(opt.body ? { "content-type": "application/json" } : {}),
        ...(TOKEN ? { authorization: "Bearer " + TOKEN } : {}),
      },
      body: opt.body ? JSON.stringify(opt.body) : undefined,
    });
  } catch {
    throw new ApiError("Network problem. Try again.", "network");
  }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && path !== "/session") onExpired();
    throw new ApiError(j.error || "Request failed (" + r.status + ")", j.code || r.status);
  }
  return j;
}

export type Doc = { id: string; exists: boolean; data: () => any };
const mkDoc = (id: string, data: any): Doc => ({ id, exists: true, data: () => data });
const none = (id: string): Doc => ({ id, exists: false, data: () => undefined });

async function fetchCol(col: string): Promise<Doc[]> {
  let after = "";
  const out: Doc[] = [];
  for (;;) {
    const j = await api<{ docs: { id: string; data: any }[]; next: string | null }>(
      `/col/${col}?after=${encodeURIComponent(after)}`,
    );
    out.push(...j.docs.map((d) => mkDoc(d.id, d.data)));
    if (!j.next) return out;
    after = j.next;
  }
}

// Live updates: a light poll of one "stamp" per collection, plus an immediate
// refresh after this browser writes.
type Listener = {
  col: string;
  id: string | null;
  cb: (v: any) => void;
  err?: (e: any) => void;
  last?: string;
};
const LISTEN: Listener[] = [];
let STAMPS: Record<string, string> = {};
let POLL: ReturnType<typeof setInterval> | 0 = 0;
const BUMP: Record<string, ReturnType<typeof setTimeout>> = {};

async function fire(l: Listener) {
  try {
    if (l.id == null) l.cb({ docs: await fetchCol(l.col) });
    else {
      const j = await api(`/col/${l.col}/${encodeURIComponent(l.id)}`);
      const sig = j.exists ? JSON.stringify(j.data) : "";
      if (l.last === sig) return; // nothing changed in this document
      l.last = sig;
      l.cb(j.exists ? mkDoc(l.id, j.data) : none(l.id));
    }
  } catch (e) {
    l.err?.(e);
  }
}
async function pollStamps() {
  if (!TOKEN || !LISTEN.length) return;
  try {
    const s = await api<Record<string, string>>("/stamp");
    for (const c of new Set(LISTEN.map((l) => l.col)))
      if (STAMPS[c] !== undefined && STAMPS[c] !== (s[c] || "")) {
        STAMPS[c] = s[c] || "";
        LISTEN.filter((l) => l.col === c).forEach(fire);
      }
    STAMPS = { ...STAMPS, ...Object.fromEntries(Object.entries(s).filter(([k]) => !(k in STAMPS))) };
  } catch {}
}
function listen(col: string, id: string | null, cb: (v: any) => void, err?: (e: any) => void) {
  const l: Listener = { col, id, cb, err };
  LISTEN.push(l);
  if (!POLL) POLL = setInterval(pollStamps, 20000);
  api<Record<string, string>>("/stamp")
    .then((s) => {
      if (STAMPS[col] === undefined) STAMPS[col] = s[col] || "";
    })
    .catch(() => {});
  fire(l);
  return () => {
    const i = LISTEN.indexOf(l);
    if (i >= 0) LISTEN.splice(i, 1);
  };
}
function bump(col: string) {
  clearTimeout(BUMP[col]);
  BUMP[col] = setTimeout(() => {
    api<Record<string, string>>("/stamp")
      .then((s) => (STAMPS[col] = s[col] || ""))
      .catch(() => {});
    LISTEN.filter((l) => l.col === col).forEach(fire);
  }, 400);
}
function docRef(col: string, id?: string) {
  const did = id || crypto.randomUUID();
  return {
    id: did,
    get: async (): Promise<Doc> => {
      const j = await api(`/col/${col}/${encodeURIComponent(did)}`);
      return j.exists ? mkDoc(did, j.data) : none(did);
    },
    set: async (data: any, o?: { merge?: boolean }) => {
      await api(`/col/${col}/${encodeURIComponent(did)}`, {
        method: "PUT",
        body: { data, merge: !!(o && o.merge) },
      });
      bump(col);
    },
    delete: async () => {
      await api(`/col/${col}/${encodeURIComponent(did)}`, { method: "DELETE" });
      bump(col);
    },
    onSnapshot: (cb: (d: Doc) => void, err?: (e: any) => void) => listen(col, did, cb, err),
  };
}
export const db = {
  collection: (col: string) => ({
    get: async () => ({ docs: await fetchCol(col) }),
    doc: (id?: string) => docRef(col, id),
    onSnapshot: (cb: (s: { docs: Doc[] }) => void, err?: (e: any) => void) => listen(col, null, cb, err),
  }),
  doc: (path: string) => {
    const [c, i] = path.split("/");
    return docRef(c, i);
  },
};

// ---------- Google Drive ----------
export const DRIVE_ROOT_LABEL = "Marketing Hub / Company Documents";
const b64 = (f: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(new Error("Could not read " + f.name));
    r.readAsDataURL(f);
  });
// Uploads one file into Marketing Hub / Company Documents / <company>.
export async function driveUpload(f: File, company: string): Promise<{ id: string; link: string }> {
  const path = ["Company Documents", company || "Unsorted"];
  const mime = f.type || "application/octet-stream";
  const s = await api<{ url: string }>("/drive/session", {
    method: "POST",
    body: { name: f.name, mime, size: f.size, path },
  });
  try {
    const r = await fetch(s.url, { method: "PUT", headers: { "content-type": mime }, body: f });
    if (!r.ok) throw new Error("Drive answered " + r.status);
    const j = await r.json();
    return { id: j.id, link: j.webViewLink || "https://drive.google.com/file/d/" + j.id + "/view" };
  } catch (e: any) {
    // Some browsers block the direct upload. Small files can go through the server instead.
    if (f.size > 3.5e6)
      throw new Error(
        `Google blocked the direct upload of ${f.name} (${e.message || e}). Files over 3.5 MB need that route.`,
      );
    return api("/drive/upload", {
      method: "POST",
      body: { name: f.name, mime, path, b64: await b64(f) },
    });
  }
}
