"use strict";
// Study questions: the encrypted file (tools/studyq/build.js), opening it on
// the phone (studyq.js), and the questions on the Study tab. Invented
// questions only; the real ones never enter this repository.
const test = require("node:test");
const assert = require("node:assert/strict");
const {webcrypto} = require("node:crypto");
const {load, state} = require("./harness");
const {validate, encrypt, planItems} = require("../studyq/build.js");

const PW = "test-password-long-enough";
const QS = [
  {id: "c3-1", item: "c3", page: 35, q: "List TWO example questions.", a: ["First", "Second"], marks: 1},
  {id: "c3-2", item: "c3", page: 37, q: "Name one more.", a: ["Third"], marks: 0.5},
  {id: "c3-3", item: "c3", page: 40, q: "A question for a later night.", a: ["Later"]},
];
const withStudy = (log = {}, extra = {}) => state({}, {study: {log, q: {}, pauses: [], qa: {}, ...extra}});
// A phone with the question file on the site, optionally a saved password.
async function phone(today, st, {pw = null, file = encrypt({v: 1, q: QS}, PW, {iter: 1000})} = {}) {
  const h = load({today, state: st});
  h.ctx.crypto = webcrypto;
  h.ctx.TextEncoder = TextEncoder;
  h.ctx.fetch = async () => file ? {ok: true, json: async () => file} : {ok: false};
  if (pw) h.run(`localStorage.setItem("gi-studyq-v1", ${JSON.stringify(JSON.stringify({pw}))})`);
  await h.run("studyqInit()");
  h.click("tab", {page: "study"});
  return h;
}

test("validation: unknown item, page outside its item, duplicate id, no answer", () => {
  const items = planItems();
  assert.deepEqual(validate(QS, items), []);
  // A Yamada reading is an item like any other, checked against its own pages.
  assert.deepEqual(validate([{id: "y1-1", item: "y1", page: 466, q: "?", a: ["a"]}], items), []);
  assert.match(validate([{id: "y1-2", item: "y1", page: 475, q: "?", a: ["a"]}], items)[0], /outside y1 \(pp\. 463-474\)/);
  const bad = validate([
    {id: "x1", item: "c99", page: 35, q: "?", a: ["a"]},
    {id: "x2", item: "c3", page: 50, q: "?", a: ["a"]},
    {id: "x2", item: "c3", page: 36, q: "?", a: ["a"]},
    {id: "x3", item: "c3", page: 36, q: "?", a: []},
  ], items);
  assert.equal(bad.length, 4, bad.join("\n"));
  assert.match(bad[0], /unknown item/);
  assert.match(bad[1], /outside c3 \(pp\. 35-44\)/);
  assert.match(bad[2], /duplicate id/);
  assert.match(bad[3], /model answer/);
});

// ---- Parts: split when shown, never in the file ----------------------------------------------
test("a question splits into how it starts and its lettered parts", () => {
  const h = load({today: "2026-09-30"}), of = q => h.val(`studyqParts(${JSON.stringify(q)})`);
  assert.deepEqual(of("A sample case. (a) Name the test. (b) Give TWO causes? (c) 2 doses of what?"),
    {stem: "A sample case.", parts: [{k: "a", t: "Name the test."}, {k: "b", t: "Give TWO causes?"}, {k: "c", t: "2 doses of what?"}]});
  // Parts in the middle of a sentence split the same way, with every word kept.
  assert.deepEqual(of("For the sample, give (a) the dose, (b) the route and (c) the length."),
    {stem: "For the sample, give", parts: [{k: "a", t: "the dose,"}, {k: "b", t: "the route and"}, {k: "c", t: "the length."}]});
});

