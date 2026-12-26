"use strict";
// GI Hub's calendar for the iPhone (cal-out.js): the file the phone makes, read
// back with GI Hub's own calendar reader, and how it gets to the sender (its
// real code, tell-rig.js). Invented events and names only, and every address is
// made up as the test runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");
const {at, ev, tellPhone, openApp, sender, settle, pick, kept, iphone, install} = require("./tell-rig");

const HERE = "Etc/GMT+5";
test.afterEach(() => { process.env.TZ = HERE; });

const TODAY = "2026-11-09", ALL = {ev: true, call: true, read: true};   // a Monday
const WHO = {so: "Moss", hsc: {att: "Brook", res: "Flint"}, stb: {att: "Casey", res: null}};
// Back to back, so one stretch: Friday evening to Saturday evening; then a Tuesday night.
const CALLS = [[at(2026, 11, 20, 17), at(2026, 11, 21, 8)], [at(2026, 11, 21, 8), at(2026, 11, 21, 17)], [at(2026, 11, 24, 17), at(2026, 11, 25, 8)]];
function phone(items, {today = TODAY, calls = [], more = {}} = {}) {
  const store = new Map([["gi-call-v1", JSON.stringify({v: 1, shifts: Object.fromEntries(calls.map(([s, e], i) => ["x" + i, {uid: "x" + i, s, e, ...WHO}])), nums: {hsc: "555-0101", stb: "555-0202"}, last: null})]]);
  const h = load({today, state: state({}, {agenda: {items, ...more}}), store});
  h.setNow(today + "T14:00");
  return h;
}
const file = (h, parts = ALL) => h.val(`coutText(coutList(callNow(), ${JSON.stringify(parts)}), callNow())`);
// Its events as GI Hub's own reader has them, soonest first: [name, day, last day, start, end].
const read = (h, text) => h.val(`agParseICS(${JSON.stringify(text)}).items || []`).map(x => [x.t, x.d, x.d2 || null, x.s, x.e || null]);
const named = (h, name, parts) => read(h, file(h, parts)).filter(x => x[0] === name).map(x => x.slice(1));

const EVERY = [
  ev("a1", "Dentist", "2026-11-10", "09:30", "10:30"), ev("a2", "No end", "2026-11-11", "12:00", null), ev("a3", "Day off", "2026-11-12", null, null),
  ev("a4", "Florida", "2026-11-13", null, null, {d2: "2026-11-17", away: true}), ev("a5", "Night shift", "2026-11-19", "20:00", "07:00"),
  ev("a6", "Course", "2026-11-23", "09:00", "16:00", {d2: "2026-11-25"}), ev("a7", "Soccer", "2026-10-01", "20:00", "21:30", {rep: "w"}),
  ev("a8", "Gym", "2026-11-02", "06:30", "07:15", {rep: "w", days: [1, 3, 5], until: "2027-03-31", skip: ["2026-11-11", "2026-12-25"]}),
  ev("a9", "Trivia", "2026-11-04", "19:30", "21:30", {rep: "w", every: 2}), ev("b1", "Rent", "2026-01-31", null, null, {rep: "m"}),
  ev("b2", "Tumour board", "2026-09-08", "07:30", "08:30", {rep: "m", nth: {n: 2, wd: 2}}), ev("b3", "Birthday", "2020-03-04", null, null, {rep: "y"}),
  ev("b4", "Walk", "2026-12-01", "12:15", "12:45", {rep: "d", every: 3, until: "2027-01-31"}), ev("b5", "Cabin", "2026-08-07", null, null, {rep: "m", d2: "2026-08-10"})];

