"use strict";
// The sender's /cards (tools/agenda/cards.mjs): piles of new Anki cards from
// the PC to the phone, and the phone's approvals back. Run the way Cloudflare
// runs it, with KV in memory.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {ROOT} = require("./harness");

const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const PHONE = "p".repeat(43), PC = "c".repeat(43), OTHER = "x".repeat(43);
const PILE = "p0123456789", OK = "kabcdefghij";

function kv() {
  const m = new Map([["auth", sha(PHONE)], ["cards:pc", sha(PC)]]);
  return {
    m, puts: 0,
    async get(k, type) {
      if (!m.has(k)) return null;
      const v = m.get(k);
      if (type === "arrayBuffer") return typeof v === "string" ? new TextEncoder().encode(v).buffer : v.slice(0);
      return typeof v === "string" ? v : new TextDecoder().decode(v);
    },
    async put(k, v) { this.puts++; m.set(k, typeof v === "string" ? v : v instanceof ArrayBuffer ? v.slice(0) : new Uint8Array(v).buffer); },
    async delete(k) { m.delete(k); },
    async list({prefix = "", limit = 1000} = {}) {
      return {keys: [...m.keys()].filter(k => k.startsWith(prefix)).sort().slice(0, limit).map(name => ({name})), list_complete: true};
    },
  };
}
async function phoneAndPc() {
  const {handle} = await mod("worker.mjs"), env = {AGENDA: kv()};
  const ask = tok => async (method, p, body) => {
    const headers = tok ? {Authorization: "Bearer " + tok} : {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await handle(new Request("https://sender" + p, {method, headers,
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)}), env, 1790000000000);
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) {}
    return {status: res.status, data, text, res};
  };
  return {env, phone: ask(PHONE), pc: ask(PC), other: ask(OTHER), nobody: ask(null)};
}
const OKAY = {id: OK, pile: PILE, v: "aa", at: "2026-12-23T09:00:00-05:00", cards: {k001: {d: "keep", h: "01234567"}}};

test("the PC's list and piles reach the phone exactly as sent", async () => {
  const {phone, pc} = await phoneAndPc();
  assert.deepEqual((await phone("GET", "/cards")).data, {list: null});
  const list = {v: 1, piles: [{id: PILE, v: "aa", label: "Pile one", n: 2}], taken: []};
  assert.equal((await pc("PUT", "/cards", list)).status, 200);
  const {got: when, ...there} = (await phone("GET", "/cards")).data.list;
  assert.deepEqual(there, list);
  assert.equal(when, 1790000000000, "when it came in, by the sender's clock: the PC's own can be wrong");
  const pile = '{"v":"aa", "cards":[{"id":"k001","text":"µ, é and {{c1::x}}"}]}';
  assert.equal((await pc("PUT", "/cards/pile/" + PILE, pile)).status, 200);
  const got = await phone("GET", "/cards/pile/" + PILE);
  assert.equal(got.text, pile);
  assert.match(got.res.headers.get("Content-Type"), /json/);
  assert.equal(got.res.headers.get("Access-Control-Allow-Origin"), "https://lethalnifty.github.io");
  assert.equal((await pc("DELETE", "/cards/pile/" + PILE)).status, 204);
  assert.equal((await phone("GET", "/cards/pile/" + PILE)).status, 404);
});

test("an approval waits for the PC until it is taken, and sending it twice leaves one", async () => {
  const {phone, pc} = await phoneAndPc();
  assert.deepEqual((await pc("GET", "/cards/ok")).data, {oks: []});
  assert.equal((await phone("POST", "/cards/ok", OKAY)).status, 200);
  assert.equal((await phone("POST", "/cards/ok", OKAY)).status, 200);
  assert.deepEqual((await pc("GET", "/cards/ok")).data, {oks: [OKAY]});
  assert.equal((await pc("DELETE", "/cards/ok/" + OK)).status, 204);
  assert.deepEqual((await pc("GET", "/cards/ok")).data, {oks: []});
});

test("each key opens only its own side", async () => {
  const {env, phone, pc, other, nobody} = await phoneAndPc();
  for (const [who, m, p, b] of [
    [phone, "PUT", "/cards", {piles: []}], [phone, "PUT", "/cards/pile/" + PILE, "{}"], [phone, "DELETE", "/cards/pile/" + PILE],
    [phone, "GET", "/cards/ok"], [phone, "DELETE", "/cards/ok/" + OK], [pc, "POST", "/cards/ok", OKAY],
    [other, "GET", "/cards"], [other, "PUT", "/cards", {piles: []}], [other, "GET", "/cards/ok"], [nobody, "GET", "/cards"],
    [nobody, "GET", "/cards/pile/" + PILE], [nobody, "POST", "/cards/ok", OKAY]])
    assert.equal((await who(m, p, b)).status, 401, `${m} ${p}`);
  assert.equal(env.AGENDA.puts, 0, "nothing was kept");
  // The PC's key opens nothing else the sender has.
  for (const [m, p, b] of [["PUT", "/alerts", {list: []}], ["GET", "/status"], ["POST", "/test"], ["DELETE", "/sub"]])
    assert.equal((await pc(m, p, b)).status, 401, `${m} ${p}`);
});

test("with no PC set up, only the phone gets in", async () => {
  const {env, phone, pc} = await phoneAndPc();
  env.AGENDA.m.delete("cards:pc");
  assert.equal((await pc("PUT", "/cards", {piles: []})).status, 401);
  assert.equal((await phone("GET", "/cards")).status, 200);
});

test("what isn't a list, a pile or an approval is turned away", async () => {
  const {env, phone, pc} = await phoneAndPc();
  for (const [who, m, p, b, want] of [
    [pc, "PUT", "/cards", "nope", 400], [pc, "PUT", "/cards", {piles: "x"}, 400], [pc, "PUT", "/cards", {piles: [], pad: "x".repeat(100001)}, 413],
    [pc, "PUT", "/cards/pile/../auth", "{}", 404], [pc, "PUT", "/cards/pile/nope", "{}", 400], [pc, "PUT", "/cards/pile/" + PILE, "<html>", 400],
    [pc, "PUT", "/cards/pile/" + PILE, "{" + " ".repeat(12 * 1024 * 1024), 413],
    [phone, "POST", "/cards/ok", {...OKAY, id: "k1"}, 400], [phone, "POST", "/cards/ok", {...OKAY, pile: "x"}, 400],
    [phone, "POST", "/cards/ok", {...OKAY, cards: {}}, 400], [phone, "POST", "/cards/ok", {...OKAY, cards: []}, 400],
    [phone, "POST", "/cards/ok", {...OKAY, pad: "x".repeat(400001)}, 413], [pc, "DELETE", "/cards/ok/auth", undefined, 400],
    [phone, "GET", "/cards/other", undefined, 404], [phone, "PATCH", "/cards", {}, 405]])
    assert.equal((await who(m, p, b)).status, want, `${m} ${p} ${String(JSON.stringify(b)).slice(0, 40)}`);
  assert.equal(env.AGENDA.puts, 0);
});
