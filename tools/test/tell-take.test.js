"use strict";
// What was said to the double tap, on the phone: GI Hub tells the sender what
// Agenda has, so it can answer at once, and takes in what was filed there
// (repeats, changes to the very thing they name, and undo) without doubling or
// losing anything. The sender here is its real code. Placeholder names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");
const {at, ev, SAID, settle, files, openApp, tellPhone, pick, kept, says} = require("./tell-rig");

const todo = (id, t, d, s, x = {}, more = {}) => ({id, t, d, s, todo: {q: "", tom: 0, done: null, ...x}, ...more});
const DENTIST = {kind: "event", title: "Dentist", day: "Friday", time: "9"};
const uploads = c => c.sent.filter(x => x.what === "PUT /alerts").map(x => x.body);
const lists = c => uploads(c).filter(b => b.have).map(b => b.have);
const items = h => h.saved().agenda.items;
const rows = h => kept(h).added.filter(e => !e.ok);
const tid = r => r.id.slice(1);

// ---- What GI Hub has ------------------------------------------------------------------------------------

test("while Tell GI Hub is on the sender hears what's ahead in Agenda, and no word of its details", async () => {
  const {c, h} = await tellPhone([
    ev("a1", "Dentist", "2026-11-13", "09:00", "10:00", {n: "Bring the blue card", al: ["60"], c: "soc"}), ev("a2", "Old one", "2026-11-01", "09:00"),
    ev("a3", "Far off", "2027-03-30", "09:00"), ev("a4", "Trip", "2026-11-07", null, null, {d2: "2026-11-10"}),
    ev("a5", "Soccer", "2026-10-01", "20:00", "21:30", {rep: "w", skip: ["2026-10-08", "2026-11-19"]}), ev("a6", "Course", "2026-09-01", "09:00", null, {rep: "w", until: "2026-11-03"}),
    ev("a9", "Birthday", "2020-07-01", null, null, {rep: "y"}),
    todo("a7", "Book the room", "2026-11-10", "08:00", {done: "2026-11-09T15:00:00.000Z"}),
    todo("a8", "Take out the bins", "2026-11-02", "19:00", {q: "Are the bins out?", did: ["2026-11-02", "2026-11-09"]}, {rep: "w"})]);
  assert.deepEqual(lists(c), [[
    {id: "a4", kind: "event", t: "Trip", d: "2026-11-07", d2: "2026-11-10"},
    {id: "a5", kind: "event", t: "Soccer", d: "2026-10-01", s: "20:00", e: "21:30", rep: "w", skip: ["2026-11-19"]},
    {id: "a1", kind: "event", t: "Dentist", d: "2026-11-13", s: "09:00", e: "10:00", al: ["60"], c: "soc"},
    {id: "a8", kind: "todo", t: "Take out the bins", d: "2026-11-02", s: "19:00", rep: "w", q: "Are the bins out?", did: ["2026-11-09"]}]]);
  assert.deepEqual((await c.env.TELL.storage.get("have")).map(x => x.id), ["a4", "a5", "a1", "a8"]);
  // Sent again only once it changes.
  h.click("setclose"); h.run("render()"); await settle(h);
  assert.equal(lists(c).length, 1);
  h.click("tab", {page: "agenda"}); h.click("agnew"); h.run(`agSheet.t = "Haircut"; agSheet.d = "2026-11-12"`); h.click("agsave"); await settle(h);
  assert.deepEqual([lists(c).length, lists(c).at(-1).some(x => x.t === "Haircut")], [2, true]);
  // GI Hub opened again: the sender still has it.
  const again = load({today: "2026-11-09", store: h.store, fetch: c.fetch});
  again.setNow("2026-11-09T14:03");
  await again.run("remindInit()"); await settle(again);
  assert.equal(lists(c).length, 2);
});

