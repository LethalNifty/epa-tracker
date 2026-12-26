"use strict";
// The iPhone's events in Agenda (cal-in.js): a shortcut's copy picked up from
// the sender, kept apart from GI Hub's own, and drawn as rows Agenda already
// knows. The sender is its real code (tell-rig.js). Invented events only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, state} = require("./harness");
const {at, ev, tellPhone, openApp, sender, settle, pick, kept} = require("./tell-rig");

const HERE = "Etc/GMT+5";
test.afterEach(() => { process.env.TZ = HERE; });

const TODAY = "2026-11-09";                 // a Monday; the phone opens at 14:00
const stored = h => JSON.parse(h.store.get("gi-cal-in-v1") || "null");
// The shortcut run at a time: [name, start, end, calendar], as "2026-11-10 15:00".
async function copies(c, evs, when = TODAY + " 14:00", ms = c.now) {
  c.now = ms;
  const text = [when, ...evs.map(e => e[0]), ...evs.map(e => e[1]), ...evs.map(e => e[2]), ...evs.map(e => e[3] || "Work")].join("\n");
  return c.as(c.keys.shortcut, "POST", "/calendar", {text});
}
// A phone with the iPhone's events on, and a copy of these picked up.
async function shows(evs, items = [], when) {
  const {c, h} = await tellPhone(items);
  h.run("cinTurnOn()"); await settle(h);
  if (evs) { assert.equal((await copies(c, evs, when)).status, 200); await pick(h, TODAY + "T14:05"); }
  return {c, h};
}
const rows = (h, iso) => h.val(`agDay("${iso}").filter(r => r.ph)`);
// A row in short: "Staff meeting 15:00-16:00 Work", with < for one from the day before, > for one that goes on.
const short = r => `${r.t} ${r.k === "all" ? "all day" : `${r.cont ? "<" : r.from}-${r.more ? ">" : r.to || ""}`}${r.last ? " to " + r.last.slice(5) : ""} ${r.sub}`;
const day = (h, iso) => rows(h, iso).map(short);

const MEET = ["Staff meeting", "2026-11-10 15:00", "2026-11-10 16:00", "Work"], DINNER = ["Group dinner", "2026-11-12 18:30", "2026-11-12 21:00", "Family"];
const TRIP = ["Ski trip", "2026-11-13 00:00", "2026-11-15 23:59", "Family"];

test("a copy waiting is picked up when GI Hub opens, taken from the sender, and there without signal afterwards", async () => {
  const {c, h} = await shows([MEET, DINNER, TRIP]);
  assert.deepEqual(day(h, "2026-11-10"), ["Staff meeting 15:00-16:00 Work"]);
  assert.deepEqual(day(h, "2026-11-12"), ["Group dinner 18:30-21:00 Family"]);
  assert.deepEqual(day(h, "2026-11-14"), ["Ski trip all day to 11-15 Family"]);
  assert.deepEqual(day(h, "2026-11-11"), []);
  assert.equal(c.env.TELL.storage.m.has("calCopy"), false);
  // Its row says it's the iPhone's, so it's drawn and opened as that.
  assert.deepEqual(h.val(`(({k, c, ph, id}) => ({k, c, ph, id}))(agDay("2026-11-10").find(r => r.ph))`), {k: "ev", c: "ph", ph: true, id: "p0"});
  const later = load({today: "2026-11-10", store: h.store});
  assert.deepEqual(day(later, "2026-11-10"), ["Staff meeting 15:00-16:00 Work"]);
});

test("nothing is asked for twice: one with nothing new makes no more requests than before", async () => {
  const {c, h} = await shows([MEET]);
  c.calls.length = 0;
  await pick(h, TODAY + "T14:10");
  assert.deepEqual(c.calls.filter(x => /calendar/.test(x)), []);
  // Taken but not heard: only that is said again.
  await copies(c, [DINNER]);
  c.block = /^DELETE \/calendar\//;
  await pick(h, TODAY + "T14:15");
  assert.deepEqual(day(h, "2026-11-12"), ["Group dinner 18:30-21:00 Family"]);
  c.block = null; c.calls.length = 0;
  await pick(h, TODAY + "T14:20");
  assert.deepEqual(c.calls.filter(x => /calendar/.test(x)).map(x => x.slice(0, 18)), ["DELETE /calendar/c"]);
  assert.equal(c.env.TELL.storage.m.has("calCopy"), false);
});

test("the next copy takes the place of the last: moved is moved, deleted is gone, and what already started stays", async () => {
  const {c, h} = await shows([["Rounds", "2026-11-09 14:30", "2026-11-09 15:30"], MEET, DINNER]);
  // At 17:00 the iPhone only gives what's still to come.
  await copies(c, [["Staff meeting", "2026-11-11 10:00", "2026-11-11 11:00", "Work"]], TODAY + " 17:00", at(2026, 11, 9, 17));
  await pick(h, TODAY + "T17:05");
  assert.deepEqual(day(h, TODAY), ["Rounds 14:30-15:30 Work"]);
  assert.deepEqual(day(h, "2026-11-10"), []);
  assert.deepEqual(day(h, "2026-11-11"), ["Staff meeting 10:00-11:00 Work"]);
  assert.deepEqual(day(h, "2026-11-12"), []);
  // A trip under way isn't in the next day's copy, and stays to its end.
  await copies(c, [["Ski trip", "2026-11-10 00:00", "2026-11-12 23:59", "Family"]], TODAY + " 18:00", at(2026, 11, 9, 18));
  await pick(h, TODAY + "T18:05");
  await copies(c, [DINNER], "2026-11-11 08:00", at(2026, 11, 11, 8));
  await pick(h, "2026-11-11T08:05");
  assert.deepEqual(day(h, "2026-11-12"), ["Ski trip all day Family", "Group dinner 18:30-21:00 Family"]);
  // Gone a month after it's over.
  await copies(c, [["Later", "2027-01-05 09:00", "2027-01-05 10:00"]], "2026-12-20 08:00", at(2026, 12, 20, 8));
  await pick(h, "2026-12-20T08:05");
  assert.deepEqual(stored(h).items.map(x => x.t), ["Later"]);
});

