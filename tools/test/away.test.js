"use strict";
// Days away ("I'm away" on an all-day event): no work hours, no EPA reminder and no
// reading on them, in Agenda, in Study and in the plan of reminders; and the days
// the hospitals keep, which have no work hours either. Full app only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");

const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
// A long weekend away, Friday 15 to Monday 18 January.
const trip = (x = {}) => ({id: "atrip0001", t: "Toronto", d: "2027-01-15", d2: "2027-01-18", s: null, e: null, n: "", away: true, ...x});
const phone = (items, today = "2027-01-05", extra = {}) => load({today, state: state({}, {agenda: {items}, ...extra})});
const kinds = (h, iso) => h.val(`agDay("${iso}").map(r => r.k)`);

// ---- On an event -------------------------------------------------------------------------------
test("away is kept on an all-day event, and only there", () => {
  const h = phone([]), clean = x => h.val(`agItemClean(${JSON.stringify(x)})`);
  assert.equal(clean(trip()).away, true);
  assert.equal(clean(trip({d2: null})).away, true, "one day too");
  for (const x of [trip({away: false}), trip({away: "yes"}), trip({s: "09:00"}), trip({d2: null, s: "08:00", todo: {q: "", tom: 0, done: null}})])
    assert.equal("away" in clean(x), false, JSON.stringify(x));
  // Saved, and there again when the app opens; with a time it's gone.
  const again = load({today: "2027-01-05", store: phone([trip()]).store});
  assert.equal(again.val("agState().items[0].away"), true);
  again.run(`agUpdate("atrip0001", {t: "Toronto, by train"})`);
  assert.equal(again.saved().agenda.items[0].away, true);
  again.run(`agUpdate("atrip0001", {s: "09:00"})`);
  assert.equal("away" in again.saved().agenda.items[0], false);
});

test("the day you're away on: which event has you away, each day of it", () => {
  const h = phone([{id: "aother0001", t: "Visit", d: "2027-01-14", d2: "2027-01-20", s: null, e: null}, trip()]);
  assert.deepEqual(["2027-01-14", "2027-01-15", "2027-01-17", "2027-01-18", "2027-01-19"].map(d => h.val(`(agAwayOn("${d}") || {}).id`)),
    [undefined, "atrip0001", "atrip0001", "atrip0001", undefined]);
});

test("a day away has no work hours and no reading; the day before and the day after have both", () => {
  const h = phone([trip()]);
  assert.deepEqual(["2027-01-13", "2027-01-15", "2027-01-16", "2027-01-18", "2027-01-19"].map(d => kinds(h, d)),
    [["work", "read"], ["all"], ["all"], ["all"], ["work", "read"]]);
  // The same trip without it changes nothing.
  assert.deepEqual(kinds(phone([trip({away: undefined})]), "2027-01-18"), ["all", "work", "read"]);
});

test("its row says you're away, and until when; on its last day, only that you are", () => {
  const h = phone([trip()]), row = d => h.val(`(r => [r.away, r.last])(agDay("${d}")[0])`);
  assert.deepEqual([row("2027-01-15"), row("2027-01-17"), row("2027-01-18")], [[true, "2027-01-18"], [true, "2027-01-18"], [true, null]]);
  // Every year: until the end of that year's.
  const y = phone([trip({rep: "y"})], "2028-01-04");
  assert.deepEqual(y.val(`(r => [r.away, r.last])(agDay("2028-01-16")[0])`), [true, "2028-01-18"]);
});

test("the days the hospitals keep say their name and have no work hours", () => {
  const h = phone([]), hol = d => h.val(`agDay("${d}").filter(r => r.k === "hol" || r.k === "work").map(r => r.t)`);
  assert.deepEqual([hol("2026-12-28"), hol("2027-08-02"), hol("2027-12-28")], [["Boxing Day (observed)"], ["Terry Fox Day"], ["Boxing Day (observed)"]]);
  assert.deepEqual(hol("2026-12-25"), ["Christmas Day"]);
  assert.equal(hol("2026-12-29").length, 1, "the day after is work");
});

test("the nights you're away, for Study: midnight to midnight, each time one repeats, for two years", () => {
  assert.deepEqual(phone([trip()]).val("agAwayNights()"), [{s: at(2027, 1, 15), e: at(2027, 1, 19), away: true}]);
  assert.deepEqual(phone([trip({d2: null})]).val("agAwayNights()"), [{s: at(2027, 1, 15), e: at(2027, 1, 16), away: true}]);
  assert.deepEqual(phone([trip({away: undefined})]).val("agAwayNights()"), []);
  const y = phone([trip({rep: "y"})]).val("agAwayNights()");
  assert.deepEqual(y.map(x => new Date(x.s).getFullYear()), [2027, 2028]);
});

// ---- In Study ------------------------------------------------------------------------------------
const reader = (items, today = "2027-01-05") => phone(items, today, {study: {log: {"2026-12-30": 74}, q: {}, pauses: []}});
const night = (h, d, pauses = []) => h.val(`studyNightKind(agDate("${d}"), studyStretchList(), ${JSON.stringify(pauses)})`);

test("a night away is a night off, a Thursday too; a pause, call and a night shift say so first", () => {
  const h = reader([trip({d: "2027-01-14"}), {id: "ashift0001", t: "ICU night shift", d: "2027-01-17", d2: "2027-01-18", s: "16:00", e: "08:00", c: "work"}]);
  h.run(`CallStore.state.shifts = {a: {uid: "a", s: new Date(2027, 0, 16, 17).getTime(), e: new Date(2027, 0, 17, 8).getTime(), so: null,
    hsc: {att: "Attending A", res: null}, stb: {att: "Attending B", res: null}}};`);
  assert.deepEqual(["2027-01-13", "2027-01-14", "2027-01-15", "2027-01-16", "2027-01-17", "2027-01-18", "2027-01-19"].map(d => night(h, d)),
    ["read", "away", "away", "call", "shift", "away", "read"]);
  assert.equal(night(h, "2027-01-15", [{a: "2027-01-15", b: "2027-01-15"}]), "pause");
});

