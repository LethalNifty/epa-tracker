"use strict";
// Study, one step at a time (study-view.js, quiz-view.js): tonight's three
// steps, the quiz full screen, the finish screen, the five on a night off.
// Invented questions only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

const Q = (id, item, page, marks, q) => ({id, item, page, q: q || `The patient on p. ${page} is stable. What is next for p. ${page}?`, a: ["One", "Two"], ...(marks ? {marks} : {})});
const QS = [Q("a1", "c3", 35, 1), Q("a2", "c3", 36, 3), Q("a3", "c3", 38, 2), Q("a4", "c3", 41, 2),
  Q("b1", "y1", 463, 2), Q("b2", "y1", 464, 2), Q("b3", "y1", 470, 2), Q("d1", "y2", 1170, 2)];
function phone(today, study = {}, qs = QS) {
  const h = load({today, state: state({}, {study: {log: {}, q: {}, pauses: [], qa: {}, ...study}})});
  h.run(`StudyQ.status = ${qs ? '"ready"' : '"none"'}; StudyQ.list = studyqAccept({q: ${JSON.stringify(qs || [])}})`);
  h.click("tab", {page: "study"});
  return h;
}
// What's on top: the quiz or finish screen alone, or the page alone.
const up = h => { const m = /<section class="qzup[\s\S]*?<\/section>/.exec(h.html()); return m ? m[0] : null; };
const page = h => h.html().replace(/<section class="qzup[\s\S]*?<\/section>/, "");
const words = s => s.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const no = (d, got = 0) => ({ok: false, d, got}), yes = d => ({ok: true, d});
const WED = "2026-09-30";

// ---- 5: one next step --------------------------------------------------------------------------
test("Study opens on three steps, with one big button for the one you're on", () => {
  const h = phone(WED), html = h.html();
  assert.match(html, /<span>Tonight · Wed 30 Sep<\/span><span>Step 1 of 3<\/span>/);
  assert.match(html, /<li class="qzst cur">[\s\S]*?<b>Read<\/b>[\s\S]*?35–37/);
  assert.match(html, /<li class="qzst todo">[\s\S]*?<b>Quiz<\/b><em>2 questions on those pages<\/em>/);
  assert.match(html, /<li class="qzst todo">[\s\S]*?<b>Anki<\/b><em>Your reviews, in the Anki app<\/em>/);
  assert.equal((html.match(/class="btn flu qzgo"/g) || []).length, 1);
  assert.match(html, /<button class="btn flu qzgo" data-action="studydone"><span>Done, then the quiz<small>Saves through Mayo p\. 37<\/small><\/span><\/button>/);
  // Not a word of the questions before the pages are read.
  assert.doesNotMatch(html, /The patient on p\./);
});

test("each step folds to a line once it's done, and the button moves on", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizclose");
  let html = page(h);
  assert.match(html, /<span>Step 2 of 3<\/span>/);
  assert.match(html, /<li class="qzst done">[\s\S]*?<b>Read<\/b><em>pp\. 35–37, Esophageal Motility<\/em>/);
  assert.match(html, /<button class="btn flu qzgo" data-action="quizstart">Start the quiz<\/button>/);
  h.run(`Store.setQMark("a1", true); render()`);
  html = page(h);
  assert.match(html, /<b>Quiz<\/b><em>1 of 2 answered<\/em>/);
  assert.match(html, />Carry on with the quiz<\/button>/);
  h.run(`Store.setQMark("a2", false, 1.5); render()`);
  html = page(h);
  assert.match(html, /<span>Step 3 of 3<\/span>/);
  assert.match(html, /<b>Quiz<\/b><em>2\.5 of 4 marks<\/em>/);
  assert.match(html, /<a class="btn flu qzgo" href="anki:\/\/" data-action="quizanki">Open Anki<\/a>/);
});

test("the Anki step is your own tick, whether or not the app opened", () => {
  const h = phone(WED, {log: {[WED]: 3}, qa: {a1: yes(WED), a2: yes(WED)}});
  assert.match(page(h), /data-action="quizankidone">Already done<\/button>/);
  h.click("quizanki");
  assert.deepEqual(h.saved().study.anki, {d: WED, done: false});
  h.run("render()");
  assert.match(page(h), /<button class="btn flu qzgo" data-action="quizankidone">[\s\S]*?Done with Anki<\/button>/);
  assert.match(page(h), /<a class="textbtn" href="anki:\/\/" data-action="quizanki">Open Anki again<\/a>/);
  h.click("quizankidone");
  assert.deepEqual(h.saved().study.anki, {d: WED, done: true});
  const html = page(h);
  assert.match(html, /<span>Tonight · Wed 30 Sep<\/span><span>Done<\/span>/);
  assert.doesNotMatch(html, /qzgo/);
  assert.match(html, /Next: <b>Fri 2 Oct, pp\. 38–40<\/b>/);
  // Ticked by mistake: tapping its line takes the tick off.
  h.click("quizankidone");
  assert.equal(h.saved().study.anki, undefined);
});

test("Anki didn't open: a line says how, and nothing waits for it", () => {
  const h = phone(WED, {log: {[WED]: 3}, qa: {a1: yes(WED), a2: yes(WED)}});
  h.run(`Store.setAnki(false); quizAnkiStuck = true; render()`);
  assert.match(page(h), /If Anki didn't open, open it from your Home Screen, then tick it off here\./);
  h.click("quizankidone");
  assert.doesNotMatch(h.html(), /Anki didn't open/);
});

test("with no questions on tonight's pages there are two steps, and Done goes to the finish", () => {
  const h = phone("2026-10-02", {log: {[WED]: 7}});
  assert.match(h.html(), /<span>Step 1 of 2<\/span>/);
  assert.match(h.html(), /<span>Done<small>Saves through Mayo p\. 44<\/small><\/span>/);
  h.click("studydone");
  assert.match(up(h), /<b>Quiz<\/b><em>No questions on these pages<\/em>/);
});

test("Stopped somewhere else on fewer pages ends the reading there", () => {
  const h = phone(WED);
  h.click("studystop"); h.click("studypick", {i: "1"}); h.click("studysave");
  assert.deepEqual([h.saved().study.log, h.saved().study.stop], [{[WED]: 1}, WED]);
  assert.match(page(h), /<b>Read<\/b><em>p\. 35, Esophageal Motility<\/em>/);
  assert.match(page(h), /<b>Quiz<\/b><em>1 question on that page<\/em>/);
  // Undo takes both back.
  h.click("undo");
  assert.deepEqual([h.saved().study.log, h.saved().study.stop], [{}, undefined]);
  // Further than tonight's pages is simply done.
  h.click("studystop"); h.click("studypick", {i: "5"}); h.click("studysave");
  assert.equal(h.saved().study.stop, undefined);
  assert.match(page(h), /<b>Read<\/b><em>pp\. 35–39, Esophageal Motility<\/em>/);
});

test("the quiz as a list says which book each page is in", () => {
  const h = phone("2026-10-05", {log: {"2026-10-02": 9, "2026-10-05": 12}, short: {"2026-10-05": false}});
  h.click("quizall");
  assert.match(words(h.html()), /Tonight's quiz[\s\S]*2 marks Yamada p\. 463/);
});

test("guidelines, pearls and the block's nights fold into rows under the steps", () => {
  const h = phone(WED);
  let html = page(h);
  assert.match(html, /<h2>This week<\/h2>/);
  assert.doesNotMatch(html, /<h2>Nights<\/h2>/);
  h.click("quizfold", {k: "nights"});
  html = page(h);
  assert.match(html, /<h2>Nights<\/h2>/);
  assert.equal((html.match(/class="ng k-/g) || []).length, 35);
  h.click("quizfold", {k: "nights"});
  assert.doesNotMatch(page(h), /<h2>Nights<\/h2>/);
  assert.match(html, /<button class="qzrow" data-action="pearlsopen">/);
});

test("the week shows ticks and nights off, and never a night missed", () => {
  // Read Mon and Wed; Tue missed; today is Sat 10 Oct.
  const h = phone("2026-10-10", {log: {"2026-10-04": 5, "2026-10-05": 8, "2026-10-07": 9}, short: {"2026-10-07": true}});
  const wk = /<section class="sec qzwk">[\s\S]*?<\/section>/.exec(page(h))[0];
  assert.match(wk, /2 nights read/);
  assert.equal((wk.match(/class="qzd read"/g) || []).length, 2);   // a short night's tick is the same
  assert.match(words(wk), /T Off/);
  assert.doesNotMatch(wk, /miss|short|behind/i);
  // Nothing read yet this week: no count.
  assert.doesNotMatch(page(phone("2026-10-05", {log: {"2026-10-04": 5}})), /nights? read/);
});

// ---- 2: one question at a time ------------------------------------------------------------------
test("Done saves the pages and opens the quiz on its first question, full screen", () => {
  const h = phone(WED);
  h.click("studydone");
  assert.deepEqual(h.saved().study.log, {[WED]: 3});
  const q = up(h);
  assert.match(q, /role="dialog" aria-modal="true"/);
  assert.match(words(q), /1 of 2/);
  assert.match(q, /Saved through Mayo p\. 37/);
  assert.match(q, /The patient on p\. 35 is stable\. What is next for p\. 35\?/);
  assert.doesNotMatch(q, /p\. 36/);   // one at a time
  assert.doesNotMatch(q, /<li>|Got it|Missed/);
  assert.match(q, /data-action="quizshow">Show answer<\/button>/);
});

test("Undo on the saved line puts the bookmark back and closes the quiz", () => {
  const h = phone(WED, {log: {}});
  h.click("studydone"); h.click("quizunread");
  assert.deepEqual(h.saved().study.log, {});
  assert.equal(up(h), null);
  assert.match(page(h), /<span>Step 1 of 3<\/span>/);
});

test("Show answer, then Missed or Got it: saved at once, and the next question is up", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizshow");
  let q = up(h);
  assert.match(q, /<span>One<\/span><\/li><li>[\s\S]*?<span>Two<\/span>/);
  assert.match(q, /Mayo p\. 35/);
  assert.match(q, /data-action="quizmark" data-id="a1" data-ok="0">[\s\S]*?Missed<\/button><button[^>]*data-action="quizmark" data-id="a1" data-ok="1">[\s\S]*?Got it<\/button>/);
  assert.doesNotMatch(q, /part marks/);   // worth one mark
  h.click("quizmark", {id: "a1", ok: "1"});
  assert.deepEqual(h.saved().study.qa, {a1: {ok: true, d: WED}});
  q = up(h);
  assert.match(words(q), /2 of 2/);
  assert.match(q, /next for p\. 36\?/);
  assert.doesNotMatch(q, /Saved through|<span>One<\/span>/);
});

test("a question worth several marks has a row of part marks above Missed and Got it", () => {
  const h = phone(WED, {log: {[WED]: 3}, qa: {a1: yes(WED)}});
  h.click("quizstart"); h.click("quizshow");
  const q = up(h);
  assert.match(q, /<span>Or part marks<\/span><span>of 3<\/span>/);
  assert.deepEqual([...q.matchAll(/class="qzpart"[^>]*data-got="([^"]+)"/g)].map(m => m[1]), ["0.5", "1", "1.5", "2", "2.5"]);
  h.click("quizmark", {id: "a2", got: "1.5"});
  assert.deepEqual(h.saved().study.qa.a2, {ok: false, d: WED, got: 1.5});
  // Missed is none of them, Got it all.
  h.click("quizundo"); h.click("quizmark", {id: "a2", ok: "0"});
  assert.deepEqual(h.saved().study.qa.a2, {ok: false, d: WED, got: 0});
  h.click("quizundo"); h.click("quizmark", {id: "a2", ok: "1"});
  assert.deepEqual(h.saved().study.qa.a2, {ok: true, d: WED, got: 3});
});

test("Undo goes back a question and takes its mark away, from the finish screen too", () => {
  const h = phone(WED);
  h.click("studydone");
  assert.doesNotMatch(up(h), /quizundo/);
  h.click("quizmark", {id: "a1", ok: "1"}); h.click("quizmark", {id: "a2", ok: "0"});
  assert.match(up(h), /Tonight's done/);
  h.click("quizundo");
  assert.match(up(h), /next for p\. 36\?/);
  assert.deepEqual(Object.keys(h.saved().study.qa), ["a1"]);
  h.click("quizundo");
  assert.match(up(h), /next for p\. 35\?/);
  assert.deepEqual(h.saved().study.qa, {});
});

test("closed part-way, it carries on at the first question without a mark", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "0"}); h.click("quizclose");
  assert.equal(up(h), null);
  const g = load({today: WED, state: h.saved()});   // the phone closed GI Hub
  g.run(`StudyQ.status = "ready"; StudyQ.list = studyqAccept({q: ${JSON.stringify(QS)}})`);
  g.click("tab", {page: "study"}); g.click("quizstart");
  assert.match(words(up(g)), /2 of 2/);
  assert.match(up(g), /next for p\. 36\?/);
});

test("nothing redraws under the quiz, and a tapped reminder closes it", () => {
  const h = phone(WED);
  h.click("studydone");
  assert.equal(h.val("anySheet()"), true);
  assert.equal(h.run("quietRedraw()"), false);
  h.run("closeSheets(); render()");
  assert.equal(up(h), null);
});

test("long questions step down in size, and again once the answer is up; a short one keeps its size", () => {
  const size = (q, a) => { const h = phone(WED, {}, [{id: "l", item: "c3", page: 35, q, a, marks: 2}]);
    h.click("studydone"); const before = /class="qzq (s\d)"/.exec(up(h))[1]; h.click("quizshow");
    return [before, /class="qzq (s\d)"/.exec(up(h))[1], /class="qza (s\d)"/.exec(up(h))[1]]; };
  assert.deepEqual(size("Short?", ["Yes"]), ["s1", "s1", "s1"]);
  assert.deepEqual(size("Short?", Array(5).fill("y".repeat(60))), ["s1", "s2", "s2"]);
  assert.deepEqual(size("x".repeat(200) + "?", Array(5).fill("y".repeat(60))), ["s3", "s4", "s2"]);
  assert.deepEqual(size("x".repeat(440) + "?", Array(8).fill("y".repeat(80))), ["s4", "s5", "s3"]);
});

const PARTS = {id: "p1", item: "c3", page: 35, marks: 3, q: "A sample case. (a) Name the test. (b) Give TWO causes. (c) What next?",
  a: ["(a) The test", "(b) A cause", "(c) The next step", "(a) Or this test", "Any order"]};
const LINES = '<ol class="qpt"><li><b>(a)</b><span>Name the test.</span></li><li><b>(b)</b><span>Give TWO causes.</span></li><li><b>(c)</b><span>What next?</span></li></ol>';
const ORDER = "(a) The test (a) Or this test (b) A cause (c) The next step Any order";
test("a question with parts puts each on its own line, and its answer follows the same order", () => {
  const h = phone(WED, {}, [PARTS]);
  h.click("studydone");
  assert.ok(up(h).includes("<h2>A sample case.</h2>" + LINES), up(h));
  h.click("quizshow");
  assert.equal(words(/<ul class="qza[\s\S]*?<\/ul>/.exec(up(h))[0]), ORDER);
  // The list shows it the same way, answered or not, and the question itself is untouched.
  h.click("quizmark", {id: "p1", got: "1"}); h.click("quizall");
  const list = page(h);
  assert.ok(list.includes("<p>A sample case.</p>" + LINES), list.slice(-3000));
  assert.equal(words(/<ul class="qi-a[\s\S]*?<\/ul>/.exec(list)[0]), ORDER);
  assert.deepEqual(h.val("StudyQ.list[0].a"), PARTS.a);
});

test("a question with no parts is one paragraph, as before", () => {
  const h = phone(WED);
  h.click("studydone");
  assert.match(up(h), /<h2>The patient on p\. 35 is stable\. What is next for p\. 35\?<\/h2>/);
  assert.doesNotMatch(up(h), /qpt/);
});

// ---- 6: the finish ------------------------------------------------------------------------------------
test("worth another look names a question with parts by how it starts, not by its last part", () => {
  const look = q => { const h = phone(WED, {}, [{...PARTS, q}]); h.click("studydone"); h.click("quizmark", {id: "p1", ok: "0"});
    return words(/<button class="card qzagain"[\s\S]*?<\/button>/.exec(up(h))[0]); };
  assert.equal(look(PARTS.q), "Worth another look Mayo p. 35 A sample case.");
  // Parts that finish its first sentence: from the start, cut to two lines on screen.
  assert.equal(look("For the sample, give (a) the dose and (b) the route."), "Worth another look Mayo p. 35 For the sample, give (a) the dose and (b) the route.");
});

test("the last mark opens a finish screen that says what was saved and what's next", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "1"}); h.click("quizmark", {id: "a2", got: "1.5"});
  const f = up(h), w = words(f);
  assert.match(w, /Tonight's done/);
  assert.match(f, /<b>Pages saved<\/b><em>Read through Mayo p\. 37<\/em>/);
  assert.match(f, /<b>Quiz saved<\/b><em>2\.5 of 4 marks<\/em>/);
  assert.match(f, /<b>Finish date<\/b><em>Still [A-Z][a-z]{2} \d+<\/em>/);
  // Which book, too: p. 466 could be Mayo's or Yamada's.
  assert.match(w, /Worth another look Mayo p\. 36 What is next for p\. 36\?/);
  assert.doesNotMatch(w, /The patient/);   // just the ask
  assert.match(f, /<a class="btn flu" href="anki:\/\/" data-action="quizanki">Open Anki<\/a>/);
  assert.match(f, /data-action="quizclose">Close<\/button>/);
  assert.match(w, /Next: Fri 2 Oct, pp\. 38–40/);
  // It stays: nothing but a tap closes it.
  h.run("quietRedraw(); render()");
  assert.match(up(h), /Tonight's done/);
  h.click("quizclose");
  assert.equal(up(h), null);
  assert.match(page(h), /<span>Step 3 of 3<\/span>/);
});

test("nothing missed: no list to look at again", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "1"}); h.click("quizmark", {id: "a2", ok: "1"});
  assert.doesNotMatch(up(h), /Worth another look/);
});

test("closing it goes back to the top of Study, where the next step is", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "1"}); h.click("quizmark", {id: "a2", ok: "1"});
  h.run("var went = []; window.scrollTo = (x, y) => went.push(y);");
  h.click("quizclose");
  assert.deepEqual(h.val("went"), [0]);
  // A tap on the page itself leaves it where it is.
  h.click("quizfold", {k: "nights"});
  assert.deepEqual(h.val("went"), [0]);
});

test("if the phone didn't keep something, the finish says which, and tries again", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "1"});
  h.run(`var kept = localStorage.setItem; localStorage.setItem = () => { throw new Error("full"); }`);
  h.click("quizmark", {id: "a2", ok: "1"});
  let f = up(h);
  assert.match(f, /<h2[^>]*>Not all of it saved<\/h2>/);
  assert.match(f, /<b>Pages saved<\/b>/);
  assert.match(f, /<li class="bad">[\s\S]*?<b>Quiz not saved<\/b><em>1 of 2 answers are only on this screen<\/em>/);
  assert.doesNotMatch(f, /Tonight's done/);
  h.click("quizretry");
  assert.match(up(h), /Not all of it saved/);
  h.run("localStorage.setItem = kept");
  h.click("quizretry");
  f = up(h);
  assert.match(f, /Tonight's done/);
  assert.match(f, /<b>Quiz saved<\/b>/);
  assert.equal(h.val("Store.persistFailed"), false);
  assert.equal(h.saved().study.qa.a2.ok, true);
});

test("the whole list can be opened from the finish, and a mark changed there", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "1"}); h.click("quizmark", {id: "a2", got: "1.5"});
  h.click("quizall");
  const s = h.html().slice(h.html().indexOf("studysheet"));
  assert.match(s, /<b>Tonight's quiz<\/b>/);
  assert.match(s, /next for p\. 35\?[\s\S]*next for p\. 36\?/);
  h.click("studymark", {id: "a2", got: "3"});
  h.click("studyclose");
  assert.match(up(h), /<em>4 of 4 marks<\/em>/);
});

