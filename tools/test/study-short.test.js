"use strict";
// Short nights (study.js): one page and one question, picked or offered first
// after a few nights with nothing read, and what they change.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

const app = load({today: "2026-09-28"});
const v = app.val;
const D = iso => `new Date(${iso.slice(0, 4)}, ${+iso.slice(5, 7) - 1}, ${+iso.slice(8, 10)}, 12)`;
const H = (iso, h) => `new Date(${iso.slice(0, 4)}, ${+iso.slice(5, 7) - 1}, ${+iso.slice(8, 10)}, ${h}).getTime()`;
const st = (log = {}, extra = {}) => JSON.stringify({log, q: {}, pauses: [], qa: {}, ...extra});
const tonight = (iso, log, extra, stretches = "[]") => v(`studyTonight(${D(iso)}, ${st(log, extra)}, ${stretches})`);
const short = (iso, log, extra, stretches = "[]") => tonight(iso, log, extra, stretches).short;
const call = iso => `{s: ${H(iso, 17)}, e: ${H(iso, 17)} + 15 * 3600000}`;

test("a short night is one page from the bookmark", () => {
  const t = tonight("2026-09-30", {}, {short: {"2026-09-30": true}});
  assert.deepEqual([t.short, t.from, t.to, t.n, t.done], [true, 0, 1, 1, false]);
  assert.equal(t.next.from, 1);   // Friday picks up from there
  assert.equal(tonight("2026-09-30", {}).short, false);
});

test("a short night never stretches to a chapter's end", () => {
  // Chapter 3 ends at 10: a full night from 7 stops there, and a page from 8 stays a page.
  const t = tonight("2026-10-03", {"2026-10-02": 8}, {short: {"2026-10-03": true}});
  assert.deepEqual([t.from, t.to], [8, 9]);
});

test("one page read makes a short night done, and it counts like any other", () => {
  const s = {short: {"2026-09-30": true}};
  assert.equal(tonight("2026-09-30", {"2026-09-30": 1}, s).done, true);
  const n = v(`studyNights(4, ${D("2026-10-02")}, ${st({"2026-09-30": 1}, s)}, [])`).find(x => x.key === "2026-09-30");
  assert.equal(n.state, "done");
  // Part-way through a full night, picking Short finishes it.
  assert.equal(tonight("2026-09-30", {"2026-09-30": 2}).done, false);
  assert.equal(tonight("2026-09-30", {"2026-09-30": 2}, s).done, true);
});

test("after three reading nights with nothing read, tonight starts short", () => {
  // Read Fri 2 Oct; Sat 3, Sun 4 and Mon 5 missed.
  const log = {"2026-10-02": 6};
  assert.equal(short("2026-10-05", log), false);
  assert.equal(short("2026-10-06", log), true);
  assert.equal(tonight("2026-10-06", log).n, 1);
});

test("nights off neither count as missed nor start the count again", () => {
  // Read Wed 30 Sep. Thu 1 is soccer, Fri 2 and Sat 3 missed, Sun 4 on call.
  const log = {"2026-09-30": 3}, str = `[${call("2026-10-04")}]`;
  assert.equal(short("2026-10-05", log, {}, str), false);
  assert.equal(short("2026-10-06", log, {}, str), true);
  assert.equal(short("2026-10-05", log), true);   // without the call night, three were missed
  // A pause is a night off too.
  assert.equal(short("2026-10-06", log, {pauses: [{a: "2026-10-02", b: "2026-10-03"}]}), false);
});

test("a night marked Not tonight counts as missed", () => {
  const log = {"2026-10-02": 6}, pauses = ["2026-10-03", "2026-10-04", "2026-10-05"].map(d => ({a: d, b: d, skip: true}));
  assert.equal(short("2026-10-06", log, {pauses}), true);
});

