"use strict";
// One thing, three kinds: the Agenda sheet turns a saved event, to-do or note
// into another, and it stays the same thing. Full app only. Placeholder names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

const ev = (id, t, d, s, e, x = {}) => ({id, t, d, s, e, ...x});
const todo = (id, t, d, s, x = {}, more = {}) => ({id, t, d, s, todo: {q: "", tom: 0, done: null, ...x}, ...more});
const note = (id, t) => ({id, t, ts: "2026-11-09T15:00:00.000Z"});
// The Agenda page, on Monday 9 November at 14:00.
function page(items, notes = []) {
  const h = load({today: "2026-11-09", state: state({}, {agenda: {items, notes}})});
  h.setNow("2026-11-09T14:00");
  h.click("tab", {page: "agenda"});
  return h;
}
const type = (h, field, value) => h.fire("input", {dataset: {ag: field}, value});
// Opened, and switched to another kind.
const open = (h, id, kind, on) => { h.click("agopen", {id, ...(on ? {on} : {})}); if (kind) h.click("agkind", {kind}); };
const sheet = h => { const html = h.html(), i = html.indexOf('<div class="sheet agsheet'); return i < 0 ? "" : html.slice(i); };
const items = h => h.val("agState().items"), notes = h => h.val("agState().notes");
const said = h => (/id="toast"[^]*?<span>([^<]*)<\/span>/.exec(h.html()) || [])[1];

test("any saved thing opens with Event, To-do and Note to switch between, on what it is", () => {
  const h = page([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), todo("a2", "Call the bank", "2026-11-10", "08:00")], [note("n3", "The clinic parking moved to level 3")]);
  const was = h.val("agState()");
  for (const [id, kind, title] of [["a1", "event", "Edit event"], ["a2", "todo", "Edit to-do"], ["n3", "note", "Edit note"]]) {
    open(h, id);
    assert.ok(sheet(h).includes(`aria-label="${title}"`), title);
    assert.deepEqual([...sheet(h).matchAll(/data-action="agkind" data-kind="(\w+)" aria-pressed="(\w+)"/g)].map(m => [m[1], m[2] === "true"]),
      [["event", kind === "event"], ["todo", kind === "todo"], ["note", kind === "note"]]);
    h.click("agclose");
  }
  assert.deepEqual(h.val("agState()"), was);
});

test("an event becomes a to-do and stays the same thing, and Undo puts it back whole", () => {
  const h = page([ev("a1", "Call the bank", "2026-11-13", "09:00", "10:00", {n: "Ask about the card", al: ["60"], c: "soc"})]), was = h.val("agState()");
  open(h, "a1", "todo");
  assert.match(sheet(h), /aria-label="Edit to-do"/);
  for (const v of [`value="Call the bank" data-ag="t"`, `value="2026-11-13" data-ag="d"`, `value="09:00" data-ag="s"`, `value="Ask about the card" data-ag="n"`]) assert.ok(sheet(h).includes(v), v);
  // It isn't one yet, so there's nothing to answer; it can still be deleted.
  assert.doesNotMatch(sheet(h), /data-action="agtodo"/);
  assert.match(sheet(h), /data-action="agdelete">Delete</);
  h.click("agsave");
  const [x] = items(h);
  assert.deepEqual([x.id, x.t, x.d, x.s, x.e, x.n, x.al, "c" in x, x.todo], ["a1", "Call the bank", "2026-11-13", "09:00", null, "Ask about the card", null, false, {q: "", tom: 0, done: null}]);
  assert.equal(said(h), "Now a to-do");
  h.click("undo");
  assert.deepEqual(h.val("agState()"), was);
});

test("an all-day event asks at 08:00 as a to-do, and is still all day if you switch back", () => {
  const h = page([ev("a1", "Passport", "2026-11-13", null, null)]);
  open(h, "a1", "todo");
  assert.ok(sheet(h).includes(`value="08:00" data-ag="s"`));
  h.click("agkind", {kind: "event"});
  assert.match(sheet(h), /data-action="agallday" aria-pressed="true"/);
  h.click("agkind", {kind: "todo"}); h.click("agsave");
  assert.deepEqual(items(h).map(x => [x.id, x.s, !!x.todo]), [["a1", "08:00", true]]);
});

test("a to-do becomes an event", () => {
  const h = page([todo("a2", "Call the bank", "2026-11-10", "08:00", {q: "Did you call the bank?", tom: 1})]);
  open(h, "a2", "event");
  assert.match(sheet(h), /aria-label="Edit event"/);
  assert.match(sheet(h), /data-action="agalert"/);
  assert.doesNotMatch(sheet(h), /data-action="agskip"/);
  type(h, "e", "08:30");
  h.click("agsave");
  assert.deepEqual(items(h).map(x => [x.id, x.t, x.d, x.s, x.e, x.todo || null, x.al]), [["a2", "Call the bank", "2026-11-10", "08:00", "08:30", null, null]]);
  assert.equal(said(h), "Now an event");
});