test("a copy that has today from midnight on takes today's place too, and one still going comes once", async () => {
  const {c, h} = await shows([["Rounds", "2026-11-09 14:30", "2026-11-09 15:30"], ["Journal club", "2026-11-09 16:00", "2026-11-09 17:00"], TRIP]);
  await copies(c, [["Rounds", "2026-11-09 07:30", "2026-11-09 08:30"], ["Journal club", "2026-11-09 16:00", "2026-11-09 17:00"]], TODAY + " 18:00", at(2026, 11, 9, 18));
  await pick(h, TODAY + "T18:05");
  assert.deepEqual(day(h, TODAY), ["Rounds 07:30-08:30 Work", "Journal club 16:00-17:00 Work"]);
  await copies(c, [TRIP], TODAY + " 18:30", at(2026, 11, 9, 18, 30));
  await pick(h, TODAY + "T18:35");
  await copies(c, [TRIP], "2026-11-14 09:00", at(2026, 11, 14, 9));
  await pick(h, "2026-11-14T09:05");
  assert.deepEqual(day(h, "2026-11-14"), ["Ski trip all day to 11-15 Family"]);
});

test("what's over today stays when the copy only has what takes the day or is still going", async () => {
  const course = ["Course", "2026-11-09 08:00", "2026-11-09 17:00"], lunch = ["Lunch talk", "2026-11-09 12:00", "2026-11-09 13:00"];
  const {c, h} = await shows([course, lunch, ["Open house", "2026-11-09 10:00", "2026-11-09 18:00"], ["Sam's birthday", "2026-11-09 00:00", "2026-11-09 23:59", "Family"], MEET], [], TODAY + " 14:00");
  const at15 = at(2026, 11, 9, 15);
  await copies(c, [["Sam's birthday", "2026-11-09 00:00", "2026-11-09 23:59", "Family"], MEET], TODAY + " 15:00", at15);
  await pick(h, TODAY + "T15:05");
  assert.deepEqual(day(h, TODAY), ["Sam's birthday all day Family", "Course 08:00-17:00 Work", "Open house 10:00-18:00 Work", "Lunch talk 12:00-13:00 Work"]);
  // The copy has one that's still going, so it would have had the other: that one's gone.
  await copies(c, [course, MEET], TODAY + " 16:00", at(2026, 11, 9, 16));
  await pick(h, TODAY + "T16:05");
  assert.deepEqual(day(h, TODAY), ["Sam's birthday all day Family", "Course 08:00-17:00 Work", "Lunch talk 12:00-13:00 Work"]);
});

test("a copy with a trip under way has them all; what was over before today is never cleared by one", async () => {
  const {c, h} = await shows([DINNER, TRIP, ["Cottage", "2026-11-12 00:00", "2026-11-16 23:59", "Family"]]);
  await copies(c, [["Late show", "2026-11-13 22:00", "2026-11-14 00:30", "Family"], TRIP], "2026-11-14 09:00", at(2026, 11, 14, 9));
  await pick(h, "2026-11-14T09:05");
  assert.deepEqual(day(h, "2026-11-14"), ["Ski trip all day to 11-15 Family", "Late show <-00:30 Family"]);
  assert.deepEqual(day(h, "2026-11-12"), ["Group dinner 18:30-21:00 Family"]);
});

test("a copy that's no good leaves everything as it was, and GI Hub knows why until a good one", async () => {
  const {c, h} = await shows([MEET]);
  assert.equal((await copies(c, [], TODAY + " 15:00", at(2026, 11, 9, 15))).status, 400);
  await pick(h, TODAY + "T15:05");
  assert.deepEqual(day(h, "2026-11-10"), ["Staff meeting 15:00-16:00 Work"]);
  assert.match(stored(h).err.why, /^No events came/);
  await copies(c, [DINNER], TODAY + " 16:00", at(2026, 11, 9, 16));
  await pick(h, TODAY + "T16:05");
  assert.equal(stored(h).err, null);
});

