"use strict";
// Tell GI Hub on the phone: the two keys Settings makes, picking up what
// Claude filed from the reminder sender, putting it in GI Hub once, and
// confirming it with the next plan upload. The sender here is its real code
// (tools/agenda) with its storage in memory. Full app only. Placeholder names only.
const test = require("node:test");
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

test("turning on makes two keys, sends only their fingerprints, and shows them to copy", async () => {
  const c = await sender(at(2026, 11, 9, 14)), h = await openApp(c);
  h.click("setopen");
  assert.match(h.html(), /Tell GI Hub uses the reminder sender: turn reminders on first\./);
  h.click("remindon"); await settle(h);
  assert.match(h.html(), /data-action="telon">Turn on Tell GI Hub<\/button>/);
  assert.ok(!c.calls.includes("PUT /tell"), "nothing about Tell GI Hub goes to the sender before you turn it on");
  h.click("telon"); await settle(h);
  const keys = kept(h).keys;
  for (const k of [keys.shortcut, keys.claude]) assert.match(k, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(keys.shortcut, keys.claude);
  assert.deepEqual(c.sent.find(x => x.what === "PUT /tell").body, {shortcut: sha(keys.shortcut), claude: sha(keys.claude)});
  // The sender knows the keys by their fingerprints: the shortcut's key now opens the inbox.
  assert.equal((await c.as(keys.shortcut, "POST", "/inbox", {text: "Dentist Friday at 9", at: SAID})).status, 200);
  const html = h.html();
  assert.match(html, /Shortcut key[\s\S]*?data-action="telcopy" data-which="shortcut"/);
  assert.match(html, /Claude key[\s\S]*?data-action="telcopy" data-which="claude"/);
  assert.ok(html.includes(keys.shortcut.slice(-4)) && !html.includes(keys.shortcut) && !html.includes(keys.claude), "only the last 4 show");
  assert.ok(!h.store.get("epa-state-v1").includes(keys.claude) && !h.val("Store.exportJSON()").includes(keys.claude), "never in the app's data or a backup");
  // Copy puts the whole key on the clipboard.
  const copied = [];
  h.ctx.navigator.clipboard = {writeText: async t => { copied.push(t); }};
  h.click("telcopy", {which: "claude"});
  await new Promise(r => setImmediate(r));
  assert.deepEqual(copied, [keys.claude]);
  assert.match(h.html(), /Claude key copied/);
  // A phone that can't copy shows the key whole, to copy by hand.
  h.ctx.navigator.clipboard = {writeText: async () => { throw new Error("not allowed"); }};
  h.click("telcopy", {which: "shortcut"});
  await new Promise(r => setImmediate(r));
  assert.ok(h.html().includes(`value="${keys.shortcut}"`));
});

test("results become Agenda events, to-dos, pearls and notes once, however often they come back", async () => {
  const {c, h} = await tellPhone();
  c.block = /^PUT \/alerts$/;   // the plan upload doesn't get through, so the results come back
  const r = await files(c, [
    {kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"},
    {kind: "todo", t: "Send the slides to Casey", d: "2026-11-10", s: "08:00", q: "Did you send the slides?"},
    {kind: "pearl", t: "In a variceal bleed, start octreotide and an antibiotic", topic: "Varices"},
    {kind: "note", t: "The clinic parking moved to level 3"}]);
  await pick(h, "2026-11-09T14:05");
  await pick(h, "2026-11-09T14:06");
  h.run("tellKept.seen = []");   // even a phone that forgot what it saw adds nothing twice
  await pick(h, "2026-11-09T14:07");
  assert.equal(c.calls.filter(x => x === "GET /results").length, 3);
  const a = h.saved().agenda;
  assert.deepEqual(a.items.map(x => [x.id, x.t, x.d, x.s, x.e, x.todo || null]), [
    [r[0].id, "Flight", "2026-11-11", "09:35", null, null],
    [r[1].id, "Send the slides to Casey", "2026-11-10", "08:00", null, {q: "Did you send the slides?", tom: 0, done: null}]]);
  assert.deepEqual(h.saved().pearls.filter(x => x.t.includes("octreotide")).map(x => [x.id, x.d, x.topic]), [["p" + r[2].id.slice(1), "2026-11-09", "Varices"]]);
  assert.deepEqual(a.notes.map(n => [n.id, n.t]), [["n" + r[3].id.slice(1), "The clinic parking moved to level 3"]]);
  assert.equal(kept(h).added.length, 4, "one entry each for the Claude added card");
  // In GI Hub now, the to-do asks at its time from the phone's own plan.
  assert.ok(h.val("alertPlan(callNow())").some(x => x.kind === "todo" && x.id === r[1].id + "@2026-11-10"));
});

test("GI Hub tells the sender your name from the call roster once, and again when it changes", async () => {
  const {c, h} = await tellPhone();
  const puts = () => c.sent.filter(x => x.what === "PUT /tell/me").map(x => x.body);
  h.run('RosterStore.state.me = "Quill"');
  await pick(h, "2026-11-09T14:05");
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(puts(), [{me: "Quill"}]);
  assert.equal(await c.env.TELL.storage.get("me"), "Quill");
  h.run('RosterStore.state.me = "Casey"');
  await pick(h, "2026-11-09T14:07");
  assert.deepEqual(puts(), [{me: "Quill"}, {me: "Casey"}]);
  assert.equal(kept(h).me, "Casey");
});

test("with no roster name GI Hub sends none", async () => {
  const {c, h} = await tellPhone();
  await pick(h, "2026-11-09T14:05");
  assert.ok(c.calls.includes("GET /results"));
  assert.ok(!c.calls.includes("PUT /tell/me"));
});

test("a name that didn't get through goes at a later pickup", async () => {
  const {c, h} = await tellPhone();
  c.block = /^PUT \/tell\/me$/;
  h.run('RosterStore.state.me = "Quill"');
  await pick(h, "2026-11-09T14:05");
  assert.equal(kept(h).me, "");
  c.block = null;
  await pick(h, "2026-11-09T14:06");
  assert.equal(kept(h).me, "Quill");
  assert.equal(await c.env.TELL.storage.get("me"), "Quill");
});

test("a shift filed twice from a revised schedule goes in Agenda once, and a night runs past midnight", async () => {
  const todo = {id: "x1", t: "ICU day shift: HSC MICU", d: "2026-11-15", s: "08:00", todo: {q: "", tom: 0, done: null}};
  const {c, h} = await tellPhone([todo]);
  const shifts = [{kind: "event", t: "ICU day shift: HSC MICU", d: "2026-11-15", s: "08:00", e: "17:00", c: "work"},
    {kind: "event", t: "ICU night shift: HSC MICU", d: "2026-11-20", s: "16:00", e: "08:00", c: "work"}];
  await files(c, shifts, "The ICU schedule");
  await pick(h, "2026-11-09T14:05");
  await files(c, shifts, "The revised ICU schedule");
  await pick(h, "2026-11-09T14:06");
  const a = h.saved().agenda;
  assert.deepEqual(a.items.filter(x => !x.todo).map(x => [x.t, x.d, x.s, x.e, x.d2 || null]), [
    ["ICU day shift: HSC MICU", "2026-11-15", "08:00", "17:00", null],
    ["ICU night shift: HSC MICU", "2026-11-20", "16:00", "08:00", "2026-11-21"]]);
  assert.equal(a.items.filter(x => x.todo).length, 1, "the to-do of the same words stays, beside the shift");
  assert.equal(kept(h).added.length, 2, "the repeats add nothing to the Claude added card");
});

// ---- A revised shift schedule ----------------------------------------------------------------------
const DAY = {t: "ICU day shift: HSC MICU", d: "2026-11-15", s: "08:00", e: "17:00", n: "Attendings Ames and Birch"};
const NIGHT = {t: "ICU night shift: HSC MICU", d: "2026-11-20", s: "16:00", e: "08:00", n: "Attendings Cole and Dunn"};
const shifts = h => h.saved().agenda.items.map(x => [x.id, x.t, x.d, x.s, x.e, x.d2 || null, x.n]);

test("a revised schedule changes the shift Agenda has to its new hours and names, with Undo", async () => {
  const {c, h} = await tellPhone();
  await shares(c, [DAY, NIGHT]);
  await pick(h, "2026-11-09T14:05");
  const [day, night] = shifts(h);
  const r = await shares(c, [{...DAY, e: "20:00", n: "Attendings Birch and Cole"}, NIGHT]);
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(shifts(h), [[day[0], DAY.t, DAY.d, "08:00", "20:00", null, "Attendings Birch and Cole"], night]);
  const card = cardOf(week(h));
  assert.match(card, new RegExp(`data-action="agopen" data-id="${day[0]}"><b>Changed: ICU day shift: HSC MICU, Sun 15 Nov, now 08:00 to 20:00\\. Attendings Birch and Cole</b>`),
    "the row says what's new and opens the shift");
  assert.equal(kept(h).added.length, 3, "the night that's the same adds no row");
  h.click("telundo", {id: r[0].id});
  assert.deepEqual(shifts(h), [day, night], "Undo puts back its old hours and names");
});

test("a shift whose start moved on a revised schedule moves, and isn't doubled", async () => {
  const {c, h} = await tellPhone();
  await shares(c, [DAY, NIGHT]);
  await pick(h, "2026-11-09T14:05");
  const [day, night] = shifts(h);
  await shares(c, [{...DAY, s: "07:00", e: "19:00"}, {...NIGHT, s: "17:00"}]);
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(shifts(h), [[day[0], DAY.t, DAY.d, "07:00", "19:00", null, DAY.n], [night[0], NIGHT.t, NIGHT.d, "17:00", "08:00", "2026-11-21", NIGHT.n]]);
  assert.match(cardOf(week(h)), /<b>Changed: ICU night shift: HSC MICU, Fri 20 Nov, now 17:00 to 08:00</);
});

test("a night cut short ends the same day, and an event over several days keeps its last", async () => {
  const {c, h} = await tellPhone([ev("a1", "Conference", "2026-11-24", "17:00", "12:00", {d2: "2026-11-27"})]);
  await shares(c, [NIGHT]);
  await pick(h, "2026-11-09T14:05");
  await shares(c, [{...NIGHT, e: "23:00"}]);
  await files(c, [{kind: "event", t: "Conference", d: "2026-11-24", s: "17:00", e: "13:00"}], "The conference starting the 24th at 5 ends at 1");
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(shifts(h).map(x => x.slice(1, 6)), [["Conference", "2026-11-24", "17:00", "13:00", "2026-11-27"], [NIGHT.t, NIGHT.d, "16:00", "23:00", null]]);
});

test("two shifts of one name on one day of a schedule both go in", async () => {
  const {c, h} = await tellPhone();
  await shares(c, [{...DAY, e: "12:00"}, {...DAY, s: "15:00", e: "20:00"}]);
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(shifts(h).map(x => [x[3], x[4]]), [["08:00", "12:00"], ["15:00", "20:00"]]);
});

test("words added to a shift's note stay when the schedule comes back the same", async () => {
  const {c, h} = await tellPhone();
  await shares(c, [DAY]);
  await pick(h, "2026-11-09T14:05");
  h.run(`agUpdate(agState().items[0].id, {n: "Attendings Ames and Birch. Bring the slides"})`);
  await shares(c, [DAY]);
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(shifts(h).map(x => x[6]), ["Attendings Ames and Birch. Bring the slides"]);
  assert.equal(kept(h).added.length, 1);
});

test("an event said again takes on what's new about it, and at another time it's another event", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", null, {n: "Bring the card"})]);
  const again = {kind: "event", t: "dentist", d: "2026-11-13", s: "09:00", e: "10:00", n: "Ask about the crown", al: ["1w@19:00"]};
  await files(c, [again], "The dentist Friday at 9 runs an hour, ask about the crown, remind me a week before");
  await pick(h, "2026-11-09T14:05");
  const has = () => h.saved().agenda.items.map(x => [x.id, x.s, x.e, x.n, x.al]), once = [["a1", "09:00", "10:00", "Bring the card · Ask about the crown", ["1w@19:00"]]];
  assert.deepEqual(has(), once, "the note you had stays");
  assert.match(cardOf(week(h)), /<b>Changed: Dentist, Fri 13 Nov, now 09:00 to 10:00, new alerts\. Ask about the crown</);
  await files(c, [again], "The dentist again");
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(has(), once);
  assert.equal(kept(h).added.length, 1, "nothing new, no row");
  await files(c, [{kind: "event", t: "Dentist", d: "2026-11-13", s: "15:00"}], "And the dentist at 3");
  await pick(h, "2026-11-09T14:07");
  assert.deepEqual(h.saved().agenda.items.map(x => x.s), ["09:00", "15:00"]);
});

test("a repeating event is never changed by one time of it filed again", async () => {
  const {c, h} = await tellPhone([ev("a1", "Soccer", "2026-11-12", "20:00", "21:30", {rep: "w"})]);
  await files(c, [{kind: "event", t: "Soccer", d: "2026-11-12", s: "20:00", e: "22:00"}], "Soccer Thursday 8 to 10");
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(h.saved().agenda.items.map(x => [x.id, x.e, x.rep]), [["a1", "21:30", "w"]]);
  assert.equal(kept(h).added.length, 0);
});

test("the notification says which shifts are new, changed or already there", async () => {
  const {c, h} = await tellPhone(), now = at(2026, 11, 9, 14, 6), EXTRA = {...DAY, d: "2026-12-20"};
  const says = async list => {
    await shares(c, list);
    const n = h.val(`noticeFor(${JSON.stringify(h.phone.open(c.sealed.at(-1)))}, remindBrief(${now}), ${now})`);
    return [n.title, n.body];
  };
  assert.deepEqual(await says([DAY, NIGHT]), ["Added 2 things", "ICU day shift: HSC MICU, Sun 15 Nov, 08:00. ICU night shift: HSC MICU, Fri 20 Nov, 16:00."]);
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(await says([DAY]), ["Already in Agenda", "ICU day shift: HSC MICU, Sun 15 Nov, 08:00."]);
  assert.deepEqual(await says([DAY, NIGHT]), ["Already in Agenda", "2 things, nothing changed."]);
  assert.deepEqual(await says([{...DAY, e: "20:00", n: "Attendings Birch and Cole"}, NIGHT]),
    ["Changed: ICU day shift: HSC MICU", "Sun 15 Nov, now 08:00 to 20:00. Attendings Birch and Cole. 1 other didn't change."]);
  assert.deepEqual(await says([{...DAY, n: "Attendings Birch and Cole"}]), ["Changed: ICU day shift: HSC MICU", "Sun 15 Nov. Attendings Birch and Cole."]);
  assert.deepEqual(await says([DAY, NIGHT, EXTRA]), ["Added: ICU day shift: HSC MICU, Sun 20 Dec, 08:00", "2 others didn't change."]);
  assert.deepEqual(await says([NIGHT, EXTRA, {...DAY, s: "07:00"}]),
    ["Changed 1, added 1", "ICU day shift: HSC MICU, Sun 15 Nov, now 07:00 to 17:00. ICU day shift: HSC MICU, Sun 20 Dec, 08:00. 1 other didn't change."]);
});

test("a push that comes after GI Hub took its results in never calls them old", async () => {
  const {c, h} = await tellPhone(), now = at(2026, 11, 9, 14, 6);
  await shares(c, [DAY]);
  await pick(h, "2026-11-09T14:06");
  const n = h.val(`noticeFor(${JSON.stringify(h.phone.open(c.sealed.at(-1)))}, remindBrief(${now}), ${now})`);
  assert.deepEqual([n.title, n.body], ["Claude filed what you said", "It's in GI Hub now."]);
});

test("a long schedule's one changed shift is named, wherever it is on it", async () => {
  const {c, h} = await tellPhone(), now = at(2026, 11, 9, 14, 6);
  const all = Array.from({length: 14}, (_, k) => ({...DAY, d: `2026-11-${16 + k}`}));
  await shares(c, all);
  await pick(h, "2026-11-09T14:06");
  await shares(c, all.map((x, k) => k === 12 ? {...x, e: "20:00"} : x));
  const n = h.val(`noticeFor(${JSON.stringify(h.phone.open(c.sealed.at(-1)))}, remindBrief(${now}), ${now})`);
  assert.deepEqual([n.title, n.body], ["Changed: ICU day shift: HSC MICU", "Sat 28 Nov, now 08:00 to 20:00. 13 others didn't change."]);
});

test("the next plan upload confirms what was picked up, even when the plan is unchanged", async () => {
  const {c, h} = await tellPhone();
  const plan = JSON.stringify(h.val("alertPlan(callNow())")), uploads = () => c.sent.filter(x => x.what === "PUT /alerts");
  const r = await files(c, [{kind: "pearl", t: "Lactulose until two or three soft stools a day"}, {kind: "note", t: "Bring the badge on Monday"}]);
  const before = uploads().length;
  await pick(h, "2026-11-09T14:05");
  assert.equal(uploads().length, before + 1, "one upload, though the plan is the same");
  assert.equal(JSON.stringify(uploads().at(-1).body.list), plan);
  assert.deepEqual(uploads().at(-1).body.ack.slice().sort(), r.map(x => x.id).sort());
  assert.deepEqual(kept(h).ack, []);
  assert.ok((await c.env.TELL.storage.get("results")).every(x => x.ack), "the sender has them as picked up");
  await pick(h, "2026-11-09T14:06");
  assert.equal(uploads().length, before + 1, "nothing new to confirm, no upload");
  // The next upload, with nothing waiting to confirm, carries the plan alone.
  h.click("setclose"); h.click("tab", {page: "agenda"});
  h.click("agnew"); h.run(`agSheet.t = "Dentist"; agSheet.d = "2026-11-13"`); h.click("agsave");
  await settle(h);
  assert.equal(uploads().length, before + 2);
  assert.equal(uploads().at(-1).body.ack, undefined);
});

test("a change moves the one event it matches, keeping its length", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Soccer", "2026-11-12", "19:00", "21:00"),
    ev("a3", "Night float handover", "2026-11-14", "22:00", "01:00"), ev("a4", "Grand rounds", "2026-11-18", "08:00", "09:00")]);
  await files(c, [{kind: "change", m: "the dentist appointment", to: {d: "2026-11-17", s: "14:00"}},
    {kind: "change", m: "handover", to: {s: "23:30"}}, {kind: "change", m: "grand rounds", to: {d: "2026-11-25"}}],
  "Move the dentist to next Tuesday at 2, the handover to 11:30 and grand rounds a week later");
  await pick(h, "2026-11-09T14:05");
  const items = h.saved().agenda.items, by = id => items.find(x => x.id === id), when = x => [x.d, x.s, x.e, x.d2];
  assert.deepEqual(when(by("a1")), ["2026-11-17", "14:00", "15:00", null]);
  assert.deepEqual(when(by("a3")), ["2026-11-14", "23:30", "02:30", "2026-11-15"], "past midnight, still three hours");
  assert.deepEqual(when(by("a4")), ["2026-11-25", "08:00", "09:00", null]);
  assert.deepEqual(when(by("a2")), ["2026-11-12", "19:00", "21:00", null], "the rest stay");
  // What each was before is kept for Undo.
  const undo = kept(h).added.find(x => x.undo && x.undo.put && x.undo.put.id === "a1");
  assert.deepEqual([undo.kind, undo.undo.put.d, undo.undo.put.s], ["change", "2026-11-13", "09:00"]);
});

