"use strict";
// Calendar sharing at the sender (tools/agenda/calendar.mjs, tell.mjs, worker.mjs):
// what the iPhone's shortcut sends, read and kept until GI Hub takes it, and GI
// Hub's own calendar, served at its secret address. Invented events; every key
// and address is made as the test runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const nodeCrypto = require("node:crypto");
const {ROOT} = require("./harness");
const {mod, tellPhone, sha, SENDER} = require("./tell-rig");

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

// A Text card with one line put right or wrong: each line's own words for every event.
const CARD = {title: e => e[0], start: e => e[1], end: e => e[2], cal: e => e[3], long: () => "1 hour", none: () => "", blank: null};
const cardText = (evs, ...lines) => ["Dec 26, 2026 at 12:07 PM", ...lines.flatMap(l => CARD[l] ? evs.map(CARD[l]) : [""])].join("\n");
const DAYS4 = [["Staff meeting", "Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM", "Work"], ["Dinner", "Dec 29, 2026 at 6:00 PM", "Dec 29, 2026 at 8:00 PM", "Family"],
  ["Skating", "Dec 30, 2026 at 1:00 PM", "Dec 30, 2026 at 2:30 PM", "Home"], ["Rounds", "Dec 31, 2026 at 7:00 AM", "Dec 31, 2026 at 8:00 AM", "Work"], ["Brunch", "Jan 2, 2027 at 10:00 AM", "Jan 2, 2027 at 11:30 AM", "Family"]];

test("a card with one line wrong is told which line, however many events there are", async () => {
  const {calendarOf} = await mod("calendar.mjs");
  for (const n of [2, 3, 4, 5]) {
    const evs = DAYS4.slice(0, n), no = (...lines) => { const r = calendarOf(cardText(evs, ...lines), NOW); assert.deepEqual(Object.keys(r), ["no"], n + " " + lines); return r.no; };
    const only = (say, line) => { assert.match(say, new RegExp(`\\bline ${line}\\b`), n + ": " + say); for (const x of [2, 3, 4, 5]) if (x !== line) assert.doesNotMatch(say, new RegExp(`\\bline ${x}\\b`), n + ": " + say); };
    assert.equal(calendarOf(cardText(evs, "title", "start", "end", "cal"), NOW).items.length, n);
    only(no("title", "long", "end", "cal"), 3);
    only(no("title", "title", "end", "cal"), 3);
    only(no("title", "none", "end", "cal"), 3);
    only(no("title", "start", "end", "start"), 5);
    // The second date missing: line 4 isn't End Date, or there's a blank line over it.
    for (const wrong of [["title", "start", "long", "cal"], ["title", "start", "cal", "cal"], ["title", "start", "blank", "end", "cal"], ["title", "start", "cal"]]) {
      const say = no(...wrong);
      assert.match(say, /one date/i, say); assert.match(say, /line 4 .*End Date/, say); assert.match(say, /blank line/, say); assert.doesNotMatch(say, /Title|line 5/, say);
    }
    // One line too many before the dates, or after them.
    for (const over of [["blank", "title", "start", "end", "cal"], ["title", "blank", "start", "end", "cal"]]) { const say = no(...over); assert.match(say, /blank line/, say); assert.match(say, new RegExp(`${n + 1} names.*${n} events`), say); }
    const under = no("title", "start", "end", "blank", "cal");
    only(under, 5); assert.match(under, /blank line/);
  }
});

