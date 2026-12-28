"use strict";
// The 20:00 reminder asks a question (quiz.js, notify.js, sw.js, remind.js,
// quiz-view.js): which one, what the lock screen shows, one a day, and what
// opens on a tap. Invented questions only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {load, state, ROOT} = require("./harness");
const {encrypt} = require("../studyq/build.js");

// Chapter 3 is pages 35 to 44 (0 to 9 in the run), then Yamada 463 on (10 on).
const Q = (id, item, page, marks, q) => ({id, item, page, q: q || `The patient on p. ${page} is stable. What is next?`, a: ["Secret one", "Secret two"], ...(marks ? {marks} : {})});
const QS = [Q("a1", "c3", 35, 2), Q("a2", "c3", 36, 2), Q("a3", "c3", 38, 3), Q("a4", "c3", 41, 1),
  Q("b1", "y1", 463, 2), Q("b2", "y1", 464, 2), Q("b3", "y1", 470, 2)];
// Read to p. 37 on Wed 30 Sep, p. 40 on Fri 2 Oct, p. 44 on Sun 4 Oct and p. 466 on Mon 5 Oct.
const LOG = {"2026-09-30": 3, "2026-10-02": 6, "2026-10-04": 10, "2026-10-05": 14};
const TUE = "2026-10-06", MARKS = {a1: {ok: true, d: "2026-09-30"}, a2: {ok: false, d: "2026-09-30", got: 1}, a3: {ok: true, d: "2026-10-02"},
  b1: {ok: false, d: "2026-10-05", got: 1}, b2: {ok: false, d: "2026-10-05", got: 0}};
const at = (iso, h = 20, m = 0) => { const [y, mo, d] = iso.split("-").map(Number); return new Date(y, mo - 1, d, h, m).getTime(); };
function phone(today, study = {}, qs = QS) {
  const h = load({today, state: state({}, {study: {log: LOG, q: {}, pauses: [], qa: MARKS, ...study}})});
  h.setNow(today + "T20:00");
  h.run(`StudyQ.status = "ready"; StudyQ.list = studyqAccept({q: ${JSON.stringify(qs)}})`);
  return h;
}
const quick = h => h.val("quizQuick(Store.state.study)");
const brief = h => h.val("remindBrief(callNow())");
// The 20:00 notification for a day, from a brief the app wrote.
const notice = (h, b, iso, asked = {}) => { h.ctx.__b = b; h.ctx.__k = asked; return h.val(`noticeFor({kind: "study", t: ${at(iso)}}, __b, ${at(iso)}, __k)`); };
const up = h => { const m = /<section class="qzup[\s\S]*?<\/section>/.exec(h.html()); return m ? m[0] : null; };
const settle = () => new Promise(r => setTimeout(r, 20));

// The service worker with its cache, the windows open, and the clock set for each event.
const Res = class { constructor(b) { this.b = b; } async json() { return JSON.parse(this.b); } };
const cacheOf = store => ({match: async k => (store.has(k) ? new Res(store.get(k)) : undefined), put: async (k, r) => { store.set(k, r.b); }, delete: async k => store.delete(k)});
function worker(b, windows = []) {
  const store = new Map(), shown = [], opened = [], handlers = {};
  if (b) store.set("__gi-brief.json", JSON.stringify(b));
  const ctx = {Response: Res, URL, console, Date, fetch: async () => ({ok: true, clone() { return this; }}),
    caches: {open: async () => cacheOf(store), keys: async () => [], match: async () => undefined},
    importScripts: f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx),
    self: {addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {},
      registration: {scope: "https://lethalnifty.github.io/epa-tracker/", showNotification: async (t, o) => { shown.push({title: t, ...o}); }},
      clients: {claim() {}, matchAll: async () => windows, openWindow: async u => { opened.push(u); }}}};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), ctx);
  const fire = async (type, ev, now) => {
    let p; const real = Date.now;
    Date.now = () => now;
    try { handlers[type]({...ev, waitUntil: x => { p = x; }}); await p; } finally { Date.now = real; }
  };
  return {store, shown, opened,
    push: (iso, h = 20, kind = "study") => fire("push", {data: {json: () => ({kind, t: at(iso)})}}, at(iso, h)),
    tap: (n, now) => fire("notificationclick", {notification: {close() {}, data: n.data}}, now)};
}

// ---- Which question ------------------------------------------------------------------------------------
test("what it can ask: pages already read, missed or not answered first, the latest pages first", () => {
  assert.deepEqual(quick(phone(TUE)).map(x => x.id), ["b2", "b1", "a4", "a2", "a3", "a1"]);
});