test("with Tell GI Hub off, nothing of Agenda goes but the times of its reminders", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00")]);
  h.click("teloff"); await settle(h);
  const before = uploads(c).length;
  h.click("setclose"); h.click("tab", {page: "agenda"}); h.click("agnew"); h.run(`agSheet.t = "Haircut"; agSheet.d = "2026-11-12"`); h.click("agsave"); await settle(h);
  assert.equal(uploads(c).length, before + 1);
  assert.equal(uploads(c).at(-1).have, undefined);
  assert.doesNotMatch(JSON.stringify(uploads(c).at(-1)), /Haircut|Dentist/);
  assert.equal(await c.env.TELL.storage.get("have"), undefined, "and the sender forgets what it had");
  // On again: it hears at once.
  h.click("setopen"); h.click("telon"); await settle(h);
  assert.deepEqual(lists(c).at(-1).map(x => x.t), ["Haircut", "Dentist"]);
});

test("a sender from before this is asked once to keep the list, not again and again", async () => {
  const {c, h} = await tellPhone(), real = c.w.handle;
  // Its answer says nothing of a list.
  c.w = {...c.w, handle: async (req, ...rest) => { const res = await real(req, ...rest); if (req.method !== "PUT" || !req.url.endsWith("/alerts")) return res;
    const {have, ...old} = await res.json(); return Response.json(old); }};
  c.fetch = null;
  h.ctx.fetch = async (url, init = {}) => { c.calls.push((init.method || "GET") + " " + new URL(url).pathname); c.sent.push({what: c.calls.at(-1), body: init.body ? JSON.parse(init.body) : null});
    return c.w.handle(new Request(url, init), c.env, c.now, c.pushFetch); };
  h.click("setclose"); h.click("tab", {page: "agenda"}); h.click("agnew"); h.run(`agSheet.t = "Haircut"; agSheet.d = "2026-11-12"`); h.click("agsave"); await settle(h);
  const n = uploads(c).length;
  for (let i = 0; i < 3; i++) { h.run("render()"); await settle(h); }
  assert.equal(uploads(c).length, n);
});

test("an evening's reminder says which events it's for", () => {
  const h = load({today: "2026-11-09", state: state({}, {agenda: {items: [ev("a1", "Dentist", "2026-11-13", "09:00"), ev("a2", "Dinner", "2026-11-13", "18:00"), ev("a3", "Vet", "2026-11-12", "18:00", null, {al: ["30"]})]}})});
  h.setNow("2026-11-09T14:00");
  assert.deepEqual(h.val("alertPlan(callNow())").filter(a => a.kind === "eve"), [{t: at(2026, 11, 12, 19), kind: "eve", d: "2026-11-13", ids: ["a1", "a2"]}]);
});

// ---- Taking it in ---------------------------------------------------------------------------------------------

test("what was said is in Agenda at the next pickup, repeats and all, and what GI Hub has then goes with the confirming", async () => {
  const {c, h} = await tellPhone();
  await says(c, "Book club every second Monday at 7 PM", {kind: "event", title: "Book club", day: "Monday", time: "7 PM", repeat: "every second Monday"});
  await says(c, "Remind me to pay the rent on the 1st of every month", {kind: "todo", title: "Pay the rent", day: "the 1st", repeat: "every month"});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(items(h).map(x => [x.t, x.d, x.s, x.rep, x.every || 1, !!x.todo]), [["Book club", "2026-11-09", "19:00", "w", 2, false], ["Pay the rent", "2026-12-01", "08:00", "m", 1, true]]);
  const up = uploads(c).at(-1);
  assert.deepEqual([up.ack.length, up.have.map(x => [x.t, x.rep])], [2, [["Book club", "w"], ["Pay the rent", "m"]]]);
  assert.ok((await c.env.TELL.storage.get("results")).every(r => r.ack));
  // Something said for far ahead is known for a day too, so it can still be changed.
  await says(c, "Grand rounds talk on May 12th at 8", {kind: "event", title: "Grand rounds talk", day: "May 12th", time: "8"});
  await pick(h, "2026-11-09T14:06");
  assert.ok(lists(c).at(-1).some(x => x.t === "Grand rounds talk"));
  await pick(h, "2026-11-10T14:07");
  assert.ok(!lists(c).at(-1).some(x => x.t === "Grand rounds talk"));
});