test("a change with no match becomes a note, and with two asks which", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Dentist cleaning", "2026-11-20", "09:00", "10:00")]);
  const r = await files(c, [{kind: "change", m: "physio", cancel: true}, {kind: "change", m: "dentist", to: {s: "11:00"}}], "Cancel physio and move the dentist to 11");
  await pick(h, "2026-11-09T14:05");
  const a = h.saved().agenda;
  assert.deepEqual(a.items.map(x => [x.id, x.d, x.s]), [["a1", "2026-11-13", "09:00"], ["a2", "2026-11-20", "09:00"]], "nothing changed");
  assert.deepEqual(a.notes.map(n => [n.id, n.t]), [["n" + r[0].id.slice(1), "Couldn't find \"physio\" to cancel"]]);
  const added = kept(h).added, nf = added.find(x => x.id === r[0].id), which = added.find(x => x.id === r[1].id);
  assert.equal(nf.line, "Not found: physio, added to Notes");
  assert.deepEqual(which.ask.choices.map(x => x.id), ["a1", "a2"]);
  assert.deepEqual(which.ask.to, {s: "11:00"});
});

test("a change never touches a repeating event, a past one or a done to-do", async () => {
  const {c, h} = await tellPhone([ev("a1", "Soccer", "2026-11-12", "19:00", "21:00", {rep: "w"}), ev("a2", "Dentist", "2026-11-02", "09:00", "10:00"),
    {id: "a3", t: "Book the room", d: "2026-11-10", s: "08:00", todo: {q: "", tom: 0, done: "2026-11-09T15:00:00.000Z"}}]);
  await files(c, [{kind: "change", m: "soccer", cancel: true}, {kind: "change", m: "dentist", to: {d: "2026-11-20"}},
    {kind: "change", m: "book the room", cancel: true}], "Cancel soccer, move the dentist to the 20th, and cancel booking the room");
  await pick(h, "2026-11-09T14:05");
  const a = h.saved().agenda;
  assert.deepEqual(a.items.map(x => [x.id, x.d]), [["a1", "2026-11-12"], ["a2", "2026-11-02"], ["a3", "2026-11-10"]]);
  assert.deepEqual(a.notes.map(n => n.t), ["Couldn't find \"soccer\" to cancel", "Couldn't find \"dentist\" to move to Fri 20 Nov",
    "Couldn't find \"book the room\" to cancel"]);
});