test("days away move the finish date, never the pages of a night, and never pass for call", () => {
  const without = reader([]), h = reader([trip()]);
  const nights = p => p.val(`studyAhead(getToday(), Store.state.study, studyStretchList(), {until: agDate("2027-01-25")}).map(n => [fmtDate(n.day), n.to - n.from])`);
  const days = p => nights(p).map(n => n[0]);
  assert.deepEqual(days(without).filter(d => !days(h).includes(d)), ["2027-01-15", "2027-01-16", "2027-01-17", "2027-01-18"]);
  assert.ok(nights(h).every(n => n[1] <= 4), "no night takes on a missed one's pages");
  const finish = p => p.val(`fmtDate(studyFinish(getToday(), Store.state.study, studyStretchList()).date)`);
  assert.ok(finish(h) > finish(without), finish(h) + " after " + finish(without));
  assert.deepEqual(h.val("studyCallHorizon(studyStretchList())"), without.val("studyCallHorizon(studyStretchList())"));
});

test("Study, its Nights and Week say you're away; the reminder's words do too", () => {
  const h = reader([trip()], "2027-01-16");
  h.click("tab", {page: "study"});
  let html = h.html();
  assert.match(html, /<div class="sm-title">You're away tonight\.<\/div>/);
  assert.match(html, /Next reading night · Tue 19 Jan/);
  assert.match(html, /<div class="ng k-away s-today" title="Sat 16 Jan"><span class="ng-d">16<\/span><span class="ng-call"><\/span><\/div>/);
  assert.match(html, /<span><i class="lg away"><\/i>Away<\/span>/);
  assert.match(html, /every night but Thursday; call nights, night shifts and days away are skipped\./);
  h.click("tab", {page: "week"});
  assert.match(h.html(), /<span class="mono">Tonight<\/span><b>Night off<\/b>/);
  const brief = h.val("remindBrief(callNow())");
  assert.equal(brief.study.nights[0].kind, "away");
  assert.deepEqual(h.val(`(n => [n.title, n.body.slice(0, 14)])(noticeFor({kind: "study"}, ${JSON.stringify(brief)}, callNow()))`), ["No reading tonight", "Next: Tue, pp."]);
  // Nobody away, no key for it.
  const g = reader([], "2027-01-16");
  g.click("tab", {page: "study"});
  html = g.html();
  assert.doesNotMatch(html, /lg away|You're away/);
});

// ---- Reminders ------------------------------------------------------------------------------------
const p2 = n => String(n).padStart(2, "0");
const wall = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const plan = (h, kinds) => h.val("alertPlan(callNow())").filter(a => kinds.includes(a.kind)).map(a => [a.kind, wall(a.t)]);

test("no EPA reminder on a Monday or Wednesday you're away; the others stay", () => {
  const h = reader([trip({d: "2027-01-10", d2: "2027-01-18"})]);
  assert.deepEqual(plan(h, ["week", "ask"]).map(a => a[1].slice(0, 10)).filter(d => d <= "2027-01-31"),
    ["2027-01-06", "2027-01-20", "2027-01-25", "2027-01-27"]);
  assert.deepEqual(plan(reader([]), ["week", "ask"]).map(a => a[1].slice(0, 10)).filter(d => d <= "2027-01-20"),
    ["2027-01-06", "2027-01-11", "2027-01-13", "2027-01-18", "2027-01-20"]);
});

test("no 20:00 reading reminder on a night away; pearls, call, events and to-dos still come", () => {
  const h = reader([trip(), {id: "adinner001", t: "Dinner", d: "2027-01-16", d2: null, s: "18:00", e: "20:00", al: null},
    {id: "atodo00001", t: "Check in", d: "2027-01-17", d2: null, s: "09:00", e: null, todo: {q: "", tom: 0, done: null}}]);
  h.run(`CallStore.state.shifts = {a: {uid: "a", s: new Date(2027, 0, 18, 17).getTime(), e: new Date(2027, 0, 19, 8).getTime(), so: null,
    hsc: {att: "Attending A", res: null}, stb: {att: "Attending B", res: null}}};`);
  const within = kinds => plan(h, kinds).filter(a => a[1] >= "2027-01-14" && a[1] < "2027-01-20");
  assert.deepEqual(within(["study"]), [["study", "2027-01-19T20:00"]], "Thursday's soccer, the trip, then the night you're back");
  assert.deepEqual(within(["pearls", "call", "ev", "todo"]), [["ev", "2027-01-16T17:30"], ["todo", "2027-01-17T09:00"], ["pearls", "2027-01-17T17:00"], ["call", "2027-01-18T16:00"]]);
  assert.deepEqual(within(["eve"]), [["eve", "2027-01-14T19:00"], ["eve", "2027-01-15T19:00"]], "the trip itself, then dinner");
});

test("away for all five weeks of the plan: there's still a reminder to come, and what it says", () => {
  const h = reader([trip({d: "2027-01-01", d2: "2027-03-01"})]);
  assert.deepEqual(plan(h, ["week", "ask", "study"]), []);
  assert.equal(h.val("remindNext(callNow()).msg.kind"), "pearls");
  assert.ok(h.val("remindNext(callNow()).notice.title"));
});
