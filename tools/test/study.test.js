"use strict";
// The Mayo reading plan (study.js): the plan's pages, reading nights, tonight's
// share, and where you stand.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load} = require("./harness");

const app = load({today: "2026-09-28"});
const v = app.val, run = app.run;
const D = iso => `new Date(${iso.slice(0, 4)}, ${+iso.slice(5, 7) - 1}, ${+iso.slice(8, 10)}, 12)`;
const H = (iso, h) => `new Date(${iso.slice(0, 4)}, ${+iso.slice(5, 7) - 1}, ${+iso.slice(8, 10)}, ${h}).getTime()`;
const st = (log = {}, extra = {}) => JSON.stringify({log, q: {}, pauses: [], ...extra});
const tonight = (iso, log, extra, stretches = "[]") => v(`studyTonight(${D(iso)}, ${st(log, extra)}, ${stretches})`);

test("the plan reads every chapter, question set and Yamada supplement once, 460 pages", () => {
  assert.equal(v("STUDY_ITEMS.length"), 51);
  assert.equal(v("studySeq().total"), 460);
  const ids = v("STUDY_ITEMS.map(x => x.id)");
  for (let c = 1; c <= 40; c++) assert.equal(ids.filter(x => x === "c" + c).length, 1, "c" + c);
  for (let q = 1; q <= 7; q++) assert.equal(ids.filter(x => x === "q" + q).length, 1, "q" + q);
  for (let y = 1; y <= 4; y++) assert.equal(ids.filter(x => x === "y" + y).length, 1, "y" + y);
});

test("the nutrition supplement is Yamada pages in Block 4, straight after Chapter 3", () => {
  assert.deepEqual(v("STUDY_PLAN[4]"), ["c3", "y1", "y2", "y3", "y4", "c7"]);
  const y1 = v("STUDY_BY_ID.y1");
  assert.deepEqual([y1.book, y1.y, y1.p, y1.n, y1.pdf, y1.sec, y1.block], ["Yamada", 23, [463, 474], 12, 77, 3, 4]);
  assert.deepEqual(v("['y2', 'y3', 'y4'].map(id => [STUDY_BY_ID[id].y, STUDY_BY_ID[id].p, STUDY_BY_ID[id].pdf])"),
    [[59, [1170, 1181], 76], [123, [2462, 2463], 69], [123, [2471, 2473], 69]]);
  assert.equal(v("studyItemLabel(STUDY_BY_ID.y1)"), "Y 23");
  assert.equal(v("studyItemLabel(STUDY_BY_ID.c3)"), "Ch 3");
  assert.equal(v("studyItemLabel(STUDY_BY_ID.q3)"), "Q III");
  // The bookmark of anyone part-way through Chapter 3 still points at the same page.
  assert.deepEqual(v("[studyAt(5).item.id, studyAt(5).page]"), ["c3", 40]);
});

test("IBS and constipation moved to Block 7, with the other colon chapters, before the colon questions", () => {
  assert.deepEqual(v("STUDY_PLAN[7]"), ["c19", "c20", "c21", "c22", "q5"]);
});

test("block loads match the plan", () => {
  const per = v("[4,5,6,7,8,9,10,11,12].map(b => studyDue(b) - studyDue(b - 1))");
  assert.deepEqual(per, [52, 54, 59, 54, 48, 48, 50, 49, 46]);
  assert.equal(v("studyDue(3)"), 0);
  assert.equal(v("studyDue(13)"), 460);
});

test("each question set comes after every chapter it covers", () => {
  const order = v("STUDY_ITEMS.map(x => [x.id, x.sec])");
  order.forEach(([id, sec], i) => {
    if (id[0] !== "q") return;
    const later = order.slice(i + 1).filter(([x, s]) => x[0] === "c" && s === sec);
    assert.deepEqual(later, [], id + " before its chapters");
  });
});