test("a card that repeats a line is refused, not filed wrong", async () => {
  const {calendarOf} = await mod("calendar.mjs"), of = (n, ...lines) => calendarOf(cardText(DAYS4.slice(0, n), ...lines), NOW);
  // Start Date twice, or End Date twice: every event would last no time.
  for (const twice of ["start", "end"]) for (const n of [3, 5]) {
    const r = of(n, "title", twice, twice, "cal");
    assert.deepEqual(Object.keys(r), ["no"]);
    assert.match(r.no, /same.*line 3 is Start Date and line 4 End Date/i);
  }
  // Title twice, or Calendar twice: events named after their calendars, or calendars after events.
  for (const same of ["title", "cal"]) for (const n of [3, 5]) {
    const r = of(n, same, "start", "end", same);
    assert.deepEqual(Object.keys(r), ["no"]);
    assert.match(r.no, /same.*line 2 is Title and line 5 Calendar/i);
  }
  // One or two events can really be like that: a flight's landing, "Birthdays" in Birthdays.
  const a = "Dec 28, 2026 at 3:00 PM", b = "Dec 28, 2026 at 4:00 PM";
  assert.equal(calendarOf(copyText([["Landing", a, a, "Travel"], ["Reminder", b, b, "Home"]]), NOW).items.length, 2);
  assert.equal(calendarOf(copyText([["Birthdays", a, b, "Birthdays"], ["Work", a, b, "Work"]]), NOW).items.length, 2);
  // All-day ones that come from midnight to that same midnight, too.
  const m = "Dec 28, 2026 at 12:00 AM";
  assert.equal(calendarOf(copyText([["Holiday", m, m, "Home"], ["Course", m, m, "Work"], ["Away", m, m, "Home"]]), NOW).items.length, 3);
  // And some of many.
  assert.equal(calendarOf(copyText([["Landing", a, a, "Travel"], ["Lunch", a, b, "Lunch"], ["Dinner", a, b, "Home"]]), NOW).items.length, 3);
});

test("something said is never taken for a calendar, even with a date in it", async () => {
  const {isCopy} = await mod("calendar.mjs");
  assert.equal(isCopy(one("Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM")), true);
  // A date alone is what somebody answers "When?" with.
  for (const said of ["December 28, 2026 at 3:30 PM", "Dentist Friday at 9", "Dentist Dec 28, 2026 at 3:00 PM", "Buy milk\nDentist Friday\nCall the vet", "Dec 28 at 3 dentist", "", "Move it to\nDec 28, 2026 at 3:00 PM"]) assert.equal(isCopy(said), false, said);
});

// ---- Kept until GI Hub takes it --------------------------------------------------------------------
const MEET = ["Staff meeting", "Dec 28, 2026 at 3:00 PM", "Dec 28, 2026 at 4:00 PM", "Work"], TRIP = ["Ski trip", "Jan 2, 2027 at 12:00 AM", "Jan 4, 2027 at 11:59 PM", "Family"];
// A sender with a phone and Tell GI Hub on it: tok, the phone's token; on, the iPhone's events turned on.
async function shared(on = true) {
  const {c, h} = await tellPhone();
  c.now = NOW;
  c.h = h; c.tok = JSON.parse(h.store.get("gi-alerts-v1")).tok;
  c.box = c.env.TELL.storage;
  if (on) assert.equal((await c.as(c.tok, "PUT", "/calendar", {on: true})).status, 200);
  c.copy = (text, key = c.keys.shortcut) => c.as(key, "POST", "/calendar", {text, at: "left over from the copied card", show: 1});
  c.cal = async () => (await (await c.as(c.tok, "GET", "/results")).json()).cal;
  return c;
}
const HOUR = Date.UTC(2026, 11, 26, 18);

test("nothing is kept until GI Hub has the iPhone's events on, and the shortcut is told where to turn them on", async () => {
  const c = await shared(false), r = await c.copy(copyText([MEET]));
  assert.equal(r.status, 409);
  assert.match(await r.text(), /Settings/);
  assert.equal(c.box.m.has("calCopy"), false);
  assert.equal(await c.cal(), undefined);
});

