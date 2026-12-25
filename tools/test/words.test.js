"use strict";
// The sender's word rules (tools/agenda/words.mjs): the AI only picks the words
// out of what was said; these turn them into days, times, repeats and
// reminders, by TELL.md's rules. Everything is made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {load, ROOT} = require("./harness");

const words = () => import(pathToFileURL(path.join(ROOT, "tools", "agenda", "words.mjs")).href);
const TUE = "2027-01-05T13:10:22-05:00";   // Tuesday 5 January 2027, 13:10
const day = (w, t, said = TUE, at = null) => { const r = w.dayOf(t, said, at); return r ? r.d + (r.chk ? " ?" : "") : null; };
const time = (w, t, o) => { const r = w.timeOf(t, o); return !r ? null : r.rel !== undefined ? "+" + r.rel : w.hm(r.min) + (r.chk ? " ?" : ""); };

test("dictated words are made plain: numbers, ordinals and a.m. as digits and am", async () => {
  const {plain} = await words();
  assert.equal(plain("Friday, the twenty-first at Nine Thirty A.M."), "friday the 21st at 9 30 am");
  assert.equal(plain("9.30pm"), "9:30 pm");
  assert.equal(plain("two weeks before"), "2 weeks before");
  assert.equal(plain("nine oh five"), "9:05");
});

