"use strict";
// Tell GI Hub answering on the spot (tools/agenda/reply.mjs, through the inbox
// in tell.mjs): what the quick sorter made of something said is filed at once
// and said back, with buttons to change it, take it back or answer a question.
// The AI's answers here are written by hand; quick.test.js has real ones.
// Placeholder names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {ROOT} = require("./harness");

const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const MIN = 60000, HOUR = 60 * MIN;
const NOW = Date.UTC(2027, 0, 5, 18, 10);      // Tue 5 Jan 2027, 13:10 in Winnipeg
const wall = ms => new Date(ms - 300 * MIN).toISOString().slice(0, 19) + "-05:00";
const SK = "S".repeat(43), CK = "C".repeat(43);
const fp = k => crypto.createHash("sha256").update(k).digest("hex");
// What the phone says it has.
const VET = {id: "avet", kind: "event", t: "Vet", d: "2027-01-11", s: "16:00"};
const BOOK = {id: "abook", kind: "event", t: "Book club", d: "2027-01-06", s: "19:00", rep: "w"};
const HAIR = [{id: "ahair1", kind: "event", t: "Haircut", d: "2027-01-07", s: "11:00"}, {id: "ahair2", kind: "event", t: "Haircut", d: "2027-02-18", s: "11:00"}];

function mem() {
  const m = new Map();
  return {m, async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; }, async put(k, v) { m.set(k, structuredClone(v)); }, async delete(k) { return m.delete(k); }};
}
async function op(b, name, {who = null, key = null, body = null, now = NOW} = {}) {
  const req = new Request("https://tell/op", {method: "POST", body: JSON.stringify({op: name, who, fp: key ? fp(key) : null, now, body})});
  const out = await (await b.obj.fetch(req)).json();
  return out;
}
const have = (b, list, now = NOW, ids = []) => op(b, "ack", {who: "worker", now, body: {ids, at: now, have: list}});
// An inbox with both keys set, and (unless null) the phone's list.
async function ready(list = [VET, BOOK]) {
  const {Tell} = await mod("tell.mjs"), storage = mem(), b = {obj: new Tell({storage}, {}), storage};
  await op(b, "keys", {who: "phone", body: {shortcut: fp(SK), claude: fp(CK)}});
  if (list) await have(b, list);
  return b;
}
const say = (b, text, {now = NOW, at = wall(now), re} = {}) => op(b, "say", {key: SK, now, body: {text, at, re}});
const ai = items => items === null ? null : JSON.stringify({items: Array.isArray(items) ? items : [items]});
// Something said, and what the two models made of it (the same, unless b says otherwise).
async function tap(b, text, items, {now = NOW, at, re, second = items} = {}) {
  const r = await say(b, text, {now, at, re});
  assert.equal(r.status, 200);
  assert.ok(r.data.id, "nothing to answer");
  return {id: r.data.id, last: r.data.last, ...(await op(b, "quick", {who: "worker", now, body: {id: r.data.id, a: ai(items), b: ai(second)}})).data};
}
const press = async (b, re, label, now = NOW) => ({id: re, ...(await op(b, "pick", {key: SK, now, body: {re, pick: label}})).data});
const pending = async (b, now = NOW) => (await b.storage.get("results") || []).filter(r => !r.ack);
const phone = async (b, now = NOW) => (await op(b, "results", {who: "phone", now})).data.results;
const waits = async b => (await op(b, "items", {key: CK})).data.items;
const file = (b, results, now = NOW) => op(b, "file", {key: CK, body: {results}, now});

const DENTIST = {kind: "event", title: "Dentist", day: "Friday", time: "9:30", colour: "personal"};
const ADDED = ["Event added", "Dentist", "Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"];
const dentist = (b, o) => tap(b, "Dentist Friday at 9:30", DENTIST, o);
// The phone takes in the first thing filed, then says it has it, or (taken out in GI Hub since) that it doesn't.
const taken = async (b, has, now = NOW + MIN) => { const [x] = await phone(b, now); await have(b, [VET, BOOK, ...(has ? [{id: x.id, kind: "event", t: x.t, d: x.d, s: x.s}] : [])], now, [x.id]); };
// What GI Hub is left with of what was filed: the things added or put back, that the phone hasn't said it has.
const left = async b => (await pending(b)).filter(r => !r.cancel).map(r => r.x || r).map(r => [r.kind, r.t, r.s]);

// ---- Whether it answers at all --------------------------------------------------------------------------

test("until the phone has said what it has, everything waits for Claude, as before", async () => {
  const b = await ready(null);
  assert.deepEqual((await say(b, "Dentist Friday at 9:30")).data, {ok: true});
  assert.deepEqual((await say(b, "Dentist Friday at 9:30")).data, {ok: true, dup: true});
  assert.equal((await waits(b)).length, 1);
});

test("with the phone's list, what's said gets an id, and what the quick part needs", async () => {
  const b = await ready(), r = (await say(b, " Dentist Friday at 9:30 ")).data;
  assert.match(r.id, /^i[a-z0-9]{10}$/);
  assert.deepEqual(r, {ok: true, id: r.id, text: "Dentist Friday at 9:30", last: null});
  // Said a while ago and sent now (the phone had no signal): nobody is looking at it.
  assert.equal((await say(b, "Groceries tomorrow", {at: wall(NOW - 5 * MIN)})).data.late, true);
  // Until it's answered it waits for Claude like anything else.
  assert.equal((await waits(b)).length, 2);
});

test("only the Worker files an answer; the shortcut or the phone may tap", async () => {
  const b = await ready(), id = (await say(b, "Dentist Friday at 9:30")).data.id, body = {id, a: ai(DENTIST), b: null};
  for (const who of [{key: SK}, {key: CK}, {who: "phone"}]) assert.equal((await op(b, "quick", {...who, body})).status, 401);
  assert.equal((await op(b, "quick", {who: "worker", body})).status, 200);
  assert.equal((await op(b, "pick", {key: CK, body: {re: id, pick: "Undo"}})).status, 401);
  assert.deepEqual((await op(b, "pick", {who: "phone", body: {re: id, pick: "Undo"}})).data.lines, ["Taken out", "Dentist, Fri 8 Jan, 09:30"]);
});

// ---- Added --------------------------------------------------------------------------------------------------