test("every event is in it on the days Agenda has it, each time of a repeat written out", () => {
  const h = phone(EVERY);
  const want = h.val(`(() => { const out = []; for (let k = -28; k <= 366; k++) { const d = agAddDays(agToday(), k);
    for (const it of agItems()) if (agStartsOn(it, d)) out.push([it.t, d, it.d2 ? agAddDays(d, agDiff(it.d, it.d2)) : null, it.s, it.e]); } return out; })()`);
  const got = read(h, file(h, {ev: true})), key = x => x.join("|");
  assert.ok(want.length > 180, want.length);
  assert.deepEqual(got.map(key).sort(), want.map(key).sort());
  assert.deepEqual(named(h, "Florida"), [["2026-11-13", "2026-11-17", null, null]]);
  assert.deepEqual(named(h, "Night shift"), [["2026-11-19", "2026-11-20", "20:00", "07:00"]]);
  assert.deepEqual(named(h, "Gym").slice(0, 6).map(x => x[0]), ["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-09", "2026-11-13", "2026-11-16"]);
  assert.deepEqual(named(h, "Tumour board").slice(0, 3).map(x => x[0]), ["2026-10-13", "2026-11-10", "2026-12-08"]);
  assert.deepEqual(named(h, "Birthday"), [["2027-03-04", null, null, null]]);
  // An hour is the phone's own, wherever it is; a whole day is a date.
  const text = file(h, {ev: true});
  assert.match(text, /\r\nDTSTART:20261110T093000\r\nDTEND:20261110T103000\r\nSUMMARY:Dentist\r\n/);
  assert.match(text, /\r\nDTSTART:20261111T120000\r\nSUMMARY:No end\r\n/);
  assert.match(text, /\r\nDTSTART;VALUE=DATE:20261113\r\nDTEND;VALUE=DATE:20261118\r\nSUMMARY:Florida\r\n/);
  // Each its own name in the file, the same one every time it's made.
  const uids = [...text.matchAll(/\r\nUID:(.*)\r\n/g)].map(m => m[1]);
  assert.equal(new Set(uids).size, uids.length);
  assert.ok(uids.includes("a7-20261112@gi-hub"));
});

test("from four weeks back to a year ahead, with what was already under way then", () => {
  const h = phone([ev("a1", "Too old", "2026-10-11", "09:00", "10:00"), ev("a2", "Oldest", "2026-10-12", "09:00", "10:00"), ev("a3", "Long trip", "2026-10-08", null, null, {d2: "2026-10-13"}),
    ev("a4", "Last", "2027-11-10", "09:00", "10:00"), ev("a5", "Too far", "2027-11-11", "09:00", "10:00"), ev("a6", "Fellowship", "2026-07-01", null, null, {d2: "2028-06-30"}),
    ev("a7", "Open course", "2026-11-23", "09:00", null, {d2: "2026-11-25"})]);
  assert.deepEqual(read(h, file(h)).filter(x => x[0] !== "Reading"), [["Fellowship", "2026-07-01", "2028-06-30", null, null], ["Long trip", "2026-10-08", "2026-10-13", null, null], ["Oldest", "2026-10-12", null, "09:00", "10:00"],
    ["Open course", "2026-11-23", "2026-11-26", "09:00", "00:00"], ["Last", "2027-11-10", null, "09:00", "10:00"]]);
});

test("a call is On call from start to end, at its own moment, and nothing about who or where", () => {
  const h = phone([], {calls: CALLS}), text = file(h);
  assert.deepEqual(named(h, "On call"), [["2026-11-20", "2026-11-21", "17:00", "17:00"], ["2026-11-24", "2026-11-25", "17:00", "08:00"]]);
  assert.match(text, /\r\nDTSTART:20261120T220000Z\r\nDTEND:20261121T220000Z\r\nSUMMARY:On call\r\n/);
  assert.doesNotMatch(text, /Brook|Casey|Flint|Moss|555|HSC|St\. ?B/);
  // Made while travelling, it's the same moment.
  process.env.TZ = "America/Vancouver";
  assert.match(file(phone([], {calls: CALLS})), /\r\nDTSTART:20261120T220000Z\r\nDTEND:20261121T220000Z\r\n/);
});

test("Reading at 20:00 on the nights the reminders have it, never what it is", () => {
  const h = phone([ev("a1", "Florida", "2026-11-13", null, null, {d2: "2026-11-17", away: true})], {calls: CALLS});
  const nights = h.val(`alertPlan(callNow()).filter(a => a.kind === "study").map(a => fmtDate(new Date(a.t)))`), got = named(h, "Reading");
  assert.ok(nights.length > 15);
  assert.deepEqual(got, nights.map(d => [d, null, "20:00", null]));
  for (const d of ["2026-11-15", "2026-11-20", "2026-11-24"]) assert.equal(nights.includes(d), false, d);
  assert.doesNotMatch(file(h), /Yamada|Mayo|pp\./);
});