test("each says when it was last read or answered, so today's pages wait for tomorrow", () => {
  const h = phone(TUE, {qr: {a2: [{ok: false, d: "2026-10-04", got: 1}]}});
  const d = Object.fromEntries(quick(h).map(x => [x.id, x.d]));
  assert.deepEqual(d, {b2: "2026-10-05", b1: "2026-10-05", a4: "2026-10-04", a2: "2026-10-04", a3: "2026-10-02", a1: "2026-09-30"});
});

test("only a question short enough to read whole on a lock screen", () => {
  const long = n => "Why? ".repeat(60).slice(0, n - 1) + "?";
  const h = phone(TUE, {qa: {}}, [Q("a1", "c3", 35, 1, long(176)), Q("a2", "c3", 36, 1, long(177)), Q("a3", "c3", 38, 1)]);
  assert.deepEqual(quick(h).map(x => x.id), ["a3", "a1"]);
});

test("a question with parts: a line for each if they fit in four, else how it starts, part (a) and how many more", () => {
  const text = q => { const l = quick(phone(TUE, {qa: {}}, [Q("a1", "c3", 35, 2, q)])); return l.length ? l[0].t : null; };
  assert.equal(text("Achalasia: (a) name the test. (b) Name the finding."), "Achalasia:\n(a) name the test.\n(b) Name the finding.");
  assert.equal(text("Achalasia. (a) Name the best test. (b) Name the finding on it. (c) Name a mimic. (d) Name one treatment."), "Achalasia.\n(a) Name the best test.\n+ 3 more parts");
  assert.equal(text(`${"Long start. ".repeat(6)}(a) Name the best test for it. (b) ${"And why? ".repeat(9)}`), `${"Long start. ".repeat(6).trim()}\n(a) Name the best test for it.\n+ 1 more part`);
  // A start its parts finish stays on their line, and a part that runs on into the next ends where it does.
  assert.equal(text(`Name (a) the best test, and (b) ${"the finding ".repeat(12)}.`), "Name (a) the best test\n+ 1 more part");
  // With no room for lines of their own, they run on; too long even so, it isn't asked.
  const start = "A start of ninety letters ".repeat(4).slice(0, 89) + ".", ask = "a part of forty-four letters ".repeat(2).slice(0, 43) + "?";
  assert.equal(text(`${start} (a) ${ask} (b) Why? (c) How?`), `${start} (a) ${ask} (+ 2 more parts)`);
  assert.equal(text(`${start} ${start} (a) ${ask} (b) Why? (c) How?`), null);
});

test("the whole question goes with it, for the moment after a tap", () => {
  const q = "Achalasia. (a) Name the best test. (b) Name the finding on it. (c) Name a mimic. (d) Name one treatment.";
  assert.deepEqual(quick(phone(TUE, {qa: {}}, [Q("a1", "c3", 35, 2, q)])), [{id: "a1", item: "c3", page: 35, marks: 2, q, t: "Achalasia.\n(a) Name the best test.\n+ 3 more parts", d: "2026-09-30"}]);
});

test("no more than two weeks of them, and none while the questions are locked", () => {
  const many = Array.from({length: 40}, (_, k) => Q("m" + k, "c3", 35 + k % 10, 1));
  const h = phone(TUE, {qa: {}}, many);
  assert.equal(quick(h).length, 14);
  h.run(`StudyQ.forget()`);
  assert.deepEqual(quick(h), []);
});

// ---- What the lock screen shows ---------------------------------------------------------------------------
test("20:00 on a reading night: the question, then tonight's pages, and never the answer", () => {
  const h = phone(TUE), b = brief(h), n = notice(h, b, TUE);
  assert.equal(n.title, "Quick one, then Yamada pp. 467–469");
  assert.equal(n.body, "The patient on p. 464 is stable. What is next?");
  assert.equal(n.ask, "b2");
  assert.equal(n.url, "./#study");
  assert.doesNotMatch(JSON.stringify(b), /Secret/);
});

test("reading already done: it says so, and still asks", () => {
  const h = phone(TUE, {log: {...LOG, [TUE]: 17}});
  const n = notice(h, brief(h), TUE);
  assert.deepEqual([n.title, n.ask], ["Quick one, reading's done", "b2"]);
});

test("written the night before, it asks about that night's pages the next day", () => {
  const h = phone("2026-10-05");
  const b = brief(h);
  // The same night, those pages are too fresh: it's one from before.
  assert.equal(notice(h, b, "2026-10-05").ask, "a4");
  assert.equal(notice(h, b, TUE).ask, "b2");
});