test("an event is filed at once, and said", async () => {
  const b = await ready(), r = await dentist(b);
  assert.deepEqual(r.lines, ADDED);
  assert.deepEqual(r.pick, ["Good", "Say a change", "Undo"]);
  assert.deepEqual(r.push, {title: "Event added: Dentist", body: "Fri 8 Jan, 09:30. Alerts Thu 19:00 and Fri 09:00."});
  const [x, ...more] = await phone(b);
  assert.equal(more.length, 0);
  assert.deepEqual([x.kind, x.t, x.d, x.s, x.line, x.item], ["event", "Dentist", "2027-01-08", "09:30", "Dentist, Fri 8 Jan, 09:30", r.id]);
  assert.deepEqual(await waits(b), []);
  // Nothing is left to start Claude for, and its alerts go from here until the phone has it.
  const t = (await op(b, "tick", {who: "worker", now: NOW + 5 * MIN, body: {at: NOW + 5 * MIN, ready: true}})).data;
  assert.equal(t.fire, false);
  assert.deepEqual(t.pending.map(a => wall(a.t).slice(5, 16)), ["01-07T19:00", "01-08T09:00"]);
});

test("a to-do that repeats, and Make it an event", async () => {
  const b = await ready(), r = await tap(b, "Remind me to pay the parking on the first of every month", {kind: "todo", title: "Pay the parking", repeat: "the first of every month"});
  assert.deepEqual(r.lines, ["To-do added, repeats monthly", "Pay the parking", "Next on Mon 1 Feb, then the 1st of each month", "Alert at 08:00 that day"]);
  assert.deepEqual(r.pick, ["Good", "Say a change", "Make it an event", "Undo"]);
  const e = await press(b, r.id, "Make it an event");
  assert.deepEqual(e.lines, ["Changed to an event", "Pay the parking", "Next on Mon 1 Feb, all day, then the 1st of each month", "Alert at 08:00 that day"]);
  assert.deepEqual(e.pick, ["Good", "Say a change", "Undo"]);
  // The phone hears of one thing, as it is now.
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t, x.d, x.al, x.rep]), [["event", "Pay the parking", "2027-02-01", ["0d@08:00"], "m"]]);
  const u = await press(b, r.id, "Undo");
  assert.deepEqual([u.lines[0], u.pick], ["Back to a to-do", ["Good", "Say a change"]]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.s, x.q]), [["todo", "08:00", "Did you pay the parking?"]]);
});

test("a note, and Make it a to-do", async () => {
  const b = await ready(), r = await tap(b, "The gate code is on the fridge", {kind: "note", title: "The gate code is on the fridge"});
  assert.deepEqual([r.lines, r.pick], [["Note kept", "The gate code is on the fridge", "No day, no alert"], ["Good", "Make it a to-do", "Undo"]]);
  assert.deepEqual((await press(b, r.id, "Make it a to-do")).lines, ["Changed to a to-do", "The gate code is on the fridge", "Wed 6 Jan (tomorrow)", "Alert at 08:00 that day"]);
});

test("several things at once are counted, and Undo takes them all out", async () => {
  const b = await ready();
  const r = await tap(b, "Dentist Friday at 9:30 and remind me to buy milk tomorrow", [DENTIST, {kind: "todo", title: "Buy milk", day: "tomorrow"}]);
  assert.deepEqual(r.lines, ["2 things added", "Event: Dentist, Fri 8 Jan, 09:30", "To-do: Buy milk, Wed 6 Jan (tomorrow)"]);
  assert.deepEqual(r.pick, ["Good", "Say a change", "Undo"]);
  const u = await press(b, r.id, "Undo");
  assert.deepEqual([u.lines, u.pick], [["2 things taken out", "Buy milk, Wed 6 Jan (tomorrow)", "Dentist, Fri 8 Jan, 09:30"], ["Good", "Put it back"]]);
  assert.deepEqual(await pending(b), []);
  assert.deepEqual((await press(b, r.id, "Put it back")).lines, ["Put back as it was", "Back: Dentist, Fri 8 Jan, 09:30", "Back: Buy milk, Wed 6 Jan (tomorrow)"]);
  assert.equal((await pending(b)).length, 2);
});

test("the same thing said twice isn't added twice", async () => {
  const b = await ready([VET]);
  const r = await tap(b, "Vet Monday at 4", {kind: "event", title: "vet", day: "Monday", time: "4"});
  assert.deepEqual([r.lines, r.pick], [["Already in GI Hub", "Vet", "Mon 11 Jan, 16:00", "Alerts Sun 19:00 and Mon 15:30"], ["Good", "Say a change"]]);
  assert.deepEqual(await pending(b), []);
  // The same with something new to it is a change.
  const e = await tap(b, "Vet Monday 4 to 5", {kind: "event", title: "Vet", day: "Monday", time: "4 to 5"}, {now: NOW + MIN});
  assert.deepEqual(e.lines.slice(0, 3), ["Event changed", "Vet", "Mon 11 Jan, 16:00 to 17:00"]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.on, x.to]), [["change", "avet", {e: "17:00"}]]);
});

// ---- Changed by talking, and back ---------------------------------------------------------------------------------

test("say a change: the thing just saved changes, and the phone hears of one thing", async () => {
  const b = await ready(), r = await dentist(b);
  const said = await say(b, "no, 9:45", {re: r.id, now: NOW + 20000});
  assert.equal(said.data.last, "event \"Dentist\", Fri 8 Jan, 09:30");
  const e = (await op(b, "quick", {who: "worker", now: NOW + 22000, body: {id: said.data.id, a: ai({kind: "fix", time: "9:45"}), b: ai({kind: "fix", time: "9:45"})}})).data;
  assert.deepEqual(e.lines, ["Event changed", "Dentist", "Fri 8 Jan, 09:45 (was 09:30)", "Alerts Thu 19:00 and Fri 09:15"]);
  assert.deepEqual(e.pick, ["Good", "Say a change", "Undo"]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.s]), [["event", "09:45"]]);
  const u = await press(b, said.data.id, "Undo");
  assert.deepEqual([u.lines, u.pick], [["Back to Fri 8 Jan, 09:30", "Dentist", "Alerts Thu 19:00 and Fri 09:00"], ["Good", "Say a change"]]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.s]), [["event", "09:30"]]);
});

test("once the phone has taken it, a change goes to it by the thing's own id", async () => {
  const b = await ready(), r = await dentist(b), [x] = await phone(b);
  const e = await tap(b, "make it 9:45", {kind: "fix", time: "9:45"}, {now: NOW + MIN});
  assert.equal(e.lines[2], "Fri 8 Jan, 09:45 (was 09:30)");
  // The first as it was given, and the change after it.
  assert.deepEqual((await phone(b)).map(y => [y.kind, y.on, y.s, y.to]), [["event", undefined, "09:30", undefined], ["change", x.id, undefined, {s: "09:45"}]]);
  // Undone before the phone hears of it, there's no change to hear of.
  const f = await tap(b, "make it 10", {kind: "fix", time: "10"}, {now: NOW + 2 * MIN});
  assert.equal((await pending(b)).length, 3);
  await press(b, f.id, "Undo");
  assert.deepEqual((await pending(b)).map(y => [y.kind, y.to]), [["event", undefined], ["change", {s: "09:45"}]]);
  assert.equal(r.id === e.id, false);
});