test("each part has its own switch", () => {
  const h = phone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30")], {calls: CALLS});
  const names = parts => [...new Set(read(h, file(h, parts)).map(x => x[0]))].sort();
  assert.deepEqual(names(ALL), ["Dentist", "On call", "Reading"]);
  assert.deepEqual(names({ev: true, call: false, read: false}), ["Dentist"]);
  assert.deepEqual(names({ev: false, call: true, read: false}), ["On call"]);
  assert.deepEqual(names({ev: false, call: false, read: true}), ["Reading"]);
  assert.deepEqual(names({ev: false, call: false, read: false}), []);
});

test("nothing else is ever in it: to-dos, details, notes, work hours, alerts, or the iPhone's own events", () => {
  const h = phone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30", {n: "Bring the xylophone", al: ["1d@19:00"]}), ev("a2", "Water the zinnias", "2026-11-11", "08:00", null, {todo: {q: "Did you?", tom: 0, done: null}})],
    {calls: CALLS, more: {notes: [{id: "nq1", t: "Quartz locker", ts: "2026-11-01T10:00:00.000Z"}]}});
  h.run(`cinTake({id: "cabcdefghij", at: ${at(2026, 11, 9, 12)}, off: -300, items: [{t: "Jamboree", s: "2026-11-10T15:00", e: "2026-11-10T16:00", c: "Work"}]}); cinLoad().on = true`);
  assert.equal(h.val(`agDay("2026-11-10").some(r => r.t === "Jamboree")`), true);
  assert.equal(h.val(`agDay("2026-11-10").some(r => r.k === "work")`), true);
  const text = file(h);
  assert.doesNotMatch(text, /xylophone|zinnias|Quartz|Jamboree|Consults|VALARM|DESCRIPTION|LOCATION|ATTENDEE|URL/);
  assert.deepEqual([...new Set(text.split("\r\n").filter(l => !l.startsWith(" ")).map(l => l.split(/[:;]/)[0]))].sort(),
    ["", "BEGIN", "CALSCALE", "DTEND", "DTSTAMP", "DTSTART", "END", "METHOD", "NAME", "PRODID", "REFRESH-INTERVAL", "SUMMARY", "UID", "VERSION", "X-APPLE-CALENDAR-COLOR", "X-PUBLISHED-TTL", "X-WR-CALNAME"]);
});

test("written as calendars read it: odd letters kept, no line over 75 bytes, and the same file from the same day", () => {
  const long = "Réunion d'équipe, salle 3; apporter le café \\ thé et des croissants 🥐🥐🥐 pour tout le monde, dès huit heures";
  const h = phone([ev("a1", long, "2026-11-10", "09:30", "10:30"), ev("a2", "Two\nlines\tand a tab", "2026-11-11", "09:30", "10:30"), ev("a3", "🥐".repeat(60), "2026-11-12", "09:30", "10:30"), ev("a4", "a".repeat(120), "2026-11-13", null, null)]);
  const text = file(h);
  assert.deepEqual(read(h, text).filter(x => x[0] !== "Reading").map(x => x[0]), [long, "Two lines and a tab", "🥐".repeat(60), "a".repeat(120)]);
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && text.endsWith("\r\nEND:VCALENDAR\r\n"));
  assert.match(text, /\r\nX-WR-CALNAME:GI Hub\r\n/);
  assert.equal(/[^\r]\n|\r[^\n]/.test(text), false);
  for (const l of text.split("\r\n")) { const n = Buffer.byteLength(l); assert.ok(n <= 75, n + ": " + l); assert.equal(l.includes("\ufffd"), false); assert.equal(Buffer.from(l).toString(), l); }
  assert.equal(file(h), text);
});

