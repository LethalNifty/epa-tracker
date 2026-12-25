"use strict";
// What GI Hub has as far as the sender knows (tools/agenda/talk.mjs), and what
// something said does to it: added, changed or taken out, before GI Hub has
// heard of it and after, each with its way back, and the alerts that follow.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {ROOT} = require("./harness");

const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const talk = () => mod("talk.mjs");
// Tuesday 5 January 2027, 13:10 in Winnipeg (UTC-5 all year).
const SAID = "2027-01-05T13:10:00-05:00", NOW = Date.UTC(2027, 0, 5, 18, 10), MIN = 60000, OFF = -300;
const ITEM = {id: "iaaaaaaaaaa", text: "x", said: SAID, off: OFF}, LATER = {id: "ibbbbbbbbbb", text: "y", said: SAID, off: OFF};
const utc = (d, hm) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), +hm.slice(0, 2) + 5, +hm.slice(3));
const DENTIST = {id: "a00000000d1", kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"};
const VET = {id: "a00000000v1", kind: "event", t: "Vet", d: "2027-01-08", s: "16:00", e: "17:00"};
// A state to work on: what the phone said it has, what waits for it, and what's being said now.
const at = (have = [], results = [], item = ITEM) => ({have, results, now: NOW, item});
// A thing filed by what was said, added to a state: {did, r}.
async function added(st, raw) {
  const {addResult} = await talk(), {resultClean} = await mod("items.mjs"), r = resultClean(raw, st.item);
  return {did: addResult(st, r), r};
}
const give = st => { for (const r of st.results) r.out = NOW; };
const ack = (st, have, t = NOW + MIN) => { for (const r of st.results) if (r.out) r.ack = t; st.have = have; };
const now = async st => (await talk()).known(st.have, st.results);
// What a result says to the phone, without what every result carries.
const says = ({id, item, said, off, line, at: t, out, ...r}) => r;

test("what the phone has is read whole: names, days, times, repeats and alerts, never a note's words", async () => {
  const {haveClean} = await talk();
  assert.deepEqual(haveClean([
    {id: "a1", kind: "event", t: " Dentist ", d: "2027-01-08", s: "09:30", e: "10:00", al: ["30", "loud"], c: "work", n: "never this", x: 1},
    {id: "a2", kind: "event", t: "Trip", d: "2027-02-01", d2: "2027-02-04", al: ["60", "1w@19:00"]},
    {id: "a3", kind: "todo", t: "Bins", d: "2027-01-06", s: "08:00", q: "Did you?", rep: "w", days: [1, 3], every: 2, until: "2027-06-01", skip: ["2027-01-11", "x"], did: ["2027-01-06"]},
    {id: "a4", kind: "todo", t: "Call the bank", d: "2027-01-06", s: "14:00"},
    {id: "a5", kind: "note", t: "a note's words"},
  ]), [
    {id: "a1", kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30", e: "10:00", al: ["30"], c: "work"},
    {id: "a2", kind: "event", t: "Trip", d: "2027-02-01", d2: "2027-02-04", al: ["1w@19:00"]},
    // Said without a time, a to-do sits at 08:00 (auto); its days stay as the phone keeps them.
    {id: "a3", kind: "todo", t: "Bins", d: "2027-01-06", s: "08:00", q: "Did you?", rep: "w", every: 2, days: [1, 3], until: "2027-06-01", skip: ["2027-01-11"], did: ["2027-01-06"], auto: true},
    {id: "a4", kind: "todo", t: "Call the bank", d: "2027-01-06", s: "14:00"},
    {id: "a5", kind: "note"},
  ]);
  assert.deepEqual(haveClean([null, {}, {id: "A 1", kind: "event", t: "x", d: "2027-01-08"}, {id: "a1", kind: "event", t: "", d: "2027-01-08"},
    {id: "a1", kind: "event", t: "x", d: "2027-02-30"}, {id: "a1", kind: "todo", t: "x", d: "2027-01-08"}, {id: "a1", kind: "pearl", t: "x"}]), []);
  assert.equal(haveClean(Array.from({length: 500}, (_, k) => ({id: "a" + k, kind: "event", t: "x", d: "2027-01-08"}))).length, 400);
  assert.equal(haveClean("no"), null);
});

test("what GI Hub has is the phone's list, then what waits for it, in order; what it confirmed is in its list", async () => {
  const st = at([DENTIST, VET]);
  const {r} = await added(st, {kind: "event", t: "Dinner", d: "2027-01-09", s: "18:00"});
  assert.deepEqual([...(await now(st)).values()].map(x => x.t), ["Dentist", "Vet", "Dinner"]);
  const {setItem, cutItem} = await talk();
  setItem(st, DENTIST, {...DENTIST, s: "09:45"});
  cutItem(st, VET);
  assert.deepEqual([...(await now(st)).values()].map(x => [x.t, x.s]), [["Dentist", "09:45"], ["Dinner", "18:00"]]);
  give(st);
  // Confirmed, with a name changed on the phone since: the phone's own list is what's true.
  ack(st, [{...DENTIST, s: "09:45", t: "Dentist, new office"}]);
  assert.deepEqual([...(await now(st)).values()].map(x => [x.t, x.s]), [["Dentist, new office", "09:45"]]);
  // A phone that never says what it has (an older app): what was filed is all there is to go by.
  st.have = null;
  assert.equal((await now(st)).get(r.id).t, "Dinner");
});

test("a name finds what GI Hub has by the phone's own rule, soonest first, repeats apart", async () => {
  const {match} = await talk();
  const map = new Map([{...DENTIST, id: "a1", d: "2027-02-01"}, {...DENTIST, id: "a2"}, {...DENTIST, id: "a3", d: "2027-01-04"}, {...DENTIST, id: "a4", d: "2027-06-01"},
    {id: "a5", kind: "event", t: "Book club", d: "2026-10-05", s: "19:00", rep: "w", every: 2}, {id: "a6", kind: "todo", t: "Book the car in", d: "2027-01-06", s: "08:00"},
    {id: "a7", kind: "event", t: "Old book club", d: "2026-10-05", rep: "w", until: "2026-12-01"}, {id: "a8", kind: "note"}, {...VET, id: "a9"},
    {id: "a10", kind: "event", t: "Trip to the lake", d: "2027-01-02", d2: "2027-01-06"}].map(x => [x.id, x]));
  const ids = w => { const m = match(map, w, "2027-01-05"); return [m.one.map(x => x.id), m.rep.map(x => x.id)]; };
  assert.deepEqual(ids("dentist"), [["a2", "a1"], []]);
  assert.deepEqual(ids("my dentist appointment"), [["a2", "a1"], []]);
  assert.deepEqual(ids("book"), [["a6"], ["a5"]]);
  assert.deepEqual(ids("lake trip"), [["a10"], []]);
  assert.deepEqual(ids("the vet visit"), [["a9"], []], "more words than the name has");
  assert.deepEqual(ids("the"), [[], []]);
  assert.deepEqual(ids("haircut"), [[], []]);
});

test("the same thing said twice is found, and what's new about it", async () => {
  const {twin} = await talk(), map = new Map([[DENTIST.id, DENTIST]]);
  const of = r => { const x = twin(map, {kind: "event", t: "dentist", d: "2027-01-08", s: "09:30", ...r}); return x && [x.x.id, x.more]; };
  assert.deepEqual(of({}), [DENTIST.id, null]);
  assert.deepEqual(of({e: "10:00", al: ["1w@19:00"]}), [DENTIST.id, {e: "10:00", al: ["1w@19:00"]}]);
  assert.deepEqual(of({rep: "w"}), [DENTIST.id, {rep: "w"}]);
  // One time of something that repeats is there already, and can't be changed from here.
  const weekly = new Map([["asoccer", {id: "asoccer", kind: "event", t: "Soccer", d: "2026-10-01", s: "21:00", rep: "w"}]]), soccer = {kind: "event", t: "Soccer", d: "2027-01-07", s: "21:00"};
  assert.deepEqual([twin(weekly, soccer).x.id, twin(weekly, {...soccer, e: "22:00"}).more], ["asoccer", null]);
  assert.equal(twin(weekly, {...soccer, d: "2026-10-01", e: "22:00"}).more, null, "its first time too");
  assert.equal(twin(weekly, {...soccer, d: "2027-01-08"}), null);
  assert.equal(twin(weekly, {...soccer, rep: "w"}), null, "another repeat is its own thing");
  // Its details are added to, never replaced.
  assert.deepEqual(of({n: "Bring the card"}), [DENTIST.id, {n: "Bring the card"}]);
  assert.deepEqual(twin(new Map([[DENTIST.id, {...DENTIST, n: "Suite 4"}]]), {...DENTIST, n: "Bring the card"}).more, {n: "Suite 4 · Bring the card"});
  assert.equal(twin(new Map([[DENTIST.id, {...DENTIST, n: "Suite 4, bring the card"}]]), {...DENTIST, n: "Suite 4"}).more, null);
  assert.equal(of({s: "10:30"}), null);
  assert.equal(of({kind: "todo"}), null);
  assert.equal(of({t: "Dentist check"}), null);
});

// ---- Added, changed, taken out, and back -------------------------------------------------------------

test("before the phone has heard of it, a thing just changes where it waits, and taken out it's gone", async () => {
  const {setItem, cutItem, back, fixed} = await talk(), st = at();
  const {r, did} = await added(st, {kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30", n: "bring the card"});
  assert.deepEqual(did, {id: r.id, was: null, now: {...DENTIST, id: r.id, n: "bring the card"}});
  const fix = setItem(st, did.now, {...did.now, s: "09:45"});
  assert.equal(st.results.length, 1);
  assert.deepEqual([r.id, r.s, r.n, r.line], [did.id, "09:45", "bring the card", "Dentist, Fri 8 Jan, 09:45"]);
  back(st, fix);
  assert.deepEqual([r.s, r.line], ["09:30", "Dentist, Fri 8 Jan, 09:30"]);
  // As a to-do, then a note, then taken out, and back with its details.
  const todo = setItem(st, did.now, fixed(did.now, {becomes: "todo"}, {said: SAID}));
  assert.deepEqual([r.kind, r.line], ["todo", "To-do: Dentist, Fri 8 Jan, 09:30"]);
  const gone = cutItem(st, todo.now);
  assert.deepEqual(st.results, []);
  assert.equal((await now(st)).size, 0);
  const again = back(st, gone);
  assert.deepEqual(st.results.map(x => [x.id, x.kind, x.n]), [[r.id, "todo", "bring the card"]]);
  // And its own way back is out again.
  back(st, again);
  assert.deepEqual(st.results, []);
});

test("once the phone has it, a change says only what's different, and changes before it's picked up are one", async () => {
  const {setItem, cutItem, back} = await talk(), st = at([DENTIST], [], LATER);
  const first = setItem(st, DENTIST, {...DENTIST, d: "2027-01-12", s: "14:00"});
  assert.deepEqual(st.results.map(says), [{kind: "change", on: DENTIST.id, m: "Dentist", to: {d: "2027-01-12", s: "14:00"}}]);
  assert.deepEqual([st.results[0].item, st.results[0].line], [LATER.id, "Move Dentist to Tue 12 Jan, 14:00"]);
  const second = setItem(st, first.now, {...first.now, s: "14:30", al: ["60"]});
  assert.deepEqual(st.results.map(says), [{kind: "change", on: DENTIST.id, m: "Dentist", to: {d: "2027-01-12", s: "14:30", al: ["60"]}}]);
  // Each step back, to nothing to tell.
  back(st, second);
  assert.deepEqual(st.results.map(says), [{kind: "change", on: DENTIST.id, m: "Dentist", to: {d: "2027-01-12", s: "14:00"}}]);
  back(st, first);
  assert.deepEqual(st.results, []);
  // Taken out, and back.
  const cut = cutItem(st, DENTIST);
  assert.deepEqual(st.results.map(says), [{kind: "change", on: DENTIST.id, m: "Dentist", cancel: true}]);
  back(st, cut);
  assert.deepEqual(st.results, []);
});

test("what's no longer there is cleared, not left", async () => {
  const {setItem} = await talk(), st = at([{...VET, al: ["60"], rep: "w", days: [1, 5]}]);
  setItem(st, st.have[0], {id: VET.id, kind: "todo", t: "Vet", d: VET.d, s: VET.s, q: "Did you?"});
  assert.deepEqual(says(st.results[0]).to, {kind: "todo", e: null, al: null, q: "Did you?", rep: null, days: null});
});

test("a change the phone was given is left as it was given: the next one is its own", async () => {
  const {setItem, cutItem, back} = await talk(), st = at([DENTIST]);
  const first = setItem(st, DENTIST, {...DENTIST, s: "09:45"});
  give(st);
  const undo = back(st, first);
  assert.deepEqual(st.results.map(r => says(r).to), [{s: "09:45"}, {s: "09:30"}]);
  back(st, undo);
  assert.deepEqual(st.results.map(r => says(r).to), [{s: "09:45"}], "put back before it was given: nothing more to tell");
  // Taken out after that, given, and brought back: the phone has its own copy, this one is in case it hasn't.
  const cut = cutItem(st, first.now);
  give(st);
  const put = back(st, cut);
  assert.deepEqual(st.results.slice(1).map(says), [{kind: "change", on: DENTIST.id, m: "Dentist", cancel: true}, {kind: "undo", on: DENTIST.id, m: "Dentist", x: {...DENTIST, s: "09:45"}}]);
  assert.equal(st.results[2].line, "Back: Dentist, Fri 8 Jan, 09:45");
  assert.equal((await now(st)).get(DENTIST.id).s, "09:45");
  // And out again.
  give(st);
  back(st, put);
  assert.equal(st.results.at(-1).cancel, true);
  assert.equal((await now(st)).size, 0);
});

test("a thing added, given to the phone, then undone goes by its id", async () => {
  const {back} = await talk(), st = at(), {did, r} = await added(st, {kind: "todo", t: "Call the bank"});
  give(st);
  back(st, did);
  assert.deepEqual(st.results.map(x => [x.kind, x.on, x.cancel]), [["todo", undefined, undefined], ["change", r.id, true]]);
  // The phone has it now: the same.
  const st2 = at(), y = await added(st2, {kind: "note", t: "The gate code is on the fridge"});
  give(st2);
  ack(st2, [{id: y.r.id, kind: "note"}]);
  back(st2, y.did);
  assert.deepEqual(st2.results.map(x => [x.kind, x.on]), [["note", undefined], ["change", y.r.id]]);
});

test("undoing a change puts back only what it changed, and never brings back what was deleted since", async () => {
  const {setItem, back} = await talk(), st = at([DENTIST]), did = setItem(st, DENTIST, {...DENTIST, s: "09:45"});
  give(st);
  // On the phone since: another name, and the evening alert only.
  ack(st, [{...DENTIST, s: "09:45", t: "Dentist, new office", al: ["1d@19:00"]}]);
  back(st, did);
  assert.deepEqual(says(st.results.at(-1)).to, {s: "09:30"});
  assert.deepEqual((await now(st)).get(DENTIST.id), {...DENTIST, t: "Dentist, new office", al: ["1d@19:00"]});
  const gone = at([]);
  assert.equal(back(gone, did), null);
  assert.equal(back(gone, {id: "a00000000x1", was: null, now: DENTIST}), null);
  assert.deepEqual(gone.results, []);
});

test("details said since go again when that's undone, and nothing else written there does", async () => {
  const {setItem, back} = await talk(), ROOM = {...DENTIST, n: "room 3"};
  // Where it waits, before the phone has heard of it.
  const st = at(), {r, did} = await added(st, {kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30", n: "bring the card"});
  const more = setItem(st, did.now, {...did.now, n: "bring the card · room 3"});
  assert.equal(r.n, "bring the card · room 3");
  const undone = back(st, more);
  assert.equal(r.n, "bring the card");
  back(st, undone);
  assert.equal(r.n, "bring the card · room 3");
  // The phone has it, and never says its details: it's told the words to add, and nothing when they're taken back first.
  const st2 = at([DENTIST]), tos = () => st2.results.map(x => says(x).to);
  back(st2, setItem(st2, DENTIST, ROOM));
  assert.deepEqual(st2.results, []);
  const room = setItem(st2, DENTIST, ROOM);
  assert.deepEqual(tos(), [{n: "room 3"}]);
  give(st2);
  // It may have added them by now, so it's told the words to take out, whether it has said so yet or not.
  const out = back(st2, room);
  assert.deepEqual([tos().at(-1), (await now(st2)).get(DENTIST.id).n], [{less: "room 3"}, undefined]);
  give(st2); ack(st2, [DENTIST]);
  back(st2, out);
  assert.deepEqual([tos().at(-1), (await now(st2)).get(DENTIST.id).n], [{n: "room 3"}, "room 3"]);
  give(st2); ack(st2, [DENTIST]);
  back(st2, room);
  assert.deepEqual(tos().at(-1), {less: "room 3"});
  // With a new time in the same words, both go back.
  const st3 = at([DENTIST]), both = setItem(st3, DENTIST, {...ROOM, s: "10:00"});
  give(st3);
  back(st3, both);
  assert.deepEqual(says(st3.results.at(-1)).to, {s: "09:30", less: "room 3"});
});

test("details said one after another all reach the phone, and only once each", async () => {
  const {setItem} = await talk(), st = at([DENTIST]), first = setItem(st, DENTIST, {...DENTIST, n: "room 3"});
  setItem(st, first.now, {...first.now, n: "room 3 · bring the card"});
  assert.deepEqual(st.results.map(r => says(r).to), [{n: "room 3 · bring the card"}]);
  give(st);
  setItem(st, first.now, {...first.now, n: "room 3 · bring the card · ask about the crown"});
  assert.deepEqual(says(st.results.at(-1)).to, {n: "ask about the crown"});
  assert.equal((await now(st)).get(DENTIST.id).n, "room 3 · bring the card · ask about the crown");
});

// ---- What a correction makes of a thing -----------------------------------------------------------------

const fix = async (x, f, words) => { const {id, ...y} = (await talk()).fixed({id: "a1", ...x}, f, {said: SAID, words}); return y; };

test("a new day moves the last day with it, a new start keeps the length, a new end is only that", async () => {
  const vet = {kind: "event", t: "Vet", d: "2027-01-08", s: "16:00", e: "17:00"};
  assert.deepEqual(await fix(vet, {s: "16:30"}), {...vet, s: "16:30", e: "17:30"});
  assert.deepEqual(await fix(vet, {d: "2027-01-12"}), {...vet, d: "2027-01-12"});
  assert.deepEqual(await fix(vet, {e: "18:00"}), {...vet, e: "18:00"});
  assert.deepEqual(await fix(vet, {s: "15:00", e: "15:30"}), {...vet, s: "15:00", e: "15:30"});
  // Past midnight, there and back.
  const party = {kind: "event", t: "Party", d: "2027-01-08", d2: "2027-01-09", s: "21:00", e: "01:00"};
  assert.deepEqual(await fix(party, {s: "19:00"}), {kind: "event", t: "Party", d: "2027-01-08", s: "19:00", e: "23:00"});
  assert.deepEqual(await fix({...party, d2: undefined, s: "19:00", e: "23:00"}, {s: "22:00"}), {...party, s: "22:00", e: "02:00"});
  const trip = {kind: "event", t: "Trip", d: "2027-02-01", d2: "2027-02-04"};
  assert.deepEqual(await fix(trip, {d: "2027-02-08"}), {...trip, d: "2027-02-08", d2: "2027-02-11"});
  assert.deepEqual(await fix({kind: "event", t: "Birthday", d: "2027-01-08"}, {s: "18:00"}), {kind: "event", t: "Birthday", d: "2027-01-08", s: "18:00"});
  assert.deepEqual(await fix({kind: "event", t: "Birthday", d: "2027-01-08"}, {e: "18:00"}), {kind: "event", t: "Birthday", d: "2027-01-08"}, "no start, no end");
  assert.deepEqual(await fix(vet, {t: "Vet, booster"}), {...vet, t: "Vet, booster"});
});

test("a repeat is set, changed whole or dropped, and follows a new day", async () => {
  const club = {kind: "event", t: "Book club", d: "2027-01-11", s: "19:00", rep: "w", every: 2, until: "2027-06-28"};
  assert.deepEqual(await fix(club, {rep: {rep: "m"}}), {kind: "event", t: "Book club", d: "2027-01-11", s: "19:00", rep: "m"});
  assert.deepEqual(await fix(club, {rep: null}), {kind: "event", t: "Book club", d: "2027-01-11", s: "19:00"});
  assert.deepEqual(await fix(club, {d: "2027-01-12"}), {...club, d: "2027-01-12"});
  // The first Monday of each month, no, Tuesday.
  const jc = {kind: "event", t: "Journal club", d: "2027-02-01", s: "12:00", rep: "m", nth: {n: 1, wd: 1}};
  assert.deepEqual(await fix(jc, {d: "2027-01-12"}), {...jc, d: "2027-02-02", nth: {n: 1, wd: 2}});
  assert.deepEqual(await fix({kind: "todo", t: "Bins", d: "2027-01-06", s: "08:00", auto: true}, {rep: {rep: "w", days: [2, 5]}}),
    {kind: "todo", t: "Bins", d: "2027-01-08", s: "08:00", rep: "w", days: [2, 5], auto: true});
});

test("reminders said take the place of the ones it had", async () => {
  assert.deepEqual((await fix(VET, {al: ["1w@19:00", "60"]})).al, ["1w@19:00", "60"]);
  assert.deepEqual((await fix(VET, {al: []})).al, []);
  assert.deepEqual((await fix({kind: "event", t: "Trip", d: "2027-02-01"}, {al: ["60", "1d@19:00"]})).al, ["1d@19:00"], "none in minutes for all day");
});

test("a to-do becomes an event, and an event a to-do, with the time it was given", async () => {
  // No time said: all day, and the morning alert it had stays.
  const pay = {kind: "todo", t: "Pay the parking", d: "2027-02-01", s: "08:00", auto: true, q: "Did you pay the parking?", rep: "m"};
  assert.deepEqual(await fix(pay, {becomes: "event"}), {kind: "event", t: "Pay the parking", d: "2027-02-01", al: ["0d@08:00"], rep: "m"});
  assert.deepEqual(await fix(pay, {becomes: "event", al: ["1d@19:00"]}), {kind: "event", t: "Pay the parking", d: "2027-02-01", al: ["1d@19:00"], rep: "m"});
  assert.deepEqual(await fix(pay, {becomes: "event", s: "14:00"}), {kind: "event", t: "Pay the parking", d: "2027-02-01", s: "14:00", rep: "m"});
  assert.deepEqual(await fix({kind: "todo", t: "Call the bank", d: "2027-01-06", s: "14:00"}, {becomes: "event"}), {kind: "event", t: "Call the bank", d: "2027-01-06", s: "14:00"});
  assert.deepEqual(await fix(VET, {becomes: "todo"}), {kind: "todo", t: "Vet", d: "2027-01-08", s: "16:00"});
  assert.deepEqual(await fix({kind: "event", t: "Return the book", d: "2027-01-08", d2: "2027-01-09", al: [], c: "work"}, {becomes: "todo"}),
    {kind: "todo", t: "Return the book", d: "2027-01-08", s: "08:00", auto: true, q: "Did you return the book?"});
  // Today, after 08:00: the next whole hour. A time said is its own.
  assert.deepEqual(await fix({kind: "event", t: "Laundry", d: "2027-01-05"}, {becomes: "todo"}), {kind: "todo", t: "Laundry", d: "2027-01-05", s: "14:00", auto: true});
  assert.deepEqual(await fix(pay, {s: "10:00"}), {kind: "todo", t: "Pay the parking", d: "2027-02-01", s: "10:00", q: "Did you pay the parking?", rep: "m"});
  assert.equal((await fix(pay, {t: "Pay the rent"})).q, "Did you pay the rent?");
  // Moved to today, a time nobody said is the next whole hour again; made all day, a time goes.
  assert.deepEqual(await fix({kind: "todo", t: "Laundry", d: "2027-01-08", s: "08:00", auto: true}, {d: "2027-01-05"}), {kind: "todo", t: "Laundry", d: "2027-01-05", s: "14:00", auto: true});
  assert.deepEqual(await fix({...VET, id: "a1", al: ["1d@19:00", "60"]}, {s: null}), {kind: "event", t: "Vet", d: "2027-01-08", al: ["1d@19:00"]});
});

test("as a note it keeps the words that were said, and a note becomes a to-do at its next 08:00", async () => {
  assert.deepEqual(await fix(VET, {becomes: "note"}, "vet Friday at 4 till 5"), {kind: "note", t: "vet Friday at 4 till 5"});
  assert.deepEqual(await fix(VET, {becomes: "note"}), {kind: "note", t: "Vet, Fri 8 Jan, 16:00"});
  const note = {kind: "note", t: "Return the library book"};
  assert.deepEqual(await fix(note, {t: "Return both library books"}), {kind: "note", t: "Return both library books"});
  assert.deepEqual(await fix(note, {becomes: "todo"}), {kind: "todo", t: "Return the library book", d: "2027-01-06", s: "08:00", auto: true, q: "Did you return the library book?"});
  assert.deepEqual(await fix(note, {becomes: "event", d: "2027-01-08", s: "19:00"}), {kind: "event", t: "Return the library book", d: "2027-01-08", s: "19:00"});
});

test("details said since go after the ones it had, once, and a note's go on a line of their own", async () => {
  assert.deepEqual(await fix(VET, {n: "side door"}), {kind: "event", t: "Vet", d: "2027-01-08", s: "16:00", e: "17:00", n: "side door"});
  assert.equal((await fix({...VET, n: "Bring the card"}, {n: "side door"})).n, "Bring the card · side door");
  assert.equal((await fix({...VET, n: "Bring the card · side door"}, {n: "side door", s: "15:00"})).n, "Bring the card · side door");
  assert.deepEqual(await fix({kind: "note", t: "The gate code is 4471"}, {n: "it changes in March"}), {kind: "note", t: "The gate code is 4471\nit changes in March"});
  // Made a note, it keeps the ones the words it was said in don't have, and no patient's name.
  assert.equal((await fix({...VET, n: "till 5 · side door"}, {becomes: "note"}, "vet Friday at 4 till 5")).t, "vet Friday at 4 till 5\nside door");
  assert.equal((await fix({kind: "todo", t: "Check the biopsy", d: "2027-01-06", s: "08:00"}, {becomes: "note"}, "Check Quill's biopsy tomorrow")).t, "Check the biopsy tomorrow");
});

test("a note's words all go with it when it's made something else: the first line its name, the rest its details", async () => {
  const todo = await fix({kind: "note", t: "Return the library book\nthe one on boats"}, {becomes: "todo"});
  assert.deepEqual([todo.t, todo.n, todo.q], ["Return the library book", "the one on boats", "Did you return the library book?"]);
  const long = "Ask the security desk for another copy of the pager numbers on the back of the call room door before the old ones stop working at the end of January";
  const x = await fix({kind: "note", t: long}, {becomes: "todo"});
  assert.deepEqual([x.t.length <= 120, x.t.endsWith("…"), long.startsWith(x.t.slice(0, -1)), x.n], [true, true, true, long]);
});

// ---- Alerts until the phone has it -----------------------------------------------------------------------

const alerts = async (st, t = NOW) => (await talk()).alertsNow(st.have, st.results, t);
const when = (d, hm) => utc(d, hm);

test("something new alerts from the sender until the phone confirms it", async () => {
  const st = at(), {r} = await added(st, {kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"});
  assert.deepEqual(await alerts(st), {pending: [
    {t: when("2027-01-07", "19:00"), kind: "eve", d: "2027-01-08", w: [{id: r.id, t: "Dentist", s: "09:30"}]},
    {t: when("2027-01-08", "09:00"), kind: "ev", s: when("2027-01-08", "09:30"), id: r.id + "@2027-01-08", w: "Dentist"}], over: [{id: r.id, r: r.id}]});
  give(st);
  ack(st, [{...DENTIST, id: r.id}]);
  const {pending, over} = await alerts(st);
  assert.deepEqual([pending.map(a => a.ack), over], [[NOW + MIN, NOW + MIN], [{id: r.id, r: r.id, ack: NOW + MIN}]]);
});

test("a change's alerts take the place of the phone's own: the new ones go, and the old are over", async () => {
  const {setItem, cutItem, back} = await talk(), st = at([DENTIST, VET]);
  const did = setItem(st, DENTIST, {...DENTIST, d: "2027-01-12", s: "14:00"}), r = st.results[0].id;
  assert.deepEqual(await alerts(st), {pending: [
    {t: when("2027-01-11", "19:00"), kind: "eve", d: "2027-01-12", w: [{id: DENTIST.id, t: "Dentist", s: "14:00", r}]},
    {t: when("2027-01-12", "13:30"), kind: "ev", s: when("2027-01-12", "14:00"), id: DENTIST.id + "@2027-01-12", w: "Dentist", r}], over: [{id: DENTIST.id, r}]});
  // The latest is what counts, and a thing taken out has none.
  give(st);
  setItem(st, did.now, {...did.now, al: ["60"]});
  assert.deepEqual((await alerts(st)).pending.map(a => a.t), [when("2027-01-12", "13:00")]);
  const cut = cutItem(st, VET);
  assert.deepEqual((await alerts(st)).over.map(x => x.id), [DENTIST.id, VET.id]);
  assert.equal((await alerts(st)).pending.length, 1);
  // Brought back after the phone was told: its alerts too.
  give(st);
  back(st, cut);
  assert.deepEqual((await alerts(st)).pending.filter(a => a.kind === "ev").map(a => a.w), ["Vet", "Dentist"]);
});

test("a to-do asks at its time, and a note never does", async () => {
  const st = at(), {r} = await added(st, {kind: "todo", t: "Call the bank", d: "2027-01-06", s: "14:00", q: "Did you call the bank?"});
  await added(st, {kind: "note", t: "The gate code is on the fridge"});
  assert.deepEqual((await alerts(st)).pending, [{t: when("2027-01-06", "14:00"), kind: "todo", id: r.id + "@2027-01-06", w: "Call the bank", q: "Did you call the bank?"}]);
});

test("a repeat's alerts go each time it comes, never on a day left out or already done", async () => {
  const st = at();
  await added(st, {kind: "event", t: "Gym", d: "2027-01-06", s: "06:00", al: ["30"], rep: "w", days: [1, 3]});
  const days = as => as.map(a => (a.id || "@" + a.d).split("@")[1]);
  assert.deepEqual(days((await alerts(st)).pending).slice(0, 4), ["2027-01-06", "2027-01-11", "2027-01-13", "2027-01-18"]);
  const pills = {id: "a00000000p1", kind: "todo", t: "Pills", d: "2027-01-01", s: "20:00", rep: "d", skip: ["2027-01-06"], did: ["2027-01-05"]}, st2 = at([pills]);
  (await talk()).setItem(st2, pills, {...pills, s: "21:00"});
  assert.deepEqual(days((await alerts(st2)).pending).slice(0, 2), ["2027-01-07", "2027-01-08"]);
  // Two weeks before, for each time in the next forty days and two weeks.
  const st3 = at();
  await added(st3, {kind: "event", t: "Dues", d: "2027-01-20", rep: "m", al: ["2w@19:00"]});
  assert.deepEqual(days((await alerts(st3)).pending), ["2027-01-20", "2027-02-20"]);
});

test("a change by name that Claude leaves to the phone touches nothing here", async () => {
  const st = at([DENTIST]), {resultClean} = await mod("items.mjs");
  st.results.push({...resultClean({kind: "change", m: "dentist", cancel: true}, ITEM), at: NOW});
  assert.equal((await now(st)).size, 1);
  assert.deepEqual(await alerts(st), {pending: [], over: []});
});