test("copied in another time zone, every hour is right here, and whole days stay on their dates", async () => {
  // Toronto in July (UTC-4), opened in Winnipeg (UTC-5).
  const {h} = await shows(null);
  h.run(`cinTake({id: "cabcdefghij", at: ${Date.UTC(2027, 6, 8, 16)}, off: -240, items: [
    {t: "Staff meeting", s: "2027-07-09T15:00", e: "2027-07-09T16:00", c: "Work"}, {t: "Late flight", s: "2027-07-10T00:30", e: "2027-07-10T03:00", c: "Family"},
    {t: "Cottage", s: "2027-07-10", e: "2027-07-11", c: "Family"}]})`);
  assert.deepEqual(day(h, "2027-07-09"), ["Staff meeting 14:00-15:00 Work", "Late flight 23:30-> Family"]);
  assert.deepEqual(day(h, "2027-07-10"), ["Cottage all day to 07-11 Family", "Late flight <-02:00 Family"]);
  // In winter the two are the same.
  h.run(`cinTake({id: "cabcdefghik", at: ${Date.UTC(2026, 11, 26, 17)}, off: -300, items: [{t: "Staff meeting", s: "2026-12-28T15:00", e: "2026-12-28T16:00", c: "Work"}]})`);
  assert.deepEqual(day(h, "2026-12-28"), ["Staff meeting 15:00-16:00 Work"]);
  // A shortcut that took a while says a little more or less than its zone, and is still this phone's.
  for (const [i, off] of [-285, -315, -300 + 22].entries()) {
    h.run(`cinTake({id: "cabcdefgh${i}0", at: ${Date.UTC(2026, 11, 26, 17)}, off: ${off}, items: [{t: "Staff meeting", s: "2026-12-28T15:00", e: "2026-12-28T16:00", c: "Work"}]})`);
    assert.deepEqual(day(h, "2026-12-28"), ["Staff meeting 15:00-16:00 Work"], String(off));
  }
  // A time that says nothing is taken as this phone's.
  h.run(`cinTake({id: "cabcdefghil", at: ${Date.UTC(2026, 11, 26, 17)}, off: null, items: [{t: "Staff meeting", s: "2026-12-29T09:00", e: "2026-12-29T10:00", c: "Work"}]})`);
  assert.deepEqual(day(h, "2026-12-29"), ["Staff meeting 09:00-10:00 Work"]);
});

test("where the clocks change, a copy made in winter has summer's events at their own hours", async () => {
  process.env.TZ = "America/Toronto";
  const h = load({today: "2027-02-20"});
  h.run(`cinTake({id: "cabcdefghij", at: ${Date.UTC(2027, 1, 20, 17)}, off: -300, items: [
    {t: "Before", s: "2027-03-12T15:00", e: "2027-03-12T16:00", c: "Work"}, {t: "After", s: "2027-04-16T15:00", e: "2027-04-16T16:00", c: "Work"}, {t: "Long day", s: "2027-03-14", e: "2027-03-14", c: "Work"}]})`);
  h.run(`cinLoad().on = true`);
  assert.deepEqual(day(h, "2027-03-12"), ["Before 15:00-16:00 Work"]);
  assert.deepEqual(day(h, "2027-04-16"), ["After 15:00-16:00 Work"]);
  assert.deepEqual([...day(h, "2027-03-13"), ...day(h, "2027-03-14"), ...day(h, "2027-03-15")], ["Long day all day Work"]);
});

test("past midnight it runs into the next day; to midnight it ends there; days long, its middle is on top", async () => {
  const {h} = await shows([
    ["Night shift", "2026-11-10 20:00", "2026-11-11 07:00"], ["Late show", "2026-11-12 21:00", "2026-11-13 00:00", "Family"],
    ["Conference", "2026-11-16 18:00", "2026-11-19 12:00"], ["Reminder", "2026-11-20 09:00", "2026-11-20 09:00"], ["Retreat", "2026-11-23 10:00", "2026-11-25 00:00"]]);
  assert.deepEqual(day(h, "2026-11-10"), ["Night shift 20:00-> Work"]);
  assert.deepEqual(day(h, "2026-11-11"), ["Night shift <-07:00 Work"]);
  assert.deepEqual(day(h, "2026-11-12"), ["Late show 21:00-24:00 Family"]);
  assert.deepEqual(day(h, "2026-11-13"), []);
  assert.deepEqual(day(h, "2026-11-16"), ["Conference 18:00-> Work"]);
  assert.deepEqual(day(h, "2026-11-17"), ["Conference all day to 11-19 Work"]);
  assert.deepEqual(day(h, "2026-11-19"), ["Conference <-12:00 Work"]);
  assert.deepEqual(day(h, "2026-11-20"), ["Reminder 09:00- Work"]);
  assert.deepEqual(day(h, "2026-11-23"), ["Retreat 10:00-> Work"]);
  assert.deepEqual(day(h, "2026-11-24"), ["Retreat <-24:00 Work"]);
  // The one that ends at midnight is drawn to the end of the day, not as if it had no end.
  assert.equal(h.val(`agEnds(agDay("2026-11-12").find(r => r.ph))`), 1440);
  assert.equal(h.val(`agEnds(agDay("2026-11-20").find(r => r.ph))`), 9 * 60 + 45);
});

test("a calendar can be switched off; one of holidays starts off", async () => {
  const {h} = await shows([MEET, ["Boxing Day", "2026-11-10 00:00", "2026-11-10 23:59", "Canadian Holidays"], ["Birthday", "2026-11-10 00:00", "2026-11-10 23:59", "Birthdays"]]);
  assert.deepEqual(day(h, "2026-11-10"), ["Birthday all day Birthdays", "Staff meeting 15:00-16:00 Work"]);
  assert.deepEqual(h.val(`cinCals()`), [["Birthdays", true], ["Canadian Holidays", false], ["Work", true]]);
  h.run(`cinShow("Work", false); cinShow("Canadian Holidays", true)`);
  assert.deepEqual(day(h, "2026-11-10"), ["Boxing Day all day Canadian Holidays", "Birthday all day Birthdays"]);
  // It stays as you set it, through the next copy and the next time GI Hub opens.
  const later = load({today: TODAY, store: h.store});
  assert.deepEqual(day(later, "2026-11-10"), ["Boxing Day all day Canadian Holidays", "Birthday all day Birthdays"]);
});