test("corrected after GI Hub had it: that very event changes, and the card has one row for it", async () => {
  const {c, h} = await tellPhone(), one = await says(c, "Dentist Friday at 9", DENTIST);
  await pick(h, "2026-11-09T14:05");
  const id = items(h)[0].id;
  // Details you typed since stay.
  h.run(`agUpdate("${id}", {n: "Ask about the crown", e: "10:00"})`);
  h.run("render()"); await settle(h);
  await says(c, "no, 9:45 on Thursday", {kind: "fix", day: "Thursday", time: "9:45"}, {re: one.id});
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(items(h).map(x => [x.id, x.t, x.d, x.s, x.e, x.n]), [[id, "Dentist", "2026-11-12", "09:45", "10:45", "Ask about the crown"]]);
  assert.deepEqual(rows(h).map(e => [e.kind, e.on, e.undo]), [["event", id, {del: id}]]);
  // Taken back altogether: nothing is left of it, on the card either.
  await says(c, "cancel that", {kind: "undo"});
  await says(c, "cancel the dentist", {kind: "cancel", title: "dentist"});
  await pick(h, "2026-11-09T14:07");
  assert.deepEqual([items(h).length, rows(h).length], [0, 0]);
  await pick(h, "2026-11-09T14:08");
  assert.deepEqual((await c.env.TELL.storage.get("have")), []);
});

test("something you had is changed, cancelled and put back by its id, with one row and a way back", async () => {
  const VET = ev("a1", "Vet", "2026-11-11", "16:00", "17:00", {n: "Quillbrook clinic, side door", al: ["60"]});
  const {c, h} = await tellPhone([VET]), was = h.val("agState().items[0]");
  await says(c, "Move the vet to Thursday at 2", {kind: "move", title: "vet", day: "Thursday", time: "2"});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(items(h), [{...was, d: "2026-11-12", s: "14:00", e: "15:00"}]);
  assert.deepEqual(rows(h).map(e => [e.kind, e.on, e.line, e.undo]), [["change", "a1", "Moved: Vet to Thu 12 Nov, 14:00", {put: was}]]);
  // Moved again: still one row, and its way back is to where it was first.
  await says(c, "Move the vet to 3", {kind: "move", title: "vet", time: "3"});
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(rows(h).map(e => [e.line, e.undo.put.d]), [["Moved: Vet to Thu 12 Nov, 15:00", "2026-11-11"]]);
  // Cancelled: what goes back is what was there.
  const cut = await says(c, "Cancel the vet", {kind: "cancel", title: "vet"});
  await pick(h, "2026-11-09T14:07");
  assert.deepEqual([items(h), rows(h).map(e => [e.line, e.undo.put.s])], [[], [["Cancelled: Vet, Thu 12 Nov, 15:00", "15:00"]]]);
  // Undone out loud: it's back whole, note and all, and the card has nothing left to say about it.
  await says(c, "Undo", {kind: "undo"}, {re: cut.id});
  await pick(h, "2026-11-09T14:08");
  assert.deepEqual(items(h), [{...was, d: "2026-11-12", s: "15:00", e: "16:00"}]);
  assert.deepEqual(rows(h), []);
});

test("taken out with Undo on the card and said again, it's back in GI Hub: the same words, or another time", async () => {
  for (const [text, x, s] of [["Dentist Friday at 9", DENTIST, "09:00"], ["Dentist Friday at 10", {kind: "fix", time: "10"}, "10:00"]]) {
    const {c, h} = await tellPhone();
    await says(c, "Dentist Friday at 9", DENTIST);
    await pick(h, "2026-11-09T14:05");
    h.click("telundo", {id: rows(h)[0].id}); await settle(h);
    assert.deepEqual([items(h), rows(h)], [[], []]);
    await says(c, text, x, {at: "2026-11-09T14:06:00-05:00"});
    await pick(h, "2026-11-09T14:10");
    assert.deepEqual(items(h).map(y => [y.t, y.d, y.s]), [["Dentist", "2026-11-13", s]]);
    // One row for it, and Undo takes it out again.
    assert.equal(rows(h).length, 1);
    h.click("telundo", {id: rows(h)[0].id}); await settle(h);
    assert.deepEqual([items(h), rows(h)], [[], []]);
  }
});