test("however much there is it stays under what the sender takes, with the furthest off left out", () => {
  const items = Array.from({length: 5}, (_, i) => ev("d" + i, "Every day " + i, "2026-01-01", "09:00", "10:00", {rep: "d"}))
    .concat(Array.from({length: 2000}, (_, i) => ev("e" + i, "One of many, " + i, `2027-${String(1 + i % 10).padStart(2, "0")}-${String(1 + i % 28).padStart(2, "0")}`, "10:00", "11:00")));
  const h = phone(items), t0 = process.hrtime.bigint(), text = file(h), ms = Number(process.hrtime.bigint() - t0) / 1e6, got = read(h, text);
  assert.ok(text.length <= 450000 && text.length > 440000, String(text.length));
  assert.ok(text.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  const last = got.at(-1)[1];
  assert.equal(got.filter(x => x[1] < last && x[0].startsWith("Every day")).length, 5 * h.val(`agDiff("2026-10-12", "${last}")`), "nothing sooner is missing");
  assert.ok(ms < 2000, ms + " ms");
});

// ---- To the sender ------------------------------------------------------------------------------------------
const out = h => JSON.parse(h.store.get("gi-cal-out-v1") || "null");
// What the iPhone gets at an address: [status, the names in the calendar].
async function visit(c, addr) {
  const r = await c.w.handle(new Request(addr), c.env, c.now, c.pushFetch), text = await r.text();
  return r.status === 200 ? [200, [...new Set([...text.matchAll(/\r\nSUMMARY:(.*)\r\n/g)].map(m => m[1]))].sort()] : [r.status];
}
const puts = c => c.calls.filter(x => x === "PUT /feed").length;
const redraw = async h => { h.run("render()"); await settle(h); };
// A phone with this half on, and the address its calendar is at.
async function shares(items = [ev("a1", "Dentist", "2026-11-10", "09:30", "10:30")]) {
  const {c, h} = await tellPhone(items);
  h.run("coutTurnOn()"); await redraw(h);
  return {c, h, addr: h.val("coutAddr()")};
}

test("on, the iPhone gets GI Hub's calendar at the address, and before that nothing had left", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30")]);
  assert.equal(puts(c), 0);
  assert.equal(h.val("coutOn()"), false);
  assert.equal(h.store.has("gi-cal-out-v1"), false);
  h.run("coutTurnOn()"); await redraw(h);
  const addr = h.val("coutAddr()");
  assert.match(addr, /^https:\/\/gi-hub-agenda\.lethalnifty\.workers\.dev\/feed\/[A-Za-z0-9_-]{43}\.ics$/);
  assert.deepEqual(await visit(c, addr), [200, ["Dentist", "Reading"]]);
  assert.equal(h.val("coutLive()"), true);
});

test("a change goes at once, the same thing never twice, and once a day it goes again", async () => {
  const {c, h, addr} = await shares();
  assert.equal(puts(c), 1);
  await redraw(h); await redraw(h);
  assert.equal(puts(c), 1);
  h.run(`agAdd({t: "Haircut", d: "2026-11-12", s: "17:00", e: "17:45"})`); await redraw(h);
  assert.equal(puts(c), 2);
  assert.deepEqual(await visit(c, addr), [200, ["Dentist", "Haircut", "Reading"]]);
  // A to-do, or a detail, isn't in it, so nothing goes.
  h.run(`agAdd({t: "Buy milk", d: "2026-11-12", s: "18:00", todo: {}}); agUpdate("a1", {n: "Bring the form"})`); await redraw(h);
  assert.equal(puts(c), 2);
  // GI Hub opened again the same day, then the next.
  const open = async now => { const x = load({today: now.slice(0, 10), store: h.store, fetch: c.fetch}); x.setNow(now); install(x, h.phone); await redraw(x); return x; };
  await open("2026-11-09T18:00");
  assert.equal(puts(c), 2);
  const next = await open("2026-11-10T07:00");
  assert.equal(puts(c), 3);
  assert.equal(next.val("coutAddr()"), addr);
  assert.equal(c.env.TELL.storage.m.get("feed").at, c.now);
});

test("a change made while one is on its way goes right after it", async () => {
  const {c, h, addr} = await shares();
  h.run(`agAdd({t: "Haircut", d: "2026-11-12", s: "17:00", e: "17:45"}); render(); agAdd({t: "Vet", d: "2026-11-13", s: "17:00", e: "17:45"}); render()`);
  await settle(h);
  assert.deepEqual(await visit(c, addr), [200, ["Dentist", "Haircut", "Reading", "Vet"]]);
});

test("a new address stops the old one that moment", async () => {
  const {c, h, addr} = await shares();
  h.run("coutNew()"); await redraw(h);
  const now = h.val("coutAddr()");
  assert.notEqual(now, addr);
  assert.deepEqual(await visit(c, addr), [404]);
  assert.deepEqual(await visit(c, now), [200, ["Dentist", "Reading"]]);
});

