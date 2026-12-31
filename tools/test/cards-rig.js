"use strict";
// What the tests of Cards and of pearls share: the sender's real code
// (tools/agenda) with storage in memory, a PC of a few lines, and a phone
// signed in to it. Made-up cards.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {load, ROOT} = require("./harness");

const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const TOK = "p".repeat(43), PC = "c".repeat(43), SENDER = "https://gi-hub-agenda.lethalnifty.workers.dev";
const A = "p000000000a", B = "p000000000b", C = "p000000000c";

function kv() {
  const m = new Map([["auth", sha(TOK)], ["cards:pc", sha(PC)]]);
  return {m,
    async get(k, type) {
      if (!m.has(k)) return null;
      const v = m.get(k);
      if (type === "arrayBuffer") return typeof v === "string" ? new TextEncoder().encode(v).buffer : v.slice(0);
      return typeof v === "string" ? v : new TextDecoder().decode(v);
    },
    async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({prefix = ""} = {}) { return {keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({name}))}; }};
}
// The sender as the phone and the PC see it. c.block: what doesn't get through.
async function sender() {
  const {handle} = await mod("worker.mjs"), c = {env: {AGENDA: kv()}, calls: [], block: null, now: "2026-12-23T09:15"};
  c.fetch = async (url, init = {}) => {
    const what = (init.method || "GET") + " " + new URL(url).pathname;
    c.calls.push(what);
    if (c.block && c.block.test(what)) throw new TypeError("Load failed");
    return handle(new Request(url, init), c.env, Date.now());
  };
  c.pc = async (method, p, body) => {
    const r = await handle(new Request(SENDER + p, {method, headers: {Authorization: "Bearer " + PC}, body: body && JSON.stringify(body)}), c.env, +new Date(c.now));
    return r.status === 204 ? null : r.json();
  };
  // What the PC's sync does: the piles, then the list.
  c.send = async (piles, more = {}) => {
    for (const p of piles) await c.pc("PUT", "/cards/pile/" + p.id, p);
    const r = await c.pc("PUT", "/cards", {v: 1, at: "2026-12-23T09:15:00", way: {anki: 0, edits: 0, asks: 0}, done: null, problems: [], taken: [],
      piles: piles.map(({id, v, label, sub, kind, cards}) => ({id, v, label, sub, kind, n: cards.length})), ...more});
    assert.deepEqual(r, {ok: true});
  };
  c.oks = async () => (await c.pc("GET", "/cards/ok")).oks;
  return c;
}
const card = (i, x = {}) => ({id: "k00" + i, h: "h" + i, text: `<b>Topic ${i}</b> has {{c1::fact ${i}::which?}}.`, extra: `Why ${i}.`, src: "Test Book, p. " + i, crops: [], ...x});
const pile = (id = A, cards = [card(1), card(2), card(3)], x = {}) => ({id, v: "v1", label: "Mayo Ch 1", sub: "p. 1 to 2", kind: "new", cards, crops: {}, ...x});
function phone(c, opts = {}) {
  const store = opts.store || new Map([["gi-alerts-v1", JSON.stringify({tok: TOK, key: "k"})]]);
  const p = load({store, fetch: c.fetch, today: "2026-12-23", ...opts});
  p.setNow("2026-12-23T10:00");
  p.pick = () => p.run("cardsPick(true)");
  p.flushed = () => p.run("cardsWork");
  p.dec = id => p.val(`cardsDec(${JSON.stringify(id)})`);
  p.left = id => p.val(`cardsLeft(${JSON.stringify(id)})`);
  p.text = () => p.html().replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  p.open = id => p.run(`cardsOpen(${JSON.stringify(id)})`);
  p.see = () => p.run(`studyTab = "c"; go({page: "study"})`);
  p.up = () => p.val("cardsUp && {id: cardsUp.id, i: cardsUp.i, end: cardsUp.end, shown: cardsUp.shown}");
  return p;
}
async function ready(piles = [pile()], more) {
  const c = await sender();
  await c.send(piles, more);
  const p = phone(c);
  await p.pick();
  p.see();
  return {c, p};
}

module.exports = {mod, sha, TOK, PC, SENDER, A, B, C, kv, sender, card, pile, phone, ready};