test("no question on a night off, a skipped one, or with none to ask", () => {
  const plain = (h, iso) => { const n = notice(h, brief(h), iso); assert.equal(n.ask, undefined); return n.title; };
  assert.equal(plain(phone(TUE, {pauses: [{a: TUE, b: TUE, skip: true}]}), TUE), "Skipped tonight");
  assert.equal(plain(phone(TUE, {pauses: [{a: TUE, b: TUE}]}), TUE), "Reading paused");
  assert.equal(plain(phone("2026-10-08"), "2026-10-08"), "No reading tonight");
  assert.equal(plain(phone(TUE, {}, []), TUE), "Tonight: Yamada pp. 467–469");
  // A brief from before this change has no list.
  const h = phone(TUE), old = brief(h);
  delete old.study.quick;
  assert.equal(notice(h, old, TUE).title, "Tonight: Yamada pp. 467–469");
});

test("Settings says the 20:00 reminder asks a question", () => {
  const h = phone(TUE);
  assert.match(h.run("REMIND_WHAT"), /<span class="mono">20:00<\/span><span>A quick question, then tonight's Mayo pages, on reading nights<\/span>/);
  assert.match(h.val(`noticeFor({kind: "test"}, null, 0)`).body, /20:00 on reading nights: a quick question, then tonight's pages\./);
});

// ---- One a day ---------------------------------------------------------------------------------------------
test("the phone remembers what it asked: another each night, and the same one if a reminder comes twice", async () => {
  const w = worker(brief(phone(TUE)));
  await w.push(TUE); await w.push(TUE, 21); await w.push("2026-10-07");
  assert.deepEqual(w.shown.map(n => n.data.ask), ["b2", "b2", "b1"]);
  assert.equal(w.shown[0].tag, w.shown[1].tag);
  assert.deepEqual(JSON.parse(w.store.get("__gi-quick.json")), {b2: "2026-10-06", b1: "2026-10-07"});
});

test("one left unanswered can come again after a week, not before", async () => {
  const w = worker(brief(phone(TUE, {qa: {}}, QS.slice(0, 2))));
  for (const d of ["2026-10-06", "2026-10-07", "2026-10-09", "2026-10-12", "2026-10-13"]) await w.push(d);
  assert.deepEqual(w.shown.map(n => n.data.ask), ["a1", "a2", undefined, undefined, "a1"]);
});

test("once it's answered, nothing more is asked that day", async () => {
  const h = phone(TUE), w = worker(brief(h));
  await w.push(TUE, 1);   // one that was late the night before
  h.run(`Store.setQMark("b2", true, 2)`);
  w.store.set("__gi-brief.json", JSON.stringify(brief(h)));
  await w.push(TUE);
  assert.deepEqual(w.shown.map(n => n.data.ask), ["b2", undefined]);
  assert.equal(w.shown[1].title, "Tonight: Yamada pp. 467–469");
});

test("what it remembers doesn't grow", async () => {
  const w = worker(brief(phone(TUE)));
  w.store.set("__gi-quick.json", JSON.stringify({old: "2026-08-01", a4: "2026-10-04"}));
  await w.push(TUE);
  assert.deepEqual(JSON.parse(w.store.get("__gi-quick.json")), {a4: "2026-10-04", b2: "2026-10-06"});
});

test("a tap opens Study and says which question, by a note when GI Hub was closed", async () => {
  const w = worker(brief(phone(TUE)));
  await w.push(TUE);
  await w.tap(w.shown[0], at(TUE, 20, 5));
  assert.deepEqual(w.opened, ["https://lethalnifty.github.io/epa-tracker/#study"]);
  assert.deepEqual(JSON.parse(w.store.get("__gi-tap.json")), {ask: "b2", at: at(TUE, 20, 5)});
  const sent = [], win = {postMessage: m => sent.push(JSON.parse(JSON.stringify(m))), focus: async () => {}}, v = worker(brief(phone(TUE)), [win]);
  await v.push(TUE); await v.tap(v.shown[0], at(TUE, 20, 5));
  assert.deepEqual([sent, v.opened], [[{go: "study", ask: "b2"}], []]);
});

test("a tap on any other reminder is as it was", async () => {
  const sent = [], win = {postMessage: m => sent.push(JSON.parse(JSON.stringify(m))), focus: async () => {}}, w = worker(null, [win]);
  await w.push(TUE, 17, "pearls"); await w.tap(w.shown[0], at(TUE, 17));
  assert.deepEqual(sent, [{go: "pearls"}]);
  assert.equal(w.store.has("__gi-tap.json"), false);
});

// ---- What opens --------------------------------------------------------------------------------------------
test("tapped, the question fills the screen over Study, without its answer", () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  assert.equal(h.val("route.page"), "study");
  const s = up(h);
  assert.match(s, /aria-label="Quick question"/);
  assert.match(s, /The patient on p\. 464 is stable\. What is next\?/);
  assert.match(s, /data-action="quizshow">Show answer</);
  assert.doesNotMatch(s, /Secret|1 of 1/);
  h.click("quizshow");
  assert.match(up(h), /Secret one[\s\S]*Secret two/);
});

test("marked, it's saved in a line, and tonight's pages are next", () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  h.click("quizshow"); h.click("quizmark", {id: "b2", got: "1.5"});
  assert.equal(up(h), null);
  assert.match(h.html(), /Step 1 of 2<[\s\S]*?<b>Read<\/b>[\s\S]*?467–469/);
  assert.match(h.html(), /id="toast"[\s\S]*?Saved: 1\.5 of 2 marks[\s\S]*?data-action="undo">Undo</);
  const s = h.saved().study;
  assert.deepEqual(s.qa.b2, MARKS.b2);
  assert.deepEqual(s.qr.b2, [{ok: false, d: TUE, got: 1.5}]);
});

