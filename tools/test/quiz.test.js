"use strict";
// Which questions to ask (quiz.js): tonight's, the one on a short night, the
// five quick ones on a night off; the marks you gave; and what was saved.
// Invented questions only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

// Chapter 3 is pages 35 to 44 (0 to 9 in the run), then Yamada 463 on (10 on).
const Q = (id, item, page, marks) => ({id, item, page, q: `About p. ${page}?`, a: ["One", "Two"], ...(marks ? {marks} : {})});
const QS = [Q("a1", "c3", 35, 2), Q("a2", "c3", 36, 2), Q("a3", "c3", 38, 3), Q("a4", "c3", 41, 1),
  Q("b1", "y1", 463, 2), Q("b2", "y1", 464, 2), Q("b3", "y1", 470, 2), Q("d1", "y2", 1170, 2), Q("d2", "y2", 1175, 4)];
function phone(today, study = {}, qs = QS) {
  const h = load({today, state: state({}, {study: {log: {}, q: {}, pauses: [], qa: {}, ...study}})});
  h.run(`StudyQ.status = "ready"; StudyQ.list = studyqAccept({q: ${JSON.stringify(qs)}})`);
  return h;
}
const no = (d, got = 0) => ({ok: false, d, got}), yes = d => ({ok: true, d});
const ids = (h, expr) => h.val(`(${expr}).map(x => x.id)`);
const tonight = h => ids(h, "quizTonight(studyState().t, Store.state.study)");
const pick = (h, n) => ids(h, `quizPick(getToday(), Store.state.study${n ? ", " + n : ""})`);

// ---- Marks ---------------------------------------------------------------------------------
test("a mark made again on a later day joins the first, which stays as it was", () => {
  const h = phone("2026-10-05", {qa: {a1: no("2026-09-30", .5)}});
  h.run(`Store.setQMark("a1", true, 2)`);
  const s = h.saved().study;
  assert.deepEqual(s.qa.a1, no("2026-09-30", .5));
  assert.deepEqual(s.qr, {a1: [{ok: true, d: "2026-10-05", got: 2}]});
  assert.deepEqual(h.val("studyQMarks(Store.state.study).a1"), {ok: true, d: "2026-10-05", got: 2});
});

test("changed the same day, a mark is replaced, not added", () => {
  const h = phone("2026-10-05", {qa: {a1: no("2026-09-30")}});
  h.run(`Store.setQMark("a2", false, 0); Store.setQMark("a2", true, 2); Store.setQMark("a1", false, 1); Store.setQMark("a1", true, 2)`);
  const s = h.saved().study;
  assert.deepEqual(s.qa.a2, {ok: true, d: "2026-10-05", got: 2});
  assert.deepEqual(s.qr, {a1: [{ok: true, d: "2026-10-05", got: 2}]});
});

test("clearing takes away the newest mark only, and leaves nothing empty behind", () => {
  const h = phone("2026-10-05", {qa: {a1: no("2026-09-30")}, qr: {a1: [no("2026-10-02")]}});
  h.run(`Store.setQMark("a1", true, 2); Store.setQMark("a1", null)`);
  assert.deepEqual(h.saved().study.qr, {a1: [no("2026-10-02")]});
  h.run(`Store.setQMark("a1", null)`);
  assert.equal("qr" in h.saved().study, false);
  h.run(`Store.setQMark("a1", null)`);
  assert.deepEqual(h.saved().study.qa, {});
});

test("a question asked again many times keeps its last six marks and the first", () => {
  const h = phone("2026-10-02", {qa: {a1: no("2026-09-30")}});
  for (let d = 2; d <= 9; d++) { h.setToday(`2026-10-0${d}`); h.run(`Store.setQMark("a1", ${d % 2 === 0})`); }
  const s = h.saved().study;
  assert.deepEqual(s.qr.a1.map(m => m.d.slice(-1)), ["4", "5", "6", "7", "8", "9"]);
  assert.equal(s.qa.a1.d, "2026-09-30");
});