test("Undo and Put it back, after the phone has it", async () => {
  const b = await ready(), r = await dentist(b);
  const [x] = await phone(b);
  const u = await press(b, r.id, "Undo");
  assert.deepEqual([u.lines, u.pick], [["Taken out", "Dentist, Fri 8 Jan, 09:30"], ["Good", "Put it back"]]);
  assert.deepEqual((await pending(b)).slice(1).map(y => [y.kind, y.on, y.cancel]), [["change", x.id, true]]);
  await phone(b);
  const p = await press(b, r.id, "Put it back");
  assert.deepEqual([p.lines, p.pick], [["Back in", ...ADDED.slice(1)], ["Good", "Say a change"]]);
  const back = (await phone(b)).at(-1);
  assert.deepEqual([back.kind, back.on, back.x.t, back.x.s], ["undo", x.id, "Dentist", "09:30"]);
});

test("spoken: undo that, again, and cancel the dentist", async () => {
  const b = await ready();
  await dentist(b);
  // The AI isn't needed for these: both down, it still works.
  const u = await tap(b, "Undo that", null, {now: NOW + MIN});
  assert.deepEqual([u.lines, u.pick], [["Taken out", "Dentist, Fri 8 Jan, 09:30"], ["Good", "Put it back"]]);
  const v = await tap(b, "undo that", null, {now: NOW + 2 * MIN});
  assert.equal(v.lines[0], "Back in");
  const w = await tap(b, "cancel the dentist", {kind: "cancel", title: "dentist"}, {now: NOW + 3 * MIN});
  assert.deepEqual([w.lines, w.pick], [["Event cancelled", "Dentist, Fri 8 Jan, 09:30"], ["Good", "Put it back"]]);
  assert.deepEqual(await pending(b), []);
});

test("a correction to something just taken out puts it back, corrected", async () => {
  const b = await ready(), r = await dentist(b);
  await press(b, r.id, "Undo");
  const e = await tap(b, "no, at 10", {kind: "fix", time: "10"}, {now: NOW + MIN});
  assert.deepEqual(e.lines.slice(0, 3), ["Back in", "Dentist", "Fri 8 Jan, 10:00"]);
  assert.deepEqual((await pending(b)).map(x => [x.t, x.s]), [["Dentist", "10:00"]]);
});

test("the same words again are that thing again, read on their own: added when it's gone, however it went, or there already", async () => {
  const again = (b, o) => dentist(b, {now: NOW + 3 * MIN, ...o});
  const ways = [["a tap", (b, r) => press(b, r.id, "Undo")], ["out loud", b => tap(b, "cancel the dentist", {kind: "cancel", title: "dentist"}, {now: NOW + MIN})],
    ["a tap, once the phone had it", async (b, r) => { await taken(b, true); await press(b, r.id, "Undo", NOW + 2 * MIN); }], ["in GI Hub", b => taken(b, false)]];
  for (const [how, out] of ways) {
    const b = await ready(), r = await dentist(b);
    await out(b, r);
    const e = await again(b);
    // The AI isn't told what was just saved: it would take them for a correction, or an undo.
    assert.deepEqual([how, e.last, e.lines, e.pick], [how, null, ADDED, r.pick]);
    assert.deepEqual([how, await left(b)], [how, [["event", "Dentist", "09:30"]]]);
  }
  // Still there: one of it, and it says so. Said a little differently, punctuation and all, it's the same.
  const b = await ready();
  await dentist(b);
  const e = await tap(b, "dentist, Friday at 9:30.", DENTIST, {now: NOW + 3 * MIN});
  assert.deepEqual([e.last, e.lines, e.pick], [null, ["Already in GI Hub", ...ADDED.slice(1)], ["Good", "Say a change"]]);
  assert.equal((await pending(b)).length, 1);
});

test("the same words again are still one thing when it's a note, or its time counts from now, or it was made something else", async () => {
  const twice = async (text, x, n, between = async () => {}) => { const b = await ready(), r = await tap(b, text, x); await between(b, r); return [(await tap(b, text, x, {now: NOW + n * MIN})).lines.slice(0, 3), await left(b)]; };
  const PARKING = "The clinic parking moved to level 3";
  assert.deepEqual(await twice(PARKING, {kind: "note", title: PARKING}, 1), [["Already in GI Hub", PARKING, "No day, no alert"], [["note", PARKING, undefined]]]);
  // The phone has it by then, and never says a note's words.
  assert.deepEqual((await twice(PARKING, {kind: "note", title: PARKING}, 2, async b => { const [x] = await phone(b); await have(b, [{id: x.id, kind: "note"}], NOW + MIN, [x.id]); })), [["Already in GI Hub", PARKING, "No day, no alert"], []]);
  assert.deepEqual(await twice("Call the bank in an hour", {kind: "todo", title: "Call the bank", time: "in an hour"}, 5),
    [["To-do changed", "Call the bank", "Tue 5 Jan, 14:15 (today, was 14:10)"], [["todo", "Call the bank", "14:15"]]]);
  assert.deepEqual(await twice("Buy milk", {kind: "todo", title: "Buy milk"}, 1), [["Already in GI Hub", "Buy milk", "Wed 6 Jan (tomorrow)"], [["todo", "Buy milk", "08:00"]]]);
  assert.deepEqual((await twice("Dentist Friday at 9:30", DENTIST, 1, (b, r) => press(b, r.id, "Say a change").then(() => tap(b, "make it a to-do", {kind: "fix", becomes: "todo"}, {re: r.id}))))[1], [["todo", "Dentist", "09:30"]]);
});

test("words about something that's gone put it back as they have it, however it went", async () => {
  const about = async (text, x, out) => { const b = await ready(), r = await dentist(b); await out(b, r); const e = await tap(b, text, x, {now: NOW + 3 * MIN}); return [e.last, e.lines.slice(0, 3), e.pick, await left(b)]; };
  const last = 'event "Dentist", Fri 8 Jan, 09:30', pick = ["Good", "Say a change", "Undo"];
  for (const out of [(b, r) => press(b, r.id, "Undo"), b => taken(b, false)]) {
    assert.deepEqual(await about("Dentist Friday at 10", {kind: "fix", time: "10"}, out), [last, ["Back in", "Dentist", "Fri 8 Jan, 10:00"], pick, [["event", "Dentist", "10:00"]]]);
    // Its own day and time, in other words: back as it was.
    assert.deepEqual(await about("Dentist on Friday at 9:30", {...DENTIST, kind: "fix"}, out), [last, ["Back in", "Dentist", "Fri 8 Jan, 09:30"], pick, [["event", "Dentist", "09:30"]]]);
  }
  // Nothing in them to put back: it's out, and one tap away when Tell GI Hub took it out.
  const GONE = ["Nothing changed", "Dentist isn't in GI Hub any more."];
  assert.deepEqual(await about("no, that's wrong", {kind: "fix"}, b => taken(b, false)), [last, GONE, ["Good"], []]);
  const b = await ready(), r = await dentist(b);
  await press(b, r.id, "Undo");
  const e = await tap(b, "no, that's wrong", {kind: "fix"}, {now: NOW + MIN});
  assert.deepEqual([e.lines, e.pick], [GONE, ["Good", "Put it back"]]);
  assert.equal((await press(b, e.id, "Put it back", NOW + 2 * MIN)).lines[0], "Back in");
  assert.deepEqual(await left(b), [["event", "Dentist", "09:30"]]);
});