test("with no signal the old address still works and GI Hub knows it; the new one goes in by itself", async () => {
  const {c, h, addr} = await shares();
  c.block = /^PUT \/feed/;
  h.run("coutNew()"); await redraw(h);
  const now = h.val("coutAddr()"), tries = puts(c);
  assert.equal(h.val("coutLive()"), false);
  assert.equal(out(h).live, addr.slice(-8, -4), "which one still works, by its last letters");
  assert.deepEqual([await visit(c, addr), await visit(c, now)], [[200, ["Dentist", "Reading"]], [404]]);
  // Nothing more for a minute, then again.
  h.setNow("2026-11-09T14:00:30"); await redraw(h);
  assert.equal(puts(c), tries);
  c.block = null;
  h.setNow("2026-11-09T14:02"); await redraw(h);
  assert.equal(h.val("coutLive()"), true);
  assert.deepEqual([await visit(c, addr), await visit(c, now)], [[404], [200, ["Dentist", "Reading"]]]);
});

test("each part is switched by itself, before it's on and after, and what's off is gone from the iPhone", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30")]);
  h.store.set("gi-call-v1", JSON.stringify({v: 1, shifts: {x0: {uid: "x0", s: at(2026, 11, 20, 17), e: at(2026, 11, 21, 8), ...WHO}}, nums: {}, last: null}));
  h.run("CallStore.load(); coutPart('read')"); await redraw(h);
  assert.equal(puts(c), 0);
  h.run("coutTurnOn()"); await redraw(h);
  const addr = h.val("coutAddr()");
  assert.deepEqual(await visit(c, addr), [200, ["Dentist", "On call"]]);
  h.run("coutPart('call')"); await redraw(h);
  assert.deepEqual(await visit(c, addr), [200, ["Dentist"]]);
  h.run("coutPart('read')"); await redraw(h);
  assert.deepEqual(await visit(c, addr), [200, ["Dentist", "Reading"]]);
});

test("off, the sender has nothing and the address is dead; without signal it says so and stays on", async () => {
  const {c, h, addr} = await shares();
  h.run("coutPart('call')"); await redraw(h);
  c.block = /^DELETE \/feed/;
  h.run("coutTurnOff()"); await redraw(h);
  assert.match(h.val("coutErr"), /signal/);
  assert.equal(h.val("coutOn()"), true);
  assert.equal((await visit(c, addr))[0], 200);
  c.block = null;
  h.run("coutTurnOff()"); await redraw(h);
  assert.deepEqual([h.val("coutOn()"), h.val("coutErr"), await visit(c, addr), c.env.TELL.storage.m.has("feed")], [false, null, [404], false]);
  assert.deepEqual(out(h), {on: false, key: null, parts: {ev: true, call: false, read: true}, sig: null, at: 0, live: null}, "the switches stay as they were set");
  // On again is a new address: the old one never comes back.
  h.run("coutTurnOn()"); await redraw(h);
  assert.notEqual(h.val("coutAddr()"), addr);
  assert.deepEqual(await visit(c, addr), [404]);
});

test("reminders turned off take both halves with them; without signal they stay on, and say so", async () => {
  const {c, h, addr} = await shares();
  h.run("cinTurnOn()"); await settle(h);
  c.block = /^DELETE \/sub/;
  h.click("remindoff"); await settle(h);
  assert.deepEqual([h.val("alertsOn()"), h.val("coutOn()"), h.val("cinOn()")], [true, true, true]);
  assert.match(h.html(), /Couldn't reach GI Hub's sender/);
  assert.equal((await visit(c, addr))[0], 200);
  c.block = null;
  h.click("remindoff"); await settle(h);
  assert.deepEqual([h.val("alertsOn()"), h.val("coutOn()"), h.val("cinLoad().on"), out(h).key], [false, false, false, null]);
  assert.deepEqual(await visit(c, addr), [404]);
  assert.deepEqual([...c.env.TELL.storage.m.keys()].filter(k => /^(cal|feed)/.test(k)), []);
});

test("Tell GI Hub turned off leaves GI Hub's own calendar as it is", async () => {
  const {c, h, addr} = await shares();
  h.click("teloff"); await settle(h);
  assert.equal(kept(h).on, false);
  assert.equal((await visit(c, addr))[0], 200);
  assert.equal(h.val("coutOn()"), true);
});