test("a day in words is the day TELL.md says, marked to check when it could be another", async () => {
  const w = await words();
  for (const [t, want] of [
    ["today", "2027-01-05"], ["tonight", "2027-01-05"], ["tomorrow", "2027-01-06"], ["tomorrow morning", "2027-01-06"], ["the day after tomorrow", "2027-01-07"],
    ["Friday", "2027-01-08"], ["this Friday", "2027-01-08"], ["on Friday", "2027-01-08"], ["Fridays", "2027-01-08"], ["Tuesday", "2027-01-12 ?"], ["Monday", "2027-01-11"],
    ["next Tuesday", "2027-01-12 ?"], ["next Friday", "2027-01-15 ?"], ["next Sunday", "2027-01-17 ?"], ["next week Tuesday", "2027-01-12"], ["Tuesday next week", "2027-01-12"],
    ["the 11th", "2027-01-11"], ["the 4th", "2027-02-04"], ["the 31st", "2027-01-31"], ["the 5th", "2027-01-05 ?"], ["the 20th", "2027-01-20"], ["the 11", "2027-01-11"],
    ["January 29", "2027-01-29"], ["Jan 29th", "2027-01-29"], ["29 January", "2027-01-29"], ["the 29th of January", "2027-01-29"], ["January the 29th", "2027-01-29"], ["January 2", "2028-01-02 ?"],
    ["March 1st", "2027-03-01"], ["December 18, 2027", "2027-12-18 ?"], ["Friday the 8th", "2027-01-08"], ["Friday the 9th", "2027-01-09 ?"], ["Friday January 29", "2027-01-29"],
    ["in two weeks", "2027-01-19"], ["in 3 days", "2027-01-08"], ["a week from Friday", "2027-01-15"], ["two weeks from tomorrow", "2027-01-20"], ["a week from today", "2027-01-12"], ["in a month", "2027-02-05"],
    ["this weekend", "2027-01-09 ?"], ["next weekend", "2027-01-16 ?"], ["next week", "2027-01-11 ?"], ["end of the month", "2027-01-31 ?"], ["the end of March", "2027-03-31"],
    ["New Year's Eve", "2027-12-31"], ["Valentine's Day", "2027-02-14"], ["", null], ["sometime", null], ["7 am", null], ["February 30", null],
  ]) assert.equal(day(w, t), want, t);
  // A day said by another one, and a weekday of a month.
  for (const [t, want] of [
    ["a week tomorrow", "2027-01-13"], ["a week Friday", "2027-01-15"], ["Friday week", "2027-01-15"], ["a week on Monday", "2027-01-18"], ["two Fridays from now", "2027-01-15"], ["the Friday after next", "2027-01-22 ?"], ["the weekend after next", "2027-01-23 ?"], ["the week after next", "2027-01-18 ?"],
    ["the Monday after Christmas", "2027-12-27"], ["the day after Christmas", "2027-12-26"], ["the day before Christmas", "2027-12-24"], ["the Friday before the 20th", "2027-01-15"], ["two days before Christmas", "2027-12-23"], ["the Friday after February 8", "2027-02-12"],
    ["the first Monday in February", "2027-02-01"], ["the second Tuesday in February", "2027-02-09"], ["the last Friday of January", "2027-01-29"], ["the last Friday of the month", "2027-01-29"], ["the first Monday of next month", "2027-02-01"], ["the first Monday of the month", "2027-02-01 ?"], ["the 2nd Thursday in December", "2027-12-09 ?"],
    ["the 5th of next month", "2027-02-05"], ["next month on the 5th", "2027-02-05"], ["the end of next week", "2027-01-15 ?"], ["Monday or Tuesday", "2027-01-11 ?"], ["tomorrow or Friday", "2027-01-06 ?"], ["the week of February 8", "2027-02-08 ?"],
    ["two weeks today", "2027-01-19"], ["two weeks tomorrow", "2027-01-20"], ["two weeks Friday", "2027-01-22"], ["Friday in two weeks", "2027-01-22 ?"], ["in two weeks on Friday", "2027-01-22 ?"], ["the first Monday after the 15th", "2027-01-18"],
    ["the last day of the month", "2027-01-31 ?"], ["the last day of January", "2027-01-31"], ["the last day of February", "2027-02-28"],
    // Not worked out here: Claude's, never the nearest day that looks like it.
    ["Good Friday", null], ["Easter Monday", null], ["Thanksgiving", null], ["the August long weekend", null], ["the second week of January", null], ["the 3rd week of February", null], ["the week after Christmas", null], ["the fifth Monday in February", null],
    // The words before a time or a meeting aren't another day.
    ["Monday after work", "2027-01-11"], ["Friday before 5", "2027-01-08"],
  ]) assert.equal(day(w, t), want, t);
  // Said after midnight, before the owner has slept: tomorrow is the day that just began.
  assert.equal(day(w, "tomorrow", "2026-11-11T00:30:00-05:00"), "2026-11-11 ?");
  assert.equal(day(w, "next Monday", "2026-11-09T11:00:00-05:00"), "2026-11-16 ?");
  assert.equal(day(w, "next Tuesday", "2026-11-15T11:00:00-05:00"), "2026-11-17 ?");   // said on a Sunday
  assert.equal(day(w, "the 5th", TUE, 600), "2027-02-05 ?");   // 10:00 on the 5th has passed
  // Today's own weekday: today when its time is still to come, a week on when it isn't or something moves.
  assert.equal(day(w, "Tuesday", TUE, 840), "2027-01-05 ?");
  assert.equal(day(w, "Tuesday", TUE, 540), "2027-01-12 ?");
  assert.equal(w.dayOf("Tuesday", TUE, 840, true).d, "2027-01-12");
});

test("a day already past is none it can use, never the next one by that name", async () => {
  const w = await words(), eve = "2026-12-24T09:00:00-05:00";   // a Thursday
  for (const t of ["last Friday", "this past Monday", "past Friday", "Friday past", "Monday last", "Monday last week", "last weekend", "yesterday", "a week ago", "last week",
    "two days before Christmas", "a week before the 28th", "a week before Friday"]) assert.equal(day(w, t, eve), null, t);
  for (const [t, want] of [["the day before Christmas", "2026-12-24"], ["3 days before New Year's Eve", "2026-12-28"], ["the last Friday of January", "2027-01-29"],
    ["last Monday in February", "2027-02-22"], ["the last day of January", "2027-01-31"], ["Friday past 3", "2026-12-25"]]) assert.equal(day(w, t, eve), want, t);
});