test("when a repeat ends or starts can be said after it, and how long someone is away", async () => {
  const b = await ready(), physio = {kind: "event", title: "Physio", repeat: "every Tuesday", time: "4 pm"};
  const r = await tap(b, "Physio every Tuesday at 4 pm for six weeks", physio);
  assert.deepEqual(r.lines.slice(0, 3), ["Event added, repeats weekly", "Physio", "Next on Tue 5 Jan, 16:00, then every Tuesday until Tue 9 Feb (today)"]);
  const later = await tap(b, "actually until the end of March", {kind: "fix", last_day: "the end of March"}, {re: r.id});
  assert.match(later.lines[2], /every Tuesday until Wed 31 Mar/);
  const from = await tap(b, "starting February 10", {kind: "fix", day: "February 10"}, {re: later.id});
  assert.match(from.lines[2], /^Next on Tue 16 Feb, 16:00, then every Tuesday until Wed 31 Mar/);
  const [x] = await phone(b);
  assert.deepEqual([x.t, x.d, x.rep, x.until], ["Physio", "2027-02-16", "w", "2027-03-31"]);
  // Once the phone has it, it hears only the end.
  await have(b, [VET, BOOK, {id: x.id, kind: "event", t: "Physio", d: x.d, s: "16:00", rep: "w", until: x.until}], NOW, [x.id]);
  await tap(b, "for 3 weeks", {kind: "fix", repeat: "for 3 weeks"}, {re: from.id});
  assert.deepEqual((await phone(b)).map(y => [y.on, y.to]), [[x.id, {until: "2027-03-02"}]]);

  const away = await tap(b, "ICU block January 11 to March 28", {kind: "event", title: "ICU block", day: "January 11", last_day: "March 28", colour: "work"});
  assert.equal(away.lines[2], "Mon 11 Jan to Sun 28 Mar");
  const less = await tap(b, "until March 14", {kind: "fix", last_day: "March 14"}, {re: away.id});
  assert.equal(less.lines[2], "Mon 11 Jan to Sun 14 Mar (was Mon 11 Jan to Sun 28 Mar)");
});

test("a correction that changes nothing asks what should change", async () => {
  const b = await ready();
  await dentist(b);
  const r = await tap(b, "no, that's wrong", {kind: "fix"}, {now: NOW + MIN});
  assert.deepEqual([r.lines, r.pick], [["What should change?", "It's Dentist, Fri 8 Jan, 09:30 now."], ["Say a change", "Undo", "Good"]]);
  // Its Undo is the dentist's.
  assert.deepEqual((await press(b, r.id, "Undo")).lines, ["Taken out", "Dentist, Fri 8 Jan, 09:30"]);
});

test("an hour later moves its end too, and Undo puts both back", async () => {
  const b = await ready(), had = async () => (await pending(b)).map(x => [x.d, x.s, x.e]);
  await tap(b, "Team meeting Friday 3 to 4", {kind: "event", title: "Team meeting", day: "Friday", time: "3", end: "4"});
  const e = await tap(b, "push it back an hour", {kind: "move", time: "16:00"});
  assert.deepEqual(e.lines.slice(0, 3), ["Event changed", "Team meeting", "Fri 8 Jan, 16:00 to 17:00 (was 15:00 to 16:00)"]);
  assert.deepEqual(await had(), [["2027-01-08", "16:00", "17:00"]]);
  await press(b, e.id, "Undo");
  assert.deepEqual(await had(), [["2027-01-08", "15:00", "16:00"]]);
});

test("a fact said back to Say a change goes in its details, and Undo takes it out again", async () => {
  const b = await ready(), r = await dentist(b), rest = ADDED.slice(1);
  const e = await tap(b, "Bring the blue folder", {kind: "note", title: "Bring the blue folder"}, {re: r.id});
  assert.deepEqual([e.lines, e.pick], [["Event changed", ...rest, "Details: Bring the blue folder"], ["Good", "Say a change", "Undo"]]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.n]), [["event", "Bring the blue folder"]]);
  assert.deepEqual((await press(b, e.id, "Undo")).lines, ["Changed back", ...rest]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.n]), [["event", undefined]]);
  // Said on its own, it's a note of its own.
  assert.equal((await tap(b, "The gate code is on the fridge", {kind: "note", title: "The gate code is on the fridge"}, {now: NOW + MIN})).lines[0], "Note kept");
});

test("the words a question keeps have no patient's name in them", async () => {
  const b = await ready();
  await tap(b, "Quill's biopsy", {kind: "unclear"});
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t]), [["note", "the biopsy"]]);
});

test("ten minutes later a correction isn't about it any more, but its own button still is, for a day", async () => {
  const b = await ready(), r = await dentist(b), late = NOW + 11 * MIN;
  assert.equal((await say(b, "no, 9:45", {now: late})).data.last, null);
  const u = await tap(b, "undo that", null, {now: late});
  assert.deepEqual([u.lines, u.pick], [["Nothing to undo", "Nothing was saved in the last 10 minutes."], ["Good"]]);
  assert.equal((await say(b, "no, 9:45", {now: NOW + 5 * HOUR, re: r.id})).data.last, "event \"Dentist\", Fri 8 Jan, 09:30");
  assert.deepEqual((await press(b, r.id, "Undo", NOW + 23 * HOUR)).lines[0], "Taken out");
  const old = await press(b, r.id, "Put it back", NOW + 49 * HOUR);
  assert.deepEqual([old.lines, old.pick], [["That was too long ago", "Open GI Hub to change it."], ["Good"]]);
});

test("the new thing's kind and name can be said too", async () => {
  const b = await ready();
  await dentist(b);
  const r = await tap(b, "make it a to-do", {kind: "fix", becomes: "todo"}, {now: NOW + MIN});
  assert.deepEqual(r.lines, ["Changed to a to-do", "Dentist", "Fri 8 Jan, 09:30", "Alert at 09:30"]);
  const n = await tap(b, "make it a note", {kind: "fix", becomes: "note"}, {now: NOW + 2 * MIN});
  assert.deepEqual(n.lines.slice(0, 2), ["Changed to a note", "Dentist Friday at 9:30"]);
});

