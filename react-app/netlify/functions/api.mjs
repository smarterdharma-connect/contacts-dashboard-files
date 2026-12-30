// Marketing Hub API: Neon (Postgres) for data, Google Drive for files, Google sign-in for access.
// One Netlify function, served at /api/*.
import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { listSignals, refreshSignals, ensureSignals } from "../lib/signals.mjs";

export const config = { path: "/api/*" };

const env = (k) => process.env[k] || "";
const COLS = new Set(["contacts", "lists", "users", "logins", "settings"]);
const ROOT = "Marketing Hub";
const DAYS = 14;

// ---------- small helpers ----------
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
const fail = (status, error, code) => json({ error, code: code || status }, status);
const b64u = (s) => Buffer.from(s).toString("base64url");
const mac = (s) =>
  crypto.createHmac("sha256", env("SESSION_SECRET")).update(s).digest("base64url");
const safeName = (s) =>
  String(s || "Untitled").replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 120) || "Untitled";
const q1 = (s) => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");

// ---------- database ----------
let sqlFn, ready;
async function db() {
  sqlFn ||= neon(env("DATABASE_URL"));
  ready ||= sqlFn.query(
    `create table if not exists docs (col text not null, id text not null, data jsonb not null,
      updated_at timestamptz not null default now(), primary key (col, id))`,
  );
  await ready;
  return sqlFn;
}

// ---------- sessions ----------
function makeToken(email, owner) {
  const p = b64u(JSON.stringify({ e: email, o: owner ? 1 : 0, x: Date.now() + DAYS * 864e5 }));
  return p + "." + mac(p);
}
function readToken(tok) {
  const [p, s] = String(tok || "").split(".");
  if (!p || !s || !env("SESSION_SECRET")) return null;
  const want = Buffer.from(mac(p)),
    got = Buffer.from(s);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(p, "base64url").toString());
    return o.x > Date.now() ? { email: o.e, owner: !!o.o } : null;
  } catch {
    return null;
  }
}
const isOwnerEmail = (e) => !!e && e.toLowerCase() === env("OWNER_EMAIL").toLowerCase();

async function login(credential) {
  const r = await fetch(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential),
  );
  if (!r.ok) return { err: fail(401, "Google sign-in could not be verified.") };
  const t = await r.json();
  if (t.aud !== env("GOOGLE_CLIENT_ID") || String(t.email_verified) !== "true" || !t.email)
    return { err: fail(401, "Google sign-in could not be verified.") };
  const email = t.email.toLowerCase(),
    owner = isOwnerEmail(email);
  if (!owner) {
    const sql = await db();
    const rows = await sql.query("select 1 from docs where col='users' and id=$1", [email]);
    if (!rows.length)
      return { err: fail(403, "This Google account has no access yet. Ask the owner to add your email.") };
  }
  const sql = await db();
  await sql.query("insert into docs(col,id,data) values('logins',$1,$2)", [
    crypto.randomUUID(),
    JSON.stringify({ email, at: Date.now() }),
  ]);
  return { email, owner };
}