test("Undo brings the question back with its answer up, and the mark is as it was", () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  h.click("quizshow"); h.click("quizmark", {id: "b2", ok: "0"});
  assert.match(h.html(), /Saved: missed/);
  h.click("undo");
  assert.match(up(h), /Secret one/);
  assert.equal(h.saved().study.qr, undefined);
  h.click("quizmark", {id: "b2", ok: "1"});
  assert.match(h.html(), /Saved: got it/);
  assert.equal(h.saved().study.qr.b2[0].ok, true);
});

test("closed without an answer, nothing is saved and nothing is said", () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  h.click("quizclose");
  assert.equal(up(h), null);
  assert.equal(h.saved().study.qr, undefined);
  assert.doesNotMatch(h.html(), /id="toast"/);
});

test("if the phone didn't keep the mark, it says so and tries again", () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  h.click("quizshow");
  h.run(`var kept = localStorage.setItem; localStorage.setItem = () => { throw new Error("full"); }`);
  h.click("quizmark", {id: "b2", ok: "1"});
  assert.match(up(h), /Not all of it saved[\s\S]*data-action="quizretry"/);
  assert.doesNotMatch(up(h), /Pages saved/);
  h.run("localStorage.setItem = kept");
  h.click("quizretry");
  assert.match(up(h), /Answers saved/);
  assert.equal(h.saved().study.qr.b2[0].ok, true);
});

test("tapped twice, or the message and the note both arriving, it opens once", async () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  h.click("quizshow");
  h.run(`quizTapped("b2")`);
  await settle();
  assert.match(up(h), /Secret one/);
});

// ---- Opened from closed --------------------------------------------------------------------------------------
// The phone opens GI Hub anew: the questions are still locked for a moment, and the note says what was tapped.
function reopen(tap, {pw = "a long password", b = brief(phone(TUE)), now = at(TUE, 20, 5), hash = "#study"} = {}) {
  const store = new Map([["__gi-brief.json", JSON.stringify(b)]]), kept = new Map();
  if (tap) store.set("__gi-tap.json", JSON.stringify(tap));
  if (pw) kept.set("gi-studyq-v1", JSON.stringify({pw}));
  let open; const net = new Promise(r => { open = r; });
  const h = load({today: TUE, store: kept, state: state({}, {study: {log: LOG, q: {}, pauses: [], qa: MARKS}}), location: {hash, pathname: "/epa-tracker/", search: ""},
    fetch: async u => { await net; return /studyq/.test(String(u)) ? {ok: true, json: async () => encrypt({v: 1, q: QS}, "a long password", {iter: 1000})} : {ok: false}; }});
  h.run(`window.__now = new Date(${now})`);
  h.ctx.Response = Res;
  h.ctx.caches = {open: async () => cacheOf(store)};
  return {h, store, unlock: async () => { open(); for (let k = 0; k < 40 && h.val("StudyQ.status") === "idle"; k++) await settle(); await settle(); }};
}

