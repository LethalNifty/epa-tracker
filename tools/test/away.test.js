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
