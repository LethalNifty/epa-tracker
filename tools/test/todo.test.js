"use strict";
// To-dos in Agenda: one ask at its time (Done, Tomorrow or Drop it), Tomorrow
// asks once more, then it sits quietly on its day. One that repeats is asked,
// and answered, by the day. No badges, no counts. Full app only. Placeholder
// names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const p2 = n => String(n).padStart(2, "0");
const wall = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const todo = (id, t, d, s, x = {}) => ({id, t, d, s, todo: {q: "", tom: 0, done: null, ...x}});
// A phone at a local time with these agenda items.
function phone(now, items = []) {
  const h = load({today: now.slice(0, 10), state: state({}, {agenda: {items}})});
  h.setNow(now);
  return h;
}

test("a to-do keeps its question, its Tomorrows and when it was done, and no end, last day or alerts", () => {
  const h = phone("2026-11-09T14:00");
  const it = h.val(`agItemClean({id: "a1", t: "Reply to the email", d: "2026-11-10", todo: {q: " Did you reply? ", tom: 5, done: "nope"},
    e: "10:00", d2: "2026-11-12", al: ["30"]})`);
  assert.deepEqual([it.s, it.e, it.d2, it.rep, it.al, it.todo], ["08:00", null, null, null, null, {q: "Did you reply?", tom: 2, done: null}]);
  assert.equal(h.val(`agItemClean({id: "a2", t: "Dentist", d: "2026-11-10", s: "09:00"})`).todo, undefined, "an event has no to-do part");
  const done = h.val(`agItemClean({id: "a3", t: "Renew the pass", d: "2026-11-10", s: "16:00", todo: {done: "2026-11-10T21:05:00.000Z", tom: -1}})`);
  assert.deepEqual([done.s, done.todo], ["16:00", {q: "", tom: 0, done: "2026-11-10T21:05:00.000Z"}]);
  // Saved and restored, it stays a to-do.
  h.ctx.__items = [todo("a4", "Send the slides", "2026-11-11", "08:00", {tom: 1})];
  assert.deepEqual(h.val(`agClean({items: __items}).items[0].todo`), {q: "", tom: 1, done: null});
});

test("Done, Tomorrow and Drop it", () => {
  const h = phone("2026-11-10T08:05", [todo("a1", "Reply to the email", "2026-11-10", "08:00"), todo("a2", "Renew the parking pass", "2026-11-10", "08:00")]);
  const a1 = () => h.saved().agenda.items.find(x => x.id === "a1");
  h.click("agtodo", {id: "a1", how: "done"});
  assert.equal(a1().todo.done, new Date(at(2026, 11, 10, 8, 5)).toISOString());
  assert.match(h.html(), /<span>Marked done<\/span><button class="textbtn" data-action="undo">Undo<\/button>/);
  h.click("undo");
  assert.equal(a1().todo.done, null);
  h.click("agtodo", {id: "a1", how: "tomorrow"});
  assert.deepEqual([a1().d, a1().todo.tom], ["2026-11-11", 1]);
  assert.match(h.html(), /<span>Moved to tomorrow<\/span><button class="textbtn" data-action="undo">Undo/);
  h.click("agtodo", {id: "a2", how: "drop"});
  assert.equal(h.saved().agenda.items.some(x => x.id === "a2"), false);
  assert.match(h.html(), /<span>To-do dropped<\/span><button class="textbtn" data-action="undo">Undo/);
  h.click("undo");
  assert.equal(h.saved().agenda.items.some(x => x.id === "a2"), true);
  assert.equal(h.val(`agTodoAnswer("a1", "later", callNow())`), false);
  assert.equal(h.val(`agTodoAnswer("nope", "done", callNow())`), false);
});