test("a time in words is on the 24-hour clock, evening for a dinner and morning for rounds", async () => {
  const w = await words();
  for (const [t, want] of [
    ["9", "09:00"], ["at 9", "09:00"], ["9:30", "09:30"], ["9 30", "09:30"], ["930", "09:30"], ["1230", "12:30"], ["1430", "14:30"], ["0930", "09:30"], ["9.30", "09:30"], ["9 am", "09:00"], ["9am", "09:00"],
    ["7 AM", "07:00"], ["7 p.m.", "19:00"], ["3:20 pm", "15:20"], ["2", "14:00"], ["6", "18:00"], ["12", "12:00"], ["12 am", "00:00"], ["noon", "12:00"], ["8 in the morning", "08:00"], ["7 tonight", "19:00"], ["9 at night", "21:00"],
    ["quarter to 4", "15:45"], ["half past 9", "09:30"], ["quarter past 2", "14:15"], ["ten to nine", "08:50 ?"], ["10 to 4", "15:50 ?"], ["20 past 3", "15:20"], ["9 o'clock", "09:00"], ["nine thirty", "09:30"],
    ["morning", "08:00"], ["evening", "19:00"], ["afternoon", "13:00"],
    ["in two hours", "+120"], ["in 20 minutes", "+20"], ["in half an hour", "+30"], ["in an hour", "+60"], ["in an hour and a half", "+90"], ["two hours from now", "+120"], ["18:45", "18:45"], ["", null], ["friday", null], ["99", null],
    ["8ish", "08:00"], ["around 2-ish", "14:00"], ["noonish", "12:00"], ["7:30p", "19:30"], ["7p", "19:00"], ["9a", "09:00"], ["first thing", "08:00"], ["close of business", "17:00"], ["8 or 9", "08:00 ?"], ["late afternoon", "13:00 ?"], ["mid morning", "08:00 ?"], ["before noon", "12:00"], ["after lunch", "12:00 ?"], ["early evening", "19:00 ?"],
  ]) assert.equal(time(w, t), want, t);
  assert.equal(time(w, "6:30", {title: "Breakfast with Casey"}), "06:30 ?");
  assert.equal(time(w, "9", {title: "Breakfast with Casey"}), "09:00");
  assert.equal(time(w, "7", {title: "Dinner with Casey"}), "19:00 ?");
  assert.equal(time(w, "7:30", {title: "Trivia night"}), "19:30 ?");
  assert.equal(time(w, "7", {title: "Rounds"}), "07:00");
  assert.equal(time(w, "tonight", {said: "2027-01-05T20:10:00-05:00", today: true}), "21:00");
});

test("an end is the next such time after the start, or how long it lasts", async () => {
  const w = await words();
  for (const [t, start, want] of [["4", 840, 960], ["4:30", 900, 990], ["5", 480, 1020], ["9", 480, 540], ["10", 1200, 1320], ["2", 1320, 1560], ["11 pm", 1260, 1380],
    ["for two hours", 840, 960], ["an hour and a half", 600, 690], ["half an hour", 600, 630], ["noon", 600, 720]]) assert.equal(w.endOf(t, start), want, t + " from " + start);
});