test("the address is on the phone and nowhere else: not in the backup, another store, or anything sent", async () => {
  const {c, h, addr} = await shares();
  h.run(`agAdd({t: "Haircut", d: "2026-11-12", s: "17:00", e: "17:45"})`); await redraw(h);
  await pick(h, "2026-11-09T14:05");
  const key = addr.slice(-47, -4);
  assert.equal(key, out(h).key);
  assert.deepEqual([...h.store.entries()].filter(([, v]) => String(v).includes(key)).map(([k]) => k), ["gi-cal-out-v1"]);
  assert.equal(JSON.stringify(h.val("Store.exportJSON()")).includes(key), false);
  assert.equal(JSON.stringify([c.calls, c.sent]).includes(key), false);
  assert.equal(JSON.stringify([...c.env.TELL.storage.m, ...c.env.AGENDA.m]).includes(key), false, "nor at the sender, which keeps its fingerprint");
  assert.equal(h.html().includes(key), false);
});

test("a sender that belongs to another phone now is asked nothing more", async () => {
  const {c, h} = await shares();
  c.env.AGENDA.m.set("auth", "f".repeat(64));
  h.run(`agAdd({t: "Haircut", d: "2026-11-12", s: "17:00", e: "17:45"})`); await redraw(h);
  const n = puts(c);
  h.setNow("2026-11-09T14:05"); await redraw(h);
  assert.equal(puts(c), n);
});

test("a phone that takes the sender over starts with nothing shared", async () => {
  const {c, h, addr} = await shares();
  h.run("cinTurnOn()"); await settle(h);
  assert.equal((await visit(c, addr))[0], 200);
  // Freed for a new phone, as TELL-SETUP says.
  c.env.AGENDA.m.delete("auth");
  const other = await openApp(c);
  other.click("setopen"); other.click("remindon"); await settle(other);
  assert.equal(other.val("alertsOn()"), true);
  assert.deepEqual(await visit(c, addr), [404]);
  assert.deepEqual([...c.env.TELL.storage.m.keys()].filter(k => /^(cal|feed)/.test(k)), []);
});

test("a kept address with something odd about it never stops GI Hub from opening", () => {
  for (const bad of ["{", "null", "[]", `{"on":true}`, `{"on":true,"key":7,"parts":5}`, `{"on":true,"key":"short","parts":{"ev":"x"}}`]) {
    const h = load({today: TODAY, store: new Map([["gi-cal-out-v1", bad]])});
    h.click("tab", {page: "agenda"});
    assert.doesNotMatch(h.html(), /Something went wrong/);
    assert.equal(h.val("coutOn()"), false);
    assert.deepEqual(h.val("coutLoad().parts"), ALL);
  }
});