test("anything read ends the run, on a night off too", () => {
  // Fri 2, Sat 3, Sun 4 missed; a page on Mon 5; Tue 6 is a full night.
  assert.equal(short("2026-10-06", {"2026-09-30": 3, "2026-10-05": 4}), false);
  // Mon 5, Tue 6, Wed 7 missed, two pages on Thu 8 (soccer): Fri 9 is full.
  assert.equal(short("2026-10-09", {"2026-10-04": 9}), true);
  assert.equal(short("2026-10-09", {"2026-10-04": 9, "2026-10-08": 11}), false);
});

test("nothing is missed before the plan starts", () => {
  assert.equal(short("2026-09-30", {}), false);
  assert.equal(short("2026-10-03", {}), false);   // Wed 30 and Fri 2: two
  assert.equal(short("2026-10-04", {}), true);
});

test("Full night picked holds for that day only", () => {
  const log = {"2026-10-02": 6}, extra = {short: {"2026-10-06": false}};
  const t = tonight("2026-10-06", log, extra);
  assert.deepEqual([t.short, t.n], [false, 4]);   // four: chapter 3 ends there
  assert.equal(short("2026-10-07", log, extra), true);
});

test("a night off is never short", () => {
  assert.equal(short("2026-10-08", {"2026-10-02": 6}), false);
  assert.equal(short("2026-10-08", {"2026-10-02": 6}, {short: {"2026-10-08": true}}), false);
});

test("the nights ahead and the finish date follow a short night", () => {
  const ahead = extra => v(`studyAhead(${D("2027-03-01")}, ${st({"2027-02-28": 454}, extra)}, [], {thin: false})`).map(n => [n.from, n.to]);
  assert.deepEqual(ahead(), [[454, 457], [457, 460]]);
  assert.deepEqual(ahead({short: {"2027-03-01": true}}), [[454, 455], [455, 458], [458, 460]]);
  const fin = extra => v(`fmtDate(studyFinish(${D("2027-03-01")}, ${st({"2027-02-28": 454}, extra)}, [${call("2027-03-20")}]).date)`);
  assert.equal(fin(), "2027-03-02");
  assert.equal(fin({short: {"2027-03-01": true}}), "2027-03-03");
});

test("on a night off after three missed, the next night is named short everywhere", () => {
  // Read Fri 2 Oct; Sat 3 to Wed 7 missed. Thu 8 is soccer: Friday is short, and the night after it full.
  const log = {"2026-10-02": 6}, t = tonight("2026-10-08", log);
  assert.deepEqual([t.next.from, t.next.to, t.keep.from, t.keep.to], [6, 7, 6, 7]);
  const ahead = l => v(`studyAhead(${D("2026-10-08")}, ${st(l)}, [], {until: ${D("2026-10-10")}})`).map(n => [n.from, n.to]);
  assert.deepEqual(ahead(log), [[6, 7], [7, 10]]);
  assert.equal(v(`studyBriefNights(${D("2026-10-08")}, ${st(log)}, [])`)[1].pp, "41");
  // Something read tonight anyway: Friday is a full night again.
  assert.deepEqual(ahead({...log, "2026-10-08": 7}), [[7, 10], [10, 13]]);
  assert.equal(tonight("2026-10-08", {...log, "2026-10-08": 7}).next.to, 10);
});

test("a short night asks one page of the week, so the week never reads as falling short", () => {
  // Mon 12 to Sun 18 Oct: six reading nights at 3, one of them short.
  const w = extra => v(`studyWeekRead(new Date(2026, 9, 12), ${st({"2026-10-09": 20}, extra)}, []).planned`);
  assert.equal(w(), 18);
  assert.equal(w({short: {"2026-10-13": true}}), 16);
  assert.equal(w({short: {"2026-10-13": false}}), 18);
  assert.equal(w({short: {"2026-10-15": true}}), 18);   // a Thursday was never planned
});

