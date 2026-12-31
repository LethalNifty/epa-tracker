"use strict";
// The Study tab, the Tonight card on Week, the study sheets, and study in the backup.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

const withStudy = (log = {}, extra = {}) => state({}, {study: {log, q: {}, pauses: [], ...extra}});
const study = (today, st) => { const h = load({today, state: st}); h.click("tab", {page: "study"}); return h; };
// The block's nights are folded away under the steps until they're asked for.
const unfold = h => { h.click("quizfold", {k: "nights"}); return h; };

test("Study renders tonight's pages on the first reading night", () => {
  const h = study("2026-09-30");
  const html = h.html();
  assert.match(html, /<h1 class="title">Study<\/h1>/);
  assert.match(html, /Tonight · Wed 30 Sep/);
  assert.match(html, /<b>35–37<\/b>/);
  assert.match(html, /Esophageal Motility/);
  assert.match(html, /data-action="studydone"/);
  assert.equal((html.match(/class="ng /g) || []).length, 0);
  assert.equal((unfold(h).html().match(/class="ng /g) || []).length, 35);
  // The book and the question scores are on Plan.
  assert.doesNotMatch(html, /class="qrow"/);
  h.click("studytab", {tab: "p"});
  const plan = h.html();
  assert.equal((plan.match(/<i class="(lit|tn|)"/g) || []).length, 460);
  assert.equal((plan.match(/class="qrow"/g) || []).length, 7);
  assert.doesNotMatch(plan, /data-action="studydone"/);
});

test("the nights grid starts on Monday: rows named for their Monday, the days outside the block faint", () => {
  const html = unfold(study("2026-10-20")).html();
  assert.match(html, /<div class="ng-days mono"><span><\/span><span>Mon<\/span><span>Tue<\/span><span>Wed<\/span><span>Thu<\/span><span>Fri<\/span><span>Sat<\/span><span>Sun<\/span><\/div>/);
  assert.deepEqual([...html.matchAll(/<span class="ng-wk mono">([^<]*)<\/span>/g)].map(m => m[1]), ["Sep 21", "Sep 28", "Oct 5", "Oct 12", "Oct 19"]);
  // This week's row stands out.
  assert.deepEqual([...html.matchAll(/<div class="ng-row cur"><span class="ng-wk mono">([^<]*)</g)].map(m => m[1]), ["Oct 19"]);
  // Mon 21 to Wed 23 Sep belong to Block 3, Thu 22 to Sun 25 Oct to Block 5: faint,
  // with a line just inside the block where it turns over.
  const cells = [...html.matchAll(/<div class="(ng [^"]*)"/g)].map(m => m[1]);
  assert.equal(cells.length, 35);
  const where = re => cells.map((c, i) => re.test(c) ? i : -1).filter(i => i >= 0);
  assert.deepEqual(where(/ out\b/), [0, 1, 2, 31, 32, 33, 34]);
  assert.deepEqual(where(/ edge-a\b/), [3]);    // Thu 24 Sep, the block's first day
  assert.deepEqual(where(/ edge-z\b/), [30]);   // Wed 21 Oct, its last
  assert.match(cells[29], /s-today/);
});

test("Study opens on Tonight from Week and from a reminder, whichever view was last", () => {
  const h = study("2026-09-30");
  assert.match(h.html(), /<div class="segtabs" role="group" aria-label="Study views"><button class="on" data-action="studytab" data-tab="t" aria-current="page">Tonight<\/button><button class="" data-action="studytab" data-tab="p">Plan<\/button><\/div>/);
  h.click("studytab", {tab: "p"});
  h.click("tab", {page: "week"});
  assert.match(h.html(), /<button class="card studycard[^"]*" data-action="studyopen">/);
  h.click("studyopen");
  assert.equal(h.val("route.page"), "study");
  assert.equal(h.val("studyTab"), "t");
  h.click("studytab", {tab: "p"});
  h.run(`appOpenFromLink("study")`);
  assert.equal(h.val("studyTab"), "t");
});

test("before the plan starts, Study previews the first night", () => {
  const html = study("2026-09-29").html();
  assert.match(html, /Starts Wed 30 Sep/);
  assert.match(html, /First night · Wed 30 Sep/);
  assert.match(html, /I read pp\. 35–37/);
});

test("Done moves the bookmark to the end of tonight, with undo", () => {
  const h = study("2026-09-30");
  h.click("studydone");
  assert.deepEqual(h.saved().study.log, {"2026-09-30": 3});
  assert.match(h.html(), /<b>Pages saved<\/b><em>Read through Mayo p\. 37<\/em>/);
  h.click("quizundo");
  assert.deepEqual(h.saved().study.log, {});
});

test("Stopped somewhere else: pick a chapter and the last page read", () => {
  const h = study("2026-10-05", withStudy({"2026-10-02": 6}));
  h.click("studystop");
  assert.match(h.html(), /Where did you stop\?/);
  h.click("studyitem", {id: "c7"});
  assert.match(h.html(), /data-action="studypick" data-i="40">83</);
  h.click("studypick", {i: "44"});   // p. 87 is run index 43, so through it is 44
  assert.match(h.html(), /Through p\. 87 · Ch 7/);
  h.click("studysave");
  assert.equal(h.saved().study.log["2026-10-05"], 44);
});

test("an off night says why and offers the next pages", () => {
  const html = study("2026-10-01", withStudy({"2026-09-30": 3})).html();
  assert.match(html, /Thursday: soccer night\./);
  assert.match(html, /I read pp\. 38–40/);
  assert.match(html, /Next reading night · Fri 2 Oct/);
});

test("while there are pages to read, Study says how to highlight; once tonight is done it stops", () => {
  const tip = /Highlight only what you didn't know: the number, the drug, the term\. For a whole table or figure, highlight its title\. Aim for 3 to 6 marks a page\./;
  const h = study("2026-09-30");
  assert.match(h.html(), tip);
  h.click("studydone");
  assert.doesNotMatch(h.html(), tip);
  // An off night still offers pages, so the tip stays.
  assert.match(study("2026-10-01", withStudy({"2026-09-30": 4})).html(), tip);
  // The whole plan read: nothing to highlight.
  assert.doesNotMatch(study("2027-05-20", withStudy({"2027-05-19": 460})).html(), tip);
});

test("a call night is a night off", () => {
  const h = load({today: "2026-10-07"});
  h.run(`CallStore.state.shifts = {a: {uid: "a", s: new Date(2026, 9, 7, 17).getTime(), e: new Date(2026, 9, 8, 8).getTime(),
    so: null, hsc: {att: "Attending A", res: null}, stb: {att: "Attending B", res: null}}};`);
  h.click("tab", {page: "study"});
  assert.match(h.html(), /You're on call tonight\./);
});

// A phone with these events in Agenda, and its bookmark a few pages in.
const NIGHT = {id: "n1", t: "ICU night shift", d: "2027-01-02", d2: "2027-01-03", s: "16:00", e: "08:00", c: "work"};
const phoneWith = (today, items) => load({today, state: state({}, {study: {log: {"2026-12-30": 74}, q: {}, pauses: []}, agenda: {items}})});
test("a night shift in Agenda is a night off: Study, its Nights, the day in Agenda, and the finish date", () => {
  const h = phoneWith("2027-01-02", [NIGHT]);
  h.click("tab", {page: "study"}); unfold(h);
  assert.match(h.html(), /You're on shift tonight\./);
  assert.match(h.html(), /<div class="ng k-shift s-today" title="Sat 2 Jan"><span class="ng-d">2<\/span><span class="ng-call"><\/span><\/div>/);
  assert.match(h.html(), /<span><i class="lg shift"><\/i>Shift<\/span>/);
  assert.match(h.html(), /every night but Thursday; call nights, night shifts and days away are skipped\./);
  const row = h.val(`agDay("2027-01-02").find(r => r.k === "read")`);
  assert.deepEqual([row.t, row.sub, row.off], ["No reading tonight", "On shift", true]);
  // The brief, for a notification worded without the app open.
  assert.equal(h.val(`remindBrief(callNow()).study.nights[0].kind`), "shift");
  const nights = items => { const p = phoneWith("2026-12-31", items); return p.val(`studyAhead(getToday(), Store.state.study, studyStretchList(), {until: agDate("2027-01-06")}).map(n => fmtDate(n.day))`); };
  assert.deepEqual(nights([]).filter(d => !nights([NIGHT]).includes(d)), ["2027-01-02"]);
  // No shifts in the block, no key for one.
  const g = phoneWith("2027-01-02", []);
  g.click("tab", {page: "study"});
  assert.doesNotMatch(g.html(), /lg shift|on shift/);
});
test("only work takes a reading night: not a party, an evening meeting, or a work day without hours; a repeating shift does each time", () => {
  const kinds = (items, days) => { const h = phoneWith("2027-01-02", items); return days.map(d => h.val(`studyNightKind(agDate("${d}"), studyStretchList(), [])`)); };
  const {c, ...plain} = NIGHT;
  for (const x of [plain, {...NIGHT, c: "soc"}, {...NIGHT, d2: null, s: "18:00", e: "21:30"}, {...NIGHT, s: null, e: null}])
    assert.deepEqual(kinds([x], ["2027-01-02"]), ["read"], JSON.stringify(x));
  assert.deepEqual(kinds([{...NIGHT, rep: "w", until: "2027-01-10"}], ["2027-01-02", "2027-01-03", "2027-01-09", "2027-01-16"]), ["shift", "read", "shift", "read"]);
});

test("pause: the sheet saves a range and tonight becomes a night off", () => {
  const h = study("2026-10-05");
  h.click("studypause");
  h.click("studypausechip", {a: "2026-10-05", b: "2026-10-07"});
  h.click("studysave");
  assert.deepEqual(h.saved().study.pauses, [{a: "2026-10-05", b: "2026-10-07"}]);
  assert.match(h.html(), /Paused until Thu 8 Oct\./);
  h.click("studyunpause", {i: "0"});
  assert.deepEqual(h.saved().study.pauses, []);
});

test("a finished question set asks for a score, and the score is saved", () => {
  const q3end = load({today: "2026-11-02"}).val("studyItemEnd(STUDY_BY_ID.q3)");
  const h = study("2026-11-02", withStudy({"2026-11-01": q3end}));
  assert.match(h.html(), /Small Bowel and Nutrition questions done/);
  h.click("studyscore", {id: "q3"});
  assert.match(h.html(), /Out of/);
  h.click("studystep", {f: "r", k: "1"});
  h.click("studysave");
  assert.deepEqual([h.saved().study.q.q3.r, h.saved().study.q.q3.of], [7, 8]);
  assert.doesNotMatch(h.html(), /questions done/);
  h.click("studytab", {tab: "p"});
  assert.match(h.html(), /<span class="mono qs[^"]*">7\/8<\/span>/);
});

test("the whole book read shows the pass complete", () => {
  const html = study("2027-05-20", withStudy({"2027-05-19": 460})).html();
  assert.match(html, /Mayo, pass 1: read/);
  assert.doesNotMatch(html, /data-action="studydone"/);
});

test("Week shows the Tonight card, linking to Study", () => {
  const h = load({today: "2026-09-30"});
  const html = h.html();
  assert.match(html, /class="card studycard" data-action="studyopen"/);
  assert.match(html, /pp\. 35–37/);
  h.run(`Store.setStudyCursor(4, getToday()); render();`);
  assert.match(h.html(), /<b>Anki next<\/b><span class="sc-sub">Tonight's reading is done/);
  h.run(`Store.setAnki(true); render();`);
  assert.match(h.html(), /<b>Tonight's done<\/b><span class="sc-sub">Next Fri 2 Oct · pp\. 39–41/);
});

// The pits of tonight's stop, by class.
const pits = html => [...html.slice(html.indexOf('class="pits-in sm-tonight"')).split("</div>")[0].matchAll(/<i class="pit([^"]*)"/g)].map(m => m[1].trim());
test("Tonight's bar: filled for pages read, an outline for the page you're on", () => {
  // p. 190 ends Mayo 15; 191 and 192 start Mayo 16.
  assert.deepEqual(pits(study("2026-12-21", withStudy({"2026-12-20": 76})).html()), ["cur"]);
  assert.deepEqual(pits(study("2026-12-21", withStudy({"2026-12-20": 79})).html()), ["cur", "", ""]);
  assert.deepEqual(pits(study("2026-12-21", withStudy({"2026-12-20": 79, "2026-12-21": 80})).html()), ["lit", "cur", ""]);
});
test("Study gives the book's page count once, in tonight's card", () => {
  const h = study("2026-12-21", withStudy({"2026-12-20": 76}));
  assert.equal((h.html().replace(/<[^>]+>/g, "").match(/76 ?(\/|of) ?460/g) || []).length, 1);
  assert.match(h.html(), /<h1 class="title">Study<\/h1><div class="ph-meta mono">Block 7 · Consults SBH<\/div>/);
  h.click("studytab", {tab: "p"});
  assert.equal((h.html().replace(/<[^>]+>/g, "").match(/76 ?(\/|of) ?460/g) || []).length, 1);
  // Past Year 1 there's no block to name.
  assert.doesNotMatch(study("2027-07-02", withStudy({"2027-07-01": 440})).html().split("segtabs")[0], /ph-meta/);
});
test("Week's Study card gives every page left tonight, not only the first stop's", () => {
  const card = log => /class="card studycard.*?<\/section>/.exec(load({today: "2026-12-21", state: withStudy(log)}).html())[0];
  assert.match(card({"2026-12-20": 76}), /<b>pp\. 190–192<\/b><span class="sc-sub">Stop 1 of 2 · Mayo 15 · /);
  assert.match(card({"2026-12-20": 76, "2026-12-21": 77}), /<b>pp\. 191–192<\/b><span class="sc-sub">Stop 2 of 2 · Mayo 16 · /);
  assert.match(card({"2026-12-20": 79}), /<b>pp\. 193–195<\/b>/);
});
test("pages that run on across a chapter change read as one range; a jump, or another book, doesn't", () => {
  const h = study("2026-12-21", withStudy({"2026-12-20": 76})), pp = (a, b) => h.val(`studyPP(${a}, ${b})`);
  assert.equal(pp(76, 79), "190–192", "the end of Mayo 15 and the start of Mayo 16");
  assert.equal(pp(76, 77), "190");
  // The end of Mayo 3 (p. 44), then Yamada from p. 463.
  const i = h.val(`studyItemEnd(STUDY_BY_ID.c3)`) - 1;
  assert.equal(pp(i, i + 3), "44, 463–464");
});
test("Week keeps the Study card past June 2027, while the book has pages left", () => {
  const h = load({today: "2027-07-02", state: withStudy({"2027-07-01": 440})});
  assert.match(h.html(), /Year 1 done/);
  assert.match(h.html(), /class="card studycard" data-action="studyopen"/);
});
test("the Pause sheet says what a pause does now: the finish date moves", () => {
  const h = study("2026-12-21", withStudy({"2026-12-20": 76}));
  h.click("studytab", {tab: "p"}); h.click("studypause");
  assert.match(h.html(), /No pages on those nights\. The finish date moves back; your other nights stay the same\./);
  assert.doesNotMatch(h.html(), /re-spread/);
});

test("study rides in the backup, and old backups load with an empty study", () => {
  const h = load({today: "2026-09-30", state: withStudy({"2026-09-30": 3})});
  assert.deepEqual(JSON.parse(h.val("Store.exportJSON()")).study.log, {"2026-09-30": 3});
  const old = JSON.stringify({v: 1, obs: {}, lines: {}, lastBackup: null});
  assert.equal(h.val(`Store.importJSON(${JSON.stringify(old)}).ok`), true);
  assert.deepEqual(h.saved().study, {log: {}, q: {}, pauses: [], qa: {}});
  const withIt = JSON.stringify({v: 1, obs: {}, lines: {}, study: {log: {"2026-10-02": 9}, q: {}, pauses: []}});
  h.val(`Store.importJSON(${JSON.stringify(withIt)}).ok`);
  assert.deepEqual(h.saved().study.log, {"2026-10-02": 9});
  // Pages a night rides along when it's one of 2 to 5; anything else is dropped.
  const per = n => JSON.stringify({v: 1, obs: {}, lines: {}, study: {log: {}, q: {}, pauses: [], per: n}});
  h.val(`Store.importJSON(${JSON.stringify(per(4))}).ok`);
  assert.equal(h.saved().study.per, 4);
  h.val(`Store.importJSON(${JSON.stringify(per(9))}).ok`);
  assert.equal("per" in h.saved().study, false);
});

// Tonight's card leads with the stop you're on: its book and chapter, title,
// pages and PDF pages, and a bubble for each of tonight's pages there. A night
// across books lists every stop under it, read ones ticked.
const hero = html => html.slice(html.indexOf('class="monitor studymon'), html.indexOf('class="ov mono sm-foot"'));
const stops = html => [...hero(html).matchAll(/<li class="(done|cur|todo)">.*?<span class="st-l">([^<]*)<\/span><span class="st-t">([^<]*)<\/span><span class="st-p mono">([^<]*)<\/span><\/li>/g)].map(m => m.slice(1).join(" | "));
const tonightPits = html => (hero(html).match(/<i class="pit[^"]*"/g) || []).map(x => x.includes(" lit") ? "lit" : "tn");

test("a night across three readings leads with the stop still to read, and ticks the ones read", () => {
  // At 5 a night, read to p. 2463 by Mon 19 Oct: tonight runs from the last page
  // of Yamada Ch 59 through two pieces of Ch 123, the last one still to read.
  const h = study("2026-10-19", withStudy({"2026-10-16": 33, "2026-10-19": 36}, {per: 5})), html = h.html();
  assert.match(hero(html), /<div class="sm-ch mono">Stop 3 of 3 · Yamada 123<\/div><div class="sm-title">PEG: Complications<\/div>/);
  assert.match(hero(html), /<span class="mono">pp\.<\/span><b>2471–2473<\/b>/);
  assert.match(hero(html), /<div class="sm-sub">3 pages · Yamada PDF 2540–2542<\/div>/);
  assert.deepEqual(tonightPits(html), ["tn", "tn", "tn"]);
  assert.match(hero(html), /<li class="st-h mono"><span>Tonight<\/span><span>6 pages<\/span><\/li>/);
  assert.deepEqual(stops(html), ["done | Yamada 59 | Short Bowel Syndrome | 1181", "done | Yamada 123 | PEG: Selection and Preparation | 2462–2463",
    "cur | Yamada 123 | PEG: Complications | 2471–2473"]);
  assert.doesNotMatch(hero(html), /Starts with|Ends with/);
  assert.match(html, /<small>Saves through Yamada p\. 2473<\/small>/);
  // Week's card says the same stop.
  h.click("tab", {page: "week"});
  assert.match(h.html(), /<b>pp\. 2471–2473<\/b><span class="sc-sub">Stop 3 of 3 · Yamada 123 · PEG: Complications<\/span>/);
});

test("a night across two books, nothing read yet: the first stop leads, the next waits below", () => {
  // 9 read by Mon 5 Oct: tonight is p. 44 (the end of Ch 3) and pp. 463-464 of Yamada.
  const html = study("2026-10-05", withStudy({"2026-10-02": 9})).html();
  assert.match(hero(html), /<div class="sm-ch mono">Stop 1 of 2 · Mayo 3<\/div><div class="sm-title">Esophageal Motility<\/div>/);
  assert.match(hero(html), /<span class="mono">p\.<\/span><b>44<\/b>/);
  assert.match(hero(html), /<div class="sm-sub">1 page · Mayo PDF 59<\/div>/);
  assert.deepEqual(stops(html), ["cur | Mayo 3 | Esophageal Motility | 44", "todo | Yamada 23 | Nutrition Support | 463–464"]);
  assert.match(hero(html), /<span>3 pages<\/span>/);
  assert.match(html, /<small>Saves through Yamada p\. 464<\/small>/);
});

test("a Yamada night names the book and where to find the pages in its PDF", () => {
  // 13 read by Mon 5 Oct: Tuesday is pp. 466-468 of Yamada's Nutrition Support.
  const h = study("2026-10-06", withStudy({"2026-10-05": 13}));
  const html = h.html();
  assert.match(hero(html), /<div class="sm-ch mono">Yamada 23<\/div><div class="sm-title">Nutrition Support<\/div>/);
  assert.match(html, /<b>466–468<\/b>/);
  assert.match(html, /3 pages · Yamada PDF 543–545/);
  assert.match(html, /Yamada's PDF page numbers are shown with each night's pages\./);
  // One stop: no list of stops.
  assert.deepEqual(stops(html), []);
  assert.doesNotMatch(hero(html), /Stop 1 of 1|st-h/);
  h.click("tab", {page: "week"});
  assert.match(h.html(), /pp\. 466–468/);
  assert.match(h.html(), /Yamada 23 · Nutrition Support/);
});

test("halfway through a stop: its read pages are lit and the card says where you are", () => {
  // Ch 3 is pp. 35-44 (run 0 to 9): two of tonight's three pages read.
  const html = study("2026-09-30", withStudy({"2026-09-30": 2})).html();
  assert.match(hero(html), /<div class="sm-ch mono">Mayo 3<\/div>/);
  assert.deepEqual(tonightPits(html), ["lit", "lit", "tn"]);
  assert.match(hero(html), /3 pages · Mayo PDF 50–52 · <span class="flu">read to p\. 36<\/span>/);
});

test("Tonight's footer gives the book and the finish date, never ahead or behind", () => {
  const html = study("2026-12-02", withStudy({"2026-10-19": 39}, {short: {"2026-12-02": false}})).html();
  assert.match(html, /<div class="ov mono sm-foot"><span>39 of 460 pages<\/span><span class="ok">Finish [A-Z][a-z]{2} \d{1,2}<\/span><\/div>/);
  assert.doesNotMatch(html, /behind|ahead|On plan/);
  assert.match(html, /Reading nights are every night but Thursday; call nights, night shifts and days away are skipped\. Reading extra on any night moves the finish date up\./);
});

test("a night not read is just past in the grid", () => {
  const html = unfold(study("2026-10-05", withStudy({"2026-09-30": 3}))).html();
  assert.doesNotMatch(html, /s-missed/);
  assert.match(html, /<div class="ng k-read s-past[^"]*" title="Fri 2 Oct">/);
});

const plan = (today, st) => { const h = study(today, st); h.click("studytab", {tab: "p"}); return h; };

test("Plan: Up next lists the next chapters in book order, with the night each starts", () => {
  const html = plan("2026-12-02", withStudy({"2026-10-19": 39}, {short: {"2026-12-02": false}})).html();
  const rows = [...html.matchAll(/<button class="chrow[^"]*" data-action="studystop" data-id="([^"]+)">.*?<span class="chp mono">([^<]*)<\/span><\/button>/g)].map(m => [m[1], m[2]]);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.slice(0, 2), [["c7", "Tonight"], ["c8", "Mon 7 Dec"]]);
  assert.match(html, /<h2>Up next<\/h2><span class="mono">3 a night<\/span>/);
  assert.match(html, /In book order\. Tap a chapter to set where you stopped\./);
  assert.doesNotMatch(html, /from Block \d/);
});

test("The book gives the month each chapter comes up at your pace, and none for one that's read", () => {
  const h = study("2026-12-22", withStudy({"2026-12-20": load({today: "2026-12-22"}).val("studyItemStart(STUDY_BY_ID.c15)")}));
  h.click("studytab", {tab: "p"});
  const html = h.html(), row = ch => new RegExp(`<li><span class="mono">Ch ${ch}</span>.*?</li>`).exec(html)[0].replace(/<[^>]+>/g, "|").split("|").filter(Boolean);
  assert.doesNotMatch(html, /Blk \d+<\/span><span class="mono bl-n/);
  assert.deepEqual(row(8).slice(2), ["13/13"]);
  assert.deepEqual(row(15).slice(2), ["Dec", "0/6"]);
  // The colon chapters, and their questions after them, as Questions has it.
  assert.deepEqual([19, 22].map(ch => row(ch)[2]), ["Feb", "Feb"]);
  assert.match(html, /Colon<\/span><span class="mono qdue">32 · Mar</);
});

test("Finish line: the date at your pages a night, and a 2 to 5 switch with each date", () => {
  const h = plan("2027-03-01", withStudy({"2027-02-28": 448}));
  const html = h.html();
  assert.match(html, /Done by<\/div><div class="fin-val ok">Mar 6, 2027<\/div>/);
  assert.match(html, /<div class="fin-val">12<\/div><div class="fin-note">4 reading nights<\/div>/);
  const opts = [...html.matchAll(/data-action="studyper" data-n="(\d)"[^>]*><b>\d<\/b><span class="pd mono">([^<]*)<\/span>/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(opts, [["2", "Mar 9"], ["3", "Mar 6"], ["4", "Mar 5"], ["5", "Mar 5"]]);
  h.click("studyper", {n: "4"});
  assert.equal(h.saved().study.per, 4);
  assert.match(h.html(), /fin-val ok">Mar 5, 2027</);
  h.click("studytab", {tab: "t"});
  assert.match(h.html(), /<b>412–415<\/b>/);
});

test("Questions show the month each set comes up", () => {
  const html = plan("2026-12-02", withStudy({"2026-10-19": 39})).html();
  assert.match(html, /Small Bowel and Nutrition<\/span><span class="mono qdue">8 · Dec<\/span>/);
  assert.doesNotMatch(html, /qdue">\d+ · Blk/);
});

test("a night off still gives the finish, and Up next starts on the next reading night", () => {
  const h = study("2026-12-03", withStudy({"2026-10-19": 39}));
  assert.match(h.html(), /<span class="ok">Finish [A-Z][a-z]{2} \d{1,2}<\/span>/);
  h.click("studytab", {tab: "p"});
  assert.match(h.html(), /data-id="c7">.*?<span class="chp mono">Fri 4 Dec<\/span>/);
});

test("Finish line says how much call it allows for: your average so far, in whole nights", () => {
  const h = study("2026-12-20", withStudy({"2026-12-19": 60}));
  const put = days => h.run(`CallStore.state.shifts = {}; for (const [k, m, d] of ${JSON.stringify(days)}) CallStore.state.shifts[k + m + d] =
    {uid: k + m + d, s: new Date(k, m, d, 17).getTime(), e: new Date(k, m, d + 1, 8).getTime(), title: "On call"}; render();`);
  const says = () => /allows? for[^.]*\./.exec(h.html())[0];
  h.click("studytab", {tab: "p"});
  assert.equal(says(), "allows for about 5 call nights a block.");
  put([[2026, 11, 29], [2027, 0, 5]]);
  assert.match(h.html(), /Past your call schedule \(to Jan 13\), it allows for 2 call nights a block, your average so far\./);
  put([[2026, 11, 29], [2027, 0, 5], [2027, 0, 11], [2027, 0, 18]]);
  assert.match(h.html(), /Past your call schedule \(to Feb 10\), it allows for 2 call nights a block, your average so far\./);
  put([[2026, 11, 29], [2027, 0, 5], [2027, 0, 11], [2027, 0, 18], [2027, 0, 27], [2027, 1, 6], [2027, 1, 13]]);
  assert.match(h.html(), /it allows for about 2 call nights a block, your average so far\./);
});

test("the book read: the Finish line says Done, with no switch", () => {
  const html = plan("2027-05-20", withStudy({"2027-05-19": 460})).html();
  assert.match(html, /<h2>Finish line<\/h2>/);
  assert.match(html, /fin-val ok">Done</);
  assert.doesNotMatch(html, /data-action="studyper"/);
});

test("past Year 1 the nights grid is named by its dates", () => {
  const html = unfold(study("2027-07-02", withStudy({"2027-06-30": 400}))).html();
  assert.match(html, /<h2>Nights<\/h2><span class="mono">Jul 1 – Jul 28<\/span>/);
  assert.doesNotMatch(html, /Block 1[34]|Year 1/);
  assert.equal((html.match(/class="ng /g) || []).length, 35);
});