test("what GI Hub has already, by name and start, is shown once and it's GI Hub's", async () => {
  const {c, h} = await shows([["Dentist", "2026-11-10 09:30", "2026-11-10 10:00"], ["Dentist ", "2026-11-11 09:30", "2026-11-11 10:00"], ["dentist", "2026-11-10 11:00", "2026-11-10 12:00"],
    ["Florida", "2026-11-13 00:00", "2026-11-15 23:59"], ["On call", "2026-11-10 17:00", "2026-11-11 08:00", "Mine"], ["Reading", "2026-11-11 20:00", "2026-11-11 20:45", "Mine"]],
  [ev("a1", "Dentist", "2026-11-10", "09:30", "10:30"), ev("a2", "Florida", "2026-11-13", null, null, {d2: "2026-11-15"})]);
  const who = {so: null, hsc: {att: "Brook", res: null}, stb: {att: "Casey", res: null}};
  h.store.set("gi-call-v1", JSON.stringify({v: 1, shifts: {x: {uid: "x", s: at(2026, 11, 10, 17), e: at(2026, 11, 11, 8), ...who}}, nums: {hsc: "", stb: ""}, last: null}));
  h.run("CallStore.load()");
  assert.deepEqual(day(h, "2026-11-10"), ["dentist 11:00-12:00 Work"]);
  assert.equal(h.val(`agDay("2026-11-11").some(r => r.k === "read" && !r.off)`), true, "a reading night");
  assert.deepEqual(day(h, "2026-11-11"), ["Dentist 09:30-10:00 Work"]);
  assert.deepEqual(day(h, "2026-11-14"), []);
  assert.equal(c.env.TELL.storage.m.has("calCopy"), false);
});

test("Week's next thing counts one with a time, never one that takes the day", async () => {
  const {h} = await shows([["Birthday", "2026-11-09 00:00", "2026-11-09 23:59", "Birthdays"], ["Already on", "2026-11-09 13:00", "2026-11-09 15:00"], MEET], [ev("a1", "Dentist", "2026-11-11", "09:30", "10:30")]);
  assert.deepEqual(h.val(`(({iso, from, t}) => [iso, from, t])(agNext(callNow()))`), ["2026-11-10", "15:00", "Staff meeting"]);
  h.run(`cinShow("Work", false)`);
  assert.equal(h.val(`agNext(callNow()).t`), "Dentist");
});

test("an iPhone event is nowhere else: not saved with GI Hub's own, backed up, reminded of, or told to the sender", async () => {
  const {c, h} = await shows([MEET, TRIP], [ev("a1", "Dentist", "2026-11-11", "09:30", "10:30")]);
  const before = h.val("alertPlan(callNow())").length;
  for (const what of ["Store.state", "Store.exportJSON()", "tellHave(callNow())", "remindBrief(callNow())", "agRequest(6)"]) assert.doesNotMatch(JSON.stringify(h.val(what)), /Staff meeting|Ski trip/, what);
  assert.doesNotMatch(JSON.stringify(h.saved()), /Staff meeting|Ski trip/);
  // Nor in anything sent to the sender.
  assert.doesNotMatch(JSON.stringify(c.sent), /Staff meeting|Ski trip/);
  h.run("cinTurnOff()"); await settle(h);
  assert.equal(h.val("alertPlan(callNow())").length, before);
  // A trip on the iPhone doesn't put work hours or reading aside: that's I'm away on GI Hub's own.
  assert.equal(h.val(`agWorkRows("2026-11-13").length`), 1);
});

test("turned off, they're gone from GI Hub and the sender; with no signal it says so and stays on", async () => {
  const {c, h} = await shows([MEET]);
  await copies(c, [MEET, DINNER], TODAY + " 14:10", at(2026, 11, 9, 14, 10));
  c.block = /^DELETE \/calendar/;
  h.run("cinTurnOff()"); await settle(h);
  assert.deepEqual(day(h, "2026-11-10"), ["Staff meeting 15:00-16:00 Work"]);
  assert.match(h.val("cinErr"), /signal/);
  assert.equal(c.env.TELL.storage.m.has("cal"), true);
  c.block = null;
  h.run("cinTurnOff()"); await settle(h);
  assert.deepEqual(day(h, "2026-11-10"), []);
  assert.equal(h.val("cinErr"), null);
  assert.equal(h.store.has("gi-cal-in-v1"), false);
  assert.deepEqual([...c.env.TELL.storage.m.keys()].filter(k => k.startsWith("cal")), []);
  assert.equal(h.val("cinOn()"), false);
});

test("turning them on needs the sender's word", async () => {
  const {c, h} = await tellPhone();
  c.block = /^PUT \/calendar/;
  h.run("cinTurnOn()"); await settle(h);
  assert.equal(h.val("cinOn()"), false);
  assert.match(h.val("cinErr"), /signal/);
  c.block = null;
  h.run("cinTurnOn()"); await settle(h);
  assert.equal(h.val("cinOn()"), true);
  assert.equal(h.val("cinErr"), null);
});

test("Tell GI Hub turned off takes them with it, whose key they came with", async () => {
  const {c, h} = await shows([MEET]);
  h.click("teloff"); await settle(h);
  assert.equal(kept(h).on, false);
  assert.deepEqual(day(h, "2026-11-10"), []);
  assert.equal(h.store.has("gi-cal-in-v1"), false);
  assert.deepEqual([...c.env.TELL.storage.m.keys()].filter(k => k.startsWith("cal")), []);
});

