"use strict";
// Calendar sharing at the sender (tools/agenda/calendar.mjs, tell.mjs, worker.mjs):
// what the iPhone's shortcut sends, read and kept until GI Hub takes it, and GI
// Hub's own calendar, served at its secret address. Invented events; every key
// and address is made as the test runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const {mod} = require("./tell-rig");

// 26 December 2026, 12:07 in Winnipeg (UTC-5) and in Toronto alike.
const NOW = Date.UTC(2026, 11, 26, 17, 7);
const NNBSP = "\u202f";
// What the shortcut's Text card gives: the time, then names, starts, ends and calendars, one to a line.
const copyText = (evs, now = "Dec 26, 2026 at 12:07 PM") =>
  [now, ...evs.map(e => e[0]), ...evs.map(e => e[1]), ...evs.map(e => e[2]), ...evs.map(e => e[3])].join("\n");
const one = (s, e, now) => copyText([["Staff meeting", s, e, "Work"]], now);

test("a copy is read block by block: the time, the names, the starts, the ends, the calendars", async () => {
  const {calendarOf} = await mod("calendar.mjs");
  const text = copyText([
    ["Staff meeting", "Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM", "Work"],
    ["Group dinner", "Dec 29, 2026 at 6:30 PM", "Dec 29, 2026 at 9:00 PM", "Family"],
    ["Ski trip", "Jan 2, 2027 at 12:00 AM", "Jan 4, 2027 at 11:59 PM", "Family"],
  ]).replace(/ (AM|PM)/g, NNBSP + "$1");
  assert.deepEqual(calendarOf(text, NOW), {off: -300, items: [
    {t: "Staff meeting", s: "2026-12-28T15:00", e: "2026-12-28T16:00", c: "Work"},
    {t: "Group dinner", s: "2026-12-29T18:30", e: "2026-12-29T21:00", c: "Family"},
    {t: "Ski trip", s: "2027-01-02", e: "2027-01-04", c: "Family"},
  ]});
});

test("every way an iPhone writes a date in English is read, 12 hours or 24", async () => {
  const {calendarOf} = await mod("calendar.mjs");
  for (const [s, e] of [
    ["Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:15 PM"],
    ["December 28, 2026 at 3:00 p.m.", "December 28, 2026 at 4:15 p.m."],
    ["Dec. 28, 2026, 3:00 p.m.", "Dec. 28, 2026, 4:15 p.m."],
    ["Monday, December 28, 2026 at 15:00", "Monday, December 28, 2026 at 16:15"],
    ["Mon, Dec 28, 2026 at 3:00:00 PM", "Mon, Dec 28, 2026 at 4:15:00 PM"],
    ["28 Dec 2026 at 15:00", "28 Dec 2026 at 16:15"],
    ["28 December 2026, 3:00 pm", "28 December 2026, 4:15 pm"],
    ["2026-12-28, 3:00 p.m.", "2026-12-28, 4:15 p.m."],
    ["2026-12-28 15:00", "2026-12-28 16:15"],
    ["2026-12-28T15:00:00-05:00", "2026-12-28T16:15:00-05:00"],
  ]) assert.deepEqual(calendarOf(one(s, e), NOW).items, [{t: "Staff meeting", s: "2026-12-28T15:00", e: "2026-12-28T16:15", c: "Work"}], s);
  // Midnight and noon, and September's four letters.
  assert.deepEqual(calendarOf(one("Sept. 3, 2027 at 12:30 a.m.", "Sept. 3, 2027 at 12:30 p.m."), NOW).items[0].s, "2027-09-03T00:30");
  assert.deepEqual(calendarOf(one("Sept. 3, 2027 at 12:30 a.m.", "Sept. 3, 2027 at 12:30 p.m."), NOW).items[0].e, "2027-09-03T12:30");
});