// ---- Changed by name -----------------------------------------------------------------------------------------------

test("something GI Hub has moves by its name, says what it was, and goes back", async () => {
  const b = await ready(), r = await tap(b, "Move the vet to Thursday at 2", {kind: "move", title: "vet", day: "Thursday", time: "2"});
  assert.deepEqual(r.lines, ["Event moved", "Vet", "Thu 7 Jan, 14:00 (was Mon 11 Jan, 16:00)", "Alerts Wed 19:00 and Thu 13:30"]);
  assert.deepEqual(r.pick, ["Good", "Say a change", "Put it back"]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.on, x.to, x.line]), [["change", "avet", {d: "2027-01-07", s: "14:00"}, "Move Vet to Thu 7 Jan, 14:00"]]);
  // Its old alerts are over at once, and its new ones go from here.
  const t = (await op(b, "tick", {who: "worker", body: {at: NOW, ready: true}})).data;
  assert.deepEqual(t.over, [{id: "avet", r: (await pending(b))[0].id}]);
  assert.deepEqual(t.pending.map(a => wall(a.t).slice(5, 16)), ["01-06T19:00", "01-07T13:30"]);
  assert.deepEqual((await press(b, r.id, "Put it back")).lines, ["Back to Mon 11 Jan, 16:00", "Vet", "Alerts Sun 19:00 and Mon 15:30"]);
  assert.deepEqual(await pending(b), []);
});

test("cancelled by name, and back", async () => {
  const b = await ready(), r = await tap(b, "cancel the vet", {kind: "cancel", title: "vet"});
  assert.deepEqual([r.lines, r.pick], [["Event cancelled", "Vet, Mon 11 Jan, 16:00"], ["Good", "Put it back"]]);
  assert.deepEqual((await pending(b)).map(x => [x.on, x.cancel]), [["avet", true]]);
  assert.equal((await press(b, r.id, "Put it back")).lines[0], "Back in");
  assert.deepEqual(await pending(b), []);
});

test("moved to where it is already, it says so", async () => {
  const b = await ready(), r = await tap(b, "The vet is Monday at 4 now", {kind: "move", title: "vet", day: "Monday", time: "4"});
  assert.equal(r.lines[0], "Already in GI Hub");
  assert.deepEqual(await pending(b), []);
});

test("two with that name: it asks which one, and changes that one", async () => {
  const b = await ready(HAIR), r = await tap(b, "Move the haircut to Friday at 2", {kind: "move", title: "haircut", day: "Friday", time: "2"});
  assert.deepEqual(r.lines, ["Which haircut?", "To move to Fri 8 Jan, 14:00."]);
  assert.deepEqual(r.pick, ["Haircut, Thu 7 Jan, 11:00", "Haircut, Thu 18 Feb, 11:00", "None of these"]);
  // Until it's answered the words are kept, as a note.
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t]), [["note", "Move the haircut to Friday at 2"]]);
  const c = await press(b, r.id, "Haircut, Thu 18 Feb, 11:00");
  assert.deepEqual([c.lines[0], c.lines[2]], ["Event moved", "Fri 8 Jan, 14:00 (was Thu 18 Feb, 11:00)"]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.on]), [["change", "ahair2"]]);
  // None of these: as if there were none.
  const q = await tap(b, "Cancel the haircut", {kind: "cancel", title: "haircut"}, {now: NOW + 20 * MIN});
  assert.deepEqual(q.lines, ["Which haircut?", "To cancel."]);
  const n = await press(b, q.id, "None of these", NOW + 20 * MIN);
  assert.deepEqual([n.lines[0], n.pick], ["No other \"haircut\" in GI Hub", ["Say it again", "Keep it as a note", "Bin it"]]);
});

test("nothing by that name: add it as new, say it again, keep it or bin it", async () => {
  const b = await ready(), words = "Move the haircut to Friday at 2", move = {kind: "move", title: "haircut", day: "Friday", time: "2"};
  const r = await tap(b, words, move);
  assert.deepEqual([r.lines, r.pick], [["No \"haircut\" in GI Hub", "Nothing by that name in the next 90 days."], ["Add it as new", "Say it again", "Keep it as a note", "Bin it"]]);
  const n = await press(b, r.id, "Add it as new");
  assert.deepEqual([n.lines, n.pick], [["Event added", "Haircut", "Fri 8 Jan, 14:00", "Alerts Thu 19:00 and Fri 13:30"], ["Good", "Say a change", "Undo"]]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t]), [["event", "Haircut"]]);
  // Said again, the first try's note goes.
  const s = await tap(b, words, move, {now: NOW + 20 * MIN, at: wall(NOW + 20 * MIN)});
  assert.equal(s.lines[0], "Already in GI Hub");
  const q = await tap(b, "cancel the barber", {kind: "cancel", title: "barber"}, {now: NOW + 40 * MIN});
  assert.deepEqual(q.pick, ["Say it again", "Keep it as a note", "Bin it"]);
  assert.equal((await pending(b)).length, 2);
  const v = await tap(b, "cancel the vet", {kind: "cancel", title: "vet"}, {now: NOW + 41 * MIN, re: q.id});
  assert.equal(v.lines[0], "Event cancelled");
  assert.deepEqual((await pending(b)).map(x => x.kind), ["event", "change"]);
});

test("one that repeats is for GI Hub, and the words are kept", async () => {
  const b = await ready(), r = await tap(b, "cancel book club", {kind: "cancel", title: "book club"});
  assert.equal(r.lines[0], "Book club repeats");
  assert.deepEqual(r.pick, ["Keep it as a note", "Bin it"]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t]), [["note", "cancel book club"]]);
});

// ---- Questions ---------------------------------------------------------------------------------------------------------

test("too little to go on: the words are kept as a note until it's answered", async () => {
  const b = await ready(), r = await tap(b, "7 AM", {kind: "unclear"});
  assert.deepEqual([r.lines, r.pick], [["What is 7 AM for?", "Only \"7 AM\" came through."], ["Say the rest", "Keep it as a note", "Bin it"]]);
  assert.deepEqual(r.push, {title: "What is 7 AM for?", body: "Only \"7 AM\" came through. Kept as a note for now."});
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t]), [["note", "7 AM"]]);
  // Said: the two are read as one, and the note goes.
  const said = await say(b, "call the pharmacy tomorrow", {re: r.id, now: NOW + MIN});
  assert.deepEqual([said.data.text, said.data.last], ["call the pharmacy tomorrow, 7 AM", null]);
  const a = ai({kind: "todo", title: "Call the pharmacy", day: "tomorrow", time: "7 AM"});
  const e = (await op(b, "quick", {who: "worker", now: NOW + MIN, body: {id: said.data.id, a, b: a}})).data;
  assert.deepEqual(e.lines, ["To-do added", "Call the pharmacy", "Wed 6 Jan, 07:00 (tomorrow)", "Alert at 07:00"]);
  assert.deepEqual((await pending(b)).map(x => [x.kind, x.t]), [["todo", "Call the pharmacy"]]);
});