test("with no room on the phone to keep it, a copy stays at the sender for the next try", async () => {
  const {c, h} = await shows([MEET]);
  await copies(c, [DINNER], TODAY + " 14:10", at(2026, 11, 9, 14, 10));
  const set = h.ctx.localStorage.setItem;
  h.ctx.localStorage.setItem = (k, v) => { if (k === "gi-cal-in-v1") throw new Error("full"); set(k, v); };
  await pick(h, TODAY + "T14:15");
  assert.equal(c.env.TELL.storage.m.has("calCopy"), true);
  h.ctx.localStorage.setItem = set;
  await pick(h, TODAY + "T14:20");
  assert.equal(c.env.TELL.storage.m.has("calCopy"), false);
  assert.deepEqual(day(load({today: TODAY, store: h.store}), "2026-11-12"), ["Group dinner 18:30-21:00 Family"]);
});

test("GI Hub looks once more shortly after it opens, since closing Calendar starts a copy that takes a few seconds", async () => {
  const {h} = await shows([MEET]);
  const timers = [];
  h.run("clearTimeout(tellNext); tellNext = null");
  h.ctx.setTimeout = (fn, ms) => { timers.push([fn, ms]); return timers.length; };
  await pick(h, TODAY + "T15:00");
  const due = timers.filter(([, ms]) => ms === 20000);
  assert.equal(due.length, 1);
  timers.length = 0;
  h.setNow(TODAY + "T15:01");
  due[0][0](); await settle(h);
  assert.equal(timers.filter(([, ms]) => ms === 20000).length, 0, "once, not over and over");
  // With this off, nothing more is asked than before.
  h.run("cinTurnOff()"); await settle(h);
  timers.length = 0;
  await pick(h, TODAY + "T15:05");
  assert.equal(timers.filter(([, ms]) => ms === 20000).length, 0);
});

test("a kept copy with something odd in it never stops GI Hub from opening", () => {
  for (const bad of ["{", "null", "[]", `{"on":true,"items":"x"}`, `{"on":true,"items":[null,{"t":1},{"t":"No day"},{"t":"Bad","d":"2026-13-40","d2":"2026-13-40"},{"t":"Fine","c":"Work","d":"2026-11-10","d2":"2026-11-10"}],"hide":null}`]) {
    const h = load({today: TODAY, store: new Map([["gi-cal-in-v1", bad]])});
    h.click("tab", {page: "agenda"});
    assert.doesNotMatch(h.html(), /Something went wrong/);
    assert.deepEqual(day(h, "2026-11-10"), bad.includes("Fine") ? ["Fine all day Work"] : []);
  }
});