test("a to-do asks once, once more after Tomorrow, then never", () => {
  const h = phone("2026-11-09T14:00", [todo("a1", "Reply to the email", "2026-11-10", "08:00", {q: "Did you reply?"}),
    todo("a2", "Renew the parking pass", "2026-11-10", "09:00")]);
  const asks = id => h.val(`alertPlan(callNow())`).filter(a => a.kind === "todo" && a.id.startsWith(id + "@")).map(a => [wall(a.t), a.id]);
  assert.deepEqual(asks("a1"), [["2026-11-10T08:00", "a1@2026-11-10"]]);
  assert.equal(h.val(`alertPlan(callNow())`).some(a => a.kind === "ev" || a.kind === "eve"), false, "no event alerts for a to-do");
  h.run(`agTodoAnswer("a1", "tomorrow", callNow())`);
  assert.deepEqual(asks("a1"), [["2026-11-11T08:00", "a1@2026-11-11"]]);
  h.run(`agTodoAnswer("a1", "tomorrow", callNow())`);
  assert.deepEqual(asks("a1"), [], "after a second Tomorrow it sits quietly on its day");
  assert.equal(h.saved().agenda.items.find(x => x.id === "a1").d, "2026-11-12");
  assert.deepEqual(asks("a2"), [["2026-11-10T09:00", "a2@2026-11-10"]]);
  h.run(`agTodoAnswer("a2", "done", callNow())`);
  assert.deepEqual(asks("a2"), []);
});

test("the ask says the question, or the to-do and Did you do it", () => {
  const h = phone("2026-11-10T07:00", [todo("a1", "Reply to the email", "2026-11-10", "08:00", {q: "Did you reply to the email?"}),
    todo("a2", "Renew the parking pass", "2026-11-10", "08:00")]);
  const t = at(2026, 11, 10, 8), say = (msg, b = `remindBrief(${t})`) => h.val(`noticeFor(${JSON.stringify(msg)}, ${b}, ${t})`);
  assert.deepEqual(say({kind: "todo", t, id: "a1@2026-11-10"}),
    {title: "Did you reply to the email?", body: "Tap for Done, Tomorrow or Drop it.", tag: "gi-todo-a1@2026-11-10", url: "./"});
  assert.deepEqual(say({kind: "todo", t, id: "a2@2026-11-10"}),
    {title: "Renew the parking pass", body: "Did you do it? Tap for Done, Tomorrow or Drop it.", tag: "gi-todo-a2@2026-11-10", url: "./"});
  // One GI Hub hasn't picked up yet: the sender's copy carries its words.
  assert.deepEqual(say({kind: "todo", t, id: "a9b8c7d6e5f@2026-11-10", w: "Call the bank", q: ""}, "null"),
    {title: "Call the bank", body: "Did you do it? Tap for Done, Tomorrow or Drop it.", tag: "gi-todo-a9b8c7d6e5f@2026-11-10", url: "./"});
  assert.deepEqual(say({kind: "todo", t, id: "a9b8c7d6e5f@2026-11-10", w: "Call the bank", q: "Did you call the bank?"}),
    {title: "Did you call the bank?", body: "Tap for Done, Tomorrow or Drop it.", tag: "gi-todo-a9b8c7d6e5f@2026-11-10", url: "./"});
});

test("Week shows today's due to-dos with three answers, and not tomorrow's or done ones", () => {
  const h = phone("2026-11-10T08:30", [
    todo("a1", "Reply to the email", "2026-11-10", "08:00", {q: "Did you reply?"}),
    todo("a2", "Renew the parking pass", "2026-11-10", "16:00"),
    todo("a3", "Send the slides", "2026-11-11", "08:00"),
    todo("a4", "Book the room", "2026-11-10", "07:00", {done: "2026-11-10T12:30:00.000Z"})]);
  h.click("tab", {page: "week"});
  const html = h.html(), i = html.indexOf('<div class="card agtodos">'), card = html.slice(i, html.indexOf("</section>", i));
  assert.ok(i > html.indexOf("</header>") && i < html.indexOf('class="card agnext"'), "under the header, before the Next line");
  assert.match(card, /<span class="mono">To-do · 08:00<\/span><b>Reply to the email<\/b><span>Did you reply\?<\/span>/);
  for (const how of ["done", "tomorrow", "drop"]) assert.match(card, new RegExp(`data-action="agtodo" data-id="a1" data-how="${how}"`));
  assert.doesNotMatch(card, /Renew the parking pass|Send the slides|Book the room/);
  h.click("agtodo", {id: "a1", how: "done"});
  assert.doesNotMatch(h.html(), /class="card agtodos"/);
});