// ---------- Google Drive (owner's account, drive.file scope) ----------
let gTok = { v: "", exp: 0 };
async function driveToken() {
  if (gTok.v && gTok.exp > Date.now() + 60000) return gTok.v;
  if (!env("GOOGLE_REFRESH_TOKEN")) throw new Error("Google Drive is not connected yet (no GOOGLE_REFRESH_TOKEN).");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      refresh_token: env("GOOGLE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error("Google Drive sign-in failed: " + (j.error_description || j.error));
  gTok = { v: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return gTok.v;
}
async function gfetch(url, opt = {}) {
  const t = await driveToken();
  return fetch(url, { ...opt, headers: { authorization: "Bearer " + t, ...(opt.headers || {}) } });
}
const folderCache = new Map();
async function folder(name, parent) {
  const key = (parent || "") + "/" + name;
  if (folderCache.has(key)) return folderCache.get(key);
  const qs =
    `name='${q1(name)}' and mimeType='application/vnd.google-apps.folder' and trashed=false` +
    (parent ? ` and '${parent}' in parents` : "");
  const f = await gfetch(
    "https://www.googleapis.com/drive/v3/files?fields=files(id)&pageSize=1&q=" + encodeURIComponent(qs),
  );
  const fj = await f.json();
  if (!f.ok) throw new Error("Drive: " + (fj.error?.message || f.status));
  let id = fj.files?.[0]?.id;
  if (!id) {
    const c = await gfetch("https://www.googleapis.com/drive/v3/files?fields=id", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        ...(parent ? { parents: [parent] } : {}),
      }),
    });
    const cj = await c.json();
    if (!c.ok) throw new Error("Drive: " + (cj.error?.message || c.status));
    id = cj.id;
  }
  folderCache.set(key, id);
  return id;
}
async function ensurePath(path) {
  let id = await folder(ROOT);
  for (const p of path) id = await folder(safeName(p), id);
  return id;
}
async function startResumable({ name, mime, size, parent, origin }) {
  const r = await gfetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink,size",
    {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=UTF-8",
        "x-upload-content-type": mime || "application/octet-stream",
        ...(size ? { "x-upload-content-length": String(size) } : {}),
        ...(origin ? { origin } : {}),
      },
      body: JSON.stringify({ name: safeName(name), parents: [parent] }),
    },
  );
  const url = r.headers.get("location");
  if (!r.ok || !url) {
    const j = await r.json().catch(() => ({}));
    throw new Error("Drive: " + (j.error?.message || r.status));
  }
  return url;
}
async function putFile(name, mime, parent, buf) {
  const url = await startResumable({ name, mime, size: buf.length, parent });
  const r = await fetch(url, { method: "PUT", headers: { "content-type": mime }, body: buf });
  const j = await r.json();
  if (!r.ok) throw new Error("Drive upload failed: " + (j.error?.message || r.status));
  return j;
}
const memberPath = (p) =>
  Array.isArray(p) && p.length >= 1 && p.length <= 3 && p[0] === "Company Documents" && p.every((x) => typeof x === "string");

// ---------- backup ----------
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
async function runBackup(sql, by) {
  const rows = await sql.query("select col,id,data from docs order by col,id");
  const collections = {};
  for (const r of rows) (collections[r.col] ||= {})[r.id] = r.data;
  const lists = {};
  for (const [id, v] of Object.entries(collections.lists || {})) lists[id] = v.name || id;
  const lines = [["Name", "Email", "Phone", "Title", "Company", "City", "State", "Role", "List"].map(csvCell).join(",")];
  for (const d of Object.values(collections.contacts || {})) {
    let list = [];
    try {
      list = d.json ? JSON.parse(d.json) : d.rows || [];
    } catch {}
    for (const c of list) lines.push([...c.slice(0, 8), lists[d.list] || d.list || ""].map(csvCell).join(","));
  }
  const at = new Date();
  const stamp = new Date(at.getTime() + 5.5 * 36e5).toISOString().slice(0, 16).replace("T", " ").replace(":", "");
  const parent = await ensurePath(["Backups", stamp]);
  const a = await putFile("marketing-hub-backup.json", "application/json", parent,
    Buffer.from(JSON.stringify({ app: "marketing-hub", at: at.toISOString(), collections })));
  const b = await putFile("contacts.csv", "text/csv", parent, Buffer.from("\ufeff" + lines.join("\r\n")));
  const note = { at: at.getTime(), by, folder: stamp, contacts: lines.length - 1,
    link: `https://drive.google.com/drive/folders/${parent}` };
  await sql.query(
    "insert into docs(col,id,data) values('settings','backup',$1) on conflict (col,id) do update set data=excluded.data, updated_at=now()",
    [JSON.stringify(note)],
  );
  return { ...note, files: [a.name, b.name] };
}