// ---- On screen ------------------------------------------------------------------------------------------
// Agenda on a day, in a view: "d", "w" (7 days or 3) or "m".
function agenda(h, iso, view = "d", days = 7) {
  if (h.run("route.page") !== "agenda") h.click("tab", {page: "agenda"});
  h.click("agview", {view, day: iso});
  if (view === "w") h.click("agwd", {n: String(days)});
  return h.html();
}
// The one button (or block) with this name in it, whole.
const thing = (html, name) => html.split(/(?=<button |<div class="ag-hol)/).find(x => x.startsWith("<button") && x.slice(0, x.indexOf("</button>")).includes(name + "</b>"))?.split("</button>")[0] || "";
const TAG = `<i class="ag-tag">iPhone</i>`;

test("Day: an iPhone event is a white outline with an iPhone tag, its time and its calendar, and opens to look at", async () => {
  const {h} = await shows([MEET, ["Coffee", "2026-11-10 08:00", "2026-11-10 08:30", ""], TRIP], [ev("a1", "Dentist", "2026-11-10", "09:30", "10:30")]);
  const html = agenda(h, "2026-11-10"), block = thing(html, "Staff meeting");
  assert.match(block, /^<button class="ag-ev k-ev c-ph tagged" data-action="ipcopen" data-id="p1"/);
  assert.ok(block.includes(TAG), block);
  assert.match(block, /<span>15:00 to 16:00, Work<\/span>/);
  assert.match(thing(html, "Coffee"), /<span>08:00 to 08:30<\/span>/, "no calendar's name, no comma");
  assert.doesNotMatch(thing(html, "Dentist"), /iPhone|c-ph|tagged/);
  const trip = thing(agenda(h, "2026-11-14"), "Ski trip");
  assert.match(trip, /^<button class="ag-all c-ph" data-action="ipcopen" data-id="p2"/);
  assert.ok(trip.includes(`<b>${TAG}Ski trip</b><span>Until Sun 15 Nov, Family</span>`), trip);
  assert.match(thing(agenda(h, "2026-11-15"), "Ski trip"), /<span>All day, Family<\/span>/);
});

test("where there's no room for it, the outline says it alone: side by side, and over 3 days", async () => {
  const {h} = await shows([MEET, ["Second meeting", "2026-11-10 15:00", "2026-11-10 16:00"]]);
  const two = agenda(h, "2026-11-10");
  for (const name of ["Staff meeting", "Second meeting"]) assert.match(thing(two, name), /c-ph"/);
  assert.doesNotMatch(two, /ag-tag/);
  const three = agenda(h, "2026-11-09", "w", 3);
  assert.match(thing(three, "Staff meeting"), /class="ag-ev k-ev c-ph half"/);
  assert.doesNotMatch(three, /ag-tag/);
});

test("Week and Month: its mark in the lists, the hours and under the dates, and the tag on the day chosen in Month", async () => {
  const {h} = await shows([MEET, TRIP]);
  const wk = agenda(h, "2026-11-09", "w");
  assert.match(wk, /<i class="ev k-ev c-ph" style=/);
  assert.match(wk, /<button class="ag-ln k-ev c-ph" data-action="ipcopen" data-id="p0"><span>15:00<\/span><i><\/i><b>Staff meeting<\/b>/);
  assert.match(wk, /<button class="ag-ln k-all c-ph" data-action="ipcopen" data-id="p1"><span>All day<\/span>/);
  const mon = agenda(h, "2026-11-10", "m");
  assert.match(mon, /<span class="ag-dots"><i class="c-ph"><\/i><\/span>/);
  assert.match(mon, /<i class="c-ph on off" style=/);
  assert.match(mon, new RegExp(`<button class="ag-row k-ev c-ph" data-action="ipcopen" data-id="p0">.*?<b>${TAG}Staff meeting</b><span>until 16:00, Work</span>`));
  const three = agenda(h, "2026-11-13", "w", 3);
  assert.match(three, /<button class="ag-bar k-all c-ph" data-action="ipcopen" data-id="p1" style="grid-column:2 \/ span 3/);
});

test("one that ends at midnight is drawn to the foot of the day", async () => {
  const {h} = await shows([["Late show", "2026-11-12 21:00", "2026-11-13 00:00", "Family"]]);
  const html = agenda(h, "2026-11-12"), block = thing(html, "Late show");
  assert.match(html, />24:00<\/span>/);
  assert.match(block, /height:166px/, "three hours of 56, less the gap");
  assert.match(block, /<span>21:00 to 24:00, Family<\/span>/);
});

test("under the view it says what the outlines are and when they were copied, only when one is there", async () => {
  const {h} = await shows([MEET]);
  const cap = html => (/<p class="ipc-cap">(.*?)<\/p>/.exec(html) || [])[1];
  assert.equal(cap(agenda(h, "2026-11-10")), "White outlines are events from your iPhone, copied today at 14:00.");
  assert.equal(cap(agenda(h, "2026-11-23")), undefined);
  h.setNow("2026-11-10T07:00");
  assert.equal(cap(agenda(h, "2026-11-10", "m")), "White outlines are events from your iPhone, copied yesterday at 14:00.");
  h.setNow("2026-11-12T07:00");
  assert.equal(cap(agenda(h, "2026-11-10", "w")), "White outlines are events from your iPhone, copied Mon 9 Nov at 14:00.");
  h.run(`cinShow("Work", false)`);
  assert.equal(cap(agenda(h, "2026-11-10")), undefined);
});

test("over a day without a copy, a line at the top says so, once the sender has been asked", async () => {
  const {c, h} = await shows([MEET]);
  const line = html => (/<div class="card ipc-old">.*?<\/div>/.exec(html) || [""])[0];
  // The same phone opened again two days on: nothing is said before the sender has answered.
  const h2 = load({today: "2026-11-11", store: h.store, fetch: c.fetch});
  h2.setNow("2026-11-11T14:10");
  h2.run("alertsLoad()");
  assert.equal(line(agenda(h2, "2026-11-11")), "");
  await pick(h2, "2026-11-11T14:11");
  const said = line(h2.html());
  assert.match(said, /Your iPhone's events were last copied Mon 9 Nov at 14:00\./, "and it shows by itself");
  assert.match(said, /<a class="btn" href="shortcuts:\/\/run-shortcut\?name=Calendar%20to%20GI%20Hub">Copy now<\/a>/);
  // With the last try's reason, when there was one.
  await copies(c, [], "2026-11-11 14:20", at(2026, 11, 11, 14, 20));
  await pick(h2, "2026-11-11T14:21");
  assert.match(line(h2.html()), /No events came/);
  await copies(c, [DINNER], "2026-11-11 14:30", at(2026, 11, 11, 14, 30));
  await pick(h2, "2026-11-11T14:31");
  assert.equal(line(h2.html()), "");
});

test("a tap opens it to look at: when, which calendar, and that it's changed on the iPhone", async () => {
  const {h} = await shows([["Lunch & <b>learn</b>", "2026-11-10 12:00", "2026-11-10 13:00", "Work <x>"], ["Night shift", "2026-11-12 20:00", "2026-11-13 07:00", ""], TRIP]);
  agenda(h, "2026-11-10");
  h.click("ipcopen", {id: "p0"});
  const sheet = () => { const s = h.html(), i = s.indexOf('<div class="sheet ipcsheet'); return i < 0 ? "" : s.slice(i); };
  assert.match(sheet(), /^<div class="sheet ipcsheet fresh" role="dialog" aria-modal="true" aria-label="From your iPhone">/);
  assert.match(sheet(), /<b class="ipc-name">Lunch &amp; &lt;b&gt;learn&lt;\/b&gt;<\/b>/);
  assert.match(sheet(), /Tue 10 Nov, 12:00 to 13:00/);
  assert.match(sheet(), /Work &lt;x&gt;/);
  assert.match(sheet(), /It's from your iPhone, so change it there\. GI Hub has it at the next copy\./);
  assert.match(sheet(), new RegExp(`<a class="btn primary" href="calshow:${at(2026, 11, 10, 12) / 1000 - 978307200}">Open Calendar</a>`));
  // A name with markup in it stays words, wherever it's drawn.
  assert.doesNotMatch(h.html(), /<b>learn<\/b>|<x>/);
  // While it's up nothing redraws under it, and a tapped reminder closes it.
  assert.equal(h.val("quietRedraw()"), false);
  h.click("ipcclose");
  assert.equal(sheet(), "");
  h.click("ipcopen", {id: "p1"});
  assert.match(sheet(), /Thu 12 Nov, 20:00 to 07:00/);
  h.run("closeSheets(); render()");
  assert.equal(sheet(), "");
  h.click("ipcopen", {id: "p2"});
  assert.match(sheet(), /Fri 13 Nov to Sun 15 Nov/);
  h.click("ipcclose");
  // One that's gone since the page was drawn.
  h.click("ipcopen", {id: "p9"});
  assert.equal(sheet(), "");
});

test("with it off, nothing of it is on any view", async () => {
  const {h} = await tellPhone([ev("a1", "Dentist", "2026-11-10", "09:30", "10:30"), ev("a2", "Florida", "2026-11-13", null, null, {d2: "2026-11-15", away: true})]);
  h.click("setclose");
  for (const [view, days] of [["d"], ["w", 7], ["w", 3], ["m"]]) for (const iso of ["2026-11-10", "2026-11-14"])
    assert.doesNotMatch(agenda(h, iso, view, days), /iPhone|c-ph|ipc|ag-tag|tagged/, view + iso);
});

// ---- Settings ------------------------------------------------------------------------------------------------
// The iPhone Calendar group's two cards, open in Settings: the iPhone's events in Agenda, GI Hub's calendar.
const cards = h => { const m = /<span>iPhone Calendar<\/span>([\s\S]*?)(?=<div class="setgrp"|$)/.exec(h.html()); return m ? m[1].split(/(?=<div class="card)/).slice(1) : null; };
const words = html => html.replace(/<\/?b>(?=[.,]|\w)/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const acts = html => [...html.matchAll(/data-action="([a-z]+)"/g)].map(m => m[1]);

test("Settings: iPhone Calendar comes after Tell GI Hub, and each half says what it needs first", async () => {
  const c = await sender(at(2026, 11, 9, 14)), h = await openApp(c);
  h.click("setopen");
  assert.ok(h.html().indexOf("<span>Tell GI Hub</span>") < h.html().indexOf("<span>iPhone Calendar</span>"));
  assert.match(words(cards(h)[0]), /^iPhone events in Agenda Off It uses Tell GI Hub's key: turn Tell GI Hub on first\.$/);
  assert.match(words(cards(h)[1]), /^GI Hub in the iPhone's Calendar Off It uses the reminder sender: turn reminders on first\.$/);
  h.click("remindon"); await settle(h);
  // The second half needs only reminders.
  assert.deepEqual([acts(cards(h)[0]), acts(cards(h)[1]).at(-1)], [[], "ipcouton"]);
  h.click("telon"); await settle(h);
  assert.deepEqual(acts(cards(h)[0]), ["ipcon"]);
  // Not in a browser tab, where there are no reminders to be had: as the two groups above it.
  const tab = load({today: TODAY});
  tab.click("setopen");
  assert.equal(cards(tab), null);
});

test("Settings: off, it says what would be sent; on, the shortcut's cards and its address until something has come", async () => {
  const {c, h} = await tellPhone();
  const off = words(cards(h)[0]);
  assert.match(off, /the next 90 days: names, times and which calendar/);
  assert.match(off, /Never notes, places or who's invited/);
  assert.match(off, /3 days at most/);
  assert.match(off, /when you open or close Calendar or Mail\./);
  // A hospital's calendar can have patients in it, and names go as they're written: said before it's on.
  assert.match(off, /No patient names or numbers\. Event names go exactly as written, so leave out a calendar that has any\. Turn on iPhone events$/);
  assert.equal(c.calls.some(x => /calendar/.test(x)), false, "nothing is asked before it's on");
  h.click("ipcon"); await settle(h);
  assert.equal(h.val("cinOn()"), true);
  const on = cards(h)[0];
  assert.match(words(on), /^iPhone events in Agenda On Make a shortcut named Calendar to GI Hub/);
  assert.deepEqual([...on.matchAll(/<li><b>(.*?)<\/b>/g)].map(m => m[1]), ["Find Calendar Events", "Text", "The web card from Tell GI Hub", "Automation"]);
  // How one is left out, in the card that finds them: nothing has gone yet. With two filters
  // the iPhone offers All or Any, and on Any that calendar would go all the same.
  assert.match(words(on), /Find Calendar Events, with 7 days changed to 90\. To leave a calendar out, add a filter: Calendar, is not, its name\. Keep it on All, not Any\./);
  // Opened as well: locking the iPhone with Mail still open may not count as closing it.
  assert.match(words(on), /App, for when Calendar or Mail is opened or closed\./);
  // The card pasted from Tell GI Hub has all of the address but its last word.
  assert.match(words(on), /The web card from Tell GI Hub, copied here\. At the end of its address, change inbox to calendar, and set its text to Text\./);
  assert.match(words(on), /ending \/calendar Copy/);
  assert.deepEqual(acts(on), ["ipcaddr", "ipcoff"]);
  h.click("ipcoff"); await settle(h);
  assert.equal(h.val("cinOn()"), false);
  assert.match(h.html(), /iPhone events off/);
});

test("Settings: once copied, when and how many, up to when, a switch for each calendar, Copy now and Turn off", async () => {
  const {h} = await shows([MEET, DINNER, ["Boxing Day", "2026-12-26 00:00", "2026-12-26 23:59", "Canadian Holidays"]]);
  const html = cards(h)[0];
  assert.match(words(html), /On Copied today at 14:00: 3 events, up to Sat 26 Dec\./);
  assert.deepEqual([...html.matchAll(/aria-checked="(\w+)" data-action="ipccal" data-cal="([^"]+)"/g)].map(m => [m[2], m[1]]),
    [["Canadian Holidays", "false"], ["Family", "true"], ["Work", "true"]]);
  // Off hides a calendar in Agenda, no more: its names still go. Said above the switches, with how to
  // leave one out, since the shortcut's cards aren't shown any more.
  assert.match(words(html), /up to Sat 26 Dec\. Off only hides a calendar here: its events are still sent\. To leave one out, open the shortcut and in Find Calendar Events add a filter: Calendar, is not, its name\. Keep it on All, not Any\. Canadian Holidays/);
  assert.match(html, /<a class="btn" href="shortcuts:\/\/run-shortcut\?name=Calendar%20to%20GI%20Hub">Copy now<\/a>/);
  assert.doesNotMatch(html, /<li>|ipcaddr/);
  // A switch takes its calendar out of Agenda, and puts it back.
  h.click("ipccal", {cal: "Work"});
  assert.match(cards(h)[0], /aria-checked="false" data-action="ipccal" data-cal="Work"/);
  assert.deepEqual([day(h, "2026-11-10"), day(h, "2026-11-12").length], [[], 1]);
  h.click("ipccal", {cal: "Work"}); h.click("ipccal", {cal: "Canadian Holidays"});
  assert.deepEqual([day(h, "2026-11-10").length, day(h, "2026-12-26").length], [1, 1]);
});

test("Settings: a try that came to nothing says why, before the first copy and after one", async () => {
  const {c, h} = await shows(null);
  assert.equal((await copies(c, [])).status, 400);
  await pick(h, TODAY + "T14:05");
  assert.match(words(cards(h)[0]), /Tried today at 14:00\. No events came, so GI Hub kept the ones it had\./);
  assert.match(cards(h)[0], /ipcaddr/, "still being made");
  await copies(c, [MEET], TODAY + " 14:06", at(2026, 11, 9, 14, 6));
  await pick(h, TODAY + "T14:10");
  assert.doesNotMatch(words(cards(h)[0]), /Tried/);
  await copies(c, [], TODAY + " 17:00", at(2026, 11, 9, 17));
  await pick(h, TODAY + "T17:10");
  assert.match(words(cards(h)[0]), /Copied today at 14:06: 1 event, up to Tue 10 Nov\. Tried today at 17:00\. No events came/);
});

test("Settings: with nothing on the iPhone but GI Hub's own, it says so; a calendar's odd name is only a name", async () => {
  const {h} = await shows([["Dentist", "2026-11-10 09:00", "2026-11-10 10:00", "GI Hub"]]);
  assert.match(words(cards(h)[0]), /Copied today at 14:00: nothing there but GI Hub's own events\. Copy now/, "no switches, so nothing about them");
  const odd = await shows([["Dinner", "2026-11-10 18:00", "2026-11-10 19:00", `<b>"Us" & them`]]);
  assert.match(cards(odd.h)[0], /data-cal="&lt;b&gt;&quot;Us&quot; &amp; them"/);
  odd.h.click("ipccal", {cal: `<b>"Us" & them`});
  assert.deepEqual(day(odd.h, "2026-11-10"), []);
});

test("Settings: Copy puts the shortcut's address on the clipboard; a phone that can't shows it to copy by hand", async () => {
  const {h} = await shows(null), copied = [], waits = [], button = () => /data-action="ipcaddr">([^<]*)</.exec(cards(h)[0])[1];
  h.ctx.setTimeout = (fn, ms) => { waits.push([fn, ms]); return waits.length; };
  h.ctx.navigator.clipboard = {writeText: async t => { copied.push(t); }};
  assert.equal(button(), "Copy");
  h.click("ipcaddr");
  await new Promise(r => setImmediate(r));
  assert.deepEqual(copied, ["https://gi-hub-agenda.lethalnifty.workers.dev/calendar"]);
  // Said on the button: a message at the foot of the page is behind Settings.
  assert.equal(button(), "Copied");
  assert.deepEqual(waits.map(([, ms]) => ms), [4000]);
  waits[0][0]();
  assert.equal(button(), "Copy");
  h.ctx.navigator.clipboard = {writeText: async () => { throw new Error("not allowed"); }};
  h.click("ipcaddr");
  await new Promise(r => setImmediate(r));
  assert.ok(cards(h)[0].includes(`value="https://gi-hub-agenda.lethalnifty.workers.dev/calendar"`));
});

test("Settings: turned on or off without signal, it says so and changes nothing", async () => {
  const {c, h} = await tellPhone();
  c.block = /calendar/;
  h.click("ipcon"); await settle(h);
  assert.match(words(cards(h)[0]), /Off [\s\S]*Couldn't reach GI Hub's sender/);
  c.block = null;
  h.click("ipcon"); await settle(h);
  assert.doesNotMatch(words(cards(h)[0]), /Couldn't reach/);
  c.block = /calendar/;
  h.click("ipcoff"); await settle(h);
  assert.match(words(cards(h)[0]), /On [\s\S]*Couldn't reach GI Hub's sender/);
});