test("a repeat in words is agenda.js's own, with the first day it comes", async () => {
  const {repOf} = await words();
  for (const [t, want, o] of [
    ["every month on the 1st", {rep: "m", d: "2027-02-01"}], ["on the 17th of every month", {rep: "m", d: "2027-01-17"}], ["the 1st of each month", {rep: "m", d: "2027-02-01"}], ["monthly on the 17th", {rep: "m", d: "2027-01-17"}], ["every 17th", {rep: "m", d: "2027-01-17"}],
    ["every other Wednesday", {rep: "w", every: 2, d: "2027-01-06"}], ["every second Wednesday", {rep: "w", every: 2, d: "2027-01-06"}],
    ["every Monday until the end of March", {rep: "w", d: "2027-01-11", until: "2027-03-31"}], ["every Monday until March", {rep: "w", d: "2027-01-11", until: "2027-03-31"}],
    ["first Thursday of every month", {rep: "m", nth: {n: 1, wd: 4}, d: "2027-01-07"}], ["the last Friday of the month", {rep: "m", nth: {n: -1, wd: 5}, d: "2027-01-29"}], ["second Tuesday of every month", {rep: "m", nth: {n: 2, wd: 2}, d: "2027-01-12"}],
    ["every weekday", {rep: "w", days: [1, 2, 3, 4, 5], d: "2027-01-06"}, {at: 390}], ["every Tuesday and Thursday", {rep: "w", days: [2, 4], d: "2027-01-07"}, {at: 420}], ["every Sunday night", {rep: "w", d: "2027-01-10"}],
    ["every year", {rep: "y", d: "2027-06-04"}, {from: "2027-06-04"}], ["June 4 every year", {rep: "y", d: "2027-06-04"}], ["every day", {rep: "d", d: "2027-01-06"}, {at: 480}], ["daily", {rep: "d", d: "2027-01-05"}, {at: 1200}],
    ["every 2 weeks", {rep: "w", every: 2, d: "2027-01-08"}, {from: "2027-01-08"}], ["every three months", {rep: "m", every: 3, d: "2027-01-08"}, {from: "2027-01-08"}], ["weekly", {rep: "w", d: "2027-01-08"}, {from: "2027-01-08"}],
    ["every six months", {rep: "m", every: 6, d: "2027-01-08"}, {from: "2027-01-08"}], ["every other day", {rep: "d", every: 2, d: "2027-01-05"}],
    // The next month with a fifth Monday is March: monthly still, never weekly.
    ["fifth Monday of every month", {rep: "m", nth: {n: 5, wd: 1}, d: "2027-03-29"}], ["fifth Thursday of every month", {rep: "m", nth: {n: 5, wd: 4}, d: "2027-04-29"}],
  ]) assert.deepEqual(repOf(t, TUE, o), want, t);
  // More often than GI Hub can repeat: never just the week or the month that was said.
  for (const t of ["sometimes", "twice a week", "three times a week", "twice a month", "twice a day", "a couple of times a week"]) assert.equal(repOf(t, TUE, {from: "2027-01-08"}), null, t);
  assert.deepEqual(repOf("once a week", TUE, {from: "2027-01-08"}), {rep: "w", d: "2027-01-08"});
});

test("a repeat ends, and starts, when it was said to; an end nobody can place is said to be lost", async () => {
  const {repOf} = await words(), week = (d, until, x = {}) => ({rep: "w", ...x, d, ...(until ? {until} : {})});
  for (const [t, want, o] of [
    // So long, or so many times: until is the last time it comes.
    ["every Tuesday for six weeks", week("2027-01-05", "2027-02-09"), {at: 960}], ["every Tuesday for the next 6 weeks", week("2027-01-12", "2027-02-16"), {at: 600}],
    ["every Tuesday 6 times", week("2027-01-05", "2027-02-09"), {at: 960}], ["every Tuesday for 6 sessions", week("2027-01-05", "2027-02-09"), {at: 960}],
    ["every other Wednesday for 8 weeks", week("2027-01-06", "2027-02-17", {every: 2})], ["every Tuesday and Thursday for a month", week("2027-01-05", "2027-02-04", {days: [2, 4]}), {at: 960}],
    ["every day for 10 days", {rep: "d", d: "2027-01-05", until: "2027-01-14"}, {at: 1200}], ["every day for a week", {rep: "d", d: "2027-01-05", until: "2027-01-11"}, {at: 1200}], ["every night for 5 nights", {rep: "d", d: "2027-01-05", until: "2027-01-09"}, {at: 1200}],
    ["the 1st of every month for six months", {rep: "m", d: "2027-02-01", until: "2027-07-01"}], ["every day for the next week", {rep: "d", d: "2027-01-05", until: "2027-01-11"}],
    ["every Monday for a couple of weeks", week("2027-01-11", "2027-01-18")], ["first Thursday of every month 3 times", {rep: "m", nth: {n: 1, wd: 4}, d: "2027-01-07", until: "2027-03-04"}],
    // Until a day with more than one word to it.
    ["every Monday until Christmas Eve", week("2027-01-11", "2027-12-24")], ["every Monday until the new year", week("2027-01-11", "2028-01-01")], ["every Monday until New Year's", week("2027-01-11", "2028-01-01")],
    ["every Monday until the end of the year", week("2027-01-11", "2027-12-31")], ["every Monday until the end of the month", week("2027-01-11", "2027-01-31")], ["every Monday until the end of next month", week("2027-01-11", "2027-02-28")],
    ["every Monday until the 30th of June", week("2027-01-11", "2027-06-30")], ["every Monday until June 20", week("2027-01-11", "2027-06-20")], ["every Monday until next month", week("2027-01-11", "2027-02-01")],
    // From when.
    ["every Saturday starting February 9", week("2027-02-13")], ["every Saturday starting in February", week("2027-02-06")], ["every Saturday starting on the 20th", week("2027-01-23")],
    ["every Monday from March to June", week("2027-03-01", "2027-06-30")], ["every Saturday from February 6 until the 27th", week("2027-02-06", "2027-02-27")], ["every Saturday starting February 9 for three weeks", week("2027-02-13", "2027-02-27")],
    ["every day starting tomorrow for 10 days", {rep: "d", d: "2027-01-06", until: "2027-01-15"}], ["every Tuesday starting at 4", week("2027-01-05"), {at: 960}], ["every Monday starting now", week("2027-01-11")],
    // Not an end or a start: a time, or words that only look like one.
    ["every Monday until 9", week("2027-01-11")], ["every Monday until noon", week("2027-01-11")], ["every Monday until about 5", week("2027-01-11")], ["every Monday ends at 10", week("2027-01-11")], ["every Monday until 5 for three weeks", week("2027-01-11", "2027-01-25")], ["every Monday from 8 to 9", week("2027-01-11")], ["every Friday from school", week("2027-01-08")], ["through the slides every Friday", week("2027-01-08")],
    // More often than GI Hub repeats: what it can, said to be lost.
    ["3 times a day every day", {rep: "d", d: "2027-01-05", lost: true}],
    // Said, and not a day it knows.
    ["every Monday until the summer", {...week("2027-01-11"), lost: true}], ["every Monday until I say stop", {...week("2027-01-11"), lost: true}], ["every Monday starting whenever", {...week("2027-01-11"), lost: true}],
    ["every three months for 2 years", {rep: "m", every: 3, d: null, lost: true}],
  ]) assert.deepEqual(repOf(t, TUE, o), want, t);
  for (const t of ["for six weeks", "until June", "6 times", "starting Monday"]) assert.equal(repOf(t, TUE), null, t + ": nothing here repeats");
});

