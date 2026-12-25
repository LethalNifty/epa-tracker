"use strict";
// The Just added card, on Week and at the top of Agenda: what was said in the
// last day, as it is in GI Hub now, with the alerts that will really go, to fix
// or put away. The sender here is its real code. Placeholder names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");
const {at, ev, mod, settle, files, shares, tellPhone, pick, kept, says, week, cardOf} = require("./tell-rig");

const todo = (id, t, d, s, x = {}, more = {}) => ({id, t, d, s, todo: {q: "", tom: 0, done: null, ...x}, ...more});
// Each row's words in order, its buttons' too.
const rows = html => cardOf(html).split('<div class="tellrow">').slice(1).map(r => [...r.split('<div class="tellall">')[0].matchAll(/>([^<>]+)</g)].map(m => m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'")));
const rowsOn = h => rows(week(h));
const btn = (html, act, id) => new RegExp(`data-action="${act}" data-id="${id}"`).test(cardOf(html));
const agenda = h => { h.click("tab", {page: "agenda"}); return h.html(); };
const items = h => h.val("agState().items");
// A result straight into the phone, as a pickup puts it in.
const take = (h, r) => { h.run(`tellRow(tellApply(${JSON.stringify(r)}, callNow())); tellSave()`); return rowsOn(h); };
// A phone with these things, on Monday 9 November at 14:00, without a sender.
function phone(items = [], added = [], notes = []) {
  const h = load({today: "2026-11-09", state: state({}, {agenda: {items, notes}})});
  h.setNow("2026-11-09T14:00");
  h.store.set("gi-tell-v1", JSON.stringify({on: false, keys: null, added})); h.run("tellKept = null");
  return h;
}

test("what was just said shows its kind, name, day and the alerts that will really go, on Week and on Agenda", async () => {
  const {c, h} = await tellPhone();
  const r = await files(c, [{kind: "event", t: "Dentist", d: "2026-11-13", s: "09:30", n: "Bring the card"}, {kind: "todo", t: "Call the bank", d: "2026-11-10", s: "08:00"},
    {kind: "note", t: "The clinic parking moved to level 3"}], "Dentist Friday at 9:30, call the bank tomorrow, and the parking moved to level 3");
  await pick(h, "2026-11-09T14:05");
  const want = [["Just added", "Event", "Dentist", "Fri 13 Nov, 09:30", "Alerts Thu 19:00 and Fri 09:00", "Bring the card", "Fix", "Right"],
    ["Just added", "To-do", "Call the bank", "Tue 10 Nov, 08:00 (tomorrow)", "Alert at 08:00", "Fix", "Right"],
    ["Just added", "Note", "The clinic parking moved to level 3", "No day, no alert", "Fix", "Right"]];
  const html = week(h);
  assert.deepEqual(rows(html), want);
  assert.ok(html.indexOf('<div class="card tellcard">') > html.indexOf("</header>") && html.indexOf('<div class="card tellcard">') < html.indexOf('class="card agnext"'), "under the header, before the rest of Week");
  // Fix opens each one, and nothing but a change has Undo.
  for (const [i, id] of [r[0].id, r[1].id, "n" + r[2].id.slice(1)].entries()) assert.ok(btn(html, "agopen", id) && btn(html, "telok", r[i].id), id);
  assert.doesNotMatch(cardOf(html), /telundo/);
  // On Agenda in every view, under the days in Day and over the week and the month: the first one, with the rest folded, so the day stays in sight.
  const day = agenda(h);
  assert.deepEqual(rows(day), want.slice(0, 1));
  assert.match(cardOf(day), /data-action="telmore">2 more<\/button>/);
  assert.match(cardOf(day), /data-action="telok" data-id="all">All 3 are right<\/button>/);
  assert.ok(day.indexOf('class="wstrip"') < day.indexOf('<div class="card tellcard">') && day.indexOf('<div class="card tellcard">') < day.indexOf("kal-grid"), "between the days and the hours");
  for (const view of ["w", "m"]) {
    h.click("agview", {view});
    assert.deepEqual(rows(h.html()), want.slice(0, 1));
    assert.ok(h.html().indexOf('<div class="card tellcard">') < h.html().indexOf('class="kal-nav"'), view);
  }
  h.click("telmore");
  assert.deepEqual(rows(h.html()), want);
  // A day later it has folded away.
  h.setNow("2026-11-10T14:06");
  assert.equal(cardOf(week(h)), "");
});

test("the card's day and alerts are the ones the double tap says, word for word", async () => {
  const {sayHave} = await mod("say.mjs"), now = at(2026, 11, 9, 14), c = {now, off: -new Date(now).getTimezoneOffset()}, h = phone();
  const all = [{d: "2026-11-13", s: "09:30"}, {d: "2026-11-13", s: "09:30", e: "10:30"}, {d: "2026-11-20"}, {d: "2026-11-20", d2: "2026-11-22"}, {d: "2026-11-20", s: "18:00", d2: "2026-11-22", e: "12:00"},
    {d: "2026-11-14", s: "22:00", e: "06:00", d2: "2026-11-15"}, {d: "2026-11-09", s: "16:00"}, {d: "2026-11-09", s: "14:20"}, {d: "2026-11-09", s: "14:30"}, {d: "2026-11-09", s: "14:01"}, {d: "2026-11-09", s: "13:00"},
    {d: "2026-11-09"}, {d: "2026-11-08", s: "09:00"}, {d: "2026-11-10", s: "08:00"}, {d: "2026-11-10"}, {d: "2026-11-13", s: "09:30", al: []}, {d: "2026-12-20", s: "09:30", al: ["1m@19:00", "1w@19:00", "1d@19:00", "60"]},
    {d: "2026-11-13", al: ["0d@07:00"]}, {d: "2026-11-13", s: "06:00", al: ["0d@07:00"]}, {d: "2026-11-10", s: "08:00", al: ["1w@19:00"]}, {d: "2027-10-15", s: "10:00"}, {d: "2027-09-01"},
    {d: "2026-11-12", s: "18:00", rep: "w"}, {d: "2026-10-05", s: "08:00", rep: "w"}, {d: "2026-11-02", s: "19:00", rep: "w", skip: ["2026-11-09"]}, {d: "2020-12-05", rep: "y"}, {d: "2026-11-03", s: "08:00", rep: "w", al: ["1w@19:00"]},
    {d: "2026-10-06", s: "18:00", rep: "w", every: 2}, {d: "2026-10-13", s: "18:00", rep: "m", nth: {n: 2, wd: 2}},
    ...["2026-11-09T14:10", "2026-11-09T13:50", "2026-11-09T13:00", "2026-11-13T08:00"].map(w => ({kind: "todo", d: w.slice(0, 10), s: w.slice(11)}))];
  const then = l => l.split(", then ")[0];
  for (const x of all) {
    const y = {id: "a1", kind: "event", t: "Dentist", ...x}, [, , when, alerts] = sayHave(y, c).lines;
    const [w, a] = h.val(`((x, now) => [tellTime(x, now), tellAlerts(x, now)])(agItemClean(${JSON.stringify({...y, todo: x.kind === "todo" ? {} : null})}), callNow())`);
    assert.deepEqual([then(w), a], [then(when), alerts], JSON.stringify(x));
  }
  // A repeat in GI Hub's own words.
  assert.equal(h.val(`tellTime(agItemClean({t: "Soccer", d: "2026-11-12", s: "18:00", rep: "w"}), callNow())`), "Next on Thu 12 Nov, 18:00, then weekly");
});

test("a change says what it was and keeps Undo; a cancel and one that couldn't be done say so", () => {
  const h = phone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Physio", "2026-11-16", "16:00", "17:00"), ev("a3", "Dinner", "2026-11-14", "18:00"), ev("a4", "Bank", "2026-11-12", "09:00"), ev("a5", "Vet", "2026-11-18", "09:00")]);
  h.run("tellAll = true");   // none folded away
  const change = (id, on, m, to) => take(h, {id, kind: "change", on, m, to}).at(-1);
  assert.deepEqual(change("achange0001", "a1", "Dentist", {d: "2026-11-12", s: "11:00", e: "12:00"}),
    ["Just moved", "Event", "Dentist", "Thu 12 Nov, 11:00 to 12:00", "Alerts Wed 19:00 and Thu 10:30", "Was Fri 13 Nov, 09:00 to 10:00", "Undo", "Fix", "Right"]);
  // Changed again, it still says where it was first.
  assert.deepEqual(change("achange0002", "a1", "Dentist", {s: "11:15", e: "12:15"}).slice(3, 6), ["Thu 12 Nov, 11:15 to 12:15", "Alerts Wed 19:00 and Thu 10:45", "Was Fri 13 Nov, 09:00 to 10:00"]);
  assert.deepEqual(change("achange0003", "a4", "Bank", {kind: "todo"}), ["Now a to-do", "To-do", "Bank", "Thu 12 Nov, 09:00", "Alert at 09:00", "Was an event", "Undo", "Fix", "Right"]);
  assert.deepEqual(change("achange0004", "a3", "Dinner", {al: ["60"]}), ["Just changed", "Event", "Dinner", "Sat 14 Nov, 18:00", "Alert Sat 17:00", "Was alerts Fri 19:00 and Sat 17:30", "Undo", "Fix", "Right"]);
  assert.deepEqual(change("achange0005", "a5", "Vet", {t: "Vet with the cat"}).slice(0, 6), ["Just changed", "Event", "Vet with the cat", "Wed 18 Nov, 09:00", "Alerts Tue 19:00 and Wed 08:30", 'Was "Vet"']);
  assert.deepEqual(take(h, {id: "acancel0001", kind: "change", on: "a2", m: "Physio", cancel: true}).at(-1), ["Just cancelled", "Event", "Physio", "Mon 16 Nov, 16:00 to 17:00", "Undo", "Right"]);
  h.click("telundo", {id: "acancel0001"});
  assert.deepEqual([items(h).some(x => x.id === "a2"), rowsOn(h).some(r => r.includes("Physio"))], [true, false]);
  // One you had deleted on the phone.
  assert.deepEqual(take(h, {id: "achange0006", kind: "change", on: "agone000001", m: "Haircut", to: {s: "11:00"}}).at(-1), ["Nothing changed", "Haircut isn't in GI Hub any more", "OK"]);
  h.click("telok", {id: "achange0006"});
  assert.ok(!rowsOn(h).some(r => r[0] === "Nothing changed"));
});

test("Right puts a row away, and what you say about it later still works", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00")]);
  const first = await says(c, "Soccer Thursday at 8 PM", {kind: "event", title: "Soccer", day: "Thursday", time: "8 PM"});
  await pick(h, "2026-11-09T14:05");
  const [soccer] = kept(h).added;
  week(h); h.click("telok", {id: soccer.id});
  assert.equal(cardOf(h.html()), "");
  assert.equal(items(h).length, 2, "it stays in Agenda");
  // Put right by talking: it's back on the card as a change.
  await says(c, "no, 8:30", {kind: "fix", time: "8:30"}, {re: first.id});
  await pick(h, "2026-11-09T14:06");
  assert.deepEqual(rowsOn(h).map(r => [r[0], r[2], r[3], r[5]]), [["Just moved", "Soccer", "Thu 12 Nov, 20:30", "Was Thu 12 Nov, 20:00"]]);
  // A cancel put away, and then undone out loud.
  await says(c, "cancel the dentist", {kind: "cancel", title: "dentist"});
  await pick(h, "2026-11-09T14:07");
  h.click("telok", {id: kept(h).added.at(-1).id});
  await says(c, "undo that", {kind: "undo"});
  await pick(h, "2026-11-09T14:08");
  assert.deepEqual(rowsOn(h).find(r => r.includes("Dentist")).slice(0, 4), ["Back in", "Event", "Dentist", "Fri 13 Nov, 09:00 to 10:00"]);
});

test("the row follows what you do by hand, and there's nothing left to check once you've saved it", async () => {
  const {c, h} = await tellPhone();
  const r = await files(c, [{kind: "event", t: "Dentist", d: "2026-11-13", s: "09:30", chk: true}, {kind: "todo", t: "Call the bank", d: "2026-11-10", s: "08:00", chk: true}, {kind: "event", t: "Physio", d: "2026-11-16", s: "16:00"}]);
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(rowsOn(h).map(x => x.includes("Check the day and time")), [true, true, false]);
  h.click("agopen", {id: r[0].id}); h.run(`agSheet.s = "09:45"`); h.click("agsave");
  assert.deepEqual(rowsOn(h)[0], ["Just added", "Event", "Dentist", "Fri 13 Nov, 09:45", "Alerts Thu 19:00 and Fri 09:15", "Fix", "Right"]);
  // Made a note in its sheet: the same row, and Fix opens the note.
  h.click("agopen", {id: r[0].id}); h.click("agkind", {kind: "note"}); h.click("agsave");
  assert.deepEqual(rowsOn(h)[0], ["Just added", "Note", "Dentist, Fri 13 Nov, 09:45", "No day, no alert", "Fix", "Right"]);
  assert.ok(btn(h.html(), "agopen", "n" + r[0].id.slice(1)));
  // Done, or deleted: nothing to ask about any more; put back by Undo, it's there again.
  h.click("agtodo", {id: r[1].id, how: "done"});
  h.click("agopen", {id: r[2].id}); h.click("agdelete");
  assert.deepEqual(rowsOn(h).map(x => x[2]), ["Dentist, Fri 13 Nov, 09:45"]);
  h.click("undo");
  assert.deepEqual(rowsOn(h).map(x => x[2]), ["Dentist, Fri 13 Nov, 09:45", "Physio"]);
});

test("more than three fold, and one button says they're all right; what waits for you is never folded or put away", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Dentist cleaning", "2026-11-20", "09:00", "10:00")]);
  await files(c, [{kind: "change", m: "dentist", to: {s: "11:00"}}], "Move the dentist to 11");
  await shares(c, ["10", "11", "12", "13", "14"].map(d => ({t: "ICU day shift", d: "2026-12-" + d, s: "08:00", e: "17:00"})));
  await pick(h, "2026-11-09T14:05");
  let html = week(h);
  assert.deepEqual(rows(html).map(r => r[3].slice(0, 10)), ["Dentist, F", "Thu 10 Dec", "Fri 11 Dec", "Sat 12 Dec"]);
  assert.match(cardOf(html), /data-action="telmore">2 more<\/button>/);
  assert.match(cardOf(html), /data-action="telok" data-id="all">All 5 are right<\/button>/);
  h.click("telmore");
  assert.equal(rows(h.html()).length, 6);
  assert.doesNotMatch(cardOf(h.html()), /telmore/);
  h.click("telok", {id: "all"});
  html = h.html();
  assert.deepEqual(rows(html).map(r => r[0]), ["Which one?"]);
  assert.doesNotMatch(cardOf(html), /data-id="all"/);
  assert.equal(items(h).length, 7);
});