test("an event Claude filed with the reminders you said keeps them; one with none said gets the usual two", async () => {
  const {c, h} = await tellPhone();
  await files(c, [{kind: "event", t: "Rounds talk", d: "2026-12-18", s: "12:00", al: ["30", "2w@19:00"]},
    {kind: "event", t: "Dentist", d: "2026-11-13", s: "09:00"}],
    "Rounds talk December 18 at noon, remind me two weeks before and 30 minutes before, and the dentist Friday at 9");
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(h.saved().agenda.items.map(x => [x.t, x.al]), [["Rounds talk", ["2w@19:00", "30"]], ["Dentist", null]]);
  assert.ok(h.val(`alertPlan(callNow())`).some(a => a.kind === "eve" && a.d === "2026-12-18" && a.t === at(2026, 12, 4, 19)), "two weeks before at 19:00");
});

test("a pickup with a sheet open saves but doesn't redraw", async () => {
  const {c, h} = await tellPhone();
  h.click("setclose"); h.click("tab", {page: "agenda"}); h.click("agnew");
  h.run(`agSheet.t = "Half-typed"`);
  const shown = h.html();
  await files(c, [{kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"}]);
  await pick(h, "2026-11-09T14:05");
  assert.equal(h.html(), shown, "no redraw under the open sheet");
  assert.equal(h.val("agSheet.t"), "Half-typed");
  assert.ok(h.saved().agenda.items.some(x => x.t === "Flight"));
  h.click("agclose");
  // Week shows the days ahead.
  h.click("agview", {view: "w"});
  assert.match(h.html(), /<b>Flight<\/b>/);
  // With nothing open, a pickup redraws.
  await files(c, [{kind: "event", t: "Soccer", d: "2026-11-12", s: "19:00"}], "Soccer Thursday evening");
  await pick(h, "2026-11-09T14:06");
  assert.match(h.html(), /<b>Soccer<\/b>/);
});

test("the test set runs from Settings and shows how Claude did", async () => {
  const {c, h} = await tellPhone();
  h.click("teltest"); await settle(h);
  assert.ok(c.calls.includes("POST /tell/test"));
  assert.equal((await c.env.TELL.storage.get("inbox")).filter(x => x.test).length, 28);
  h.click("telscore"); await settle(h);
  assert.match(h.html(), /0 of 27 right<\/b>, 0 filed so far/);
  assert.ok(h.html().includes("The test set: 25 made-up things said, a pair of made-up call sheets and a made-up ICU schedule, to see how Claude files them"));
  // A miss says what was wanted and what came; the sheets', what was read wrong.
  const ids = await c.env.TELL.storage.get("testIds"), sheet = await c.env.TELL.storage.get("testSheet");
  await c.env.TELL.storage.put("tests", {[ids[1]]: [{kind: "event", t: "Dentist", d: "2026-11-13", s: "21:00"}],
    [ids[23]]: [{kind: "event", t: "Rounds presentation", d: "2026-12-18", s: "12:00"}],
    [sheet.hsc]: [{kind: "note", t: "A shared file Claude couldn't read"}],
    [ids[25]]: [{kind: "event", t: "ICU day shift: HSC MICU", d: "2026-12-20", s: "08:00", e: "16:00", c: "work"}]});
  h.click("telscore"); await settle(h);
  const html = h.html();
  assert.match(html, /0 of 27 right<\/b>, 4 filed so far/);
  assert.ok(html.includes("Wanted event 2026-12-20 08:00 to 17:00 Work, event 2026-12-31 16:00 to 08:00 Work, event 2027-01-09 17:00 to 08:00 Work; " +
    "got event 2026-12-20 08:00 to 16:00 Work"), "the ICU schedule's miss, with the end times");
  assert.ok(html.includes("Wanted event 2026-11-13 09:00 Personal; got event 2026-11-13 21:00 Personal"), "a said test's miss");
  assert.ok(html.includes("Wanted event 2026-12-18 12:00 alerts 2w@19:00 1d@19:00 Work; got event 2026-12-18 12:00 Personal"), "a miss on the reminders and colour");
  assert.ok(html.includes("Wanted one call schedule; got note"), "the sheets' miss");
});

// ---- The Claude added card ------------------------------------------------------------------------
const week = h => { h.click("setclose"); h.click("tab", {page: "week"}); return h.html(); };
const cardOf = html => { const i = html.indexOf('<div class="card tellcard">'); return i < 0 ? "" : html.slice(i, html.indexOf("</section>", i)); };

test("the card lists what was added today with Undo, and folds away after a day", async () => {
  const {c, h} = await tellPhone();
  const r = await files(c, [{kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"},
    {kind: "todo", t: "Send the slides to Casey", d: "2026-11-10", s: "08:00", chk: true},
    {kind: "idea", for: "heidi", t: "Put the medication list above the plan"}], "Flight Wednesday at 9:35, remind me about the slides, and a Heidi idea");
  await pick(h, "2026-11-09T14:05");
  const html = week(h), i = html.indexOf('<div class="card tellcard">'), card = cardOf(html);
  assert.ok(i > html.indexOf("</header>") && i < html.indexOf('class="card agnext"'), "under the header, before the rest of Week");
  assert.match(card, /Claude added/);
  const lines = ["Flight, Wed 11 Nov, 09:35", "To-do: Send the slides to Casey, Tue 10 Nov, 08:00", "Heidi idea, waits for the desktop"];
  assert.deepEqual(lines.map(l => card.indexOf(l)).every((x, k, a) => x > 0 && (k === 0 || x > a[k - 1])), true, "in the order Claude filed them");
  for (const x of r) assert.match(card, new RegExp(`data-action="telundo" data-id="${x.id}">Undo<`));
  assert.match(card, /Tue 10 Nov, 08:00<\/b><\/button><span class="tellchk mono">Check this<\/span>/);
  assert.doesNotMatch(card, /\(check this\)/);
  // An event or to-do opens from its row.
  assert.match(card, new RegExp(`data-action="agopen" data-id="${r[0].id}"`));
  // A day later it has folded away.
  h.setNow("2026-11-10T14:06");
  assert.equal(cardOf(week(h)), "");
});

test("a scope case and a which-one question wait on the card until you deal with them", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Dentist", "2026-11-20", "09:00", "10:00")]);
  const r = await files(c, [{kind: "scope", text: "Colonoscopy, two small polyps taken with a cold snare", d: "2026-11-09"},
    {kind: "change", m: "dentist", to: {s: "11:00"}}, {kind: "note", t: "The clinic parking moved to level 3"}], "A scope case, and the dentist at 11");
  await pick(h, "2026-11-09T14:05");
  // Three days on, the note's row has folded away; the case and the question still wait.
  h.setNow("2026-11-12T14:05");
  let card = cardOf(week(h));
  assert.match(card, new RegExp(`data-action="telscope" data-id="${r[0].id}"`));
  assert.match(card, new RegExp(`data-action="telpick" data-id="${r[1].id}"`));
  assert.doesNotMatch(card, /Note: The clinic parking/);
  // Check in Endo hands the words to the Case box, and the row goes.
  h.click("telscope", {id: r[0].id});
  assert.equal(h.val("scopeCap.text"), "Colonoscopy, two small polyps taken with a cold snare");
  assert.doesNotMatch(cardOf(h.html()), /telscope/);
  // The answer shows for a day from now, with Undo.
  h.click("telpick", {id: r[1].id, item: "a2"});
  card = cardOf(h.html());
  assert.match(card, /Moved: Dentist to Fri 20 Nov, 11:00/);
  assert.match(card, new RegExp(`data-action="telundo" data-id="${r[1].id}"`));
  // However much comes after, a row still waiting is kept.
  const k = kept(h);
  k.added.unshift({id: "aaaaaaaaaa1", kind: "scope", line: "Scope case, check it in Endo", at: at(2026, 11, 1, 9), scope: {text: "Gastroscopy, normal", d: "2026-11-01"}});
  for (let i = 0; i < 45; i++) k.added.push({id: "an" + String(i).padStart(9, "0"), kind: "note", line: "Note " + i, at: at(2026, 11, 12, 14)});
  h.store.set("gi-tell-v1", JSON.stringify(k)); h.run("tellKept = null");
  await pick(h, "2026-11-12T15:00");
  assert.ok(kept(h).added.some(e => e.id === "aaaaaaaaaa1"));
  assert.equal(kept(h).added.length, 40);
});

test("Undo takes back each kind", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Physio", "2026-11-16", "16:00", "17:00")]);
  const r = await files(c, [
    {kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"},
    {kind: "todo", t: "Send the slides to Casey"},
    {kind: "change", m: "dentist", to: {d: "2026-11-17", s: "14:00"}},
    {kind: "change", m: "physio", cancel: true},
    {kind: "note", t: "The clinic parking moved to level 3"},
    {kind: "pearl", t: "Lactulose until two or three soft stools a day"},
    {kind: "pearl", t: "Rifaximin on top of lactulose for recurrent encephalopathy"},
    {kind: "idea", for: "gihub", t: "Show next week's calls on the Week tab"}], "A bit of everything");
  await pick(h, "2026-11-09T14:05");
  assert.equal(h.saved().agenda.items.length, 3, "the dentist moved, physio gone, the flight and the to-do in");
  assert.ok(await c.env.AGENDA.get("idea:" + r[7].id));
  // A pearl already sent to Drive stays; its row goes.
  h.run(`Store.state.pearls.find(p => p.t.startsWith("Rifaximin")).sent = "2026-11-09"`);
  for (const x of r) h.click("telundo", {id: x.id});
  await settle(h);
  const s = h.saved();
  assert.deepEqual(s.agenda.items.map(x => [x.id, x.d, x.s, x.e]), [["a1", "2026-11-13", "09:00", "10:00"], ["a2", "2026-11-16", "16:00", "17:00"]]);
  assert.deepEqual(s.agenda.notes, []);
  assert.deepEqual(s.pearls.map(p => p.t), ["Rifaximin on top of lactulose for recurrent encephalopathy"]);
  assert.ok(c.calls.includes("DELETE /idea/" + r[7].id));
  assert.equal(await c.env.AGENDA.get("idea:" + r[7].id), null);
  assert.match(h.html(), /Undone/);
  assert.deepEqual(kept(h).added, [], "every row went");
});

test("picking which dentist applies the change to that one", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Dentist cleaning", "2026-11-20", "09:00", "10:00")]);
  const r = await files(c, [{kind: "change", m: "dentist", to: {s: "11:00"}}, {kind: "change", m: "dentist", cancel: true}], "Move the dentist to 11, or cancel it");
  await pick(h, "2026-11-09T14:05");
  let card = cardOf(week(h));
  assert.match(card, /Which dentist\? Move to 11:00/);
  for (const item of ["a1", "a2"]) assert.match(card, new RegExp(`data-action="telpick" data-id="${r[0].id}" data-item="${item}">Dentist`));
  assert.match(card, new RegExp(`data-action="telpick" data-id="${r[0].id}" data-item="">Neither<`));
  h.click("telpick", {id: r[0].id, item: "a2"});
  const by = id => h.saved().agenda.items.find(x => x.id === id);
  assert.deepEqual([by("a1").s, by("a2").s, by("a2").e], ["09:00", "11:00", "12:00"]);
  card = cardOf(h.html());
  assert.doesNotMatch(card, new RegExp(`data-id="${r[0].id}" data-item`));
  assert.match(card, /Moved: Dentist cleaning to Fri 20 Nov, 11:00/);
  // Neither: nothing changes and the question goes.
  h.click("telpick", {id: r[1].id, item: ""});
  assert.deepEqual(h.saved().agenda.items.map(x => x.id), ["a1", "a2"]);
  assert.doesNotMatch(cardOf(h.html()), /data-action="telpick"/);
  h.click("telundo", {id: r[0].id});
  assert.deepEqual([by("a2").s, by("a2").e], ["09:00", "10:00"]);
});

test("a scope case opens the Endo check with its words", async () => {
  const {c, h} = await tellPhone();
  const r = await files(c, [{kind: "scope", text: "Colonoscopy, two polyps, cold snare"}], "Scope case: colonoscopy, two polyps, cold snare");
  await pick(h, "2026-11-09T14:05");
  assert.match(cardOf(week(h)), new RegExp(`Scope case, check it in Endo[\\s\\S]*?data-action="telscope" data-id="${r[0].id}">Check in Endo<`));
  h.click("telscope", {id: r[0].id});
  assert.equal(h.val("scopeSheet.kind"), "capture");
  assert.deepEqual([h.val("scopeCap.text"), h.val("scopeCap.day")], ["Colonoscopy, two polyps, cold snare", "2026-11-09"]);
  assert.ok(h.val("scopeCap.cards.length") >= 1);
});

test("Week says Waiting for Claude when the sender says so, and not before", async () => {
  const {c, h} = await tellPhone();
  assert.equal((await c.as(c.keys.shortcut, "POST", "/inbox", {text: "Dentist Friday at 9", at: SAID})).status, 200);
  c.now = at(2026, 11, 9, 14, 10);
  await pick(h, "2026-11-09T14:10");
  assert.doesNotMatch(week(h), /Waiting for Claude/);
  c.now = at(2026, 11, 9, 14, 16);
  await pick(h, "2026-11-09T14:16");
  assert.match(week(h), /Waiting for Claude/);
});

// ---- Notifications ----------------------------------------------------------------------------------
test("the added notification names one thing in its title, and counts several", () => {
  const h = load({today: "2026-11-09"});
  const say = m => h.val(`noticeFor(${JSON.stringify(m)}, null, 0)`);
  assert.deepEqual(say({kind: "added", t: 5, lines: ["Flight, Wed 11 Nov, 09:35"], more: 0, fin: false}),
    {title: "Added: Flight, Wed 11 Nov, 09:35", body: "", tag: "gi-added-5", url: "./"});
  assert.deepEqual(say({kind: "added", t: 5, lines: ["Flight, Wed 11 Nov, 09:35", "To-do: Send the slides, Tue 10 Nov, 08:00"], more: 2, fin: true}),
    {title: "Added 4 things", body: "Flight, Wed 11 Nov, 09:35. To-do: Send the slides, Tue 10 Nov, 08:00, and 2 more. Open GI Hub to finish.", tag: "gi-added-5", url: "./"});
  assert.equal(say({kind: "added", t: 5, lines: ["Cancel: dentist"], more: 0, fin: true}).body, "Open GI Hub to finish.");
});

test("an event Claude added alerts with its own words before GI Hub has it", () => {
  const h = load({today: "2026-11-10", state: state({}, {agenda: {items: [ev("a1", "Dentist", "2026-11-11", "15:30", "16:30")]}})});
  h.setNow("2026-11-10T19:00");
  const s = at(2026, 11, 11, 9, 35), now = at(2026, 11, 11, 9, 5), soon = {kind: "ev", t: now, s, id: "a9b8c7d6e5f@2026-11-11", w: "Flight"};
  const said = {title: "Flight at 09:35", body: "In 30 minutes.", tag: "gi-ev-a9b8c7d6e5f@2026-11-11-30", url: "./#agenda"};
  assert.deepEqual(h.val(`noticeFor(${JSON.stringify(soon)}, null, ${now})`), said);
  assert.deepEqual(h.val(`noticeFor(${JSON.stringify(soon)}, remindBrief(${now}), ${now})`), said);
  const eve = at(2026, 11, 10, 19), msg = {kind: "eve", t: eve, d: "2026-11-11", w: [{id: "a9b8c7d6e5f", t: "Flight", s: "09:35"}]};
  const both = {title: "Tomorrow: 2 things", body: "Flight at 09:35, Dentist at 15:30.", tag: "gi-eve-2026-11-11@2026-11-10T19:00", url: "./#agenda"};
  assert.deepEqual(h.val(`noticeFor(${JSON.stringify(msg)}, remindBrief(${eve}), ${eve})`), both);
  // Once GI Hub has it, it's named once.
  h.run(`agState().items.push(agItemClean({id: "a9b8c7d6e5f", t: "Flight", d: "2026-11-11", s: "09:35"})); Store.save()`);
  assert.deepEqual(h.val(`noticeFor(${JSON.stringify(msg)}, remindBrief(${eve}), ${eve})`), both);
});

test("an added push tells the open app to pick up", async () => {
  const fs = require("node:fs"), vm = require("node:vm"), handlers = {}, posted = [];
  const ctx = {URL, console, Date, Response: class {},
    caches: {open: async () => ({match: async () => undefined, put: async () => {}}), keys: async () => [], match: async () => undefined},
    importScripts: f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx),
    self: {addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {},
      registration: {scope: "https://lethalnifty.github.io/epa-tracker/", showNotification: async () => {}},
      clients: {claim() {}, matchAll: async () => [{postMessage: m => posted.push(m)}], openWindow: async () => {}}}};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), ctx);
  const push = async msg => { let p; handlers.push({data: {json: () => msg}, waitUntil: x => { p = x; }}); await p; };
  await push({kind: "ev", t: 1, s: 2, id: "a1@2026-11-11"});
  assert.deepEqual(posted, [], "a reminder doesn't");
  await push({kind: "added", t: 1, lines: ["Flight, Wed 11 Nov, 09:35"], more: 0, fin: false});
  // The message is made inside the worker's sandbox, so compare it as plain data.
  assert.deepEqual(posted.map(m => ({...m})), [{tell: 1}]);
  const h = load({today: "2026-11-09"});
  h.run("window.__picks = 0; tellPick = () => { __picks++; return Promise.resolve(); }");
  h.run("appMessage({tell: 1})");
  assert.equal(h.val("__picks"), 1);
});