test("the reminders to come go short once three nights are missed", () => {
  // Read Fri 2 Oct, opened Sat 3: Sat, Sun and Mon as planned, Tuesday short.
  const b = v(`studyBriefNights(${D("2026-10-03")}, ${st({"2026-10-02": 6})}, [])`);
  assert.deepEqual(b.slice(0, 4).map(n => [n.n, !!n.short]), [[4, false], [4, false], [4, false], [1, true]]);
  assert.equal(b[3].pp, "41");
  // Tonight picked short.
  assert.deepEqual(v(`studyBriefNights(${D("2026-10-03")}, ${st({"2026-10-02": 6}, {short: {"2026-10-03": true}})}, [])`).slice(0, 2).map(n => [n.n, !!n.short]),
    [[1, true], [4, false]]);
});

test("a one-page night says p., not pp., in the reminder", () => {
  const h = load({today: "2026-09-30", state: state({}, {study: {log: {}, q: {}, pauses: [], qa: {}, short: {"2026-09-30": true}}})});
  const note = (d, hh = "20:00") => { h.setToday(d); h.setNow(`${d}T${hh}`); return h.val(`noticeFor({kind: "study", t: callNow()}, remindBrief(callNow()), callNow())`); };
  const n = note("2026-09-30");
  assert.deepEqual([n.title, n.body], ["Tonight: p. 35", "Mayo 3 · Esophageal Motility. 1 page."]);
  // A night off names the next night's pages the same way.
  assert.match(note("2026-10-01").body, /^Next: Fri, pp\. 35–37\.$/);
  assert.match(note("2026-10-08").body, /^Next: Fri, p\. 35\.$/);
});

// ---- Saved on the phone ------------------------------------------------------------------
const phone = study => load({today: "2026-10-06", state: state({}, {study})});
const OLD = {log: {"2026-10-02": 6}, q: {q1: {r: 6, of: 8, d: "2026-10-01"}}, pauses: [{a: "2026-11-01", b: "2026-11-03"}],
  qa: {"c3-1": {ok: false, d: "2026-09-30", got: .5}}, per: 4};

test("today's saved data opens exactly as before", () => {
  const h = phone(OLD);
  assert.deepEqual(h.val("Store.state.study"), OLD);
  h.run("Store.save()");
  assert.deepEqual(h.saved().study, OLD);
});

test("the new fields are kept over a restart and a backup", () => {
  const extra = {short: {"2026-10-05": true, "2026-10-06": false}, qr: {"c3-1": [{ok: true, d: "2026-10-04", got: 2}]},
    five: {d: "2026-10-06", ids: ["c3-1", "c3-2"]}, anki: {d: "2026-10-06", done: true}};
  const h = phone({...OLD, ...extra});
  assert.deepEqual(h.val("Store.state.study"), {...OLD, ...extra});
  const g = load({today: "2026-10-06"});
  assert.equal(g.run(`Store.importJSON(${JSON.stringify(h.val("Store.exportJSON()"))}).ok`), true);
  assert.deepEqual(g.val("Store.state.study"), {...OLD, ...extra});
});

test("a new field that isn't what it should be is left out, and the rest still opens", () => {
  const h = phone({...OLD, short: {"2026-10-05": "yes", bad: true}, qr: {a: "x", b: [], c: [{ok: true}, {ok: true, d: "2026-10-01"}]},
    five: {d: "2026-10-06", ids: "c3-1"}, anki: "opened"});
  assert.deepEqual(h.val("Store.state.study"), {...OLD, qr: {c: [{ok: true, d: "2026-10-01"}]}});
});

test("picking Short or Full is saved for today, and undone with the rest", () => {
  const h = phone(OLD);
  h.run("var before = Store.studySnapshot(); Store.setShort(true)");
  assert.deepEqual(h.saved().study.short, {"2026-10-06": true});
  h.run("Store.setShort(false)");
  assert.deepEqual(h.saved().study.short, {"2026-10-06": false});
  h.run("Store.restoreStudy(before)");
  assert.deepEqual(h.saved().study, OLD);
});