test("a copy is said back in plain words, waits for GI Hub, and is gone once taken", async () => {
  const c = await shared(), r = await c.copy(copyText([MEET, TRIP]));
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /^text\/plain/);
  assert.equal(await r.text(), "Copied 2 events, to 2 Jan.");
  const {id} = await c.cal();
  assert.match(id, /^c[a-z0-9]{10}$/);
  const got = await c.as(c.tok, "GET", "/calendar");
  assert.equal(got.status, 200);
  assert.deepEqual(await got.json(), {id, at: NOW, off: -300, items: [
    {t: "Staff meeting", s: "2026-12-28T15:00", e: "2026-12-28T16:00", c: "Work"}, {t: "Ski trip", s: "2027-01-02", e: "2027-01-04", c: "Family"}]});
  assert.equal((await c.as(c.tok, "DELETE", "/calendar/" + id)).status, 200);
  assert.deepEqual(await c.cal(), {});
  assert.equal((await c.as(c.tok, "GET", "/calendar")).status, 404);
  assert.equal(c.box.m.has("calCopy"), false);
  assert.equal(await (await c.copy(copyText([[...MEET.slice(0, 3), "GI Hub"]]))).text(), "Copied. Nothing there but GI Hub's own events.");
  assert.equal(await (await c.copy(copyText([MEET]))).text(), "Copied 1 event, to 28 Dec.");
});

test("a newer copy replaces the one waiting; taking the old one takes nothing", async () => {
  const c = await shared();
  await c.copy(copyText([MEET, TRIP]));
  const first = (await c.cal()).id;
  c.now = NOW + 3600000;
  await c.copy(copyText([TRIP], "Dec 26, 2026 at 1:07 PM"));
  const {id} = await c.cal();
  assert.notEqual(id, first);
  await c.as(c.tok, "DELETE", "/calendar/" + first);
  assert.deepEqual((await (await c.as(c.tok, "GET", "/calendar")).json()).items.map(x => x.t), ["Ski trip"]);
});

test("a copy that's no good changes nothing, says why, and GI Hub hears why too, until a good one", async () => {
  const c = await shared();
  await c.copy(copyText([MEET]));
  const {id} = await c.cal();
  c.now = NOW + 60000;
  const r = await c.copy("Dec 26, 2026 at 12:08 PM");
  assert.equal(r.status, 400);
  const why = await r.text();
  assert.match(why, /^No events came/);
  assert.deepEqual(await c.cal(), {id, err: {at: NOW + 60000, why}});
  assert.equal((await (await c.as(c.tok, "GET", "/calendar")).json()).items.length, 1);
  await c.copy(copyText([TRIP], "Dec 26, 2026 at 12:08 PM"));
  assert.deepEqual(Object.keys(await c.cal()), ["id"]);
  // The card with nothing in it, and no text at all.
  assert.match(await (await c.as(c.keys.shortcut, "POST", "/calendar", {at: "x"})).text(), /^Nothing came/);
});

test("turned off, with Tell GI Hub or with reminders, the sender forgets the copy and takes no more", async () => {
  for (const [m, p] of [["DELETE", "/calendar"], ["DELETE", "/tell"], ["DELETE", "/sub"]]) {
    const c = await shared();
    await c.copy(copyText([MEET]));
    assert.ok([200, 204].includes((await c.as(c.tok, m, p)).status), p);
    assert.deepEqual([...c.box.m.keys()].filter(k => k.startsWith("cal")), [], p);
    assert.equal((await c.copy(copyText([MEET]))).status, p === "/tell" ? 401 : 409, p);
  }
});

test("a copy GI Hub never takes is gone after 3 days", async () => {
  const c = await shared();
  await c.copy(copyText([MEET]));
  await c.w.tellTick(c.env, HOUR + 2 * 864e5);
  assert.equal(c.box.m.has("calCopy"), true);
  await c.w.tellTick(c.env, HOUR + 3 * 864e5);
  assert.equal(c.box.m.has("calCopy"), false);
  assert.deepEqual(await c.cal(), {}, "still on");
});

