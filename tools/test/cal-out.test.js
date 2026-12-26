"use strict";
// GI Hub's calendar for the iPhone (cal-out.js): the file the phone makes, read
// back with GI Hub's own calendar reader, and how it gets to the sender (its
// real code, tell-rig.js). Invented events and names only, and every address is
// made up as the test runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");
const {at, ev} = require("./tell-rig");

const HERE = "Etc/GMT+5";
test.afterEach(() => { process.env.TZ = HERE; });

const TODAY = "2026-11-09", ALL = {ev: true, call: true, read: true};   // a Monday
const WHO = {so: "Moss", hsc: {att: "Brook", res: "Flint"}, stb: {att: "Casey", res: null}};
// Back to back, so one stretch: Friday evening to Saturday evening; then a Tuesday night.
const CALLS = [[at(2026, 11, 20, 17), at(2026, 11, 21, 8)], [at(2026, 11, 21, 8), at(2026, 11, 21, 17)], [at(2026, 11, 24, 17), at(2026, 11, 25, 8)]];
function phone(items, {today = TODAY, calls = [], more = {}} = {}) {
  const store = new Map([["gi-call-v1", JSON.stringify({v: 1, shifts: Object.fromEntries(calls.map(([s, e], i) => ["x" + i, {uid: "x" + i, s, e, ...WHO}])), nums: {hsc: "555-0101", stb: "555-0202"}, last: null})]]);
  const h = load({today, state: state({}, {agenda: {items, ...more}}), store});
  h.setNow(today + "T14:00");
  return h;
}
const file = (h, parts = ALL) => h.val(`coutText(coutList(callNow(), ${JSON.stringify(parts)}), callNow())`);
// Its events as GI Hub's own reader has them, soonest first: [name, day, last day, start, end].
const read = (h, text) => h.val(`agParseICS(${JSON.stringify(text)}).items || []`).map(x => [x.t, x.d, x.d2 || null, x.s, x.e || null]);
const named = (h, name, parts) => read(h, file(h, parts)).filter(x => x[0] === name).map(x => x.slice(1));

const EVERY = [
  ev("a1", "Dentist", "2026-11-10", "09:30", "10:30"), ev("a2", "No end", "2026-11-11", "12:00", null), ev("a3", "Day off", "2026-11-12", null, null),
  ev("a4", "Florida", "2026-11-13", null, null, {d2: "2026-11-17", away: true}), ev("a5", "Night shift", "2026-11-19", "20:00", "07:00"),
  ev("a6", "Course", "2026-11-23", "09:00", "16:00", {d2: "2026-11-25"}), ev("a7", "Soccer", "2026-10-01", "20:00", "21:30", {rep: "w"}),
  ev("a8", "Gym", "2026-11-02", "06:30", "07:15", {rep: "w", days: [1, 3, 5], until: "2027-03-31", skip: ["2026-11-11", "2026-12-25"]}),
  ev("a9", "Trivia", "2026-11-04", "19:30", "21:30", {rep: "w", every: 2}), ev("b1", "Rent", "2026-01-31", null, null, {rep: "m"}),
  ev("b2", "Tumour board", "2026-09-08", "07:30", "08:30", {rep: "m", nth: {n: 2, wd: 2}}), ev("b3", "Birthday", "2020-03-04", null, null, {rep: "y"}),
  ev("b4", "Walk", "2026-12-01", "12:15", "12:45", {rep: "d", every: 3, until: "2027-01-31"}), ev("b5", "Cabin", "2026-08-07", null, null, {rep: "m", d2: "2026-08-10"})];