test("an undo long after its row was put away still brings the thing back with its note", async () => {
  const {c, h} = await tellPhone([ev("a1", "Vet", "2026-11-11", "16:00", null, {n: "Side door", rep: "w", skip: ["2026-11-04"]})]), was = h.val("agState().items[0]");
  c.env.AI = null;
  await files(c, [{kind: "change", m: "vet", cancel: true}], "Cancel the vet");
  // Claude left a repeating thing to the phone, which never changes one by name.
  await pick(h, "2026-11-09T14:05");
  assert.equal(items(h).length, 1);
  // By its id the whole thing goes, and comes back as it was, days left out and all.
  const take = r => { h.ctx.__r = r; return h.val(`(e => (tellRow(e), tellLoad().added.at(-1)))(tellApply(__r, callNow()))`); };
  const cut = take({id: "aaaaaaaaaa1", kind: "change", on: "a1", m: "Vet", cancel: true, line: "Cancel: Vet"});
  assert.deepEqual([items(h).length, cut.line], [0, "Cancelled: Vet, Wed 11 Nov, 16:00"]);
  h.run(`tellLoad().added.at(-1).ok = true`);
  const back = take({id: "aaaaaaaaaa2", kind: "undo", on: "a1", m: "Vet", x: {id: "a1", kind: "event", t: "Vet", d: "2026-11-11", s: "16:00", rep: "w"}, line: "Back: Vet"});
  assert.deepEqual(items(h), [was]);
  assert.deepEqual([back.line, back.undo], ["Back: Vet, Wed 11 Nov, 16:00, Weekly", {del: "a1"}]);
  // With no copy of its own left, what the sender knew of it is what comes back.
  h.run(`agRemove("a1"); tellLoad().added = []`);
  take({id: "aaaaaaaaaa3", kind: "undo", on: "a1", m: "Vet", x: {id: "a1", kind: "todo", t: "Call the vet", d: "2026-11-11", s: "16:00", q: "Did you call the vet?"}, line: "Back"});
  assert.deepEqual(items(h).map(x => [x.id, x.t, x.s, x.todo]), [["a1", "Call the vet", "16:00", {q: "Did you call the vet?", tom: 0, done: null}]]);
});

test("an event becomes a to-do, a note, and an event again, the same thing all the way", async () => {
  const {c, h} = await tellPhone(), one = await says(c, "Dentist Friday at 9", DENTIST);
  await pick(h, "2026-11-09T14:05");
  const id = items(h)[0].id, notes = () => h.saved().agenda.notes.map(n => [n.id, n.t]);
  h.run(`agUpdate("${id}", {n: "Side door"})`);
  await says(c, "make it a to-do", {kind: "fix", becomes: "todo"}, {re: one.id});
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(items(h).map(x => [x.id, x.t, x.d, x.s, x.n, x.todo]), [[id, "Dentist", "2026-11-13", "09:00", "Side door", {q: "", tom: 0, done: null}]]);
  assert.deepEqual(rows(h).map(e => [e.kind, e.on]), [["todo", id]]);
  const again = (await c.env.TELL.storage.get("talk")).at(-1).id;
  await says(c, "no, just a note", {kind: "fix", becomes: "note"}, {re: again});
  await pick(h, "2026-11-09T14:07");
  assert.deepEqual([items(h).length, notes()], [0, [["n" + id.slice(1), "Dentist Friday at 9\nSide door"]]]);
  assert.deepEqual(rows(h).map(e => [e.kind, e.on]), [["note", id]]);
  const last = (await c.env.TELL.storage.get("talk")).at(-1).id;
  await says(c, "make it an event on Friday at 10", {kind: "fix", becomes: "event", day: "Friday", time: "10"}, {re: last});
  await pick(h, "2026-11-09T14:08");
  assert.deepEqual([items(h).map(x => [x.id, x.d, x.s, !!x.todo]), notes()], [[[id, "2026-11-13", "10:00", false]], []]);
  assert.deepEqual(rows(h).map(e => [e.kind, e.on, e.undo]), [["event", id, {del: id}]]);
});

