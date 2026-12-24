"use strict";
// A phone and the reminder sender it talks to, for the tests of Tell GI Hub:
// the sender is its real code (tools/agenda) with its storage in memory, and
// the phone is GI Hub's real page. Placeholder names only.
const assert = require("node:assert/strict");
const path = require("node:path");
const nodeCrypto = require("node:crypto");
const {pathToFileURL} = require("node:url");
const {load, state, ROOT} = require("./harness");

const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const ev = (id, t, d, s, e, x = {}) => ({id, t, d, s, e, ...x});
const sha = k => nodeCrypto.createHash("sha256").update(k).digest("hex");
const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const SENDER = "https://gi-hub-agenda.lethalnifty.workers.dev", SAID = "2026-11-09T14:00:00-05:00";

function kv() {
  const m = new Map();
  return {m, async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, String(v)); }, async delete(k) { m.delete(k); }};
}
// The inbox's one Durable Object, in memory.
function tellNs() {
  const m = new Map(), storage = {m,
    async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; },
    async put(k, v) { m.set(k, structuredClone(v)); },
    async delete(k) { return m.delete(k); }};
  let obj = null;
  return {storage, idFromName: n => n, get: () => ({async fetch(req) {
    if (!obj) obj = new (await mod("tell.mjs")).Tell({storage}, {});
    return obj.fetch(req);
  }})};
}
// The sender as the phone sees it, every request the phone made (with its
// body), and c.as: the shortcut or Claude's task calling it with their key.
// c.block: requests that don't get through.
async function sender(now) {
  const w = await mod("worker.mjs");
  const c = {w, env: {AGENDA: kv(), TELL: tellNs()}, calls: [], sent: [], now, block: null, pushed: [], sealed: []};
  c.pushFetch = async (url, init) => { c.pushed.push(url); c.sealed.push(init.body); return {status: 201}; };
  c.fetch = async (url, init = {}) => {
    const u = new URL(url), what = (init.method || "GET") + " " + u.pathname;
    if (!u.hostname.startsWith("gi-hub-agenda.")) throw new TypeError("Load failed");
    c.calls.push(what);
    c.sent.push({what, body: init.body ? JSON.parse(init.body) : null});
    if (c.block && c.block.test(what)) throw new TypeError("Load failed");
    return w.handle(new Request(url, init), c.env, c.now, c.pushFetch);
  };
  c.as = (tok, method, p, body) => w.handle(new Request(SENDER + p, {method,
    headers: {Authorization: "Bearer " + tok, ...(body ? {"Content-Type": "application/json"} : {})}, body: body ? JSON.stringify(body) : undefined}),
  c.env, c.now, c.pushFetch);
  return c;
}
// One thing said to the shortcut, and what Claude filed for it: the results as the sender keeps them.
async function files(c, results, text = "Flight on the 11th at 9:35", said = SAID) {
  assert.equal((await c.as(c.keys.shortcut, "POST", "/inbox", {text, at: said})).status, 200);
  const {items} = await (await c.as(c.keys.claude, "GET", "/inbox")).json();
  const r = await c.as(c.keys.claude, "POST", "/results", {results: results.map(x => ({item: items.at(-1).id, ...x}))});
  assert.equal(r.status, 200);
  return (await c.env.TELL.storage.get("results")).slice(-results.length);
}
// A shift schedule shared to Add to GI Hub, and the shifts Claude filed from it.
async function shares(c, shifts) {
  const r = await c.w.handle(new Request(SENDER + "/inbox", {method: "POST", body: new TextEncoder().encode("%PDF-1.7\n"),
    headers: {Authorization: "Bearer " + c.keys.shortcut, "Content-Type": "application/pdf", "X-At": SAID}}), c.env, c.now, c.pushFetch);
  assert.equal(r.status, 200);
  const {items} = await (await c.as(c.keys.claude, "GET", "/inbox")).json();
  const f = await c.as(c.keys.claude, "POST", "/results", {results: shifts.map(x => ({item: items.at(-1).id, kind: "event", c: "work", ...x}))});
  assert.equal(f.status, 200);
  return (await c.env.TELL.storage.get("results")).slice(-shifts.length);
}
// iPhone's push for the home-screen app. p.open: the message in a push sealed for it (RFC 8291).
function iphone() {
  let n = 0;
  const p = {perm: "default", sub: null};
  p.make = key => {
    const ecdh = nodeCrypto.createECDH("prime256v1"), auth = nodeCrypto.randomBytes(16);
    ecdh.generateKeys();
    p.open = body => {
      const b = Buffer.from(body), salt = b.subarray(0, 16), as = b.subarray(21, 86), sealed = b.subarray(86);
      const hk = (k, s, info, len) => Buffer.from(nodeCrypto.hkdfSync("sha256", k, s, info, len)), info = t => Buffer.from(`Content-Encoding: ${t}\0`);
      const ikm = hk(ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), as]), 32);
      const d = nodeCrypto.createDecipheriv("aes-128-gcm", hk(ikm, salt, info("aes128gcm"), 16), hk(ikm, salt, info("nonce"), 12));
      d.setAuthTag(sealed.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]).subarray(0, -1).toString());
    };
    const json = {endpoint: "https://web.push.apple.com/Q" + (++n), expirationTime: null,
      keys: {p256dh: ecdh.getPublicKey().toString("base64url"), auth: auth.toString("base64url")}};
    const sub = {key, toJSON: () => json, unsubscribe: async () => { if (p.sub === sub) p.sub = null; return true; }};
    return sub;
  };
  return p;
}
function install(h, p) {
  h.ctx.PushManager = function PushManager() {};
  h.ctx.Notification = {get permission() { return p.perm; }, requestPermission: async () => (p.perm = "granted")};
  h.ctx.navigator.serviceWorker = {ready: Promise.resolve({pushManager: {
    getSubscription: async () => p.sub,
    subscribe: async o => { p.sub = p.make(Buffer.from(Array.from(o.applicationServerKey)).toString("base64url")); return p.sub; }}})};
}
// Waits until the sender work in flight, and anything it started, is done.
async function settle(h) {
  for (let p = h.run("alertsWork"); ; p = h.run("alertsWork")) { await p; if (p === h.run("alertsWork")) return; }
}
async function openApp(c, items = [], now = "2026-11-09T14:00") {
  const h = load({today: now.slice(0, 10), state: state({}, {agenda: {items}}), fetch: c.fetch});
  h.setNow(now);
  h.phone = iphone();
  install(h, h.phone);
  await h.run("remindInit()");
  await settle(h);
  return h;
}
// A phone with reminders and Tell GI Hub on; c.keys are the keys it made.
async function tellPhone(items = []) {
  const c = await sender(at(2026, 11, 9, 14));
  const h = await openApp(c, items);
  h.click("setopen"); h.click("remindon"); await settle(h);
  h.click("telon"); await settle(h);
  c.keys = JSON.parse(h.store.get("gi-tell-v1")).keys;
  return {c, h};
}
// A pickup at a later minute (past the 20 seconds between pickups), and the plan upload after it.
async function pick(h, now) {
  h.setNow(now);
  await h.run("tellPick()");
  await settle(h);
}
const kept = h => JSON.parse(h.store.get("gi-tell-v1"));
// Something said to the double tap that shows its answer, with the two models'
// reading of it given (items); more: what else goes with it, such as re.
async function says(c, text, items, more = {}) {
  c.env.AI = {run: async () => ({response: JSON.stringify({items: [].concat(items)})})};
  const res = await c.as(c.keys.shortcut, "POST", "/inbox", {text, at: SAID, show: 1, ...more});
  assert.equal(res.status, 200);
  return res.json();
}
const week = h => { h.click("setclose"); h.click("tab", {page: "week"}); return h.html(); };
const cardOf = html => { const i = html.indexOf('<div class="card tellcard">'); return i < 0 ? "" : html.slice(i, html.indexOf("</section>", i)); };

module.exports = {at, ev, sha, mod, SENDER, SAID, kv, tellNs, sender, files, shares, iphone, install, settle, openApp, tellPhone, pick, kept, says, week, cardOf};