test("the words that say an end or a start are found, and a time or a story isn't one", async () => {
  const {findEnds, findStart, saysEnd} = await words();
  for (const [t, end, start, says] of [
    ["Physio every Tuesday at 4 for six weeks", "for 6 weeks", "", true], ["Physio every Tuesday from 4 until 5 for six weeks", "until 5 for 6 weeks", "", true], ["Physio every Tuesday, six times", "6 times", "", true],
    ["Swimming every Monday from March to June", "", "from march to june", false], ["Choir every Monday starting February 9 until June 20", "until june 20", "starting february 9", true], ["Vacation until the 14th", "until the 14th", "", true],
    ["Movie tomorrow at 7 until 9", "until 9", "", false], ["Clinic until about noon", "until about noon", "", false], ["Clinic from 8 to 9", "", "", false], ["Look through the slides", "through the slides", "", false], ["Clinic for two hours", "", "", false],
    ["Movie starts at 7", "", "", false], ["Physio for next week Tuesday", "", "", false], ["Take the pills three times a day", "", "", false], ["Dinner with Casey", "", "", false],
  ]) assert.deepEqual([findEnds(t).join(" "), findStart(t), !!saysEnd(t, TUE)], [end, start, says], t);
});

test("a repeat that starts later keeps the days it comes", async () => {
  const {startFrom} = await words();
  for (const [r, from, want] of [[{rep: "w", d: "2027-01-05"}, "2027-02-10", "2027-02-16"], [{rep: "w", d: "2027-01-05"}, "2027-02-09", "2027-02-09"], [{rep: "w", days: [1, 3], d: "2027-01-06"}, "2027-02-02", "2027-02-03"], [{rep: "m", d: "2027-02-01"}, "2027-03-15", "2027-04-01"],
    [{rep: "m", nth: {n: 1, wd: 4}, d: "2027-01-07"}, "2027-02-10", "2027-03-04"], [{rep: "d", d: "2027-01-05"}, "2027-02-10", "2027-02-10"], [{rep: "y", d: "2027-06-04"}, "2028-01-01", "2028-06-04"]]) assert.equal(startFrom(r, from), want, JSON.stringify(r) + " from " + from);
});