test("kept, binned, and back from the bin", async () => {
  const b = await ready(), r = await tap(b, "7 AM", {kind: "unclear"});
  assert.deepEqual((await press(b, r.id, "Keep it as a note")).lines, ["Note kept", "7 AM", "No day, no alert"]);
  assert.equal((await pending(b)).length, 1);
  const q = await tap(b, "on Friday", {kind: "unclear"}, {now: NOW + MIN});
  const x = await press(b, q.id, "Bin it");
  assert.deepEqual([x.lines, x.pick], [["Taken out", "on Friday"], ["Good", "Put it back"]]);
  assert.equal((await pending(b)).length, 1);
  assert.deepEqual((await press(b, q.id, "Put it back")).lines.slice(0, 2), ["Back in", "on Friday"]);
});

test("a kept note the phone has since made something else of isn't binned", async () => {
  const b = await ready(), r = await tap(b, "on Friday", {kind: "unclear"}), [x] = await phone(b);
  await have(b, [VET, {id: x.id, kind: "event", t: "Lunch", d: "2027-01-08", s: "12:00"}], NOW + MIN, [x.id]);
  assert.deepEqual((await press(b, r.id, "Bin it", NOW + 2 * MIN)).lines[0], "Nothing changed");
  assert.deepEqual(await pending(b), []);
});

test("no day or time: it asks when, and the rest finishes it", async () => {
  const b = await ready(), r = await tap(b, "dentist appointment", {kind: "event", title: "Dentist appointment"});
  assert.deepEqual([r.lines, r.pick], [["When is \"Dentist appointment\"?", "No day or time came through."], ["Say when", "Keep it as a note", "Bin it"]]);
  const said = await say(b, "Friday at 9:30", {re: r.id, now: NOW + MIN});
  assert.equal(said.data.text, "dentist appointment, Friday at 9:30");
});

test("never mind, to a question, bins it; tapped or not", async () => {
  const b = await ready(), r = await tap(b, "7 AM", {kind: "unclear"});
  const n = await tap(b, "never mind", null, {re: r.id, now: NOW + MIN});
  assert.deepEqual(n.lines, ["Taken out", "7 AM"]);
  await tap(b, "8 PM", {kind: "unclear"}, {now: NOW + 2 * MIN});
  assert.deepEqual((await tap(b, "never mind", null, {now: NOW + 3 * MIN})).lines, ["Taken out", "8 PM"]);
  assert.deepEqual(await pending(b), []);
});

test("said again in full without a tap, the first try's note goes; anything else leaves it", async () => {
  const b = await ready();
  await tap(b, "7 AM", {kind: "unclear"});
  await tap(b, "buy milk tomorrow", {kind: "todo", title: "Buy milk", day: "tomorrow"}, {now: NOW + MIN});
  assert.deepEqual((await pending(b)).map(x => x.t), ["7 AM", "Buy milk"]);
  await tap(b, "8 PM", {kind: "unclear"}, {now: NOW + 2 * MIN});
  const said = await say(b, "Call Casey tonight at 8 PM", {now: NOW + 3 * MIN});
  assert.equal(said.data.text, "Call Casey tonight at 8 PM");
  const a = ai({kind: "todo", title: "Call Casey", day: "tonight", time: "8 PM"});
  await op(b, "quick", {who: "worker", now: NOW + 3 * MIN, body: {id: said.data.id, a, b: a}});
  assert.deepEqual((await pending(b)).map(x => x.t), ["7 AM", "Buy milk", "Call Casey"]);
});

// ---- Left to Claude, and what Claude does ----------------------------------------------------------------------------------

test("Claude's kind of thing waits for Claude, says so, and can be binned", async () => {
  const b = await ready(), r = await tap(b, "I traded my Friday call with Morgan", {kind: "swap"});
  assert.deepEqual([r.lines, r.pick], [["Left for Claude", "It's about call. Claude files it in a few minutes."], ["Good", "Bin it"]]);
  assert.deepEqual((await waits(b)).map(x => x.text), ["I traded my Friday call with Morgan"]);
  const x = await press(b, r.id, "Bin it");
  assert.deepEqual([x.lines, x.pick], [["Taken out", "I traded my Friday call with Morgan"], ["Good", "Put it back"]]);
  assert.deepEqual(await waits(b), []);
  assert.deepEqual((await press(b, r.id, "Put it back")).lines[0], "Left for Claude");
  assert.equal((await waits(b)).length, 1);
  // Said, not tapped: it's what was said last, not the thing saved before it.
  assert.deepEqual((await tap(b, "never mind", null, {now: NOW + MIN})).lines, ["Taken out", "I traded my Friday call with Morgan"]);
  assert.deepEqual(await waits(b), []);
});

test("no answer from either model, or one it can't use: Claude files it", async () => {
  const b = await ready();
  assert.equal((await tap(b, "Dentist Friday at 9:30", null)).lines[1], "The quick part didn't answer. Claude files it in a few minutes.");
  for (const junk of ["not json", {items: "no"}, 7]) {
    const {id} = (await say(b, "Dentist Friday at 9:30 " + JSON.stringify(junk))).data;
    assert.equal((await op(b, "quick", {who: "worker", body: {id, a: junk, b: junk}})).data.lines[0], "Left for Claude");
  }
  assert.equal((await waits(b)).length, 4);
});

test("a long story is Claude's to read, and the answer says that's why", async () => {
  const b = await ready(), r = await tap(b, "Colonoscopy today, " + "a small polyp in the sigmoid, ".repeat(20), null);
  assert.deepEqual(r.lines, ["Left for Claude", "It's a long one. Claude files it in a few minutes."]);
});

test("when the two models differ, the first is used and it's worth a look; the second alone too", async () => {
  const b = await ready(), other = {...DENTIST, kind: "todo"};
  const r = await dentist(b, {second: other});
  assert.deepEqual(r.lines, [...ADDED, "Check the day and time"]);
  assert.equal((await pending(b))[0].chk, true);
  const s = await tap(b, "Groceries Friday at 9:30", {...DENTIST, title: "Groceries"}, {second: null, now: NOW + 20 * MIN});
  assert.equal(s.lines.length, 4);
  const t = await op(b, "say", {key: SK, body: {text: "Lunch Friday at 9:30", at: wall(NOW)}, now: NOW + 40 * MIN});
  assert.equal((await op(b, "quick", {who: "worker", now: NOW + 40 * MIN, body: {id: t.data.id, a: null, b: ai({...DENTIST, title: "Lunch"})}})).data.lines.at(-1), "Check the day and time");
});