test("only the shortcut's key puts a copy in and only the phone reads it", async () => {
  const c = await shared(), text = copyText([MEET]);
  for (const key of [c.keys.claude, c.tok, "x".repeat(43), "short"]) {
    const r = await c.copy(text, key);
    assert.equal(r.status, 401);
    // Said where it shows, in the shortcut: which card, and what goes in it.
    assert.match(await r.text(), /^That key doesn't open GI Hub\. In the web card, Authorization is Bearer, a space, then the Shortcut key/);
  }
  assert.equal(c.box.m.has("calCopy"), false);
  await c.copy(text);
  const {id} = await c.cal();
  for (const key of [c.keys.shortcut, c.keys.claude, "x".repeat(43)])
    for (const [m, p] of [["GET", "/calendar"], ["PUT", "/calendar"], ["DELETE", "/calendar"], ["DELETE", "/calendar/" + id]]) assert.equal((await c.as(key, m, p)).status, 401, m + p);
  assert.equal(c.box.m.has("calCopy"), true);
  assert.equal((await c.as(c.tok, "DELETE", "/calendar/nonsense")).status, 404);
  assert.equal((await c.as(c.tok, "PATCH", "/calendar")).status, 405);
});

test("more than the sender takes is refused in words", async () => {
  const c = await shared(), r = await c.copy(copyText([["x".repeat(200001), ...MEET.slice(1)]]));
  assert.equal(r.status, 413);
  assert.match(await r.text(), /fewer days/);
  assert.equal(c.box.m.has("calCopy"), false);
});

test("a calendar sent where things said go is turned away with what to change, kept nowhere, asked of nobody", async () => {
  const c = await shared();
  let asked = 0;
  c.env.AI = {run: async () => { asked++; return {response: "{}"}; }};
  const text = copyText([MEET, TRIP]), box = JSON.stringify([...c.box.m]);
  const r = await c.as(c.keys.shortcut, "POST", "/inbox", {text, show: 1});
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /this card's address, change inbox to calendar/);
  const plain = await c.w.handle(new Request(SENDER + "/inbox", {method: "POST", body: text, headers: {Authorization: "Bearer " + c.keys.shortcut}}), c.env, c.now, c.pushFetch);
  assert.equal(plain.status, 400);
  assert.equal(JSON.stringify([...c.box.m]), box);
  assert.equal(asked, 0);
});

test("the word typed into the card's address by hand may have a capital, or a space or slash after it", async () => {
  const c = await shared(), send = p => c.w.handle(new Request(SENDER + p, {method: "POST", body: JSON.stringify({text: copyText([MEET])}), headers: {Authorization: "Bearer " + c.keys.shortcut}}), c.env, c.now, c.pushFetch);
  for (const p of ["/calendar", "/Calendar", "/calendar/", "/calendar%20", "/CALENDAR%20/"]) assert.match(await (await send(p)).text(), /^Copied 1 event/, p);
  for (const p of ["/calender", "/calendars", "/calendar/feed", "/inboxcalendar"]) assert.equal((await send(p)).ok, false, p);
});

// ---- GI Hub's calendar, at its address ------------------------------------------------------------------
const ICS = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nSUMMARY:Dentist\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
const newKey = () => nodeCrypto.randomBytes(32).toString("base64url");
// Whoever has the address: no key of any kind with it.
const visit = (c, p, method = "GET", base = SENDER) => c.w.handle(new Request(base + p, {method}), c.env, c.now, c.pushFetch);
const all = async r => ({status: r.status, headers: Object.fromEntries(r.headers), body: await r.text()});
const put = (c, key, text = ICS) => c.as(c.tok, "PUT", "/feed", {h: sha(key), text});

test("the calendar is served at its address to whoever has it, as a calendar nobody keeps a copy of", async () => {
  const c = await shared(false), key = newKey();
  assert.equal((await put(c, key)).status, 200);
  const r = await all(await visit(c, `/feed/${key}.ics`));
  assert.equal(r.status, 200);
  assert.equal(r.body, ICS);
  assert.equal(r.headers["content-type"], "text/calendar; charset=utf-8");
  assert.equal(r.headers["cache-control"], "private, no-store");
  assert.equal(r.headers["x-content-type-options"], "nosniff");
  assert.equal(Object.keys(r.headers).some(k => k.startsWith("access-control")), false, "no web page can read it");
  const head = await all(await visit(c, `/feed/${key}.ics`, "HEAD"));
  assert.deepEqual([head.status, head.body, head.headers["content-type"]], [200, "", "text/calendar; charset=utf-8"]);
  // The sender keeps its fingerprint, never the address.
  assert.equal(JSON.stringify([...c.box.m, ...c.env.AGENDA.m]).includes(key), false);
});

test("a new address stops the old one in the same write; every other address is just not found", async () => {
  const c = await shared(false), old = newKey(), key = newKey();
  await put(c, old);
  await put(c, key, ICS.replace("Dentist", "Vet"));
  assert.match((await all(await visit(c, `/feed/${key}.ics`))).body, /SUMMARY:Vet/);
  const none = await all(await visit(c, "/nothing-here"));
  assert.equal(none.status, 404);
  for (const p of [`/feed/${old}.ics`, `/feed/${newKey()}.ics`, `/feed/${key}`, `/feed/${key}.ics.ics`, `/feed/x${key}.ics`, `/feed/${key}.ics/`, "/feed/.ics", "/feed/"]) assert.deepEqual(await all(await visit(c, p)), none, p.replace(key, "KEY").replace(old, "OLD"));
  assert.deepEqual(await all(await visit(c, `/feed/${key}.ics`, "GET", SENDER.replace("https:", "http:"))), none, "plain http");
  for (const m of ["POST", "PUT", "DELETE"]) assert.deepEqual(await all(await visit(c, `/feed/${key}.ics`, m)), none, m);
  assert.equal((await visit(c, `/feed/${key}.ics`)).status, 200, "and it still answers");
});

test("only the phone puts a calendar there, and nobody reads it without the address", async () => {
  const c = await shared(), key = newKey();
  for (const k of [c.keys.shortcut, c.keys.claude, newKey()]) assert.equal((await c.as(k, "PUT", "/feed", {h: sha(key), text: ICS})).status, 401);
  assert.equal(c.box.m.has("feed"), false);
  await put(c, key);
  for (const k of [c.tok, c.keys.shortcut, c.keys.claude]) assert.equal((await (await c.as(k, "GET", "/feed")).text()).includes("Dentist"), false);
  for (const k of [c.keys.shortcut, c.keys.claude, newKey()]) assert.equal((await c.as(k, "DELETE", "/feed")).status, 401);
  assert.equal((await visit(c, `/feed/${key}.ics`)).status, 200);
});

test("what isn't a calendar, or is too long, is refused and the last one stays", async () => {
  const c = await shared(false), key = newKey(), long = ICS.replace("Dentist", "x".repeat(500001));
  await put(c, key);
  for (const [body, status] of [[{h: sha(key), text: "Dentist"}, 400], [{h: sha(key)}, 400], [{h: key, text: ICS}, 400], [{text: ICS}, 400], [{h: sha(key), text: "BEGIN:VCALENDAR\r\nSUMMARY:cut sho"}, 400], [{h: sha(key), text: long}, 413]])
    assert.equal((await c.as(c.tok, "PUT", "/feed", body)).status, status, JSON.stringify(body).slice(0, 60));
  assert.equal((await all(await visit(c, `/feed/${key}.ics`))).body, ICS);
});

test("turned off, with reminders off, or after 30 days without GI Hub, the calendar is gone from the sender", async () => {
  for (const p of ["/feed", "/sub"]) {
    const c = await shared(false), key = newKey();
    await put(c, key);
    assert.ok([200, 204].includes((await c.as(c.tok, "DELETE", p)).status));
    assert.equal(c.box.m.has("feed"), false, p);
    assert.equal((await visit(c, `/feed/${key}.ics`)).status, 404, p);
  }
  const c = await shared(false), key = newKey();
  await put(c, key);
  await c.w.tellTick(c.env, HOUR + 29 * 864e5);
  assert.equal((await visit(c, `/feed/${key}.ics`)).status, 200);
  await c.w.tellTick(c.env, HOUR + 30 * 864e5 + 60000);
  assert.equal((await visit(c, `/feed/${key}.ics`)).status, 200, "only on the hour, so the minute check stays quick");
  await c.w.tellTick(c.env, HOUR + 30 * 864e5);
  assert.equal((await visit(c, `/feed/${key}.ics`)).status, 404);
  assert.equal(c.box.m.has("feed"), false);
});

test("Tell GI Hub off leaves GI Hub's calendar where it is", async () => {
  const c = await shared(), key = newKey();
  await put(c, key);
  await c.as(c.tok, "DELETE", "/tell");
  assert.equal((await visit(c, `/feed/${key}.ics`)).status, 200);
});

test("neither calendar is ever written to the sender's log, and its log of requests is off", async () => {
  const c = await shared(), key = newKey(), was = {}, said = [];
  for (const k of ["log", "info", "warn", "error", "debug"]) { was[k] = console[k]; console[k] = (...a) => said.push(a.join(" ")); }
  try {
    await put(c, key); await visit(c, `/feed/${key}.ics`); await visit(c, `/feed/${newKey()}.ics`);
    await c.copy(copyText([MEET])); await c.copy("nonsense"); await c.as(c.tok, "GET", "/calendar");
    await c.w.tellTick(c.env, HOUR + 40 * 864e5);
  } finally { Object.assign(console, was); }
  assert.deepEqual(said, []);
  const toml = fs.readFileSync(path.join(ROOT, "tools", "agenda", "wrangler.toml"), "utf8");
  assert.match(toml, /^\[observability\]\r?\nenabled = false$/m);
});

test("the set-up steps make the shortcut the sender reads, under the name GI Hub runs it by, and every fault it names is a card in them", async () => {
  const fs = require("node:fs"), path = require("node:path"), {ROOT} = require("./harness");
  const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
  const md = read("tools/agenda/TELL-SETUP.md"), at = md.indexOf("## 8. Your iPhone's calendar, both ways"), z = md.indexOf("\n## ", at + 5);
  assert.ok(at > 0 && z > at);
  const flat = md.slice(at, z).replace(/\s+/g, " "), step = words => { assert.ok(flat.includes(words), words); return flat.indexOf(words); };
  // Its three cards, in the order the sender takes them apart.
  const order = ["called Calendar to GI Hub", "1. Find Calendar Events", "2. Text, five lines: Current Date, then Calendar Events four times", "Title, Start Date, End Date, then Calendar", "3. Get Contents of URL", "change `inbox` to `calendar`", "`text`"].map(step);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(read("cal-in.js").includes("run-shortcut?name=" + encodeURIComponent("Calendar to GI Hub")));
  // GI Hub's own calendar: its name keeps it from being copied back in, and only one of the two rings.
  for (const words of ["Add Subscription Calendar", "Keep the name GI Hub", "Event Alerts", "New address", "Never paste it anywhere else"]) step(words);
  // Names go as they're written, both ways: a calendar with patients in it is left out before the card that sends.
  assert.ok(step("leave out any calendar with patient names or numbers in it: add a filter, Calendar, is not, and its name") < step("2. Text, five lines"));
  assert.ok(step("it has to be All, or that calendar goes too") < step("2. Text, five lines"));
  assert.ok(step("Switching one off there only hides it: its events are still sent") < step("2. Text, five lines"));
  assert.ok(step("No patient names or numbers in GI Hub's events either") < step("tap Turn on GI Hub's calendar"));
  // By itself: a change made in either app, whether that app is closed or the iPhone is locked with it open.
  step("for when they're opened or closed");
  assert.ok(read("cal-out.js").includes("X-WR-CALNAME:GI Hub"));
  // What the sender says of a copy that's no good names a card and a line by these words.
  const says = [...read("tools/agenda/calendar.mjs").matchAll(/no: [`"]([^`"]+)/g)].map(m => m[1]).join(" ");
  for (const card of ["Text card", "web card", "Title", "Start Date", "End Date", "Current Date", "Date Format"]) { assert.ok(says.includes(card), card); step(card); }
});