test("how long something lasts in days is its last day", async () => {
  const {stayTo} = await words();
  for (const [t, d, want] of [["Vacation from December 23 for five days", "2027-12-23", "2027-12-27"], ["Away for two weeks", "2027-02-01", "2027-02-14"], ["Locum for a month", "2027-01-31", "2027-02-27"],
    ["Meal prep for the week", "2027-02-01", null], ["Clinic for two hours", "2027-02-01", null], ["Away until the 14th", "2027-02-01", "2027-02-14"], ["Away until the new year", "2027-02-01", "2028-01-01"], ["Away until 9", "2027-02-01", null],
    ["Hotel for 5 nights", "2027-02-01", "2027-02-06"], ["Cabin for a night", "2027-02-01", "2027-02-02"], ["Cabin for the night", "2027-02-01", null], ["Retreat for a day", "2027-02-01", null], ["Dentist", "2027-02-01", null]]) assert.equal(stayTo(t, d), want, t);
});

test("a reminder in words is an alert in GI Hub's own words", async () => {
  const {alertOf} = await words();
  for (const [t, want, start = 1020] of [["two weeks before", "2w@19:00"], ["the day before", "1d@19:00"], ["that morning", "0d@08:00"], ["that morning", "60", 480], ["an hour before", "60"], ["30 minutes before", "30"], ["half an hour before", "30"],
    ["a week before", "1w@19:00"], ["the night before", "1d@19:00"], ["the day before at 5", "1d@17:00"], ["3 days before", "3d@19:00"], ["a month before", "1m@19:00"], ["no reminders", "none"], ["an hour before", null, null],
    ["two hours before", "120"], ["the morning of", "0d@08:00"], ["at the time", "0"]]) assert.equal(alertOf(t, start), want, t);
});

test("so much later, earlier, longer or shorter is read from the words, and what's unclear isn't", async () => {
  const {shiftOf} = await words(), of = t => { const x = shiftOf(t); if (x) delete x.words; return x; };
  for (const [text, want] of [
    ["make it an hour later", {min: 60}], ["an hour earlier", {min: -60}], ["no, half an hour later", {min: 30}], ["fifteen minutes sooner", {min: -15}], ["an hour and a half later", {min: 90}], ["two and a half hours later", {min: 150}],
    ["a couple of hours later", {min: 120}], ["a day later", {days: 1}], ["two weeks earlier", {days: -14}], ["a month later", {months: 1}],
    ["push it back an hour", {min: 60}], ["push that back by 15 minutes", {min: 15}], ["Push it back a week.", {days: 7}], ["delay it half an hour", {min: 30}], ["postpone it two days", {days: 2}], ["push the dentist back an hour", {min: 60}], ["move my team meeting up half an hour", {min: -30}],
    ["move it up an hour", {min: -60}], ["bring it forward an hour", {min: -60}], ["make it an hour longer", {min: 60, end: true}], ["half an hour shorter", {min: -30, end: true}],
    // Some mean earlier by it.
    ["move it back an hour", {min: 60, chk: true}],
  ]) assert.deepEqual(of(text), want, text);
  for (const text of ["move it forward an hour", "move it an hour", "it's an hour long", "remind me an hour earlier", "an hour before", "in an hour", "put it back", "half a day later", "no later than 5", "push it back to 4", "push the button", "move the meeting an hour", "take the lasagna out in an hour"]) assert.equal(of(text), null, text);
});