test("the last thing said is at the top, also when several are picked up at once, and what was said together keeps its order", async () => {
  const {c, h} = await tellPhone();
  for (const [i, t] of ["Flight", "Haircut", "Physio"].entries()) await files(c, [{kind: "event", t, d: "2026-11-13", s: "09:00"}], t + " Friday at 9", `2026-11-09T13:5${i}:00-05:00`);
  await files(c, [{kind: "todo", t: "Call the bank", d: "2026-11-10", s: "08:00"}, {kind: "note", t: "The parking moved to level 3"}], "Call the bank tomorrow, and the parking moved to level 3", "2026-11-09T13:55:00-05:00");
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(rowsOn(h).map(r => r[2]), ["Call the bank", "The parking moved to level 3", "Physio"]);
  assert.match(cardOf(h.html()), /data-action="telmore">2 more</);
  h.click("telmore");
  assert.deepEqual(rows(h.html()).map(r => r[2]), ["Call the bank", "The parking moved to level 3", "Physio", "Haircut", "Flight"]);
});

test("a pearl, an idea, a scope case and a question each have their own row", async () => {
  const {c, h} = await tellPhone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Dentist cleaning", "2026-11-20", "09:00", "10:00")]);
  const r = await files(c, [{kind: "pearl", t: "Lactulose until two or three soft stools a day, not one, for hepatic encephalopathy"}, {kind: "idea", for: "heidi", t: "Put the medication list above the plan"},
    {kind: "scope", text: "Colonoscopy, two polyps, cold snare", d: "2026-11-09"}, {kind: "change", m: "dentist", to: {s: "11:00"}}], "A bit of everything");
  await pick(h, "2026-11-09T14:05");
  assert.deepEqual(rowsOn(h), [["Just added", "Pearl", "Lactulose until two or three soft stools a day, not one, for hepatic encephalopathy", "Undo", "Right"],
    ["Just added", "Idea", "Heidi idea, waits for the desktop", "Undo", "Right"],
    ["For you to check", "Scope case", "From Mon 9 Nov", "Undo", "Check in Endo"],
    ["Which one?", "Question", "Which dentist? Move to 11:00", "Dentist, Fri 13 Nov, 09:00", "Dentist cleaning, Fri 20 Nov, 09:00", "Neither"]]);
  assert.ok(btn(h.html(), "telscope", r[2].id));
  assert.doesNotMatch(cardOf(h.html()), /cold snare/, "never the case's words");
  // Deleted in Pearls, its row goes too.
  h.run("Store.state.pearls = []; Store.save()");
  assert.ok(!rowsOn(h).some(x => x[1] === "Pearl"));
});

test("rows kept from before the update show the new way, and their Undo still works", () => {
  const now = at(2026, 11, 9, 13), put = ev("a9", "Dentist", "2026-11-13", "09:00", "10:00");
  const h = phone([ev("aold0000001", "Flight", "2026-11-11", "09:35")], [{id: "aold0000001", kind: "event", line: "Flight, Wed 11 Nov, 09:35", at: now, undo: {del: "aold0000001"}},
    {id: "aold0000002", kind: "note", line: "Note: Bring the badge", at: now, undo: {note: "nold0000002"}},
    {id: "aold0000003", kind: "change", line: "Cancelled: Dentist, Fri 13 Nov, 09:00", at: now, undo: {put}}], [{id: "nold0000002", t: "Bring the badge", ts: ""}]);
  assert.deepEqual(rowsOn(h).map(r => [r[0], r[1], r[2], r.at(-2)]), [["Just added", "Event", "Flight", "Fix"], ["Just added", "Note", "Bring the badge", "Fix"], ["Just cancelled", "Event", "Dentist", "Undo"]]);
  h.click("telundo", {id: "aold0000003"});
  assert.deepEqual(items(h).map(x => x.id), ["aold0000001", "a9"]);
});