test("the event sheet makes a to-do", () => {
  const h = phone("2026-11-09T14:00");
  h.click("tab", {page: "agenda"});
  h.click("agnew");
  assert.match(h.html(), /<button class="on" data-action="agkind" data-kind="event" aria-pressed="true">Event<\/button><button class="" data-action="agkind" data-kind="todo" aria-pressed="false">To-do<\/button>/);
  h.click("agkind", {kind: "todo"});
  const html = h.html();
  assert.match(html, /aria-label="New to-do"/);
  assert.doesNotMatch(html, /data-ag="e"|data-action="agalert"|data-action="agallday"|data-action="agmulti"/);
  h.run(`agSheet.t = "Call the bank"; agSheet.s = "16:00"`);
  h.click("agsave");
  const it = h.saved().agenda.items[0];
  assert.deepEqual([it.t, it.d, it.s, it.e, it.todo], ["Call the bank", "2026-11-09", "16:00", null, {q: "", tom: 0, done: null}]);
  // Opened again: the switch on To-do; Tomorrow and Drop it as chips, and Done as a full button beside Save.
  h.click("agopen", {id: it.id});
  const ed = h.html();
  assert.match(ed, /aria-label="Edit to-do"/);
  assert.match(ed, /data-action="agkind" data-kind="todo" aria-pressed="true"/);
  for (const how of ["done", "tomorrow", "drop"]) assert.match(ed, new RegExp(`data-action="agtodo" data-id="${it.id}" data-how="${how}"`));
  assert.match(ed, new RegExp(`<div class="agtodo-a"><button class="pick ghost" data-action="agtodo" data-id="${it.id}" data-how="tomorrow">Tomorrow</button>` +
    `<button class="pick ghost" data-action="agtodo" data-id="${it.id}" data-how="drop">Drop it</button></div>`));
  assert.match(ed, new RegExp(`<div class="sactions"><button class="btn" data-action="agtodo" data-id="${it.id}" data-how="done">.*?Done</button>` +
    `<button class="btn primary" data-action="agsave">Save</button></div>`));
  h.click("agclose");
  // A day or time you set yourself asks again, even after two Tomorrows.
  h.run(`agTodoAnswer("${it.id}", "tomorrow", callNow()); agTodoAnswer("${it.id}", "tomorrow", callNow())`);
  h.click("agopen", {id: it.id});
  h.run(`agSheet.s = "17:00"`);
  h.click("agsave");
  assert.deepEqual([h.saved().agenda.items[0].s, h.saved().agenda.items[0].todo.tom], ["17:00", 0]);
  h.click("agnew");
  h.click("agkind", {kind: "todo"});
  h.click("agsave");
  assert.match(h.html(), /Give it a name first\./);
});

// The dots under a date in Agenda.
const dots = (h, iso) => [...new RegExp(`data-action="agday" data-day="${iso}".*?</button>`).exec(h.html())[0].split('class="ag-dots"')[1].matchAll(/<i class="([^"]*)">/g)].map(m => m[1]);
test("a to-do's row in Agenda opens it, and a done one is struck through", () => {
  const h = phone("2026-11-10T09:00", [todo("a1", "Reply to the email", "2026-11-10", "08:00"),
    todo("a2", "Book the room", "2026-11-10", "07:00", {done: "2026-11-10T12:30:00.000Z"}),
    todo("a3", "Send the slides", "2026-11-11", "08:00")]);
  h.click("tab", {page: "agenda"});
  assert.match(h.html(), /<div class="ag-tick"><button class="tk" data-action="agtick" data-id="a1".*?<button class="tx" data-action="agopen" data-id="a1">/);
  assert.match(h.html(), /<div class="ag-tick done"><button class="tk" data-action="agtick" data-id="a2".*?<button class="tx" data-action="agopen" data-id="a2">/);
  assert.deepEqual(dots(h, "2026-11-10"), ["c-todo"], "a done to-do isn't marked");
  h.click("agview", {view: "w"});
  assert.match(h.html(), /<button class="ag-ln k-todo c-pers" data-action="agopen" data-id="a3">/, "a to-do later this week shows in Week");
  assert.match(h.html(), /<button class="ag-ln k-todo c-pers done" data-action="agopen" data-id="a2">/);
  h.click("agview", {view: "m"});
  assert.match(h.html(), /<button class="ag-row k-todo" data-action="agopen" data-id="a1">/);
  assert.match(h.html(), /<button class="ag-row k-todo done" data-action="agopen" data-id="a2">/);
  assert.equal(h.val(`agNext(callNow())`).id, "a3", "nor is it next");
  h.click("agopen", {id: "a1"});
  assert.match(h.html(), /aria-label="Edit to-do"/);
});