test("the phrases plain enough to find without the AI are found, and nothing that only looks like one", async () => {
  const {findRepeat, findIn, findBefore, findVague, rangeOf, saysTime, saysDay, tailDay} = await words();
  for (const [t, want] of [["Every weekday at 6:30 am stretch", "every weekday"], ["Journal club first Thursday of every month at noon", "1st thursday of every month"], ["Team meeting every Monday from 8 to 9 until the end of March", "every monday"],
    ["Rent every month on the 1st", "every month on the 1st"], ["Swimming Tuesdays and Fridays at 5", "tuesdays and fridays"], ["trivia every other Wednesday at 7:30", "every other wednesday"], ["every Tuesday and Thursday until June", "every tuesday and thursday until june"],
    ["Pay it on the 1st of every month, remind me", "1st of every month"], ["Dentist Friday at 9", ""], ["Everyone is coming Friday", ""], ["the last Friday of the month", ""], ["change the filter every 3 months", "every 3 months"], ["recycling every Sunday night", "every sunday night"]])
    assert.equal(findRepeat(t), want, t);
  assert.equal(findIn("Remind me in 20 minutes to check it"), "in 20 minutes");
  assert.equal(findIn("call in half an hour"), "in half an hour");
  assert.equal(findIn("in June"), "");
  assert.deepEqual(findBefore("remind me two weeks before and the day before"), ["2 weeks before", "the day before"]);
  assert.deepEqual(findBefore("drop the car off before 8"), []);
  for (const [t, want] of [["coffee about noon", "about noon"], ["come by around lunch", "around lunch"], ["come by about lunchtime", "about lunchtime"], ["talk to Casey about lunch", ""]]) assert.equal(findVague(t), want, t);
  assert.deepEqual(rangeOf("8 to 9"), ["8", "9"]);
  assert.equal(rangeOf("quarter to 4"), null);
  assert.equal(rangeOf("10 to 4"), null);
  assert.deepEqual(rangeOf("from 10 to 4"), ["10", "4"]);
  assert.deepEqual(rangeOf("8 pm to midnight"), ["8 pm", "midnight"]);
  assert.deepEqual(rangeOf("between 2 and 4"), ["2", "4"]);
  for (const [t, want] of [["at 9", true], ["2 pm", true], ["in 2 weeks", false], ["the 24th", false], ["noon", true], ["flight 412", false]]) assert.equal(saysTime(t), want, t);
  for (const [t, want] of [["Friday", true], ["the 24th", true], ["March 3", true], ["at 9", false], ["may I", false]]) assert.equal(saysDay(t), want, t);
  assert.deepEqual(tailDay("Exam registration closes January 29"), {name: "Exam registration closes", day: "January 29"});
  assert.equal(tailDay("Vet"), null);
  assert.equal(tailDay("Friday"), null);
});

// The sender works out a repeat's days before GI Hub opens, so the two must never disagree.
test("the days a repeat starts on are the phone's own, for every kind of repeat", async () => {
  const {startsOn, addDays} = await words(), h = load({today: "2027-01-05"});
  for (const x of [{d: "2027-01-08"}, {d: "2027-01-08", rep: "d"}, {d: "2027-01-08", rep: "d", every: 3}, {d: "2027-01-06", rep: "w", every: 2}, {d: "2027-01-07", rep: "w", days: [2, 4], until: "2027-06-30"},
    {d: "2027-01-06", rep: "w", days: [1, 2, 3, 4, 5], every: 2}, {d: "2027-01-31", rep: "m"}, {d: "2027-01-07", rep: "m", nth: {n: 1, wd: 4}}, {d: "2027-01-29", rep: "m", nth: {n: -1, wd: 5}, every: 2}, {d: "2027-01-12", rep: "m", nth: {n: 5, wd: 2}},
    {d: "2024-02-29", rep: "y"}, {d: "2027-03-01", rep: "y", every: 2}, {d: "2027-01-11", rep: "w", skip: ["2027-01-25", "2027-02-01"]}]) {
    const days = Array.from({length: 800}, (_, k) => addDays("2026-12-30", k));
    assert.deepEqual(days.filter(d => startsOn(x, d)), h.val(`${JSON.stringify(days)}.filter(d => agStartsOn(${JSON.stringify(x)}, d))`), JSON.stringify(x));
  }
});

test("a month back is the same date, or that month's last day", async () => {
  const {monthsBack} = await words();
  assert.equal(monthsBack("2027-03-31", 1), "2027-02-28");
  assert.equal(monthsBack("2027-01-15", 2), "2026-11-15");
});