test("the first line says how far the iPhone's clock is from UTC; exactly noon says nothing", async () => {
  const {calendarOf} = await mod("calendar.mjs"), ev = ["Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM"];
  const off = (now, first) => calendarOf(one(...ev, first), now).off;
  assert.equal(off(NOW, "Dec 26, 2026 at 12:07 PM"), -300);
  assert.equal(off(NOW, "Dec 26, 2026 at 12:06 PM"), -300, "the minute it was sent in");
  assert.equal(off(Date.UTC(2027, 6, 10, 16, 1), "Jul 10, 2027 at 12:01 PM"), -240);
  assert.equal(off(NOW, "Dec 26, 2026 at 10:37 PM"), 330);
  assert.equal(off(NOW, "Dec 27, 2026 at 6:07 AM"), 780);
  assert.equal(off(NOW, "Dec 26, 2026 at 12:00 PM"), null, "the false noon the iPhone sometimes gives");
  assert.equal(off(NOW, "Dec 24, 2026 at 12:07 PM"), null, "another day's time");
});

test("all day is midnight to 23:59, or to midnight, and ends on its last day", async () => {
  const {calendarOf} = await mod("calendar.mjs"), of = (s, e) => { const {s: a, e: z} = calendarOf(one(s, e), NOW).items[0]; return [a, z]; };
  assert.deepEqual(of("Dec 28, 2026 at 12:00 AM", "Dec 28, 2026 at 11:59 PM"), ["2026-12-28", "2026-12-28"]);
  assert.deepEqual(of("Dec 28, 2026 at 12:00 AM", "Dec 29, 2026 at 12:00 AM"), ["2026-12-28", "2026-12-28"]);
  assert.deepEqual(of("Dec 30, 2026 at 12:00 AM", "Jan 1, 2027 at 11:59 PM"), ["2026-12-30", "2027-01-01"]);
  assert.deepEqual(of("Dec 30, 2026 at 12:00 AM", "Jan 2, 2027 at 12:00 AM"), ["2026-12-30", "2027-01-01"]);
  assert.deepEqual(of("Dec 28, 2026 at 12:00 AM", "Dec 28, 2026 at 12:00 AM"), ["2026-12-28", "2026-12-28"]);
  // With hours, midnight is only an end.
  assert.deepEqual(of("Dec 31, 2026 at 8:00 PM", "Jan 1, 2027 at 12:00 AM"), ["2026-12-31T20:00", "2027-01-01T00:00"]);
  assert.deepEqual(of("Dec 28, 2026 at 12:00 AM", "Dec 28, 2026 at 6:00 AM"), ["2026-12-28T00:00", "2026-12-28T06:00"]);
});

test("GI Hub's own calendar is left out, and an event in two calendars comes once", async () => {
  const {calendarOf} = await mod("calendar.mjs"), day = ["Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM"];
  const r = calendarOf(copyText([["Dentist", ...day, "GI Hub"], ["Piano", ...day, "gi hub "], ["Team huddle", ...day, "Work"], ["team huddle", ...day, "Shared"],
    ["Team huddle", "Dec 29, 2026 at 3:00 PM", "Dec 29, 2026 at 4:00 PM", "Shared"]]), NOW);
  assert.deepEqual(r.items.map(x => [x.t, x.c, x.s.slice(8, 10)]), [["Team huddle", "Work", "28"], ["Team huddle", "Shared", "29"]]);
  // Only GI Hub's own: a good copy with nothing in it, so what was there goes.
  assert.deepEqual(calendarOf(copyText([["Dentist", ...day, "GI Hub"]]), NOW), {off: -300, items: []});
});