test("every event is in it on the days Agenda has it, each time of a repeat written out", () => {
  const h = phone(EVERY);
  const want = h.val(`(() => { const out = []; for (let k = -28; k <= 366; k++) { const d = agAddDays(agToday(), k);
    for (const it of agItems()) if (agStartsOn(it, d)) out.push([it.t, d, it.d2 ? agAddDays(d, agDiff(it.d, it.d2)) : null, it.s, it.e]); } return out; })()`);
  const got = read(h, file(h, {ev: true})), key = x => x.join("|");
  assert.ok(want.length > 180, want.length);
  assert.deepEqual(got.map(key).sort(), want.map(key).sort());
  assert.deepEqual(named(h, "Florida"), [["2026-11-13", "2026-11-17", null, null]]);
  assert.deepEqual(named(h, "Night shift"), [["2026-11-19", "2026-11-20", "20:00", "07:00"]]);
  assert.deepEqual(named(h, "Gym").slice(0, 6).map(x => x[0]), ["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-09", "2026-11-13", "2026-11-16"]);
  assert.deepEqual(named(h, "Tumour board").slice(0, 3).map(x => x[0]), ["2026-10-13", "2026-11-10", "2026-12-08"]);
  assert.deepEqual(named(h, "Birthday"), [["2027-03-04", null, null, null]]);
  // An hour is the phone's own, wherever it is; a whole day is a date.
  const text = file(h, {ev: true});
  assert.match(text, /\r\nDTSTART:20261110T093000\r\nDTEND:20261110T103000\r\nSUMMARY:Dentist\r\n/);
  assert.match(text, /\r\nDTSTART:20261111T120000\r\nSUMMARY:No end\r\n/);
  assert.match(text, /\r\nDTSTART;VALUE=DATE:20261113\r\nDTEND;VALUE=DATE:20261118\r\nSUMMARY:Florida\r\n/);
  // Each its own name in the file, the same one every time it's made.
  const uids = [...text.matchAll(/\r\nUID:(.*)\r\n/g)].map(m => m[1]);
  assert.equal(new Set(uids).size, uids.length);
  assert.ok(uids.includes("a7-20261112@gi-hub"));
});

test("from four weeks back to a year ahead, with what was already under way then", () => {
  const h = phone([ev("a1", "Too old", "2026-10-11", "09:00", "10:00"), ev("a2", "Oldest", "2026-10-12", "09:00", "10:00"), ev("a3", "Long trip", "2026-10-08", null, null, {d2: "2026-10-13"}),
    ev("a4", "Last", "2027-11-10", "09:00", "10:00"), ev("a5", "Too far", "2027-11-11", "09:00", "10:00"), ev("a6", "Fellowship", "2026-07-01", null, null, {d2: "2028-06-30"}),
    ev("a7", "Open course", "2026-11-23", "09:00", null, {d2: "2026-11-25"})]);
  assert.deepEqual(read(h, file(h)).filter(x => x[0] !== "Reading"), [["Fellowship", "2026-07-01", "2028-06-30", null, null], ["Long trip", "2026-10-08", "2026-10-13", null, null], ["Oldest", "2026-10-12", null, "09:00", "10:00"],
    ["Open course", "2026-11-23", "2026-11-26", "09:00", "00:00"], ["Last", "2027-11-10", null, "09:00", "10:00"]]);
});

test("a call is On call from start to end, at its own moment, and nothing about who or where", () => {
  const h = phone([], {calls: CALLS}), text = file(h);
  assert.deepEqual(named(h, "On call"), [["2026-11-20", "2026-11-21", "17:00", "17:00"], ["2026-11-24", "2026-11-25", "17:00", "08:00"]]);
  assert.match(text, /\r\nDTSTART:20261120T220000Z\r\nDTEND:20261121T220000Z\r\nSUMMARY:On call\r\n/);
  assert.doesNotMatch(text, /Brook|Casey|Flint|Moss|555|HSC|St\. ?B/);
  // Made while travelling, it's the same moment.
  process.env.TZ = "America/Vancouver";
  assert.match(file(phone([], {calls: CALLS})), /\r\nDTSTART:20261120T220000Z\r\nDTEND:20261121T220000Z\r\n/);
});

test("Reading at 20:00 on the nights the reminders have it, never what it is", () => {
  const h = phone([ev("a1", "Florida", "2026-11-13", null, null, {d2: "2026-11-17", away: true})], {calls: CALLS});
  const nights = h.val(`alertPlan(callNow()).filter(a => a.kind === "study").map(a => fmtDate(new Date(a.t)))`), got = named(h, "Reading");
  assert.ok(nights.length > 15);
  assert.deepEqual(got, nights.map(d => [d, null, "20:00", null]));
  for (const d of ["2026-11-15", "2026-11-20", "2026-11-24"]) assert.equal(nights.includes(d), false, d);
  assert.doesNotMatch(file(h), /Yamada|Mayo|pp\./);
});

test("each part has its own switch", () => {
  const h = phone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30")], {calls: CALLS});
  const names = parts => [...new Set(read(h, file(h, parts)).map(x => x[0]))].sort();
  assert.deepEqual(names(ALL), ["Dentist", "On call", "Reading"]);
  assert.deepEqual(names({ev: true, call: false, read: false}), ["Dentist"]);
  assert.deepEqual(names({ev: false, call: true, read: false}), ["On call"]);
  assert.deepEqual(names({ev: false, call: false, read: true}), ["Reading"]);
  assert.deepEqual(names({ev: false, call: false, read: false}), []);
});