// ---- Tonight ---------------------------------------------------------------------------------
test("tonight asks the questions on tonight's pages", () => {
  assert.deepEqual(tonight(phone("2026-09-30")), ["a1", "a2"]);
  assert.deepEqual(tonight(phone("2026-10-02", {log: {"2026-09-30": 5}})), ["a4"]);
});

test("a short night asks one: from its page when it has one", () => {
  const on = d => ({short: {[d]: true}});
  assert.deepEqual(tonight(phone("2026-09-30", on("2026-09-30"))), ["a1"]);
  // Page 37 has none: one from before instead, the missed one first.
  const s = {log: {"2026-09-30": 2}, qa: {a1: yes("2026-09-30"), a2: no("2026-09-30")}, ...on("2026-10-02")};
  assert.deepEqual(tonight(phone("2026-10-02", s)), ["a2"]);
  // Answered tonight, it's still the one.
  const h = phone("2026-10-02", s);
  h.run(`Store.setQMark("a2", true, 2)`);
  assert.deepEqual(tonight(h), ["a2"]);
  // Nothing to ask from before: none.
  assert.deepEqual(tonight(phone("2026-10-02", {log: {"2026-09-30": 2}, ...on("2026-10-02")}, [])), []);
});

test("a short night picked after one of tonight's was answered keeps that one", () => {
  const h = phone("2026-09-30", {log: {"2026-09-30": 3}});
  h.run(`Store.setQMark("a2", false, 1); Store.setShort(true)`);
  // Its page is p. 35 alone, which still has its own question.
  assert.deepEqual(tonight(h), ["a1"]);
  h.run(`Store.setQMark("a1", true, 2)`);
  assert.deepEqual(tonight(h), ["a1"]);
});

test("answered: on tonight's pages once marked; from before once marked tonight", () => {
  const h = phone("2026-10-02", {log: {"2026-09-30": 2}, qa: {a2: no("2026-09-30"), a3: yes("2026-10-01")}});
  const done = id => h.val(`quizAnswered(StudyQ.list.find(x => x.id === "${id}"), Store.state.study, getToday(), 2)`);
  assert.deepEqual([done("a2"), done("a3"), done("a4")], [false, true, false]);
  h.run(`Store.setQMark("a2", true, 2)`);
  assert.equal(done("a2"), true);
});

// ---- The five --------------------------------------------------------------------------------
const READ = {"2026-09-30": 3, "2026-10-02": 6, "2026-10-04": 10, "2026-10-05": 14, "2026-10-06": 20, "2026-10-07": 30};
test("the five come only from pages read before today", () => {
  const h = phone("2026-10-08", {log: {"2026-09-30": 2, "2026-10-08": 12}});
  assert.deepEqual(pick(h), ["a1", "a2"]);
  assert.deepEqual(pick(phone("2026-10-01")), []);
});

test("missed ones first: the most marks lost, then the longest ago, up to three", () => {
  const qa = {a1: no("2026-10-02", 1.5), a2: no("2026-10-03", 0), a3: no("2026-10-02", 1), b1: no("2026-10-05", 0), b2: yes("2026-10-05")};
  // a1 lost only a quarter of its marks, so it waits behind the others.
  assert.deepEqual(pick(phone("2026-10-08", {log: READ, qa})).slice(0, 3), ["a3", "a2", "b1"]);
});

test("then the longest not asked, from different chapters where it can", () => {
  // a4 was never asked, on a page read 4 Oct; b1 asked 5 Oct; b3 never, read 6 Oct; d1, d2 never, read 7 Oct.
  const qa = {a1: yes("2026-10-01"), a2: yes("2026-10-01"), a3: no("2026-10-02"), b1: yes("2026-10-05"), b2: yes("2026-10-06")};
  // After a3 (chapter 3): Yamada 23, then Yamada 59, then chapter 3 again, oldest first.
  assert.deepEqual(pick(phone("2026-10-08", {log: READ, qa})), ["a3", "b1", "d1", "a1", "a2"]);
});