test("a letter mentioned inside a sentence doesn't start a line", () => {
  const h = load({today: "2026-09-30"}), of = q => h.val(`studyqParts(${JSON.stringify(q)})`);
  assert.deepEqual(of("A sample case. (a) Name the test. (b) If (a) is normal, what next? (c) Why? For (a), which sample comes first?").parts.map(p => p.t),
    ["Name the test.", "If (a) is normal, what next?", "Why? For (a), which sample comes first?"]);
  // The next letter in turn, but only pointed at.
  assert.deepEqual(of("A case. (a) One. (b) Two. After (c), what?").parts.map(p => p.k), ["a", "b"]);
  // One letter alone, or none: no parts.
  for (const q of ["Look at (a) only.", "Which vitamin (b) is it?", "No letters here."]) assert.deepEqual(of(q), {stem: q, parts: []});
});

test("an answer keeps each part's lines together, and those with no letter last", () => {
  const h = load({today: "2026-09-30"}), of = a => h.val(`studyqPoints({a: ${JSON.stringify(a)}})`);
  assert.deepEqual(of(["(a) One", "(b) Two", "Any order", "(c) Three", "(a) One more", "(c) Three more", "Half marks"]),
    ["(a) One", "(a) One more", "(b) Two", "(c) Three", "(c) Three more", "Any order", "Half marks"]);
  assert.deepEqual(of(["Second", "First"]), ["Second", "First"]);
});

test("the file holds only ciphertext", () => {
  const f = encrypt({v: 1, q: QS}, PW, {iter: 1000});
  assert.deepEqual(Object.keys(f).sort(), ["ct", "iter", "iv", "kdf", "salt", "v"]);
  assert.doesNotMatch(JSON.stringify(f), /example questions/);
});