test("run index and printed pages map both ways", () => {
  assert.deepEqual(v("[studyAt(0).item.id, studyAt(0).page]"), ["c3", 35]);
  assert.deepEqual(v("[studyAt(10).item.id, studyAt(10).page]"), ["y1", 463]);
  assert.deepEqual(v("[studyAt(39).item.id, studyAt(39).page]"), ["c7", 83]);
  assert.equal(v("studyIndexOf(STUDY_BY_ID.c3, 35)"), 0);
  assert.equal(v("studyIndexOf(STUDY_BY_ID.c3, 36)"), 1);
  assert.equal(v("studyIndexOf(STUDY_BY_ID.c7, 83)"), 39);
  assert.equal(v("studyIndexOf(STUDY_BY_ID.c3, 22)"), -1);   // not one of the chapter's pages
  assert.equal(v("studyPP(8, 12)"), "43–44, 463–464");
  assert.equal(v("studyPdfPP(0, 4)"), "50–53");
});

test("a page number two books share is found in the item it belongs to", () => {
  // Printed p. 466 is in Mayo's Gallstones chapter and in Yamada's Nutrition Support.
  assert.equal(v("studyIndexOf(STUDY_BY_ID.y1, 466)"), 13);
  assert.equal(v("studyIndexOf(STUDY_BY_ID.c40, 466)"), v("studyItemStart(STUDY_BY_ID.c40)") + 11);
  assert.notEqual(v("studyIndexOf(STUDY_BY_ID.c40, 466)"), 13);
});

test("Yamada pages give their own PDF page numbers and are named as Yamada's", () => {
  assert.equal(v("studyPdfPP(10, 13)"), "540–542");            // 463 + 77
  assert.equal(v("studyPdfPP(22, 24)"), "1246–1247");          // 1170 + 76
  assert.equal(v("studyPdfPP(34, 36)"), "2531–2532");          // 2462 + 69
  assert.equal(v("studyPdfNote(0, 4)"), "Mayo PDF 50–53");
  assert.equal(v("studyPdfNote(10, 13)"), "Yamada PDF 540–542");
  assert.equal(v("studyPdfNote(9, 13)"), "Mayo PDF 59, Yamada PDF 540–542");
});