test("with little else to ask, more missed ones make up the five", () => {
  const qa = Object.fromEntries(QS.map((x, k) => [x.id, no("2026-10-0" + (1 + k % 6))]));
  const h = phone("2026-10-08", {log: READ, qa});
  assert.equal(pick(h).length, 5);
  assert.equal(new Set(pick(h)).size, 5);
});

test("nothing answered today comes up again today", () => {
  const h = phone("2026-10-08", {log: READ, qa: {a1: no("2026-10-02")}});
  assert.equal(pick(h)[0], "a1");
  h.run(`Store.setQMark("a1", false, 0)`);
  assert.equal(pick(h).includes("a1"), false);
});

test("a question got right the second time no longer counts as missed", () => {
  const h = phone("2026-10-09", {log: READ, qa: {a1: no("2026-10-02"), a2: no("2026-10-03")}, qr: {a1: [yes("2026-10-08")]}});
  assert.equal(pick(h)[0], "a2");
  assert.equal(pick(h).indexOf("a1") > 0 || !pick(h).includes("a1"), true);
});

test("the five, once started, stay the same five all day", () => {
  const h = phone("2026-10-08", {log: READ, qa: {a1: no("2026-10-02")}});
  const five = () => h.val(`(f => ({ids: f.qs.map(x => x.id), started: f.started, done: f.done}))(quizFive(getToday(), Store.state.study))`);
  const before = five();
  assert.deepEqual([before.started, before.done, before.ids.length], [false, 0, 5]);
  h.run(`Store.setFive(${JSON.stringify(before.ids)})`);
  h.run(`Store.setQMark("${before.ids[0]}", true, 2)`);
  assert.deepEqual(five(), {ids: before.ids, started: true, done: 1});
  assert.deepEqual(h.saved().study.five, {d: "2026-10-08", ids: before.ids});
  // Tomorrow it's a new five.
  h.setToday("2026-10-15");
  assert.equal(five().started, false);
});

test("why each of the five is there, with its chapters", () => {
  const qa = {a1: no("2026-09-30"), a2: no("2026-09-30"), b1: yes("2026-10-05"), a4: yes("2026-10-02")};
  const h = phone("2026-11-12", {log: READ, qa});
  const mix = h.val(`quizMix(quizPick(getToday(), Store.state.study), Store.state.study, getToday())`);
  assert.deepEqual(mix.map(r => [r.k, r.n, r.items.join(", ")]),
    [["missed", 2, "Esophageal Motility"], ["old", 1, "Nutrition Support"], ["new", 2, "Short Bowel Syndrome, Esophageal Motility"]]);
  assert.equal(mix[1].weeks, 5);
});

// ---- The score and what was saved -------------------------------------------------------------------
test("the score adds up the marks, halves too, and names what was missed", () => {
  const h = phone("2026-09-30", {qa: {a1: no("2026-09-30", 1.5), a2: yes("2026-09-30"), a3: no("2026-09-30", 0)}});
  const sc = h.val(`(r => ({got: r.got, of: r.of, n: r.n, miss: r.missed.map(x => x.id)}))(quizScore(StudyQ.list.slice(0, 4), Store.state.study))`);
  // The one that lost the most comes first; a4 has no mark yet.
  assert.deepEqual(sc, {got: 3.5, of: 7, n: 3, miss: ["a3", "a1"]});
});

test("saved means read back from the phone's storage", () => {
  const h = phone("2026-09-30");
  h.run(`Store.setStudyCursor(3, getToday()); Store.setQMark("a1", true, 2)`);
  assert.deepEqual(h.val(`quizSaved(["a1", "a2"])`), {pages: true, marks: true});
  // The storage is full: nothing written since then is there.
  h.run(`localStorage.setItem = () => { throw new Error("full"); }`);
  h.run(`Store.setQMark("a2", false, 0)`);
  assert.deepEqual(h.val(`quizSaved(["a1", "a2"])`), {pages: true, marks: false});
  assert.deepEqual(h.val(`quizSaved(["a1"])`), {pages: true, marks: true});
  h.run(`Store.setStudyCursor(4, getToday())`);
  assert.equal(h.val(`quizSaved([]).pages`), false);
});