test("locked until the password is typed; then the phone remembers it", async () => {
  const h = await phone("2026-09-30");
  assert.equal(h.val("StudyQ.status"), "locked");
  assert.match(h.html(), /Tonight's questions are locked/);
  assert.equal(await h.run(`studyqUnlock("wrong-password-123")`), false);
  assert.equal(h.val("StudyQ.err"), "That password didn't open the questions. Check it and try again.");
  assert.equal(await h.run(`studyqUnlock(${JSON.stringify(PW)})`), true);
  assert.equal(JSON.parse(h.store.get("gi-studyq-v1")).pw, PW);
  h.run("render()");
  assert.match(h.html(), /<b>Quiz<\/b><em>2 questions on those pages<\/em>/);
  // The password is never in the backup.
  assert.doesNotMatch(h.val("Store.exportJSON()"), new RegExp(PW));
});

test("tonight's quiz waits until the pages are read, and asks only tonight's pages", async () => {
  const h = await phone("2026-09-30", undefined, {pw: PW});
  assert.equal(h.val("StudyQ.status"), "ready");
  assert.match(h.html(), /<b>Quiz<\/b><em>2 questions on those pages<\/em>/);
  assert.doesNotMatch(h.html(), /List TWO example questions\./);   // not seen before reading
  h.click("studydone");
  assert.match(h.html(), /List TWO example questions\./);
  h.click("quizmark", {id: "c3-1", ok: "1"});
  assert.match(h.html(), /Name one more\./);
  h.click("quizmark", {id: "c3-2", ok: "1"});
  assert.match(h.html(), /Tonight's done/);   // p. 40 is a later night
  assert.doesNotMatch(h.html(), /A question for a later night/);
});

test("Week's card says how many questions come after the pages", async () => {
  const h = await phone("2026-09-30", undefined, {pw: PW});
  h.click("tab", {page: "week"});
  assert.match(h.html(), /2 questions after · Mayo 3 · Esophageal Motility/);
  h.run(`StudyQ.list = StudyQ.list.slice(0, 1); render()`);
  assert.match(h.html(), /"sc-sub">1 question after · Mayo 3/);
});

test("with the pages already read, the quiz is the next step", async () => {
  const h = await phone("2026-09-30", withStudy({"2026-09-30": 4}), {pw: PW});
  assert.match(h.html(), /data-action="quizstart">Start the quiz</);
  h.click("quizstart");
  assert.match(h.html(), /List TWO example questions\./);
});

test("the 20:00 reminder puts the questions after the pages", async () => {
  const h = await phone("2026-09-30", undefined, {pw: PW});
  h.setNow("2026-09-30T20:00");
  const n = h.val(`noticeFor({kind: "study", t: callNow()}, remindBrief(callNow()), callNow())`);
  assert.equal(n.body, "Mayo 3 · Esophageal Motility. 3 pages, then 2 questions.");
});

test("in the list: Show answer, then Got it or Missed; tapping the same mark clears it", async () => {
  const h = await phone("2026-09-30", withStudy({"2026-09-30": 3}), {pw: PW});
  h.click("quizall");
  assert.doesNotMatch(h.html(), /<li>First<\/li>/);
  h.click("studyreveal", {id: "c3-1"});
  assert.match(h.html(), /<li>First<\/li><li>Second<\/li>/);
  h.click("studymark", {id: "c3-1", ok: "0"});
  assert.equal(h.saved().study.qa["c3-1"].ok, false);
  h.click("studymark", {id: "c3-1", ok: "0"});
  assert.equal(h.saved().study.qa["c3-1"], undefined);
});

test("the bank lists questions on pages already read, with missed counts", async () => {
  const h = await phone("2026-10-05", withStudy({"2026-10-02": 6}, {qa: {"c3-1": {ok: false, d: "2026-09-30"}, "c3-2": {ok: true, d: "2026-09-30"}}}), {pw: PW});
  h.click("studytab", {tab: "p"});
  const html = h.html();
  assert.match(html, /<h2>Question bank<\/h2><span class="mono"><b>2<\/b>\/3 answered · 1 missed<\/span>/);
  h.click("studybank", {id: "c3"});
  h.click("studybankfilter", {f: "missed"});
  assert.match(h.html(), /List TWO example questions\./);
  assert.doesNotMatch(h.html().slice(h.html().indexOf("studysheet")), /Name one more\./);
});

test("Not tonight moves tonight's pages and questions to the next reading night, with undo", async () => {
  const h = await phone("2026-09-30", undefined, {pw: PW});
  h.click("studyskip");
  assert.deepEqual(h.saved().study.pauses, [{a: "2026-09-30", b: "2026-09-30", skip: true}]);
  assert.match(h.html(), /Skipped tonight\./);
  assert.match(h.html(), /Next reading night · Fri 2 Oct · pp\. 35–/);
  assert.match(h.html(), /Tonight's pages and questions move to the next reading night\./);
  assert.doesNotMatch(h.html(), /class="prow"/);   // not listed as a pause
  h.click("studyunskip");
  assert.deepEqual(h.saved().study.pauses, []);
  assert.match(h.html(), /<b>Quiz<\/b><em>2 questions on those pages<\/em>/);
});

test("a question on a page number two books share lands in its own reading", async () => {
  // Printed p. 466 is in Mayo's Gallstones chapter and in Yamada's Nutrition Support.
  const qs = [
    {id: "g-1", item: "c40", page: 466, q: "A gallstones question.", a: ["Mayo"]},
    {id: "n-1", item: "y1", page: 466, q: "A nutrition question.", a: ["Yamada"]},
  ];
  const h = await phone("2026-10-06", withStudy({"2026-10-05": 13}), {pw: PW, file: encrypt({v: 1, q: qs}, PW, {iter: 1000})});
  assert.deepEqual(h.val("StudyQ.list.map(x => [x.id, x.i])"), [["n-1", 13], ["g-1", h.val("studyItemStart(STUDY_BY_ID.c40)") + 11]]);
  // Tonight is Yamada pp. 466-468: only the nutrition question is asked.
  h.click("studydone");
  assert.match(h.html(), /1 of 1/);
  assert.match(h.html(), /A nutrition question\./);
  assert.doesNotMatch(h.html(), /A gallstones question\./);
});

test("no question file yet: no card, no lock", async () => {
  const h = await phone("2026-09-30", undefined, {file: null});
  assert.equal(h.val("StudyQ.status"), "none");
  assert.doesNotMatch(h.html(), /<b>Quiz<\/b>|locked/);
});