test("a to-do moved out loud asks again at its new time, even one already ticked", async () => {
  const {c, h} = await tellPhone([todo("a1", "Call the bank", "2026-11-10", "14:00", {q: "Did you call the bank?", tom: 2}, {n: "Ask for Casey"})]);
  await says(c, "Move call the bank to Thursday at 10", {kind: "move", title: "call the bank", day: "Thursday", time: "10"});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(items(h).map(x => [x.d, x.s, x.n, x.todo]), [["2026-11-12", "10:00", "Ask for Casey", {q: "Did you call the bank?", tom: 0, done: null}]]);
  h.run(`agTodoAnswer("a1", "done", callNow())`);
  await says(c, "no, Friday", {kind: "fix", day: "Friday"});
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual([items(h)[0].d, items(h)[0].todo.done], ["2026-11-13", null]);
});

test("a change to something deleted since says so, and a cancel of it says nothing", async () => {
  const {c, h} = await tellPhone([ev("a1", "Vet", "2026-11-11", "16:00"), ev("a2", "Physio", "2026-11-12", "16:00")]);
  c.block = /^PUT \/alerts$/;   // no signal for the plan: the sender still has them
  h.run(`agRemove("a1"); agRemove("a2")`);
  await says(c, "Move the vet to Thursday at 2", {kind: "move", title: "vet", day: "Thursday", time: "2"});
  await says(c, "Cancel physio", {kind: "cancel", title: "physio"});
  await pick(h, "2026-11-09T14:05");
  assert.equal(items(h).length, 0);
  assert.deepEqual(rows(h).map(e => [e.kind, e.line, e.undo]), [["change", "Not changed: Vet isn't in GI Hub any more", undefined]]);
});

test("details said about something you have go after the ones it had", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", null, {n: "Bring the blue card"})]);
  await says(c, "Dentist Friday at 9, ask about the crown", {...DENTIST, details: "ask about the crown"});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(items(h).map(x => [x.id, x.n]), [["a1", "Bring the blue card · ask about the crown"]]);
  assert.equal(rows(h)[0].line, "Changed: Dentist, Fri 13 Nov. ask about the crown");
});

test("more said about it goes after your own details, and Undo takes out only that", async () => {
  const mine = "Bring the blue card\n\nAsk about parking", {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", null, {n: mine})]);
  const one = await says(c, "Move the dentist to 10", {kind: "move", title: "dentist", time: "10"});
  const two = await says(c, "It's in room 3", {kind: "note", title: "It's in room 3"}, {re: one.id});
  // Taken back before the phone has heard of it: nothing to tell.
  await says(c, "undo", null, {re: two.id});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(items(h).map(x => [x.s, x.n]), [["10:00", mine]]);
  const three = await says(c, "It's in room 3", {kind: "note", title: "It's in room 3"}, {re: one.id, at: "2026-11-09T14:06:00-05:00"});
  await pick(h, "2026-11-09T14:06");
  assert.equal(items(h)[0].n, mine + " · It's in room 3");
  const four = await says(c, "bring the forms", {kind: "note", title: "bring the forms"}, {re: three.id});
  await pick(h, "2026-11-09T14:07");
  assert.equal(items(h)[0].n, mine + " · It's in room 3 · Bring the forms");
  // Now that it has them, only the words said go, one at a time.
  await says(c, "undo", null, {re: four.id});
  await pick(h, "2026-11-09T14:08");
  assert.equal(items(h)[0].n, mine + " · It's in room 3");
  await says(c, "undo", null, {re: three.id});
  await pick(h, "2026-11-09T14:09");
  assert.deepEqual(items(h).map(x => [x.s, x.n]), [["10:00", mine]]);
  assert.deepEqual(rows(h).map(e => [e.line, e.undo.put.s]), [["Moved: Dentist to Fri 13 Nov, 10:00", "09:00"]]);
});

test("made a note out loud and taken back, it's what it was, details and all", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "09:30", {n: "Side door", al: ["60"]})]), was = h.val("agState().items[0]");
  const one = await says(c, "Move the dentist to 10", {kind: "move", title: "dentist", time: "10"});
  await pick(h, "2026-11-09T14:05");
  const two = await says(c, "just make it a note", {kind: "fix", becomes: "note"}, {re: one.id});
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual([items(h).length, h.saved().agenda.notes.map(n => n.t)], [0, ["Dentist, Fri 13 Nov, 10:00\nSide door"]]);
  await says(c, "undo", null, {re: two.id});
  await pick(h, "2026-11-09T14:07");
  assert.deepEqual([items(h), h.saved().agenda.notes], [[{...was, s: "10:00", e: "10:30"}], []]);
});