// ---- The steps -----------------------------------------------------------------------------------------
const steps = h => { const r = h.val("quizSteps(studyState())"); return r && {k: r.list.map(x => x.k + (x.done ? "+" : "")), cur: r.cur}; };
test("the night is read, quiz, Anki, and the next one is the first not done", () => {
  const h = phone("2026-09-30");
  assert.deepEqual(steps(h), {k: ["read", "quiz", "anki"], cur: 0});
  h.run(`Store.setStudyCursor(3, getToday())`);
  assert.deepEqual(steps(h), {k: ["read+", "quiz", "anki"], cur: 1});
  h.run(`Store.setQMark("a1", true, 2)`);
  assert.equal(steps(h).cur, 1);
  h.run(`Store.setQMark("a2", false, 0)`);
  assert.deepEqual(steps(h), {k: ["read+", "quiz+", "anki"], cur: 2});
  h.run(`Store.setAnki(true)`);
  assert.deepEqual(steps(h), {k: ["read+", "quiz+", "anki+"], cur: 3});
  h.run(`Store.setAnki(null)`);
  assert.equal("anki" in h.saved().study, false);
});

test("pages with no question make it two steps", () => {
  assert.deepEqual(steps(phone("2026-10-02", {log: {"2026-09-30": 7}})), {k: ["read", "anki"], cur: 0});
  const h = phone("2026-09-30");
  h.run(`StudyQ.status = "none"; StudyQ.list = []`);
  assert.deepEqual(steps(h), {k: ["read", "anki"], cur: 0});
});

test("locked questions keep their step, so the password can be typed there", () => {
  const h = phone("2026-09-30");
  h.run(`StudyQ.status = "locked"; StudyQ.list = []`);
  assert.deepEqual(steps(h).k, ["read", "quiz", "anki"]);
  assert.equal(h.val("quizSteps(studyState()).list[1].locked"), true);
});

test("Anki ticked yesterday doesn't count today", () => {
  assert.deepEqual(steps(phone("2026-10-02", {anki: {d: "2026-10-01", done: true}})).k.slice(-1), ["anki"]);
});

test("a night off has no steps, until something is read anyway", () => {
  const h = phone("2026-10-01", {log: {"2026-09-30": 3}});   // a Thursday
  assert.equal(steps(h), null);
  h.run(`Store.setStudyCursor(6, getToday())`);
  assert.deepEqual(steps(h), {k: ["read+", "quiz", "anki"], cur: 1});
  assert.deepEqual(h.val("quizSteps(studyState()).list[1].qs.map(x => x.id)"), ["a3"]);
  // Skipped after a page: the night is over.
  const g = phone("2026-10-02", {log: {"2026-09-30": 3, "2026-10-02": 4}, pauses: [{a: "2026-10-02", b: "2026-10-02", skip: true}]});
  assert.equal(steps(g), null);
});

test("Stopped somewhere else ends the reading there: the quiz asks only what was read", () => {
  const h = phone("2026-09-30");
  h.run(`Store.setStudyCursor(1, getToday())`);
  assert.equal(steps(h).cur, 0);   // a page in, still reading
  h.run(`Store.setStop(true)`);
  assert.deepEqual(steps(h), {k: ["read+", "quiz", "anki"], cur: 1});
  assert.deepEqual(tonight(h), ["a1"]);
  const t = h.val("studyState().t");
  assert.deepEqual([t.from, t.to, t.n, t.done, t.next.from], [0, 1, 1, true, 1]);
  // The nights ahead start from there, and the reminder says it's done.
  assert.equal(h.val("studyAhead(getToday(), Store.state.study, [])[0].from"), 1);
  assert.equal(h.val("studyBriefNights(getToday(), Store.state.study, [])[0].done"), true);
  // It's for that night only, and needs a page read.
  h.setToday("2026-10-02");
  assert.equal(h.val("studyState().t.done"), false);
  h.setToday("2026-09-30");
  h.run(`Store.setStudyCursor(0, getToday())`);
  assert.equal(h.val("studyState().t.done"), false);
});