// ---- The + box for typing ----------------------------------------------------------------------
const tabs = h => [...h.html().matchAll(/data-action="plusto" data-to="(\w)"/g)].map(m => m[1]);
// The + opened, switched to Tell, and words typed in its box.
function typeTell(h, words) {
  h.click("scopeopen");
  h.click("plusto", {to: "t"});
  h.fire("input", {dataset: {tel: "text"}, value: words});
}

test("the + has a Tell switch only when Tell GI Hub is on", async () => {
  const off = await openApp(await sender(at(2026, 11, 9, 14)));
  off.click("scopeopen");
  assert.deepEqual(tabs(off), ["c", "e", "p"], "reminders off: no Tell");
  assert.match(off.html(), /class="segtabs three plusseg"/);

  const {h} = await tellPhone();
  h.click("setclose"); h.click("scopeopen");
  assert.deepEqual(tabs(h), ["c", "e", "p", "t"]);
  assert.match(h.html(), /class="segtabs four plusseg"/);
  assert.match(h.html(), /data-to="t">[^<]*<svg[^>]*><use href="#i-mic"\/><\/svg>Tell<\/button>/);
  // Switching to it brings up the keyboard on its box, one tap from the mic.
  let focused = 0;
  h.els.tellbox = {focus: () => { focused++; }};
  h.click("plusto", {to: "t"});
  assert.equal(h.val("plusOn"), "t");
  assert.match(h.html(), /<textarea id="tellbox"[^>]*data-tel="text"/);
  assert.equal(focused, 1);
  // The words stay while you look at Case and come back.
  h.fire("input", {dataset: {tel: "text"}, value: "Dentist Friday at 3"});
  h.click("plusto", {to: "c"}); h.click("plusto", {to: "t"});
  assert.match(h.html(), />Dentist Friday at 3<\/textarea>/);
  // Closing ends the + flow.
  h.click("telclose");
  assert.equal(h.val("plusOn"), null);
  assert.ok(!/data-tel="text"/.test(h.html()));
  assert.equal(h.val("anySheet()"), false);

  h.click("setopen"); h.click("teloff"); await settle(h); h.click("setclose");
  h.click("scopeopen");
  assert.deepEqual(tabs(h), ["c", "e", "p"], "turned off: the switch goes");
});