test("a to-do keeps what else was said, and a long note made one keeps every word", async () => {
  const {c, h} = await tellPhone(), long = "Ask the security desk for another copy of the pager numbers on the back of the call room door before the old ones stop working at the end of January";
  await says(c, "Pick up the parcel tomorrow the code is 4471", {kind: "todo", title: "Pick up the parcel", day: "tomorrow", details: "the code is 4471"});
  const note = await says(c, long, {kind: "note", title: long});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual([items(h).map(x => [x.t, x.n]), h.saved().agenda.notes.map(n => n.t)], [[["Pick up the parcel", "the code is 4471"]], [long]]);
  await says(c, "make it a to-do", {kind: "fix", becomes: "todo"}, {re: note.id});
  await pick(h, "2026-11-09T14:06");
  const x = items(h).at(-1);
  assert.deepEqual([x.n, x.t.endsWith("…"), long.startsWith(x.t.slice(0, -1)), h.saved().agenda.notes], [long, true, true, []]);
});

test("a repeat said about a one-off you have makes that one repeat", async () => {
  const {c, h} = await tellPhone([ev("a1", "Gym", "2026-11-11", "06:00")]);
  await says(c, "Gym every Wednesday at 6 AM", {kind: "event", title: "Gym", time: "6 AM", repeat: "every Wednesday"});
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(items(h).map(x => [x.id, x.d, x.rep]), [["a1", "2026-11-11", "w"]]);
  // Filed by Claude for a phone whose list the sender hasn't: found by GI Hub itself.
  const h2 = (await tellPhone([ev("a1", "Gym", "2026-11-11", "06:00")])).h;
  h2.ctx.__r = {id: "aaaaaaaaaa1", kind: "event", t: "Gym", d: "2026-11-11", s: "06:00", rep: "w", line: "Gym"};
  const e = h2.val(`tellApply(__r, callNow())`);
  assert.deepEqual([items(h2).map(x => [x.id, x.rep]), e.line], [[["a1", "w"]], "Changed: Gym, Wed 11 Nov, now repeating"]);
});

test("the shortcut's answer closed over GI Hub, what you said is picked up", async () => {
  const {c, h} = await tellPhone(), on = {};
  await says(c, "Dentist Friday at 9", DENTIST);
  const open = load({today: "2026-11-09", store: h.store, fetch: c.fetch, on});
  open.setNow("2026-11-09T14:00");
  await settle(open);
  const n = c.calls.filter(x => x === "GET /results").length;
  open.setNow("2026-11-09T14:05");
  assert.ok(on.focus, "it hears when it has the focus again");
  for (const fn of on.focus) fn();
  await settle(open);
  assert.equal(c.calls.filter(x => x === "GET /results").length, n + 1);
});

test("asked again within 20 seconds, GI Hub looks once more when they're up", async () => {
  const {c, h} = await tellPhone(), looks = () => c.calls.filter(x => x === "GET /results").length, n = looks();
  await pick(h, "2026-11-09T14:05");
  assert.equal(looks(), n + 1);
  await says(c, "Dentist Friday at 9", DENTIST);
  // Ten seconds on: not now, but it doesn't forget.
  const waits = [];
  h.ctx.setTimeout = (fn, ms) => { waits.push([fn, ms]); return waits.length; };
  h.run(`window.__now = new Date(${at(2026, 11, 9, 14, 5) + 10000})`);
  await h.run("tellPick()"); await h.run("tellPick()"); await settle(h);
  assert.deepEqual([looks(), waits.map(w => w[1])], [n + 1, [10000]]);
  h.run(`window.__now = new Date(${at(2026, 11, 9, 14, 5) + 20000})`);
  waits[0][0](); await settle(h);
  assert.deepEqual([looks(), items(h).length], [n + 2, 1]);
});

// ---- The notifications -----------------------------------------------------------------------------------------------