test("the pages can be changed from the finish", () => {
  const h = phone(WED);
  h.click("studydone"); h.click("quizmark", {id: "a1", ok: "1"}); h.click("quizmark", {id: "a2", ok: "1"});
  assert.match(up(h), /<button data-action="studystop">[\s\S]*?Pages saved/);
  h.click("studystop"); h.click("studypick", {i: "4"}); h.click("studysave");
  assert.match(up(h), /Read through Mayo p\. 38/);
});

test("more read than planned brings the finish nearer, and says so", () => {
  const h = phone(WED, {}, []);
  h.click("studystop"); h.click("studypick", {i: "9"}); h.click("studysave"); h.click("quizfin");
  assert.match(up(h), /<b>Finish date<\/b><em>[A-Z][a-z]{2} \d+, \d+ days? sooner<\/em>/);
});

// ---- 3: a short night -----------------------------------------------------------------------------------
test("Full night or Short night sits on top, and changes tonight everywhere", () => {
  const h = phone(WED);
  assert.match(page(h), /<button class="on" data-action="quizfull" aria-pressed="true">Full night<small>3 pages<\/small><\/button><button data-action="quizshort" aria-pressed="false">Short night<small>1 page, 1 question<\/small><\/button>/);
  h.click("quizshort");
  const html = page(h);
  assert.deepEqual(h.saved().study.short, {[WED]: true});
  assert.match(html, /<b>35<\/b>/);
  assert.match(html, /Done, then the question<small>Saves through Mayo p\. 35<\/small>/);
  assert.match(html, /A short night counts like any other\. (It moves your finish from [A-Z][a-z]{2} \d+ to [A-Z][a-z]{2} \d+|Your finish stays [A-Z][a-z]{2} \d+)\./);
  // The date is said once: not again at the foot.
  assert.doesNotMatch(html, /<span class="ok">Finish/);
  h.click("tab", {page: "week"});
  assert.match(h.html(), /<b>p\. 35<\/b><span class="sc-sub">Short night · 1 question after/);
  h.click("tab", {page: "study"}); h.click("quizfull");
  assert.match(page(h), /35–37/);
  assert.match(page(h), /<span class="ok">Finish/);
});