// ---- One that repeats ---------------------------------------------------------------------------------

// The bins, Mondays at 19:00 since 2 November; the phone is on Monday the 9th.
const BINS = (x = {}, more = {}) => ({...todo("a1", "Take out the bins", "2026-11-02", "19:00", x), rep: "w", ...more});
const asked = (h, id) => h.val(`alertPlan(callNow())`).filter(a => a.kind === "todo" && (!id || a.id.startsWith(id + "@"))).map(a => a.id.split("@")[1]);

test("a to-do that repeats keeps its repeat and the days it was done, never a done of its own", () => {
  const h = phone("2026-11-09T14:00"), clean = x => { h.ctx.__x = x; return h.val(`agItemClean(__x)`); };
  const it = clean(BINS({did: ["2026-11-09", "nope", "2026-11-02", "2026-11-09"], tom: 2}, {until: "2026-12-28", skip: ["2026-11-16"]}));
  assert.deepEqual([it.rep, it.until, it.skip, it.todo], ["w", "2026-12-28", ["2026-11-16"], {q: "", tom: 0, done: null, did: ["2026-11-02", "2026-11-09"]}]);
  const many = Array.from({length: 80}, (_, k) => h.val(`agAddDays("2026-01-01", ${k})`));
  assert.deepEqual(clean(BINS({did: many})).todo.did, many.slice(-60));
  // One done before it repeated was done on its day; one that comes once has no days.
  assert.deepEqual(clean(BINS({done: "2026-11-03T01:00:00.000Z"})).todo, {q: "", tom: 0, done: null, did: ["2026-11-02"]});
  assert.equal(clean({...BINS({did: ["2026-11-02"]}), rep: null}).todo.did, undefined);
});

test("one that repeats asks each time it comes, but never on a day done or left out", () => {
  const h = phone("2026-11-09T14:00", [BINS({did: ["2026-11-16"]}, {skip: ["2026-11-23"]})]);
  assert.deepEqual(asked(h), ["2026-11-09", "2026-11-30", "2026-12-07"]);
  const h2 = phone("2026-11-09T14:00", [BINS({}, {until: "2026-11-16"})]);
  assert.deepEqual(asked(h2), ["2026-11-09", "2026-11-16"]);
});