test("nothing else is ever in it: to-dos, details, notes, work hours, alerts, or the iPhone's own events", () => {
  const h = phone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30", {n: "Bring the xylophone", al: ["1d@19:00"]}), ev("a2", "Water the zinnias", "2026-11-11", "08:00", null, {todo: {q: "Did you?", tom: 0, done: null}})],
    {calls: CALLS, more: {notes: [{id: "nq1", t: "Quartz locker", ts: "2026-11-01T10:00:00.000Z"}]}});
  h.run(`cinTake({id: "cabcdefghij", at: ${at(2026, 11, 9, 12)}, off: -300, items: [{t: "Jamboree", s: "2026-11-10T15:00", e: "2026-11-10T16:00", c: "Work"}]}); cinLoad().on = true`);
  assert.equal(h.val(`agDay("2026-11-10").some(r => r.t === "Jamboree")`), true);
  assert.equal(h.val(`agDay("2026-11-10").some(r => r.k === "work")`), true);
  const text = file(h);
  assert.doesNotMatch(text, /xylophone|zinnias|Quartz|Jamboree|Consults|VALARM|DESCRIPTION|LOCATION|ATTENDEE|URL/);
  assert.deepEqual([...new Set(text.split("\r\n").filter(l => !l.startsWith(" ")).map(l => l.split(/[:;]/)[0]))].sort(),
    ["", "BEGIN", "CALSCALE", "DTEND", "DTSTAMP", "DTSTART", "END", "METHOD", "NAME", "PRODID", "REFRESH-INTERVAL", "SUMMARY", "UID", "VERSION", "X-APPLE-CALENDAR-COLOR", "X-PUBLISHED-TTL", "X-WR-CALNAME"]);
});

test("written as calendars read it: odd letters kept, no line over 75 bytes, and the same file from the same day", () => {
  const long = "Réunion d'équipe, salle 3; apporter le café \\ thé et des croissants 🥐🥐🥐 pour tout le monde, dès huit heures";
  const h = phone([ev("a1", long, "2026-11-10", "09:30", "10:30"), ev("a2", "Two\nlines\tand a tab", "2026-11-11", "09:30", "10:30"), ev("a3", "🥐".repeat(60), "2026-11-12", "09:30", "10:30"), ev("a4", "a".repeat(120), "2026-11-13", null, null)]);
  const text = file(h);
  assert.deepEqual(read(h, text).filter(x => x[0] !== "Reading").map(x => x[0]), [long, "Two lines and a tab", "🥐".repeat(60), "a".repeat(120)]);
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && text.endsWith("\r\nEND:VCALENDAR\r\n"));
  assert.match(text, /\r\nX-WR-CALNAME:GI Hub\r\n/);
  assert.equal(/[^\r]\n|\r[^\n]/.test(text), false);
  for (const l of text.split("\r\n")) { const n = Buffer.byteLength(l); assert.ok(n <= 75, n + ": " + l); assert.equal(l.includes("\ufffd"), false); assert.equal(Buffer.from(l).toString(), l); }
  assert.equal(file(h), text);
});

test("however much there is it stays under what the sender takes, with the furthest off left out", () => {
  const items = Array.from({length: 5}, (_, i) => ev("d" + i, "Every day " + i, "2026-01-01", "09:00", "10:00", {rep: "d"}))
    .concat(Array.from({length: 2000}, (_, i) => ev("e" + i, "One of many, " + i, `2027-${String(1 + i % 10).padStart(2, "0")}-${String(1 + i % 28).padStart(2, "0")}`, "10:00", "11:00")));
  const h = phone(items), t0 = process.hrtime.bigint(), text = file(h), ms = Number(process.hrtime.bigint() - t0) / 1e6, got = read(h, text);
  assert.ok(text.length <= 450000 && text.length > 440000, String(text.length));
  assert.ok(text.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  const last = got.at(-1)[1];
  assert.equal(got.filter(x => x[1] < last && x[0].startsWith("Every day")).length, 5 * h.val(`agDiff("2026-10-12", "${last}")`), "nothing sooner is missing");
  assert.ok(ms < 2000, ms + " ms");
});