test("GI Hub was closed: the question is there at once, and its answer comes when the questions are unlocked", async () => {
  const {h, store, unlock} = reopen({ask: "b2", at: at(TUE, 20, 5)});
  await h.run("quizTapCheck()");
  assert.equal(h.val("StudyQ.status"), "idle");
  assert.match(up(h), /The patient on p\. 464 is stable/);
  assert.equal(store.has("__gi-tap.json"), false);
  h.click("quizshow");
  assert.match(up(h), /Opening the answer/);
  assert.doesNotMatch(up(h), /data-action="quizmark"/);
  h.run("quizTurned = 0");
  await unlock();
  assert.match(up(h), /Secret one[\s\S]*data-action="quizmark"/);
  // A finger still tapping there as the marks come up marks nothing (quizDispatch).
  assert.ok(h.val("quizTurned") > 0);
});

test("a new version starting just then gets the note, so the question isn't lost in the restart", async () => {
  const {h, store} = reopen({ask: "b2", at: at(TUE, 20, 5)}, {hash: ""});
  h.run("location.reload = () => {}; updateReady = true");
  const check = h.run("quizTapCheck()");
  assert.equal(h.val("updateNow()"), true);
  await check;
  assert.equal(up(h), null);
  h.run(`appMessage({go: "study", ask: "b2"})`);
  await settle();
  assert.equal(store.has("__gi-tap.json"), true);
});

test("the link's page doesn't matter: the note opens Study too", async () => {
  const {h} = reopen({ask: "b2", at: at(TUE, 20, 5)}, {hash: ""});
  assert.equal(h.val("route.page"), "week");
  await h.run("quizTapCheck()");
  assert.equal(h.val("route.page"), "study");
  assert.match(up(h), /p\. 464/);
});

test("a note that lands just after GI Hub opened is found when the questions are unlocked", async () => {
  const {h, store, unlock} = reopen(null, {hash: ""});
  await h.run("quizTapCheck()");
  store.set("__gi-tap.json", JSON.stringify({ask: "b2", at: at(TUE, 20, 5)}));
  await unlock();
  assert.equal(h.val("route.page"), "study");
  assert.match(up(h), /p\. 464[\s\S]*Show answer/);
  assert.equal(store.has("__gi-tap.json"), false);
});

test("a tap from a while ago opens nothing, and its note goes", async () => {
  const {h, store} = reopen({ask: "b2", at: at(TUE, 20, 5) - 3 * 60000});
  await h.run("quizTapCheck()");
  assert.equal(up(h), null);
  assert.equal(store.has("__gi-tap.json"), false);
});

test("if the questions can't be opened, Study is left and a line says so", async () => {
  const {h, unlock} = reopen({ask: "b2", at: at(TUE, 20, 5)}, {pw: null});
  await h.run("quizTapCheck()");
  assert.ok(up(h));
  await unlock();
  assert.equal(up(h), null);
  assert.equal(h.val("route.page"), "study");
  assert.match(h.html(), /id="toast"[\s\S]*?That question couldn't be opened/);
});

test("a question that's no longer in the file: Study, and a line says so", async () => {
  const h = phone(TUE);
  h.run(`appMessage({go: "study", ask: "gone"})`);
  await settle();
  assert.equal(up(h), null);
  assert.equal(h.val("route.page"), "study");
  assert.match(h.html(), /That question couldn't be opened/);
});

// ---- The brief ------------------------------------------------------------------------------------------------
test("opened and closed before the questions are unlocked, the reminder keeps the ones it had", async () => {
  const {h, store, unlock} = reopen(null, {hash: "#agenda"});
  h.ctx.PushManager = function PushManager() {};
  h.ctx.Notification = {permission: "granted"};
  h.ctx.navigator.serviceWorker = {ready: Promise.resolve({pushManager: {getSubscription: async () => ({toJSON: () => ({endpoint: "https://web.push.apple.com/x"})})}})};
  const saved = () => JSON.parse(store.get("__gi-brief.json"));
  await h.run("remindInit()");
  h.run(`Store.addPause("2026-10-09", "2026-10-09"); render()`);
  await settle();
  assert.equal(saved().study.nights.find(n => n.d === at("2026-10-09", 0)).kind, "pause");
  assert.deepEqual(saved().study.quick.map(x => x.id), ["b2", "b1", "a4", "a2", "a3", "a1"]);
  // Once they're open the list is worked out again, whatever page is up.
  h.run(`Store.setQMark("b2", true, 2)`);
  await unlock();
  assert.equal(h.val("route.page"), "agenda");
  assert.deepEqual(saved().study.quick.map(x => x.id), ["b1", "a4", "a2", "b2", "a3", "a1"]);
});

test("the password forgotten: the next brief has no questions in it", async () => {
  const h = phone(TUE);
  h.run("StudyQ.forget()");
  assert.deepEqual(brief(h).study.quick, []);
});