test("Done, Tomorrow and Drop it answer for that day only", () => {
  const h = phone("2026-11-09T19:30", [BINS({q: "Are the bins out?"}, {n: "Blue one too"})]);
  h.run("render()");
  assert.match(h.html(), /<span class="mono">To-do · 19:00<\/span><b>Take out the bins<\/b><span>Are the bins out\?<\/span>/);
  assert.match(h.html(), /data-action="agtodo" data-id="a1" data-on="2026-11-09" data-how="done"/);
  const items = () => h.saved().agenda.items, bins = () => items().find(x => x.id === "a1");
  h.click("agtodo", {id: "a1", on: "2026-11-09", how: "done"});
  assert.deepEqual([bins().todo.did, bins().todo.done, bins().skip], [["2026-11-09"], null, undefined]);
  assert.doesNotMatch(h.html(), /class="card agtodos"/, "answered for today");
  assert.deepEqual(asked(h), ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"]);
  h.click("undo");
  assert.equal(bins().todo.did, undefined);
  // Tomorrow: this one goes to Tuesday, once, and next Monday's is as it was.
  h.click("agtodo", {id: "a1", on: "2026-11-09", how: "tomorrow"});
  assert.match(h.html(), /<span>Moved to tomorrow<\/span>/);
  assert.deepEqual([items().length, bins().skip, bins().todo.tom], [2, ["2026-11-09"], 0]);
  const one = items()[1];
  assert.deepEqual([one.t, one.d, one.s, one.n, one.rep, one.todo], ["Take out the bins", "2026-11-10", "19:00", "Blue one too", null, {q: "Are the bins out?", tom: 1, done: null}]);
  assert.deepEqual([asked(h, "a1"), asked(h, one.id)], [["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"], ["2026-11-10"]]);
  h.click("undo");
  assert.deepEqual([items().length, bins().skip], [1, undefined]);
  // Drop it: only this one goes, and it says so.
  h.click("agtodo", {id: "a1", on: "2026-11-09", how: "drop"});
  assert.match(h.html(), /<span>Dropped for Mon 9 Nov<\/span><button class="textbtn" data-action="undo">Undo/);
  assert.deepEqual([items().length, bins().skip], [1, ["2026-11-09"]]);
  // A day it doesn't come, or one already left out, answers nothing.
  assert.equal(h.val(`agTodoAnswer("a1", "done", callNow(), "2026-11-10")`), false);
  assert.equal(h.val(`agTodoAnswer("a1", "done", callNow(), "2026-11-09")`), false);
  // With no day given it's the next one still to do.
  assert.equal(h.val(`agTodoAnswer("a1", "done", callNow())`), true);
  assert.deepEqual(bins().todo.did, ["2026-11-16"]);
});

test("one that comes every day isn't doubled by Tomorrow", () => {
  const h = phone("2026-11-09T08:30", [{...todo("a1", "Water the plants", "2026-11-01", "08:00"), rep: "d"}]);
  h.click("agtodo", {id: "a1", on: "2026-11-09", how: "tomorrow"});
  assert.equal(h.saved().agenda.items.length, 1);
  assert.deepEqual(asked(h).slice(0, 2), ["2026-11-10", "2026-11-11"]);
});

test("its rows, its marks and Week's Next go by the day", () => {
  const h = phone("2026-11-09T14:00", [BINS({did: ["2026-11-09"]})]);
  h.click("tab", {page: "agenda"});
  assert.match(h.html(), /<div class="ag-tick done"><button class="tk" data-action="agtick" data-id="a1" data-on="2026-11-09" role="checkbox" aria-checked="true"/);
  assert.deepEqual(dots(h, "2026-11-09"), []);
  h.click("agstep", {step: "1"});
  assert.match(h.html(), /<div class="ag-tick"><button class="tk" data-action="agtick" data-id="a1" data-on="2026-11-16" role="checkbox" aria-checked="false"/);
  assert.deepEqual(dots(h, "2026-11-16"), ["c-todo"]);
  assert.deepEqual([h.val(`agNext(callNow())`).id, h.val(`agNext(callNow())`).iso], ["a1", "2026-11-16"]);
});

test("the to-do sheet has Repeats and Until, and says which day its answers are for", () => {
  const h = phone("2026-11-09T14:00");
  h.click("tab", {page: "agenda"});
  h.click("agnew");
  h.click("agkind", {kind: "todo"});
  assert.match(h.html(), /<div class="lbl mono">Repeats<\/div>.*data-action="agrep" data-rep="w" aria-pressed="false">Weekly<\/button>/);
  assert.doesNotMatch(h.html(), /data-ag="until"/);
  h.click("agrep", {rep: "w"});
  assert.match(h.html(), /data-ag="until"/);
  h.run(`agSheet.t = "Take out the bins"; agSheet.s = "19:00"; agSheet.until = "2026-11-01"`);
  h.click("agsave");
  assert.match(h.html(), /It stops repeating before it starts\./);
  h.run(`agSheet.until = "2026-12-28"`);
  h.click("agsave");
  const it = () => h.saved().agenda.items[0], id = it().id;
  assert.deepEqual([it().d, it().s, it().rep, it().until, it().todo], ["2026-11-09", "19:00", "w", "2026-12-28", {q: "", tom: 0, done: null}]);
  // Opened on the 16th.
  h.click("agopen", {id, on: "2026-11-16"});
  let html = h.html();
  assert.match(html, /It asks each time\. Done, Tomorrow and Drop this one are for Mon 16 Nov\./);
  assert.match(html, new RegExp(`data-action="agtodo" data-id="${id}" data-on="2026-11-16" data-how="drop">Drop this one</button>`));
  assert.match(html, /data-action="agdelete">Delete them all<\/button>/);
  assert.match(html, /<button class="pick ghost on" data-action="agrep" data-rep="w" aria-pressed="true">Weekly<\/button>/);
  h.click("agtodo", {id, on: "2026-11-16", how: "drop"});
  assert.deepEqual(it().skip, ["2026-11-16"]);
  // Opened with no day (from the added card): the next one still to do.
  h.click("agopen", {id});
  html = h.html();
  assert.match(html, /are for Mon 9 Nov\./);
  assert.match(html, /One day left out <button class="textbtn sm" data-action="agunskip">Bring back<\/button>/);
  h.click("agunskip");
  h.click("agsave");
  assert.deepEqual([it().skip, it().rep, it().until], [undefined, "w", "2026-12-28"]);
  h.click("agopen", {id, on: "2026-11-23"});
  h.click("agdelete");
  assert.match(h.html(), /<span>To-do deleted<\/span>/);
  assert.equal(h.saved().agenda.items.length, 0);
});

test("Repeats set to Never keeps the one that was open, and nothing before it", () => {
  const h = phone("2026-11-09T14:00", [BINS({did: ["2026-11-02"]})]);
  h.click("tab", {page: "agenda"});
  h.click("agopen", {id: "a1", on: "2026-11-16"});
  h.click("agrep", {rep: ""});
  h.click("agsave");
  const it = h.saved().agenda.items[0];
  assert.deepEqual([it.d, it.rep, it.todo], ["2026-11-16", null, {q: "", tom: 0, done: null}]);
  assert.deepEqual(asked(h), ["2026-11-16"]);
  // A day picked by hand is that day.
  const h2 = phone("2026-11-09T14:00", [BINS()]);
  h2.click("tab", {page: "agenda"});
  h2.click("agopen", {id: "a1", on: "2026-11-16"});
  h2.click("agrep", {rep: ""});
  h2.run(`agSheet.d = "2026-11-20"`);
  h2.click("agsave");
  assert.equal(h2.saved().agenda.items[0].d, "2026-11-20");
});

// ---- Its tick in Agenda ---------------------------------------------------------------------------------

test("the tick marks a to-do done, with Undo; tapped again it isn't done, and asks at its time", () => {
  const h = phone("2026-11-10T07:30", [todo("a1", "Reply to the email", "2026-11-10", "08:00", {tom: 1})]), a1 = () => h.saved().agenda.items[0].todo;
  h.click("tab", {page: "agenda"});
  h.click("agtick", {id: "a1"});
  assert.equal(a1().done, new Date(at(2026, 11, 10, 7, 30)).toISOString());
  assert.deepEqual(asked(h), []);
  assert.match(h.html(), /<span>Marked done<\/span><button class="textbtn" data-action="undo">Undo/);
  h.click("undo");
  assert.equal(a1().done, null);
  h.click("agtick", {id: "a1"});
  h.click("agtick", {id: "a1"});
  assert.deepEqual(a1(), {q: "", tom: 1, done: null});
  assert.deepEqual(asked(h), ["2026-11-10"]);
  // Its Undo would take back more than it says by now.
  assert.doesNotMatch(h.html(), /id="toast"/);
});

test("one that repeats is ticked and unticked for one day, and only on a day it comes", () => {
  const h = phone("2026-11-09T19:30", [BINS({did: ["2026-11-02"]})]), did = () => h.saved().agenda.items[0].todo.did;
  h.click("tab", {page: "agenda"});
  h.click("agtick", {id: "a1", on: "2026-11-16"});
  assert.deepEqual(did(), ["2026-11-02", "2026-11-16"]);
  h.click("agtick", {id: "a1", on: "2026-11-09"});
  h.click("agtick", {id: "a1", on: "2026-11-16"});
  assert.deepEqual(did(), ["2026-11-02", "2026-11-09"]);
  h.click("agtick", {id: "a1", on: "2026-11-09"});
  h.click("agtick", {id: "a1", on: "2026-11-02"});
  assert.deepEqual(h.saved().agenda.items[0].todo, {q: "", tom: 0, done: null});
  const was = h.saved();
  h.click("agtick", {id: "a1", on: "2026-11-10"});
  h.click("agtick", {id: "nope"});
  for (const on of [`"2026-11-16"`, `"2026-11-10"`, "undefined"]) assert.equal(h.val(`agTodoAnswer("a1", "undone", callNow(), ${on})`), false, on);
  assert.deepEqual(h.saved(), was);
});