test("what you type goes to the inbox with the phone's clock and offset", async () => {
  const {c, h} = await tellPhone();
  h.click("setclose");
  h.setNow("2026-11-09T14:05");
  typeTell(h, "  Dentist Friday at 3  ");
  h.click("telsay"); await settle(h);
  assert.deepEqual(c.sent.filter(x => x.what === "POST /inbox").map(x => x.body),
    [{text: "Dentist Friday at 3", at: "2026-11-09T14:05:00-05:00"}]);
  const inbox = await c.env.TELL.storage.get("inbox");
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].text, "Dentist Friday at 3");
  assert.equal(inbox[0].off, -300);
  // Sent: the + closes and says so.
  assert.equal(h.val("plusOn"), null);
  assert.ok(!/data-tel="text"/.test(h.html()));
  assert.match(h.html(), /Sent to Claude\. It files it in a few minutes\./);
  // Nothing typed: nothing goes.
  typeTell(h, "   ");
  h.click("telsay"); await settle(h);
  assert.equal(c.sent.filter(x => x.what === "POST /inbox").length, 1);
  assert.match(h.html(), /Type or say something first\./);
});

test("with no signal it waits, and goes by itself once there's signal, at the time it was said", async () => {
  const {c, h} = await tellPhone();
  h.click("setclose");
  h.setNow("2026-11-09T14:05");
  typeTell(h, "Flight on the 11th at 9:35");
  c.block = /^POST \/inbox$/;
  h.click("telsay"); await settle(h);
  assert.match(h.html(), /No signal\. It goes to Claude by itself once you have signal\./);
  assert.equal(h.val("plusOn"), null);
  assert.equal(await c.env.TELL.storage.get("inbox"), undefined);
  assert.deepEqual(JSON.parse(h.store.get("gi-tell-v1")).out, [{text: "Flight on the 11th at 9:35", at: "2026-11-09T14:05:00-05:00"}]);
  // The Tell box says one is waiting.
  h.click("scopeopen"); h.click("plusto", {to: "t"});
  assert.match(h.html(), /One thing waiting for signal to go to Claude\./);
  h.click("telclose");
  // Still no signal: it keeps waiting.
  await h.run("tellPick(true)"); await settle(h);
  assert.equal(JSON.parse(h.store.get("gi-tell-v1")).out.length, 1);
  // Signal again: the next pickup sends it, as it was said.
  c.block = null;
  h.setNow("2026-11-09T15:30");
  await h.run("tellPick(true)"); await settle(h);
  assert.deepEqual(c.sent.filter(x => x.what === "POST /inbox").map(x => x.body).slice(-1), [{text: "Flight on the 11th at 9:35", at: "2026-11-09T14:05:00-05:00"}]);
  assert.deepEqual((await c.env.TELL.storage.get("inbox")).map(x => x.text), ["Flight on the 11th at 9:35"]);
  assert.equal(JSON.parse(h.store.get("gi-tell-v1")).out.length, 0);
  assert.match(h.html(), /Sent to Claude what you said earlier/);
});

test("words typed for Tell come back after iOS closes the app, until sent or closed", async () => {
  const {c, h} = await tellPhone();
  h.click("setclose");
  h.setNow("2026-11-09T10:20");
  typeTell(h, "Renew the parking pass Monday");
  // The same phone, opened again: the Tell box opens by itself with the words.
  const h2 = load({today: "2026-11-09", store: h.store, fetch: c.fetch});
  assert.equal(h2.val("plusOn"), "t");
  assert.match(h2.html(), />Renew the parking pass Monday<\/textarea>/);
  assert.match(h2.html(), /Restored from 10:20, not saved yet/);
  h2.click("telclose");
  assert.equal(h2.val("drafts.tell"), undefined);
  assert.equal(load({today: "2026-11-09", store: h.store, fetch: c.fetch}).val("plusOn"), null, "closed on purpose: they go");
});