// ---------- router ----------
export default async (req) => {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const method = req.method;
  try {
    if (parts[0] === "session" && method === "POST") {
      const { credential } = await req.json();
      const r = await login(credential);
      if (r.err) return r.err;
      return json({ token: makeToken(r.email, r.owner), email: r.email, owner: r.owner });
    }
    const who = readToken((req.headers.get("authorization") || "").replace(/^Bearer /, ""));
    if (!who) return fail(401, "Please sign in again.", "unauthenticated");
    const sql = await db();
    if (!who.owner) {
      const ok = await sql.query("select 1 from docs where col='users' and id=$1", [who.email]);
      if (!ok.length) return fail(403, "No access. Ask the owner to add your email.", "forbidden");
    }
    const driveOn = !!env("GOOGLE_REFRESH_TOKEN");

    if (parts[0] === "me") return json({ email: who.email, owner: who.owner, drive: driveOn });

    if (parts[0] === "stamp") {
      const rows = await sql.query("select col, max(updated_at)::text m, count(*)::int n from docs group by col");
      return json(Object.fromEntries(rows.map((r) => [r.col, r.m + "|" + r.n])));
    }

    if (parts[0] === "col") {
      const col = parts[1],
        id = parts[2];
      if (!COLS.has(col)) return fail(404, "Unknown collection.");
      if (col === "logins" && !who.owner) return fail(403, "Only the owner can see logins.", "forbidden");
      if (method === "GET" && !id) {
        const after = url.searchParams.get("after") || "";
        const lim = col === "contacts" ? 30 : 200;
        const rows = await sql.query(
          "select id,data from docs where col=$1 and id>$2 order by id limit $3",
          [col, after, lim + 1],
        );
        const more = rows.length > lim;
        const docs = rows.slice(0, lim);
        return json({ docs, next: more ? docs[docs.length - 1].id : null });
      }
      if (!id) return fail(400, "Missing id.");
      if (method === "GET") {
        const rows = await sql.query("select data from docs where col=$1 and id=$2", [col, id]);
        return json(rows.length ? { exists: true, data: rows[0].data } : { exists: false });
      }
      if (col === "logins") return fail(403, "Read only.", "forbidden");
      if (col === "users" && !who.owner) return fail(403, "Only the owner can change team members.", "forbidden");
      if (id.length > 200) return fail(400, "Id too long.");
      if (method === "PUT") {
        const { data, merge } = await req.json();
        if (!data || typeof data !== "object") return fail(400, "Missing data.");
        await sql.query(
          `insert into docs(col,id,data) values($1,$2,$3)
           on conflict (col,id) do update set data = ${merge ? "docs.data || excluded.data" : "excluded.data"}, updated_at=now()`,
          [col, id, JSON.stringify(data)],
        );
        return json({ ok: true });
      }
      if (method === "DELETE") {
        await sql.query("delete from docs where col=$1 and id=$2", [col, id]);
        return json({ ok: true });
      }
    }

    if (parts[0] === "signals") {
      if (method === "GET" && !parts[1]) {
        const o = Object.fromEntries(url.searchParams);
        const r = await listSignals(sql, o);
        const m = await sql.query("select data from docs where col='signals_meta' and id='status'");
        return json({ ...r, status: m[0]?.data || null });
      }
      if (parts[1] === "refresh" && method === "POST") return json(await refreshSignals(sql));
      if (parts[1] && method === "PUT") {
        await ensureSignals(sql);
        const { saved } = await req.json();
        await sql.query("update signals set saved=$2 where id=$1", [parts[1], !!saved]);
        return json({ ok: true });
      }
    }

    if (parts[0] === "drive") {
      if (!driveOn) return fail(503, "Google Drive is not connected yet. The owner needs to finish the Drive setup.", "drive_off");
      if (parts[1] === "session" && method === "POST") {
        const b = await req.json();
        if (!memberPath(b.path)) return fail(400, "Bad folder path.");
        const parent = await ensurePath(b.path);
        const url2 = await startResumable({ ...b, parent, origin: req.headers.get("origin") });
        return json({ url: url2 });
      }
      if (parts[1] === "upload" && method === "POST") {
        const b = await req.json();
        if (!memberPath(b.path)) return fail(400, "Bad folder path.");
        const parent = await ensurePath(b.path);
        const f = await putFile(b.name, b.mime || "application/octet-stream", parent, Buffer.from(b.b64, "base64"));
        return json({ id: f.id, link: f.webViewLink });
      }
      if (parts[1] === "share" && method === "POST") {
        if (!who.owner) return fail(403, "Only the owner can share.", "forbidden");
        const { email } = await req.json();
        const id = await ensurePath(["Company Documents"]);
        const r = await gfetch(
          `https://www.googleapis.com/drive/v3/files/${id}/permissions?sendNotificationEmail=false`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ type: "user", role: "reader", emailAddress: String(email).toLowerCase() }),
          },
        );
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          return fail(502, "Drive could not share the folder: " + (j.error?.message || r.status));
        }
        return json({ ok: true });
      }
    }

    if (parts[0] === "backup" && method === "POST") {
      if (!who.owner) return fail(403, "Only the owner can run a backup.", "forbidden");
      if (!driveOn) return fail(503, "Google Drive is not connected yet. The owner needs to finish the Drive setup.", "drive_off");
      return json(await runBackup(sql, who.email));
    }
    return fail(404, "Not found.");
  } catch (e) {
    return fail(500, e.message || "Server error.");
  }
};