test("several things said with one that needs a question: all to Claude", async () => {
  const b = await ready(HAIR), r = await tap(b, "Dentist Friday at 9:30 and cancel the haircut", [DENTIST, {kind: "cancel", title: "haircut"}]);
  assert.equal(r.lines[0], "Left for Claude");
  assert.deepEqual(await pending(b), []);
  // With one by that name, both are done here.
  const c = await ready(), s = await tap(c, "Dentist Friday at 9:30 and cancel the vet", [DENTIST, {kind: "cancel", title: "vet"}]);
  assert.deepEqual(s.lines, ["2 things done", "Event: Dentist, Fri 8 Jan, 09:30", "Cancelled: Vet, Mon 11 Jan, 16:00"]);
  assert.deepEqual((await press(c, s.id, "Undo")).lines, ["Put back as it was", "Back: Vet, Mon 11 Jan, 16:00", "Taken out: Dentist, Fri 8 Jan, 09:30"]);
});

test("a correction Claude has to read says what it's about, and lands on that very thing", async () => {
  const b = await ready([VET, {...VET, id: "avet2", d: "2027-01-20"}]);
  await tap(b, "Vet on the 27th at 4", {kind: "event", title: "Vet", day: "the 27th", time: "4"});
  const r = await tap(b, "make it the usual but earlier and tell them about the thing", {kind: "fix", title: "x"}, {now: NOW + MIN});
  assert.equal(r.lines[0], "Left for Claude");
  const [x] = await waits(b);
  assert.deepEqual(x.after, {text: "Vet on the 27th at 4", filed: "event \"Vet\", Wed 27 Jan, 16:00"});
  assert.deepEqual(Object.keys(x).sort(), ["after", "id", "said", "text"]);
  await file(b, [{item: x.id, kind: "change", m: "vet", to: {s: "15:00"}}], NOW + 3 * MIN);
  assert.deepEqual((await pending(b)).map(y => [y.kind, y.d, y.s]), [["event", "2027-01-27", "15:00"]]);
});

test("what a change can't say, Claude cancels and files again whole", async () => {
  const b = await ready([VET]);
  await tap(b, "Vet on the 27th at 4", {kind: "event", title: "Vet", day: "the 27th", time: "4"});
  // Not one of the two models answered: Claude gets it, with what it's about.
  await tap(b, "And remind me the day before", null, {now: NOW + MIN});
  const [x] = await waits(b);
  await file(b, [{item: x.id, kind: "change", m: "vet", cancel: true},
    {item: x.id, kind: "event", t: "Vet", d: "2027-01-27", s: "16:00", al: ["1d@19:00"]}], NOW + 3 * MIN);
  // The one just said went, not the vet GI Hub had, and the new one is there with its reminder.
  assert.deepEqual((await pending(b)).map(y => [y.kind, y.on, y.cancel, y.d, y.al]), [["event", undefined, undefined, "2027-01-27", ["1d@19:00"]]]);
  // Taken back, it's as it was before the reminder was asked for.
  assert.equal((await tap(b, "undo that", null, {now: NOW + 4 * MIN})).lines[0], "Put back as it was");
  assert.deepEqual((await pending(b)).map(y => [y.t, y.d, y.s, y.al]), [["Vet", "2027-01-27", "16:00", undefined]]);
});

test("said right after something Claude has, words too thin alone go to Claude with it", async () => {
  const b = await ready();
  await tap(b, "I traded my Friday call with Morgan", {kind: "swap"});
  assert.equal((await tap(b, "no, Saturday", {kind: "unclear"}, {now: NOW + MIN})).lines[0], "Left for Claude");
  assert.equal((await waits(b)).length, 2);
  // One with a name of its own is a new thing.
  assert.equal((await tap(b, "Dentist appointment", {kind: "event", title: "Dentist appointment"}, {now: NOW + 2 * MIN})).lines[0], "When is \"Dentist appointment\"?");
});