test("an event or a to-do becomes a note that still says when it was", () => {
  const all = [ev("a1", "Dentist", "2026-11-13", "09:00", "10:00", {n: "Bring the card"}), todo("a2", "Call the bank", "2026-11-10", "08:00"),
    ev("a3", "Conference", "2026-11-20", null, null, {d2: "2026-11-22"}), ev("a4", "Take out the bins", "2026-10-01", "19:00", null, {rep: "w"})];
  for (const [id, words] of [["a1", "Dentist, Fri 13 Nov, 09:00\nBring the card"], ["a2", "Call the bank, Tue 10 Nov, 08:00"],
    ["a3", "Conference, Fri 20 Nov to Sun 22 Nov"], ["a4", "Take out the bins, weekly, 19:00"]]) {
    const h = page(all), was = h.val("agState()");
    open(h, id, "note");
    assert.match(sheet(h), /aria-label="Edit note"/);
    assert.ok(new RegExp(`<textarea[^>]*data-ag="words"[^>]*>${words}</textarea>`).test(sheet(h)), words);
    h.click("agsave");
    assert.deepEqual([notes(h).map(n => [n.id, n.t]), items(h).map(x => x.id)], [[["n" + id.slice(1), words]], all.map(x => x.id).filter(x => x !== id)]);
    assert.equal(said(h), "Now a note");
    h.click("undo");
    assert.deepEqual(h.val("agState()"), was);
  }
});

test("a note's own sheet changes its words, or deletes it with Undo", () => {
  const h = page([], [note("n3", "The clinic parking moved to level 3"), note("n4", "Bring the badge")]);
  // Its words on the page open it.
  assert.match(h.html(), /<button class="agnote-t" data-action="agopen" data-id="n3">The clinic parking moved to level 3<\/button>/);
  open(h, "n3");
  assert.doesNotMatch(sheet(h), /data-ag="(?:t|d|s|e|until)"|data-action="ag(?:alert|rep|allday)"/);
  type(h, "words", "  The clinic parking moved to level 4 ");
  h.click("agsave");
  assert.deepEqual(notes(h).map(n => [n.id, n.t, n.ts]), [["n3", "The clinic parking moved to level 4", "2026-11-09T15:00:00.000Z"], ["n4", "Bring the badge", "2026-11-09T15:00:00.000Z"]]);
  assert.equal(said(h), "Changes saved");
  open(h, "n3"); type(h, "words", "  "); h.click("agsave");
  assert.match(sheet(h), /<div class="err" role="alert">Write something first\.<\/div>/);
  h.click("agdelete");
  assert.deepEqual([notes(h).map(n => n.id), said(h)], [["n4"], "Note deleted"]);
  h.click("undo");
  assert.deepEqual(notes(h).map(n => n.id), ["n3", "n4"]);
});