test("one page and one question finish a short night with the same screen and tick", () => {
  const h = phone(WED, {short: {[WED]: true}});
  h.click("studydone");
  assert.match(words(up(h)), /1 of 1/);
  h.click("quizmark", {id: "a1", ok: "1"});
  assert.match(up(h), /Tonight's done/);
  assert.doesNotMatch(words(up(h)), /short/i);
  h.click("quizclose");
  assert.match(page(h), /class="qzd read today"/);
});

test("after three missed nights Short is picked for you, kindly, and saved with Done", () => {
  const h = phone("2026-10-06", {log: {"2026-10-02": 3}});
  assert.match(page(h), /<button class="on" data-action="quizshort" aria-pressed="true">/);
  assert.match(page(h), /A short one to get going again\. It counts like any other night/);
  assert.doesNotMatch(page(h), /missed|behind/i);
  h.click("studydone");
  assert.deepEqual(h.saved().study.short, {"2026-10-06": true});
  assert.deepEqual(h.saved().study.log["2026-10-06"], 4);
});

test("the switch is gone once the reading is done", () => {
  assert.doesNotMatch(page(phone(WED, {log: {[WED]: 3}})), /quizshort/);
});

test("the reminder on a short night asks for one page and one question", () => {
  const h = phone(WED, {short: {[WED]: true}});
  h.setNow(`${WED}T20:00`);
  const n = h.val(`noticeFor({kind: "study", t: callNow()}, remindBrief(callNow()), callNow())`);
  assert.deepEqual([n.title, n.body], ["Tonight: p. 35", "Mayo 3 · Esophageal Motility. 1 page, then 1 question."]);
});

// ---- 1: five quick questions --------------------------------------------------------------------------------
const THU = "2026-10-08", READ = {"2026-09-30": 3, "2026-10-02": 6, "2026-10-04": 10, "2026-10-05": 14, "2026-10-06": 20, "2026-10-07": 30};
test("a night off offers five quick questions, and says why each is there", () => {
  const h = phone(THU, {log: READ, qa: {a1: no("2026-10-02"), a2: no("2026-10-02"), b1: yes("2026-10-05")}}), html = page(h), w = words(html);
  assert.match(html, /<h2 class="qzbig">Five quick questions<\/h2>/);
  assert.match(w, /A few minutes, from pages you've already read\. No book needed\./);
  assert.match(html, /<li class="missed"><i>2<\/i><span><b>You missed these<\/b><em>Esophageal Motility<\/em>/);
  assert.match(html, /<b>Not asked yet<\/b>/);
  assert.match(html, /<button class="btn flu qzgo" data-action="quizfive">Start<\/button>/);
  assert.match(w, /Thursday: soccer night\. Next pages: Fri 9 Oct, /);
  assert.doesNotMatch(w, /waiting|behind|overdue|due\b/i);
  h.click("tab", {page: "week"});
  assert.match(h.html(), /Night off<\/b><span class="sc-sub">Five quick questions, if you like/);
});

test("the five run on the same screens, keep first marks, and finish with what was saved", () => {
  const h = phone(THU, {log: READ, qa: {a1: no("2026-10-02")}});
  h.click("quizfive");
  assert.equal(h.saved().study.five.ids.length, 5);
  assert.match(words(up(h)), /1 of 5/);
  assert.match(up(h), /next for p\. 35\?/);
  h.click("quizmark", {id: "a1", ok: "1"});
  assert.deepEqual([h.saved().study.qa.a1, h.saved().study.qr.a1], [no("2026-10-02"), [{ok: true, d: THU}]]);
  h.click("quizclose");
  assert.match(page(h), /1 of 5 answered/);
  assert.match(page(h), /data-action="quizfive">Carry on<\/button>/);
  h.click("quizfive");
  assert.match(words(up(h)), /2 of 5/);
  for (const id of h.saved().study.five.ids.slice(1)) h.click("quizmark", {id, ok: "0"});
  const f = words(up(h));
  assert.match(f, /Five done/);
  assert.match(f, /Answers saved 1 of \d+ marks/);
  assert.match(f, /Worth another look/);
  assert.doesNotMatch(f, /Pages saved|Finish date|Anki/);
  h.click("quizclose");
  assert.match(page(h), /<h2 class="qzbig">Five done<\/h2>/);
});

test("fewer than five to ask says how many", () => {
  assert.match(page(phone("2026-10-01", {log: {[WED]: 3}})), /<h2 class="qzbig">Two quick questions<\/h2>/);
  assert.match(page(phone("2026-10-01", {log: {[WED]: 1}})), /<h2 class="qzbig">One quick question<\/h2>/);
});

test("nothing to ask on a night off: the page is as it was", () => {
  const h = phone("2026-10-01", {log: {[WED]: 3}}, null);
  assert.doesNotMatch(page(h), /quick question/);
  assert.match(page(h), /<div class="sm-title">Thursday: soccer night\.<\/div>/);
});

test("reading anyway on a night off turns it into a night with its own quiz", () => {
  const h = phone("2026-10-01", {log: {[WED]: 3}});
  h.click("studyread", {to: "6"});
  assert.match(up(h), /next for p\. 38\?/);
  h.click("quizclose");
  assert.match(page(h), /<span>Step 2 of 3<\/span>/);
  assert.doesNotMatch(page(h), /quick question/);
});

test("Not tonight still moves the pages on, and the five are there if you want them", () => {
  const h = phone("2026-10-02", {log: {[WED]: 3}});
  h.click("studyskip");
  assert.match(words(page(h)), /Skipped tonight\. The pages move to Sat 3 Oct \./);
  assert.match(page(h), /Two quick questions/);
  h.click("studyunskip");
  assert.match(page(h), /<span>Step 1 of 3<\/span>/);
});

// ---- The bank, and the lock -----------------------------------------------------------------------------------
test("the bank follows the newest mark: right the second time is no longer missed", () => {
  const h = phone(THU, {log: READ, qa: {a1: no("2026-10-02"), a2: no("2026-10-02")}, qr: {a1: [yes("2026-10-05")]}});
  h.click("studytab", {tab: "p"});
  assert.match(h.html(), /answered · 1 missed<\/span>/);
  h.click("studybank", {id: "c3"}); h.click("studybankfilter", {f: "missed"});
  const s = h.html().slice(h.html().indexOf("studysheet"));
  assert.match(s, /next for p\. 36\?/);
  assert.doesNotMatch(s, /next for p\. 35\?/);
});

test("locked questions ask for the password in the quiz step, once the pages are read", () => {
  const h = phone(WED, {log: {[WED]: 3}});
  h.run(`StudyQ.status = "locked"; StudyQ.list = []; render()`);
  assert.match(page(h), /<li class="qzst cur">[\s\S]*?<b>Quiz<\/b>[\s\S]*?id="studyqpw"[\s\S]*?data-action="studyunlock"/);
  // Done with the questions locked saves, and stays on the steps.
  const g = phone(WED);
  g.run(`StudyQ.status = "locked"; StudyQ.list = []; render()`);
  g.click("studydone");
  assert.equal(up(g), null);
  assert.deepEqual(g.saved().study.log, {[WED]: 3});
  assert.match(page(g), /id="studyqpw"/);
});