test("an alert for something changed out loud has the sender's words until GI Hub has made the change, then its own", () => {
  const h = load({today: "2026-11-10", state: state({}, {agenda: {items: [ev("a1", "Dentist", "2026-11-12", "15:30", null, {n: "Side door"}), todo("a2", "Call the bank", "2026-11-12", "10:00", {q: "Did you call?"})]}})});
  h.setNow("2026-11-10T19:00");
  const now = at(2026, 11, 12, 13, 30), say = (m, seen = []) => { h.run(`tellLoad().seen = ${JSON.stringify(seen)}`); return h.val(`noticeFor(${JSON.stringify(m)}, remindBrief(${now}), ${now})`); };
  // The same day, an earlier time: GI Hub still has 15:30.
  const moved = {kind: "ev", t: now, s: at(2026, 11, 12, 14), id: "a1@2026-11-12", w: "Dentist", r: "aaaaaaaaaa1"};
  assert.deepEqual([say(moved).title, say(moved).body], ["Dentist at 14:00", "In 30 minutes. Side door"]);
  // It has made the change, and you've moved it by hand since: what GI Hub has.
  assert.deepEqual([say(moved, ["aaaaaaaaaa1"]).title, say(moved, ["aaaaaaaaaa1"]).body], ["Dentist at 15:30", "Side door"]);
  const asks = {kind: "todo", t: now, id: "a2@2026-11-12", w: "Call the bank", q: "Did you call the bank?", r: "aaaaaaaaaa2"};
  assert.equal(say(asks).title, "Did you call the bank?");
  assert.equal(say(asks, ["aaaaaaaaaa2"]).title, "Did you call?");
});

test("an evening leaves out what was cancelled or moved out loud, and names what was moved to it", () => {
  const h = load({today: "2026-11-10", state: state({}, {agenda: {items: [ev("a1", "Dentist", "2026-11-12", "15:30"), ev("a2", "Dinner", "2026-11-12", "18:00")]}})});
  h.setNow("2026-11-10T19:00");
  const t = at(2026, 11, 11, 19), eve = {kind: "eve", t, d: "2026-11-12"}, gone = [{id: "a1", r: "aaaaaaaaaa1"}];
  const say = (m, seen = [], brief = `remindBrief(${t})`) => { h.run(`tellLoad().seen = ${JSON.stringify(seen)}`); const n = h.val(`noticeFor(${JSON.stringify(m)}, ${brief}, ${t})`); return n.title + " / " + n.body; };
  assert.equal(say(eve), "Tomorrow: 2 things / Dentist at 15:30, Dinner at 18:00.");
  assert.equal(say({...eve, gone}), "Tomorrow: Dinner at 18:00 / ");
  // Moved to another time the same day: once, at the new time.
  const w = [{id: "a1", t: "Dentist", s: "14:00", r: "aaaaaaaaaa1"}];
  assert.equal(say({...eve, w, gone}), "Tomorrow: 2 things / Dentist at 14:00, Dinner at 18:00.");
  // GI Hub has made the change since, and it's been moved by hand: GI Hub's own.
  assert.equal(say({...eve, w, gone}, ["aaaaaaaaaa1"]), "Tomorrow: 2 things / Dentist at 15:30, Dinner at 18:00.");
  // Nothing left that GI Hub knows of, or no brief at all: still a true sentence.
  assert.equal(say({...eve, gone: [...gone, {id: "a2", r: "aaaaaaaaaa2"}]}), "Tomorrow's agenda / Open GI Hub's Agenda for what's on tomorrow.");
  assert.equal(say({...eve, w}, [], "null"), "Tomorrow: Dentist at 14:00 / ");
});

test("the answer that comes as a notification is shown as the sender wrote it", () => {
  const h = load({today: "2026-11-10"}), msg = {kind: "added", t: 5, say: {title: "Event added: Dentist", body: "Fri 13 Nov, 09:00. Alerts Thu 19:00 and Fri 08:30."}};
  assert.deepEqual(h.val(`noticeFor(${JSON.stringify(msg)}, null, 0)`), {title: "Event added: Dentist", body: "Fri 13 Nov, 09:00. Alerts Thu 19:00 and Fri 08:30.", tag: "gi-added-5", url: "./"});
});