test("a note becomes an event or a to-do and stays the same thing, but never takes another's place", () => {
  const h = page([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00")], [note("n1", "Coffee with Brook Thursday"), note("nk3v9x2m4pq", "Renew the parking pass\nLevel 3 desk\nAsk for Casey")]);
  open(h, "nk3v9x2m4pq", "todo");
  // Its first line is the name, the rest its details.
  for (const v of [`aria-label="New to-do"`, `value="Renew the parking pass" data-ag="t"`, `value="Level 3 desk · Ask for Casey" data-ag="n"`]) assert.ok(sheet(h).includes(v), v);
  assert.doesNotMatch(sheet(h), /data-action="agdelete"/);
  h.click("agsave");
  assert.deepEqual(items(h).map(x => [x.id, x.t, x.n, !!x.todo]), [["a1", "Dentist", "", false], ["ak3v9x2m4pq", "Renew the parking pass", "Level 3 desk · Ask for Casey", true]]);
  assert.equal(said(h), "Renew the parking pass added");
  open(h, "n1", "event"); h.click("agsave");
  const all = items(h);
  assert.deepEqual([all.length, all[0].t, all[2].t, notes(h)], [3, "Dentist", "Coffee with Brook Thursday", []]);
  assert.equal(new Set(all.map(x => x.id)).size, 3);
});

test("an event and a note whose ids match after the first letter stay two things when one is changed, turned or taken out, and by Undo", () => {
  // As said about it out loud (tellSet), with the card's row to take it back.
  const say = (h, r) => { h.ctx.__r = {m: "x", ...r}; h.run(`tellKept.added = [{...tellSet(__r, {id: "asaid", kind: "change", line: "", at: 1}, callNow())}]`); };
  const all = h => [items(h).map(x => [x.id, x.t, x.d]), notes(h).map(x => [x.id, x.t])];
  const two = () => page([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00")], [note("n1", "Parking moved"), note("n2", "Coffee")]);
  const parking = [["n1", "Parking moved"], ["n2", "Coffee"]];
  let h = two();
  say(h, {on: "a1", to: {d: "2026-11-14"}});
  assert.deepEqual(all(h), [[["a1", "Dentist", "2026-11-14"]], parking], "moved");
  h.run(`tellUndo("asaid")`);
  assert.deepEqual(all(h), [[["a1", "Dentist", "2026-11-13"]], parking], "and back");
  say(h, {on: "a1", cancel: true});
  assert.deepEqual(all(h), [[], parking], "cancelled");
  h = two();
  say(h, {on: "a1", to: {kind: "note"}});
  const [gone, [a, b, c]] = all(h);
  assert.deepEqual([gone, a, b, c[1]], [[], ...parking, "Dentist"], "made a note, beside the one there");
  assert.ok(/^n[a-z0-9]+$/.test(c[0]) && !["n1", "n2"].includes(c[0]));
  // One that isn't there twice still goes from one kind to the other and back in the same place.
  h = page([ev("a7", "Dentist", "2026-11-13", "09:00", "10:00")], [note("n2", "Coffee")]);
  say(h, {on: "a7", to: {kind: "note"}});
  assert.deepEqual(all(h), [[], [["n2", "Coffee"], ["n7", "Dentist"]]]);
  h.run(`tellUndo("asaid")`);
  assert.deepEqual(all(h), [[["a7", "Dentist", "2026-11-13"]], [["n2", "Coffee"]]]);
});

test("switching back and forth before saving loses nothing", () => {
  const h = page([ev("a1", "Course", "2026-11-13", null, null, {d2: "2026-11-14", n: "Bring the card", al: ["1w@19:00"], c: "trav"})], [note("n2", "Renew the pass\nLevel 3\nAsk for Casey")]);
  const was = h.val("agState()");
  open(h, "a1");
  for (const kind of ["note", "todo", "event", "note", "event"]) h.click("agkind", {kind});
  h.click("agsave");
  open(h, "n2");
  for (const kind of ["event", "note", "todo", "note"]) h.click("agkind", {kind});
  h.click("agsave");
  assert.deepEqual(h.val("agState()"), was);
  // What you typed in one is there in the other; a new day too.
  open(h, "n2"); type(h, "words", "Renew the pass by Friday\nLevel 4"); h.click("agkind", {kind: "event"});
  assert.ok(sheet(h).includes(`value="Renew the pass by Friday" data-ag="t"`) && sheet(h).includes(`value="Level 4" data-ag="n"`));
  type(h, "t", "Pass"); h.click("agkind", {kind: "note"});
  assert.ok(sheet(h).includes(">Pass\nLevel 4</textarea>"));
  h.click("agclose");
  open(h, "a1", "note"); h.click("agkind", {kind: "event"}); type(h, "d", "2026-11-20"); type(h, "d2", "2026-11-21"); h.click("agkind", {kind: "note"});
  assert.ok(sheet(h).includes(">Course, Fri 20 Nov to Sat 21 Nov\nBring the card</textarea>"));
});

test("a repeating event becomes a to-do that repeats the same way", () => {
  const h = page([ev("a1", "Take out the bins", "2026-10-01", "19:00", "19:15", {rep: "w", skip: ["2026-11-12"]})]);
  open(h, "a1", "todo", "2026-11-19");
  assert.doesNotMatch(sheet(h), /Drop this one|data-action="agtodo"/);
  h.click("agsave");
  const [x] = items(h);
  assert.deepEqual([x.id, x.d, x.s, x.rep, x.skip, x.todo], ["a1", "2026-10-01", "19:00", "w", ["2026-11-12"], {q: "", tom: 0, done: null}]);
});

test("a new one can be a note too, and its words come back if iOS closes the app", () => {
  const h = page([]);
  h.click("agnew"); h.click("agkind", {kind: "note"});
  assert.match(sheet(h), /aria-label="New note"/);
  type(h, "words", "Ask about the parking pass");
  const h2 = load({today: "2026-11-09", store: h.store});
  h2.setNow("2026-11-09T14:10");
  assert.match(sheet(h2), /aria-label="New note"[^]*Restored from 14:00, not saved yet[^]*>Ask about the parking pass<\/textarea>/);
  h2.click("agsave");
  assert.deepEqual([notes(h2).map(n => n.t), items(h2), said(h2)], [["Ask about the parking pass"], [], "Note added"]);
  assert.equal(load({today: "2026-11-09", store: h2.store}).val("agSheet"), null, "added: the words go");
  // Clear on the ones that came back empties the note.
  h.click("agclose"); h.click("agnew"); h.click("agkind", {kind: "note"}); type(h, "words", "Ask about the badge");
  const h3 = load({today: "2026-11-09", store: h.store});
  h3.click("draftclear", {k: "ag"});
  assert.match(sheet(h3), /aria-label="New note"[^]*autocapitalize="sentences"><\/textarea>/);
  assert.doesNotMatch(sheet(h3), /Restored from/);
});