test("reading nights: every night but Thursday, from 30 Sep, with no end date", () => {
  const k = iso => v(`studyNightKind(${D(iso)}, [], [])`);
  assert.equal(k("2026-09-29"), "before");
  for (const d of ["2026-09-30", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05", "2027-07-02", "2028-01-04"]) assert.equal(k(d), "read", d);
  assert.equal(k("2026-10-01"), "thu");
});

test("a call night is one you're on call at 20:00; post-call is a reading night", () => {
  const s = `[{s: ${H("2026-10-05", 17)}, e: ${H("2026-10-06", 8)}}]`;
  assert.equal(v(`studyNightKind(${D("2026-10-05")}, ${s}, [])`), "call");
  assert.equal(v(`studyNightKind(${D("2026-10-06")}, ${s}, [])`), "read");
});

test("a work shift takes the night when it's on at 20:00 and runs three hours more", () => {
  const k = (s, e, day = "2027-01-02") => v(`studyNightKind(${D(day)}, [{s: ${s}, e: ${e}, work: true}], [])`);
  assert.equal(k(H("2027-01-02", 16), H("2027-01-03", 8)), "shift");
  assert.equal(k(H("2027-01-02", 16), H("2027-01-03", 8), "2027-01-03"), "read", "the night after it");
  assert.equal(k(H("2027-01-02", 15), H("2027-01-02", 23)), "shift");
  assert.equal(k(H("2027-01-02", 18), H("2027-01-02", 21)), "read", "an evening meeting");
  assert.equal(k(H("2027-01-02", 8), H("2027-01-02", 20)), "read", "a day shift to 20:00");
});

test("a pause covers its first and last day", () => {
  const p = `[{a: "2026-10-05", b: "2026-10-07"}]`;
  assert.equal(v(`studyNightKind(${D("2026-10-05")}, [], ${p})`), "pause");
  assert.equal(v(`studyNightKind(${D("2026-10-07")}, [], ${p})`), "pause");
  assert.equal(v(`studyNightKind(${D("2026-10-09")}, [], ${p})`), "read");
});

test("Block 4 has 19 reading nights from 30 Sep", () => {
  assert.equal(v(`studyCountNights(${D("2026-09-30")}, blockEnd(4), [], [])`), 19);
});

test("the first night is 3 pages, pp. 35–37", () => {
  const t = tonight("2026-09-30", {});
  assert.equal(t.kind, "read");
  assert.deepEqual([t.from, t.to, t.n], [0, 3, 3]);
  assert.equal(v("studyPP(0, 3)"), "35–37");
  assert.equal(t.done, false);
  assert.equal(t.next.from, 3);   // Friday picks up where tonight ends
});

test("before the start, the card previews Wednesday", () => {
  const t = tonight("2026-09-28", {});
  assert.equal(t.kind, "before");
  assert.equal(v(`fmtDate(new Date(${JSON.stringify(t.next.day)}))`), "2026-09-30");
  assert.deepEqual([t.next.from, t.next.to], [0, 3]);
});

test("done once the bookmark reaches the end of tonight", () => {
  const t = tonight("2026-09-30", {"2026-09-30": 4});
  assert.equal(t.done, true);
  assert.deepEqual([t.from, t.to], [0, 3]);
  const f = tonight("2026-10-02", {"2026-09-30": 5});
  assert.equal(f.from, 5);
});

test("part-read tonight is partial, not done", () => {
  const t = tonight("2026-09-30", {"2026-09-30": 2});
  assert.equal(t.partial, true);
  assert.equal(t.done, false);
});

test("a range ends on the chapter when the chapter ends a page away", () => {
  // From 7 with 4 due, the end would be 11: Ch 3 ends at 10, so stop there.
  assert.deepEqual(v("studySnap(7, 4)"), {from: 7, to: 10});
  // From 5 with 4 due, the end would be 9: finish the chapter at 10.
  assert.deepEqual(v("studySnap(5, 4)"), {from: 5, to: 10});
  // Two pages away, or far from any boundary: unchanged.
  assert.deepEqual(v("studySnap(4, 4)"), {from: 4, to: 8});
  assert.deepEqual(v("studySnap(12, 4)"), {from: 12, to: 16});
});

// A night after three missed starts short (study-short.test.js); these are full nights.
const FULL = {short: {"2026-12-02": false}};
test("after a break, a full night is still 3 pages from the bookmark", () => {
  const t = tonight("2026-12-02", {"2026-10-19": 39}, FULL);
  assert.deepEqual([t.from, t.to, t.n], [39, 42, 3]);
  assert.equal(v("studyPP(39, 42)"), "83–85");
  assert.equal("ahead" in t, false);
});

test("tonight is the saved pages a night", () => {
  const t5 = tonight("2026-12-02", {"2026-10-19": 39}, {...FULL, per: 5}), t2 = tonight("2026-12-02", {"2026-10-19": 39}, {...FULL, per: 2});
  assert.deepEqual([t5.from, t5.to], [39, 44]);
  assert.deepEqual([t2.from, t2.to], [39, 41]);
});

test("off nights offer the next night's pages", () => {
  const t = tonight("2026-10-01", {"2026-09-30": 4});
  assert.equal(t.kind, "thu");
  assert.equal(t.keep.from, 4);
  assert.equal(v(`fmtDate(new Date(${JSON.stringify(t.next.day)}))`), "2026-10-02");
});

test("the whole plan read is complete", () => {
  assert.equal(tonight("2026-11-02", {"2026-11-01": 460}).kind, "complete");
});

test("the nights grid: the block in Monday-to-Sunday weeks, the days either side of it marked out", () => {
  const n = v(`studyNights(4, ${D("2026-09-30")}, ${st({})}, [])`);
  // Thu 24 Sep to Wed 21 Oct, from the Monday before to the Sunday after: five weeks.
  assert.equal(n.length, 35);
  assert.equal(n[0].key, "2026-09-21");
  assert.equal(n[34].key, "2026-10-25");
  assert.deepEqual(n.filter(x => x.out).map(x => x.key),
    ["2026-09-21", "2026-09-22", "2026-09-23", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"]);
  const wed = n.find(x => x.key === "2026-09-30");
  assert.equal(wed.state, "today");
  assert.equal(wed.pages, 3);
  assert.equal(n.find(x => x.key === "2026-10-01").pages, 0);   // Thursday
  // Each reading night is about 3 pages, picking up where the night before ends.
  const nights = n.filter(x => !x.out && x.kind === "read");
  assert.equal(nights.length, 19);
  let prev = null;
  for (const x of nights) {
    assert.ok(x.pages >= 2 && x.pages <= 4, x.key + " " + x.pages);
    if (prev) assert.equal(x.run[0], prev.run[1], x.key);
    prev = x;
  }
  // The night after the block, Fri 23 Oct, shows its planned pages.
  const next = n.find(x => x.key === "2026-10-23");
  assert.equal(next.kind, "read");
  assert.equal(next.state, "future");
  assert.ok(next.pages > 0);
});

test("last week's reading runs Monday to Sunday, so Friday's pages count", () => {
  // Read to 20 by Fri 9 Oct, then on Mon 12, Tue 13 and Fri 16 Oct.
  const log = {"2026-10-09": 20, "2026-10-12": 23, "2026-10-13": 27, "2026-10-16": 30};
  const [last, cur] = v(`studyReadWeeks(${D("2026-10-19")}, ${st(log)}, [])`);
  assert.equal(last.start, v("new Date(2026, 9, 12).getTime()"));
  assert.equal(last.read, 10);
  assert.equal(last.planned, 18);   // six reading nights, 12 to 18 Oct, at 3 a night
  assert.equal(cur.start, v("new Date(2026, 9, 19).getTime()"));
  assert.equal(cur.read, 0);
  // Written on the Sunday, the week just ended is this one.
  const [, sun] = v(`studyReadWeeks(${D("2026-10-18")}, ${st(log)}, [])`);
  assert.deepEqual(sun, last);
});

test("a week's plan is pages a night times its reading nights", () => {
  // Mon 19 to Sun 25 Oct with call on Tue 20: Mon, Wed, Fri, Sat and Sun.
  const call = `[{s: ${H("2026-10-20", 17)}, e: ${H("2026-10-21", 8)}}]`;
  assert.equal(v(`studyWeekRead(new Date(2026, 9, 19), ${st({})}, ${call}).planned`), 15);
  assert.equal(v(`studyWeekRead(new Date(2026, 9, 19), ${st({}, {per: 4})}, ${call}).planned`), 20);
  // Before the plan starts, and once the book is read, nothing is planned.
  assert.equal(v(`studyWeekRead(new Date(2026, 8, 21), ${st({})}, []).planned`), 0);
  assert.equal(v(`studyWeekRead(new Date(2027, 0, 4), ${st({"2027-01-01": 460})}, []).planned`), 0);
});

test("the nights grid marks done, extra and past", () => {
  const n = v(`studyNights(4, ${D("2026-10-06")}, ${st({"2026-09-30": 4, "2026-10-01": 7})}, [])`);
  const by = k => n.find(x => x.key === k).state;
  assert.equal(by("2026-09-30"), "done");
  assert.equal(by("2026-10-01"), "extra");
  assert.equal(by("2026-10-02"), "past");
  assert.equal(by("2026-10-03"), "past");
});

test("a finished question set asks for a score once", () => {
  const q3 = v("studyItemEnd(STUDY_BY_ID.q3)");
  assert.equal(v(`studyNeedsScore(${st({"2026-11-02": q3})}).id`), "q3");
  assert.equal(v(`studyNeedsScore(${st({"2026-11-02": q3}, {q: {q3: {r: 6, of: 8}}})})`), null);
});

test("the brief writes out tonight and 13 days after", () => {
  const b = v(`studyBriefNights(${D("2026-09-30")}, ${st({})}, [])`);
  assert.equal(b.length, 14);
  assert.equal(b[0].kind, "read");
  assert.equal(b[0].pp, "35–37");
  assert.equal(b[0].what, "Mayo 3 · Esophageal Motility");
  assert.equal(b[1].kind, "thu");
  // A night not read yet leaves the same pages for the next; Saturday reads too.
  assert.equal(b[2].pp, "35–37");
  assert.equal(b[3].kind, "read");
});

test("the brief names Yamada on a Yamada night, so the notification says which book", () => {
  // 13 read by Mon 5 Oct: Tuesday is three pages of Yamada's Nutrition Support.
  const b = v(`studyBriefNights(${D("2026-10-06")}, ${st({"2026-10-05": 13})}, [])`);
  assert.equal(b[0].pp, "466–468");
  assert.equal(b[0].what, "Yamada 23 · Nutrition Support");
  assert.equal(b[0].book, "Yamada");
  // A Mayo night, or a night across both books, names no single book.
  assert.equal(v(`studyBriefNights(${D("2026-09-30")}, ${st({})}, [])`)[0].book, undefined);
  assert.equal(v(`studyBriefNights(${D("2026-10-05")}, ${st({"2026-10-02": 9})}, [])`)[0].book, undefined);
});

test("pages a night: the saved 2 to 5, else 3", () => {
  assert.deepEqual([v("studyPer({per: 4})"), v("studyPer({per: 2})"), v("studyPer({per: 9})"), v("studyPer({})"), v("studyPer(null)")], [4, 2, 3, 3, 3]);
  assert.deepEqual(v("studyShare(458, 3)"), {from: 458, to: 460});
  assert.equal(v("studyShare(460, 3)"), null);
});

test("the block for a day runs on past Year 1", () => {
  assert.deepEqual([v(`studyBlockOf(${D("2026-09-28")})`), v(`studyBlockOf(${D("2026-12-02")})`), v(`studyBlockOf(${D("2027-07-02")})`)], [4, 6, 14]);
});

// Call on Tue 8 Dec 2026, 17:00 to 08:00.
const DEC8 = `[{s: ${H("2026-12-08", 17)}, e: ${H("2026-12-09", 8)}}]`;
const aheadKeys = a => a.map(n => [v(`fmtDate(new Date(${JSON.stringify(n.day)}))`), n.from, n.to]);

test("the nights ahead: tonight unless it's read, then each reading night, call nights skipped", () => {
  const a = v(`studyAhead(${D("2026-12-02")}, ${st({"2026-10-19": 39}, FULL)}, ${DEC8}, {until: ${D("2026-12-09")}})`);
  assert.deepEqual(aheadKeys(a), [["2026-12-02", 39, 42], ["2026-12-04", 42, 45], ["2026-12-05", 45, 48], ["2026-12-06", 48, 52],
    ["2026-12-07", 52, 55], ["2026-12-09", 55, 58]]);
  const read = v(`studyAhead(${D("2026-12-02")}, ${st({"2026-10-19": 39, "2026-12-02": 42}, FULL)}, ${DEC8}, {until: ${D("2026-12-04")}})`);
  assert.deepEqual(aheadKeys(read), [["2026-12-04", 42, 45]]);
  const part = v(`studyAhead(${D("2026-12-02")}, ${st({"2026-10-19": 39, "2026-12-02": 40}, FULL)}, ${DEC8}, {until: ${D("2026-12-04")}})`);
  assert.deepEqual(aheadKeys(part), [["2026-12-02", 39, 42], ["2026-12-04", 42, 45]]);
});

test("the call schedule GI Hub knows runs to the end of the last block with call", () => {
  const nights = ["2026-11-25", "2026-11-30", "2026-12-08", "2026-12-14", "2026-12-16"].map(d => `{s: ${H(d, 17)}, e: ${H(d, 17)} + 15 * 3600000}`);
  const h = v(`(() => { const h = studyCallHorizon([${nights}]); return {end: fmtDate(h.end), lost: h.lost, rate: h.rate}; })()`);
  assert.deepEqual(h, {end: "2026-12-16", lost: 5, rate: 5 / 24});
  assert.deepEqual(v("studyCallHorizon([])"), {end: null, lost: null, rate: 5 / 24});
  // Shifts aren't call: they neither stretch the call schedule nor count in its share.
  const shift = `{s: ${H("2027-01-02", 16)}, e: ${H("2027-01-03", 8)}, work: true}`;
  assert.deepEqual(v(`studyCallHorizon([${shift}])`), {end: null, lost: null, rate: 5 / 24});
  assert.deepEqual(v(`studyCallHorizon([${nights}, ${shift}]).lost`), h.lost);
});

test("past the call schedule, a night is lost to call as often as in the blocks GI Hub knows, all of them together", () => {
  const night = d => `{s: ${H(d, 17)}, e: ${H(d, 17)} + 15 * 3600000}`;
  const h = str => v(`(() => { const h = studyCallHorizon([${str}]); return {end: fmtDate(h.end), lost: h.lost, rate: h.rate}; })()`);
  const seven = ["2026-12-18", "2026-12-21", "2026-12-26", "2026-12-29", "2027-01-02", "2027-01-05", "2027-01-11"].map(night);
  const three = ["2027-01-18", "2027-01-27", "2027-02-06"].map(night);
  assert.deepEqual(h(seven), {end: "2027-01-13", lost: 7, rate: 7 / 24});
  // Block 8's sheet, a light one, comes in: 10 nights over two blocks, not 3 from here on.
  assert.deepEqual(h([...seven, ...three]), {end: "2027-02-10", lost: 5, rate: 10 / 48});
  // A block with no call on it (an ICU block, say) says nothing about the ones to come.
  assert.deepEqual(h([...seven, night("2027-02-12"), night("2027-02-20"), night("2027-02-27")]), {end: "2027-03-10", lost: 5, rate: 10 / 48});
  // Call from before the reading plan began counts in its own block.
  assert.deepEqual(h([night("2026-08-04"), night("2026-08-11"), ...seven]), {end: "2027-01-13", lost: 4.5, rate: 9 / 48});
});

test("finish: the last reading night, allowing for call past the schedule GI Hub knows", () => {
  const fin = (log, str, per) => v(`(() => { const f = studyFinish(${D("2027-03-01")}, ${st(log)}, ${str}${per ? ", " + per : ""});
    return f && {date: fmtDate(f.date), n: f.nights.length}; })()`);
  // A day shift on Sat 13 Mar (not a night): the schedule runs to Block 10's end with no call nights.
  const day = `[{s: ${H("2027-03-13", 8)}, e: ${H("2027-03-13", 17)}}]`;
  assert.deepEqual(fin({"2027-02-28": 454}, day), {date: "2027-03-02", n: 2});
  assert.deepEqual(fin({"2027-02-28": 454}, day, 5), {date: "2027-03-01", n: 1});
  // No call known: after tonight, nights count at 19/24 (skip Tue, read Wed, Fri, Sat).
  assert.deepEqual(fin({"2027-02-28": 448}, "[]"), {date: "2027-03-06", n: 4});
  assert.equal(fin({"2027-02-28": 460}, "[]"), null);
});