test("Claude first: the answer is what Claude filed, and undo works on it", async () => {
  const b = await ready(), {id} = (await say(b, "Dentist Friday at 9:30")).data;
  await file(b, [{item: id, kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"}]);
  const r = (await op(b, "quick", {who: "worker", body: {id, a: ai(DENTIST), b: ai(DENTIST)}})).data;
  assert.deepEqual([r.lines, r.pick], [ADDED, ["Good", "Say a change", "Undo"]]);
  assert.equal((await pending(b)).length, 1);
  assert.deepEqual((await tap(b, "undo that", null, {now: NOW + MIN})).lines, ["Taken out", "Dentist, Fri 8 Jan, 09:30"]);
  // What can't be undone from here isn't, nor is the thing before it.
  await dentist(b, {now: NOW + 2 * MIN});
  const s = await tap(b, "I traded my Friday call with Morgan", {kind: "swap"}, {now: NOW + 3 * MIN});
  await file(b, [{item: s.id, kind: "callswap", slots: [{d: "2027-01-08", slot: "night", from: "me", to: "Morgan"}]}], NOW + 5 * MIN);
  assert.deepEqual((await press(b, s.id, "Bin it", NOW + 6 * MIN)).pick, ["Good"]);
  assert.equal((await tap(b, "undo that", null, {now: NOW + 7 * MIN})).lines[0], "Undo that one in GI Hub");
});

test("Claude's changes by name: one by that name changes at once, or else the phone sorts it out", async () => {
  const b = await ready([VET, ...HAIR]);
  await say(b, "The vet is at 3 and the haircut is Friday");
  const [x] = await waits(b);
  const r = (await file(b, [{item: x.id, kind: "change", m: "vet", to: {s: "15:00"}}])).data;
  assert.deepEqual([r.kept, r.added.lines, r.added.fin], [1, ["Move vet to 15:00"], false]);
  assert.deepEqual((await pending(b)).map(y => [y.on, y.to]), [["avet", {s: "15:00"}]]);
  await say(b, "The haircut is Friday", {now: NOW + MIN});
  const [y] = await waits(b), s = (await file(b, [{item: y.id, kind: "change", m: "haircut", to: {d: "2027-01-08"}}])).data;
  assert.equal(s.added.fin, true);
  assert.deepEqual((await pending(b)).at(-1).m, "haircut");
  assert.equal((await pending(b)).at(-1).on, undefined);
});

test("something Claude files that GI Hub has already is that one, with what's new about it", async () => {
  const b = await ready([VET]);
  await say(b, "The vet Monday at 4 is an hour");
  const [x] = await waits(b), r = (await file(b, [{item: x.id, kind: "event", t: "Vet", d: "2027-01-11", s: "16:00", e: "17:00"}])).data;
  assert.deepEqual((await pending(b)).map(y => [y.kind, y.on, y.to]), [["change", "avet", {e: "17:00"}]]);
  assert.deepEqual([r.kept, r.added.ev.map(y => [y.t, y.e])], [1, [["Vet", "17:00"]]], "the phone words its own notification, from what it has");
  // Said back, and undone, as that one.
  assert.deepEqual((await tap(b, "undo that", null, {now: NOW + MIN})).lines, ["Back to Mon 11 Jan, 16:00", "Vet", "Alerts Sun 19:00 and Mon 15:30"]);
  await say(b, "Vet on Monday at 4, I think", {now: NOW + 2 * MIN});
  const [y] = await waits(b);
  await file(b, [{item: y.id, kind: "event", t: "Vet", d: "2027-01-11", s: "16:00"}], NOW + 3 * MIN);
  assert.equal((await pending(b)).length, 0, "nothing new, nothing filed");
});

// ---- Resends, old lists, and tidying ---------------------------------------------------------------------------------------------

test("a resend gets the same answer, and files nothing twice", async () => {
  const b = await ready(), r = await dentist(b);
  const again = (await say(b, "Dentist Friday at 9:30")).data;
  assert.deepEqual([again.ok, again.dup, again.id, again.lines, again.pick], [true, true, r.id, ADDED, r.pick]);
  assert.equal((await op(b, "quick", {who: "worker", body: {id: r.id, a: ai(DENTIST), b: null}})).data.lines[0], "Event added");
  assert.equal((await pending(b)).length, 1);
  // One that was never answered gets another go.
  const {id} = (await say(b, "Groceries tomorrow")).data, two = (await say(b, "Groceries tomorrow")).data;
  assert.deepEqual([two.dup, two.id, two.text], [true, id, "Groceries tomorrow"]);
});

test("with a noon stamp, the same words are a resend only while the answer they had still holds", async () => {
  const at = "2027-01-05T12:00:00-05:00", again = (b, n) => dentist(b, {now: NOW + n * MIN, at}), one = async b => (await pending(b)).filter(r => !r.cancel).length;
  // Nothing done since: the same answer, and one of it.
  let b = await ready(), r = await again(b, 0), e = await again(b, 1);
  assert.deepEqual([e.id, e.lines, await one(b)], [r.id, ADDED, 1]);
  // A button under it was tapped, so the answer got there: said again, it's new.
  await press(b, r.id, "Undo", NOW + 2 * MIN);
  e = await again(b, 3);
  assert.deepEqual([e.id === r.id, e.lines, await one(b)], [false, ADDED, 1]);
  // Taken out in GI Hub since.
  b = await ready(); r = await again(b, 0);
  const [x] = await phone(b);
  await have(b, [VET, BOOK], NOW + MIN, [x.id]);
  e = await again(b, 2);
  assert.deepEqual([e.id === r.id, e.lines, await one(b)], [false, ADDED, 1]);
  // Something cancelled is meant to be gone: sent again, that takes no other of its name.
  b = await ready([HAIR[0]]);
  const cut = n => tap(b, "Cancel the haircut", {kind: "cancel", title: "haircut"}, {now: NOW + n * MIN, at}), CUT = ["Event cancelled", "Haircut, Thu 7 Jan, 11:00"];
  assert.deepEqual((await cut(0)).lines, CUT);
  await have(b, [HAIR[1]], NOW + MIN, (await phone(b)).map(y => y.id));
  assert.deepEqual([(await cut(2)).lines, await pending(b)], [CUT, []]);
});

test("two things said at the same moment are both kept", async () => {
  // While one waits for its mark (not for storage), others can come in: here a second one, whole.
  const b = await ready(), {subtle} = globalThis.crypto, real = subtle.digest.bind(subtle);
  let first = true;
  subtle.digest = async (...x) => { if (first) { first = false; await say(b, "Call the bank tomorrow"); } return real(...x); };
  try { await say(b, "Dentist Friday at 9:30"); } finally { delete subtle.digest; }
  assert.deepEqual((await b.storage.get("inbox")).map(x => x.text).sort(), ["Call the bank tomorrow", "Dentist Friday at 9:30"]);
});

test("a button that isn't there any more does nothing twice, and Good says nothing", async () => {
  const b = await ready(), r = await dentist(b);
  assert.deepEqual(await press(b, r.id, "Good"), {id: r.id, lines: [], pick: []});
  await press(b, r.id, "Undo");
  assert.deepEqual((await press(b, r.id, "Undo")).lines, ["Taken out", "Dentist, Fri 8 Jan, 09:30"]);
  assert.deepEqual(await pending(b), []);
  // Nothing heard after Say a change: the same again.
  const s = await dentist(b, {now: NOW + HOUR});
  assert.deepEqual((await press(b, s.id, "Say a change", NOW + HOUR)).lines, ADDED);
  assert.equal((await op(b, "pick", {key: SK, body: {re: "nope", pick: "Undo"}})).status, 400);
  assert.deepEqual((await press(b, "iaaaaaaaaaa", "Undo")).lines[0], "That was too long ago");
});

test("gone from GI Hub since: it says so, and changes nothing", async () => {
  const b = await ready(), r = await dentist(b), [x] = await phone(b);
  // Taken in, then deleted on the phone.
  await have(b, [VET], NOW + MIN, [x.id]);
  const u = await press(b, r.id, "Undo", NOW + 2 * MIN);
  assert.deepEqual([u.lines, u.pick], [["Nothing changed", "Dentist isn't in GI Hub any more."], ["Good"]]);
  assert.equal((await pending(b)).length, 0);
});

test("the phone's list: replaced when it's sent, forgotten by an older app or when it's turned off", async () => {
  const b = await ready();
  await dentist(b);
  const [x] = await phone(b);
  await have(b, [{...VET, t: "Vet visit"}], NOW + MIN);
  assert.equal((await b.storage.get("have"))[0].t, "Vet visit");
  // An older app confirms without a list: the one here can't be trusted any more.
  assert.equal((await op(b, "ack", {who: "worker", body: {ids: [x.id], at: NOW}})).data.have, false);
  assert.equal(await b.storage.get("have"), undefined);
  assert.deepEqual((await say(b, "Groceries tomorrow")).data, {ok: true});
  assert.equal((await have(b, [VET])).data.have, true);
  await op(b, "off", {who: "phone"});
  for (const k of ["have", "talk"]) assert.equal(await b.storage.get(k), undefined);
});

test("what was said is kept a day, twenty at most", async () => {
  const b = await ready();
  for (let k = 0; k < 25; k++) await tap(b, `Note number ${k}`, {kind: "note", title: `Note number ${k}`}, {now: NOW + k * MIN});
  assert.equal((await b.storage.get("talk")).length, 20);
  await tap(b, "One more", {kind: "note", title: "One more"}, {now: NOW + 26 * HOUR});
  assert.equal((await b.storage.get("talk")).length, 1);
});
