// Study > Cards end to end on this computer: the app from this checkout and the
// reminder sender's own code (tools/agenda) on one local port, with the
// sender's storage in memory. Nothing here reaches the real sender or a phone.
//
//   node tools/preview/cards-loop.mjs <port> [http://127.0.0.1:<port of a stand-in PC>]
//
// It prints the address and the key a PC would use (phone.py's Sender takes
// both). The page opens already connected, asks this server instead of the
// real one, and has __offline = true to play losing the signal. /pc/... is
// passed on to the stand-in PC, so one script in the page can run both ends.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {handle} from "../agenda/worker.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SENDER = "https://gi-hub-agenda.lethalnifty.workers.dev";
const TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png"};
const sha = s => crypto.createHash("sha256").update(s).digest("hex"), key = () => crypto.randomBytes(32).toString("base64url");

export function memoryKV(seed) {
  const m = new Map(Object.entries(seed)), bytes = v => (typeof v === "string" ? new TextEncoder().encode(v).buffer : v.slice(0));
  return {m,
    async get(k, type) { const v = m.get(k); return v === undefined ? null : type === "arrayBuffer" ? bytes(v) : typeof v === "string" ? v : new TextDecoder().decode(v); },
    async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({prefix = "", limit = 1000} = {}) { return {keys: [...m.keys()].filter(k => k.startsWith(prefix)).sort().slice(0, limit).map(name => ({name})), list_complete: true}; }};
}
const inPage = tok => `<script>(() => {
  if (!localStorage.getItem("gi-alerts-v1")) localStorage.setItem("gi-alerts-v1", JSON.stringify({tok: ${JSON.stringify(tok)}, key: "local"}));
  const real = window.fetch.bind(window);
  window.fetch = (u, i) => {
    const s = String(u && u.url || u), ours = s.startsWith(${JSON.stringify(SENDER)});
    if (window.__offline && ours) return Promise.reject(new TypeError("Load failed"));
    return ours ? real(s.replace(${JSON.stringify(SENDER)}, location.origin + "/sender"), i) : real(u, i);
  };
})();</script>`;

export async function start(port, pc) {
  const tok = key(), pcKey = key(), env = {AGENDA: memoryKV({auth: sha(tok), "cards:pc": sha(pcKey)})};
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:" + port), body = [];
    for await (const b of req) body.push(b);
    const pass = async (to, call) => {
      const r = await call(new Request(to, {method: req.method, headers: Object.entries(req.headers).filter(([k]) => /^(authorization|content-type)$/.test(k)),
        body: body.length ? Buffer.concat(body) : undefined}));
      res.writeHead(r.status, {"Content-Type": r.headers.get("content-type") || "text/plain"});
      res.end(Buffer.from(await r.arrayBuffer()));
    };
    try {
      if (url.pathname.startsWith("/sender/")) return await pass("https://sender" + url.pathname.slice(7) + url.search, r => handle(r, env));
      if (url.pathname.startsWith("/pc/") && pc) return await pass(pc + url.pathname.slice(3), fetch);
      const file = path.join(ROOT, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
      // No service worker: a rig must never serve yesterday's app.
      if (!file.startsWith(ROOT) || path.basename(file) === "sw.js" || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, {"Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store"});
      const data = fs.readFileSync(file);
      res.end(path.basename(file) === "index.html" ? data.toString("utf8").replace("<body>", () => "<body>" + inPage(tok)) : data);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  await new Promise((ok, bad) => { srv.once("error", bad); srv.listen(port, "127.0.0.1", ok); });
  return {url: `http://127.0.0.1:${port}`, sender: `http://127.0.0.1:${port}/sender`, key: pcKey, env, close: () => srv.close()};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await start(+process.argv[2] || 8750, process.argv[3]);
  console.log(`${s.url}\nsender ${s.sender}\nkey    ${s.key}`);
}