// ---- Settings ------------------------------------------------------------------------------------------------
// GI Hub's calendar's card in Settings, and what it says.
const card = h => { const m = /<span>iPhone Calendar<\/span>([\s\S]*?)(?=<div class="setgrp"|$)/.exec(h.html()); return m[1].split(/(?=<div class="card)/)[2]; };
const words = html => html.replace(/<\/?b>(?=[.,]|\w)/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const switches = h => [...card(h).matchAll(/aria-checked="(\w+)" data-action="ipcoutpart" data-p="(\w+)"/g)].map(m => [m[2], m[1]]);

test("Settings: off, it says what the sender would keep and who could read it, with a switch for each part before it's on", async () => {
  const {c, h} = await tellPhone();
  assert.match(words(card(h)), /^GI Hub in the iPhone's Calendar Off /);
  for (const said of [/The sender keeps a year of them: names, days and times/, /Never notes, staff names or pager numbers/, /Whoever has the address can read it/, /No patient names or numbers\. Event names go exactly as you wrote them\./]) assert.match(words(card(h)), said);
  assert.deepEqual(switches(h), [["ev", "true"], ["call", "true"], ["read", "true"]]);
  h.click("ipcoutpart", {p: "call"});
  assert.deepEqual(switches(h), [["ev", "true"], ["call", "false"], ["read", "true"]]);
  assert.equal(puts(c), 0);
  h.click("ipcouton"); await settle(h);
  assert.equal(puts(c), 1);
  assert.deepEqual(switches(h), [["ev", "true"], ["call", "false"], ["read", "true"]]);
  assert.equal(h.val("coutLive()"), true);
});

test("Settings: on, the address by its last letters with Copy, how to add it, and it's never on the page itself", async () => {
  const {h, addr} = await shares();
  assert.match(words(card(h)), new RegExp(`^GI Hub in the iPhone's Calendar On Address ending ${addr.slice(-8).replace(".", "\\.")} Copy`));
  assert.match(words(card(h)), /Add Subscription Calendar/);
  assert.match(words(card(h)), /Event Alerts off/);
  assert.match(words(card(h)), /keep the name GI Hub/);
  assert.match(words(card(h)), /Last sent today at 14:00\./);
  assert.equal(h.html().includes(addr.slice(-47, -4)), false);
  const copied = [];
  h.ctx.navigator.clipboard = {writeText: async t => { copied.push(t); }};
  h.click("ipccopy");
  await new Promise(r => setImmediate(r));
  assert.deepEqual(copied, [addr]);
  assert.match(card(h), /data-action="ipccopy">Copied</);
  // A phone that can't copy shows it whole, until Settings closes.
  h.ctx.navigator.clipboard = {writeText: async () => { throw new Error("not allowed"); }};
  h.click("ipccopy");
  await new Promise(r => setImmediate(r));
  assert.ok(card(h).includes(`value="${addr}"`));
  h.click("setclose"); h.click("setopen");
  assert.equal(h.html().includes(addr), false);
});

test("Settings: Copied is said of the address that was copied, not of a new one made right after", async () => {
  const {h} = await shares();
  h.ctx.navigator.clipboard = {writeText: async () => {}};
  h.click("ipccopy");
  await new Promise(r => setImmediate(r));
  assert.match(card(h), /data-action="ipccopy">Copied</);
  h.click("ipcnew");
  assert.match(card(h), /data-action="ipccopy">Copy</);
  await settle(h);
  assert.match(card(h), /data-action="ipccopy">Copy</);
});

test("Settings: New address asks first; while it waits for signal it says which one works", async () => {
  const {c, h, addr} = await shares();
  h.run("confirm = () => false");
  h.click("ipcnew"); await settle(h);
  assert.equal(h.val("coutAddr()"), addr);
  h.run("confirm = t => { window.__asked = t; return true; }");
  c.block = /^PUT \/feed/;
  h.click("ipcnew"); await settle(h);
  assert.match(h.val("window.__asked"), /The old one stops/);
  const now = h.val("coutAddr()");
  assert.notEqual(now, addr);
  assert.match(words(card(h)), new RegExp(`Not sent yet: it goes by itself once there's signal\\. Until then the old address, ending ${addr.slice(-8).replace(".", "\\.")}, still works\\.`));
  c.block = null;
  h.setNow("2026-11-09T14:05"); await redraw(h);
  assert.doesNotMatch(words(card(h)), /Not sent yet/);
  assert.match(words(card(h)), new RegExp(`ending ${now.slice(-8).replace(".", "\\.")} Copy`));
});

test("Settings: turned on without signal, the address says it doesn't work yet; the sender's own trouble is said in words", async () => {
  const {c, h} = await tellPhone();
  c.block = /^PUT \/feed/;
  h.click("ipcouton"); await settle(h);
  assert.match(words(card(h)), /Not sent yet: it goes by itself once there's signal\. The address works after that\./);
  assert.doesNotMatch(words(card(h)), /Last sent/);
  c.block = null;
  const real = c.env.TELL.get;
  c.env.TELL.get = () => ({fetch: async () => Response.json({status: 503, data: {error: "busy"}})});
  h.setNow("2026-11-09T14:05"); await redraw(h);
  assert.match(words(card(h)), /GI Hub's sender answered with error 503\. Try again later\./);
  c.env.TELL.get = real;
  h.setNow("2026-11-09T14:10"); await redraw(h);
  assert.doesNotMatch(words(card(h)), /error 503|Not sent yet/);
});

test("Settings: Turn off without signal says so and stays on", async () => {
  const {c, h} = await shares();
  c.block = /^DELETE \/feed/;
  h.click("ipcoutoff"); await settle(h);
  assert.match(words(card(h)), /Calendar On [\s\S]*Couldn't reach GI Hub's sender/);
  c.block = null;
  h.click("ipcoutoff"); await settle(h);
  assert.match(words(card(h)), /Calendar Off /);
  assert.match(h.html(), /GI Hub's calendar off/);
});