test("soonest first, without the calendars when that line is missing, and names made to fit", async () => {
  const {calendarOf} = await mod("calendar.mjs");
  const rows = [["  Later  ", "Jan 9, 2027 at 9:00 AM", "Jan 9, 2027 at 10:00 AM"], ["x".repeat(200), "Dec 27, 2026 at 9:00 AM", "Dec 27, 2026 at 10:00 AM"], ["", "Dec 28, 2026 at 12:00 AM", "Dec 28, 2026 at 11:59 PM"]];
  const text = ["Dec 26, 2026 at 12:07 PM", ...rows.map(r => r[0]), ...rows.map(r => r[1]), ...rows.map(r => r[2])].join("\r\n") + "\n\n";
  assert.deepEqual(calendarOf(text, NOW).items.map(x => [x.t, x.c]), [["x".repeat(120), ""], ["No name", ""], ["Later", ""]]);
  // Cut between two letters, never inside one.
  const day = ["Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM"], of = (...e) => calendarOf(copyText([e]), NOW).items[0];
  assert.equal(of("x".repeat(119) + "\u{1F3BF}", ...day, "Work").t, "x".repeat(119));
  assert.equal(of("\u{1F3BF} Ski, lunch; then home", ...day, "Work").t, "\u{1F3BF} Ski, lunch; then home");
  // A calendar with no name of its own, last or not.
  assert.deepEqual(calendarOf(copyText([["One", ...day, "Work"], ["Two", ...day, ""], ["Three", ...day, ""]]) + "\n", NOW).items.map(x => x.c), ["Work", "", ""]);
});

test("a copy that doesn't add up is refused, with what's wrong in words", async () => {
  const {calendarOf} = await mod("calendar.mjs"), a = "Dec 28, 2026 at 3:00 PM", b = "Dec 28, 2026 at 4:00 PM", now = "Dec 26, 2026 at 12:07 PM";
  const no = text => { const r = calendarOf(text, NOW); assert.deepEqual(Object.keys(r), ["no"], text); return r.no; };
  assert.match(no(""), /nothing came/i);
  assert.match(no(now), /no events/i);
  assert.match(no(now + "\n\n\n"), /no events/i);
  assert.match(no(`Staff meeting\n${a}\n${b}\nWork`), /first line.*Current Date/i);
  assert.match(no(`${now}\nStaff meeting\n28/12/26\n28/12/26\nWork`), /dates/i);
  assert.match(no(`${now}\nStaff meeting\n${a}\nWork`), /Start Date.*End Date/i);
  assert.match(no(`${now}\nStaff meeting\nSecond line\n${a}\n${b}\nWork`), /2 names.*1 event/i);
  assert.match(no(`${now}\n${a}\n${b}\nWork`), /Title/);
  assert.match(no(`${now}\nStaff meeting\nDinner\n${a}\n${b}\nWork\nFamily`), /Start Date.*End Date/i, "a line of dates left out");
  assert.match(no(`${now}\nStaff meeting\nDinner\n${a}\n${a}\n${b}\n${b}\nWork`), /1 calendar.*2 events/i);
  assert.match(no(one(b, a)), /ends before it starts/i);
  assert.doesNotMatch(no(one(b, a)), /Staff/, "what's wrong never names an event");
  // A word that only starts like a month, a day that isn't one, and an hour that isn't one are no dates.
  for (const bad of ["Marathon 28, 2026 at 3:00 PM", "Feb 30, 2027 at 3:00 PM", "Dec 28, 2026 at 15:00 PM", "Dec 28, 2026 at 25:00", "Dec 28, 2026"]) assert.match(no(one(bad, bad)), /dates/i, bad);
  assert.match(no(one("Dec 26, 2026 at 12:00 PM", "Dec 26, 2026 at 12:00 PM")), /noon/i);
  const many = n => copyText(Array.from({length: n}, (_, i) => ["Event " + i, a, b, "Work"]));
  assert.match(no(many(1001)), /1000/);
  assert.equal(calendarOf(many(1000), NOW).items.length, 1000);
});

test("something said is never taken for a calendar, even with a date in it", async () => {
  const {isCopy} = await mod("calendar.mjs");
  assert.equal(isCopy(one("Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM")), true);
  // A date alone is what somebody answers "When?" with.
  for (const said of ["December 28, 2026 at 3:30 PM", "Dentist Friday at 9", "Dentist Dec 28, 2026 at 3:00 PM", "Buy milk\nDentist Friday\nCall the vet", "Dec 28 at 3 dentist", "", "Move it to\nDec 28, 2026 at 3:00 PM"]) assert.equal(isCopy(said), false, said);
});
