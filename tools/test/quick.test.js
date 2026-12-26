"use strict";
// The sender's quick sorter (tools/agenda/quick.mjs): what the AI picked out of
// something said, checked against the words and made into something to save,
// change, take back, ask about or leave to Claude. fixtures/quick-answers.json
// holds 282 made-up things said (told: back to "Say a change"), what the two real
// models answered on 2026-12-24 (gemma, asked first, and glm, the double-check),
// and what the first one's answer comes to, each checked right by hand.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {ROOT} = require("./harness");

const quick = () => import(pathToFileURL(path.join(ROOT, "tools", "agenda", "quick.mjs")).href);
const ROWS = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "quick-answers.json"), "utf8"));
const TUE = "2027-01-05T13:10:22-05:00";   // Tuesday 5 January 2027, 13:10
const DENTIST = {kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"};
// One thing said, with the AI's items for it as given. told: it was said back to "Say a change".
const heard = async (items, text, last = null, said = TUE, told = false) => (await quick()).understand(items, text, said, {last, told});

test("282 things said come out right from the real model's recorded answers", async () => {
  const {readAnswer, understand, whole} = await quick();
  assert.equal(ROWS.length, 282);
  for (const x of ROWS) assert.deepEqual(understand(readAnswer(x.gemma), whole(x.say, x.scrap), x.at, {last: x.last || null, told: !!x.told}), x.out, (x.scrap ? x.scrap + " + " : "") + x.say);
});

test("the two models agree on all but a few, so a disagreement is worth a look", async () => {
  const {readAnswer, understand, whole, agree} = await quick();
  const read = (x, a) => understand(readAnswer(a), whole(x.say, x.scrap), x.at, {last: x.last || null, told: !!x.told});
  const differ = ROWS.filter(x => !agree(read(x, x.gemma), read(x, x.glm)));
  assert.ok(differ.length > 0 && differ.length <= 17, differ.map(x => x.say).join(" | "));
});

test("a reminder that says nothing more is nothing to check: remind me on its own, or a to-do's own day or time again", async () => {
  const dentist = {kind: "event", title: "Dentist", day: "Friday", time: "9:30"}, form = {kind: "todo", title: "Submit the form"};
  const saved = {kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"}, sent = (d, s) => ({kind: "todo", t: "Submit the form", d, s, q: "Did you submit the form?"});
  for (const [text, x, want] of [
    ["Dentist Friday at 9:30 remind me", {...dentist, alerts: ["remind me"]}, saved],
    ["Dentist Friday at 9:30, set a reminder", {...dentist, alerts: ["set a reminder"]}, saved],
    ["Remind me at noon to submit the form", {...form, time: "noon", alerts: ["noon"]}, sent("2027-01-06", "12:00")],
    ["Remind me at 3 to submit the form", {...form, time: "3", alerts: ["3"]}, sent("2027-01-05", "15:00")],
    ["Remind me tomorrow at 8 pm to submit the form", {...form, day: "tomorrow", time: "8 pm", alerts: ["tomorrow at 8 pm"]}, sent("2027-01-06", "20:00")],
    ["Remind me tomorrow at 8 pm to submit the form", {...form, alerts: ["tomorrow at 8 pm"]}, sent("2027-01-06", "20:00")],
    ["Remind me tomorrow morning to submit the form", {...form, day: "tomorrow", time: "morning", alerts: ["tomorrow morning"]}, sent("2027-01-06", "08:00")],
    ["Submit the form Thursday, remind me at noon", {...form, day: "Thursday", alerts: ["at noon"]}, sent("2027-01-07", "12:00")],
  ]) assert.deepEqual(await heard([x], text), {file: [want]}, text);
  // Another day than the to-do's, or a day before an event: not something it can set, so worth a look.
  assert.deepEqual(await heard([{...form, day: "Friday", alerts: ["Thursday at noon"]}], "Submit the form Friday, remind me Thursday at noon"),
    {file: [{kind: "todo", t: "Submit the form", d: "2027-01-08", q: "Did you submit the form?", chk: true}]});
  assert.equal((await heard([{...dentist, alerts: ["Thursday"]}], "Dentist Friday at 9:30, remind me Thursday")).file[0].chk, true);
});

test("the 11 in April 8 to 11 is the last day, not a time that went missing", async () => {
  const trip = {kind: "event", title: "Conference", day: "April 8", last_day: "11"}, saved = {kind: "event", t: "Conference", d: "2027-04-08", d2: "2027-04-11"};
  assert.deepEqual(await heard([trip], "Conference April 8 to 11"), {file: [saved]});
  assert.equal((await heard([trip], "Conference April 8 to 11 at 9")).file[0].chk, true, "the 9 went nowhere");
});

test("when a repeat ends or starts is kept wherever the AI put it, and an end it can't place is worth a look", async () => {
  const physio = x => [{kind: "event", title: "Physio", repeat: "every Tuesday", time: "4", ...x}], saved = x => ({kind: "event", t: "Physio", d: "2027-01-05", s: "16:00", rep: "w", ...x});
  const six = saved({until: "2027-02-09"});
  for (const [text, x, want] of [
    ["Physio every Tuesday at 4 for six weeks", {}, six], ["Physio every Tuesday at 4 for six weeks", {repeat: "every Tuesday for six weeks"}, six],
    ["Physio every Tuesday at 4 for six weeks", {last_day: "six weeks"}, six], ["Physio every Tuesday at 4 for the next six weeks", {end: "six weeks"}, six],
    ["Physio every Tuesday at 4, six times", {}, six], ["Physio every Tuesday at 4 until June 20", {}, saved({until: "2027-06-20"})], ["Physio every Tuesday at 4 until the new year", {}, saved({until: "2028-01-01"})],
    ["Physio every Tuesday at 4 starting in February", {}, saved({d: "2027-02-02"})], ["Physio every Tuesday at 4 starting February 9", {}, saved({d: "2027-02-09"})], ["Physio every Tuesday at 4 starting February 9", {day: "February 9"}, saved({d: "2027-02-09"})],
    ["Physio every Tuesday from 4 until 5", {end: "5"}, saved({e: "17:00"})], ["Physio every Tuesday from 4 until 5 for six weeks", {end: "5"}, saved({e: "17:00", until: "2027-02-09"})],
    ["Physio every Tuesday at 4 until the summer", {}, saved({chk: true})], ["Physio every Tuesday at 4 until I say stop", {}, saved({chk: true})],
    ["Physio every Tuesday at 4 except Valentine's Day", {}, saved({chk: true})], ["Physio every Tuesday at 4 but not next week", {}, saved({chk: true})],
  ]) assert.deepEqual(await heard(physio(x), text), {file: [want]}, text + " " + JSON.stringify(x));
  assert.deepEqual(await heard([{kind: "todo", title: "Take the antibiotic", repeat: "every day", time: "8 pm"}], "Remind me every day at 8 pm to take the antibiotic for 10 days"),
    {file: [{kind: "todo", t: "Take the antibiotic", d: "2027-01-05", s: "20:00", q: "Did you take the antibiotic?", rep: "d", until: "2027-01-14"}]});
  // With no repeat, a to-do has nowhere to put it.
  for (const long of ["10 days", "a week"]) assert.equal((await heard([{kind: "todo", title: "Take the antibiotic", day: "tomorrow"}], `Take the antibiotic tomorrow for ${long}`)).file[0].chk, true, long);
  // Two hours a week for six weeks, said without "every": every week is what it must mean, and it's worth a look.
  for (const x of [{day: "Tuesday"}, {day: "Tuesday", repeat: "for six weeks"}, {day: "Tuesday", last_day: "six weeks"}]) assert.deepEqual(await heard([{kind: "event", title: "Physio", time: "4", ...x}], "Physio Tuesday at 4 for six weeks"),
    {file: [saved({until: "2027-02-09", chk: true})]}, JSON.stringify(x));
  // A to-do with no day comes tomorrow, and counts from there.
  assert.deepEqual(await heard([{kind: "todo", title: "Water the plants", repeat: "every week"}], "Water the plants every week for two months"), {file: [{kind: "todo", t: "Water the plants", d: "2027-01-06", q: "Did you water the plants?", rep: "w", until: "2027-03-03"}]});
  for (const but of ["but Friday", "except Friday", "other than Friday"]) assert.equal((await heard([{kind: "event", title: "Standup", repeat: "every weekday", time: "9"}], `Standup every weekday ${but} at 9`)).file[0].chk, true, but);
  // Two in one breath: each has its own.
  assert.deepEqual((await heard([{kind: "event", title: "Physio", repeat: "every Tuesday for six weeks", time: "4"}, {kind: "event", title: "Choir", repeat: "every Monday", time: "7 pm"}], "Physio every Tuesday at 4 for six weeks and choir every Monday at 7 pm")).file.map(r => [r.until, r.chk]),
    [["2027-02-09", undefined], [undefined, undefined]]);
});

test("a name that says when something ends isn't an end that went missing", async () => {
  for (const [text, x, want] of [
    ["My lease ends March 31", {title: "Lease ends", day: "March 31"}, {t: "Lease ends", d: "2027-03-31"}], ["The season starts February 9", {title: "Season starts", day: "February 9"}, {t: "Season starts", d: "2027-02-09"}],
    ["Movie Friday at 7 pm until 9", {title: "Movie", day: "Friday", time: "7 pm", end: "9"}, {t: "Movie", d: "2027-01-08", s: "19:00", e: "21:00"}], ["Party Friday at 7 pm ends at 10", {title: "Party", day: "Friday", time: "7 pm", end: "10"}, {t: "Party", d: "2027-01-08", s: "19:00", e: "22:00"}],
    ["Party Friday at 7 pm until about 10", {title: "Party", day: "Friday", time: "7 pm", end: "about 10"}, {t: "Party", d: "2027-01-08", s: "19:00", e: "22:00"}],
  ]) assert.deepEqual(await heard([{kind: "event", ...x}], text), {file: [{kind: "event", ...want}]}, text);
  assert.deepEqual(await heard([{kind: "todo", title: "Buy groceries for two weeks", day: "Friday"}], "Buy groceries for two weeks on Friday"), {file: [{kind: "todo", t: "Buy groceries for two weeks", d: "2027-01-08", q: "Did you buy groceries for two weeks?"}]});
});

test("a new end for something said by name is Claude's: a change by name says a day and times", async () => {
  for (const [text, x] of [["Extend my vacation until February 20", {title: "vacation", last_day: "February 20"}], ["Physio is only until the end of March now", {title: "physio", last_day: "the end of March"}], ["Move physio to Friday for two weeks", {title: "physio", day: "Friday"}], ["Push the vet back for a week", {title: "vet", day: "a week"}]])
    assert.deepEqual(await heard([{kind: "move", ...x}], text), {claude: "unsure"}, text);
  assert.deepEqual(await heard([{kind: "move", title: "vet", day: "Friday", time: "3", end: "4"}], "Move the vet to Friday from 3 until 4"), {file: [{kind: "change", m: "vet", to: {d: "2027-01-08", s: "15:00", e: "16:00"}}]});
});

test("days away have a last day, from how long it is", async () => {
  const away = x => [{kind: "event", title: "Vacation", day: "February 1", colour: "travel", ...x}], saved = {kind: "event", t: "Vacation", d: "2027-02-01", d2: "2027-02-14", c: "trav"};
  assert.deepEqual(await heard(away(), "Vacation February 1 for two weeks"), {file: [saved]});
  assert.deepEqual(await heard(away({last_day: "two weeks"}), "Vacation from February 1 for two weeks"), {file: [saved]});
  assert.deepEqual(await heard([{kind: "event", title: "Cabin", day: "Friday", end: "two nights"}], "Cabin Friday for two nights"), {file: [{kind: "event", t: "Cabin", d: "2027-01-08", d2: "2027-01-10"}]});
  assert.deepEqual(await heard([{kind: "event", title: "ICU block", day: "January 11"}], "ICU block January 11 until March 28"), {file: [{kind: "event", t: "ICU block", d: "2027-01-11", d2: "2027-03-28"}]});
  // Two things in one breath: only the one that says it.
  assert.deepEqual((await heard([...away({last_day: "for two weeks"}), {kind: "event", title: "Dentist", day: "Friday", time: "9:30"}], "Vacation February 1 for two weeks and dentist Friday at 9:30")).file.map(r => r.d2), ["2027-02-14", undefined]);
});

test("a correction can say when it ends or starts, and leaves the rest of the repeat alone", async () => {
  const physio = {kind: "event", t: "Physio", d: "2027-01-05", s: "16:00", rep: "w"}, book = {kind: "event", t: "Book club", d: "2027-01-06", s: "19:00", rep: "w", every: 2}, trip = {kind: "event", t: "Vacation", d: "2027-02-01"};
  for (const [text, x, last, fix] of [
    ["for six weeks", {repeat: "for six weeks"}, physio, {rep: {rep: "w", until: "2027-02-09"}}], ["just for six weeks", {last_day: "six weeks"}, physio, {rep: {rep: "w", until: "2027-02-09"}}], ["it's only for six weeks", {repeat: "only for six weeks"}, physio, {rep: {rep: "w", until: "2027-02-09"}}],
    ["only until the end of March", {last_day: "the end of March"}, physio, {rep: {rep: "w", until: "2027-03-31"}}], ["it ends June 20", {last_day: "June 20"}, physio, {rep: {rep: "w", until: "2027-06-20"}}],
    ["for 8 weeks", {repeat: "8 weeks"}, book, {rep: {rep: "w", every: 2, until: "2027-02-17"}}], ["6 times", {}, physio, {rep: {rep: "w", until: "2027-02-09"}}],
    ["it ends June 20", {day: "June 20"}, physio, {rep: {rep: "w", until: "2027-06-20"}}], ["until the end of June", {repeat: "until the end of June"}, physio, {rep: {rep: "w", until: "2027-06-30"}}],
    ["starting February 9", {day: "February 9"}, physio, {d: "2027-02-09"}], ["it starts February 9", {day: "February 9"}, physio, {d: "2027-02-09"}], ["starting February 10", {day: "February 10"}, physio, {d: "2027-02-16"}], ["starting in February", {}, physio, {d: "2027-02-02"}],
    ["starting February 9 for six weeks", {day: "February 9"}, physio, {rep: {rep: "w", until: "2027-03-16"}, d: "2027-02-09"}], ["every other week", {repeat: "every other week"}, physio, {rep: {rep: "w", every: 2}}],
    ["until the 14th", {last_day: "the 14th"}, trip, {d2: "2027-02-14"}], ["it goes until February 14", {last_day: "February 14"}, trip, {d2: "2027-02-14"}], ["for two weeks", {last_day: "two weeks"}, trip, {d2: "2027-02-14"}],
  ]) assert.deepEqual(await heard([{kind: "fix", ...x}], text, last), {fix}, text);
  // An end it can't place changes nothing, and nor does one for something that comes once at a time of day.
  assert.deepEqual(await heard([{kind: "fix", last_day: "the summer"}], "until the summer", physio), {ask: "fix"});
  assert.deepEqual(await heard([{kind: "fix", last_day: "six weeks"}], "for six weeks", DENTIST), {ask: "fix"});
});

test("two readings agree when they'd save the same thing, whatever they call it or colour it", async () => {
  const {agree} = await quick(), ev = {kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"};
  assert.equal(agree({file: [ev]}, {file: [{...ev, t: "Dentist appointment", c: "work", n: "bring the card", chk: true}]}), true);
  assert.equal(agree({file: [ev]}, {file: [{...ev, s: "21:30"}]}), false);
  assert.equal(agree({file: [ev]}, {file: [{...ev, kind: "todo"}]}), false);
  assert.equal(agree({file: [ev]}, {file: [ev, ev]}), false);
  assert.equal(agree({fix: {s: "09:45"}}, {fix: {s: "09:45", chk: true}}), true);
  assert.equal(agree({fix: {s: "09:45"}}, {undo: true}), false);
  assert.equal(agree({ask: "what"}, {ask: "when", title: "Dentist"}), true);
});

test("the AI is told only what was said, and what was just saved when something was", async () => {
  const {messages, lastWords} = await quick();
  const [sys, user] = messages("Dentist Friday at 9");
  assert.equal(user.content, 'Said: "Dentist Friday at 9"');
  assert.doesNotMatch(sys.content, /Just saved/);
  const [sys2, user2] = messages("no, 9:45", {last: lastWords(DENTIST)});
  assert.match(sys2.content, /"undo"/);
  assert.equal(user2.content, 'Just saved: event "Dentist", Fri 8 Jan, 09:30. Said: "no, 9:45"');
  assert.equal(lastWords({kind: "todo", t: "Groceries", d: "2027-01-06", s: "08:00"}), 'to-do "Groceries", Wed 6 Jan, 08:00');
  assert.equal(lastWords({kind: "note", t: "The gate code is on the fridge"}), 'note "The gate code is on the fridge"');
});

test("an answer is read as JSON alone, in a fence, after thinking, or with a bracket too many", async () => {
  const {readAnswer} = await quick(), items = [{kind: "event", title: "A {b} \"c\""}], j = JSON.stringify({items});
  for (const a of [j, "```json\n" + j + "\n```", "<think>{no}</think>" + j, j + "}", {items}]) assert.deepEqual(readAnswer(a), items);
  for (const a of ["", null, undefined, "sorry", "{\"items\":", "{\"thing\":1}", {}, 7]) assert.equal(readAnswer(a), null);
});

test("the rest of something said joins what came through, once", async () => {
  const {whole, covers, takesBack} = await quick();
  assert.equal(whole("Call the pharmacy", "7 AM"), "Call the pharmacy, 7 AM");
  assert.equal(whole("Thursday at 3", "I have a meeting with Quill."), "I have a meeting with Quill, Thursday at 3");
  // Said again in full, it's already all there.
  assert.equal(whole("Call the pharmacy tomorrow at 7 AM.", "7 am"), "Call the pharmacy tomorrow at 7 AM.");
  assert.equal(whole("  Buy  milk ", ""), "Buy milk");
  for (const [a, b, c] of [["Call the pharmacy at 7 AM", "7 AM", true], ["Call the pharmacy", "7 AM", false], ["Meet at 7 PM", "7 AM", false], ["anything", "", false]]) assert.equal(covers(a, b), c, a);
  assert.equal(takesBack("Never mind"), true);
  assert.equal(takesBack("Call the pharmacy"), false);
});

test("a patient's name never stays, and a disease named for someone does", async () => {
  const {noNames} = await quick();
  assert.equal(noNames("Check on Quill's biopsy results"), "Check on the biopsy results");
  assert.equal(noNames("Call Mr. Marsh about the scope"), "Call the patient about the scope");
  assert.equal(noNames("Read about Crohn's follow up"), "Read about Crohn's follow up");
  assert.equal(noNames("Dinner at Morgan's"), "Dinner at Morgan's");
});

test("a note keeps every word that was said", async () => {
  const note = t => ({file: [{kind: "note", t}]}), long = "he new pager numbers are on the back of the call room door, the old ones stop working at the end of January, and the security desk can print another copy if that one goes missing";
  assert.deepEqual(await heard([{kind: "note", title: "t" + long}], "Note to self t" + long), note("T" + long));
  // What the AI put apart, or left out: the person's own words.
  const code = "Um remember the gate code is 4471 and it changes in March", kept = note("The gate code is 4471 and it changes in March");
  for (const x of [{title: "The gate code is 4471", details: "it changes in March"}, {title: "Gate code 4471"}, {title: "The gate code is 4471 and it changes in the spring"}, {}]) assert.deepEqual(await heard([{kind: "note", ...x}], code), kept, JSON.stringify(x));
  // Never a name it left out, even so.
  assert.deepEqual(await heard([{kind: "note", title: "Potassium is high"}], "Quill's potassium is high"), note("Potassium is high"));
  // "It" may be what was just saved, by name.
  assert.deepEqual(await heard([{kind: "note", title: "The gate code changes in March"}], "And it changes in March", {kind: "note", t: "The gate code is 4471"}), note("The gate code changes in March"));
  // One of several: its own words, and what the AI put beside them.
  assert.deepEqual((await heard([{kind: "note", title: "The gate code is 4471", details: "it changes in March"}, {kind: "todo", title: "Buy milk"}], "The gate code is 4471 and it changes in March and buy milk")).file[0], {kind: "note", t: "The gate code is 4471, it changes in March"});
});

test("what else was said goes with it as its details, a to-do's too, and only what the rest doesn't say", async () => {
  const parcel = {kind: "todo", title: "Pick up the parcel", day: "tomorrow"}, saved = {kind: "todo", t: "Pick up the parcel", d: "2027-01-06", q: "Did you pick up the parcel?"};
  assert.deepEqual(await heard([{...parcel, details: "the code is 4471"}], "Pick up the parcel tomorrow the code is 4471"), {file: [{...saved, n: "the code is 4471"}]});
  assert.deepEqual(await heard([{kind: "todo", title: "Take the antibiotic", repeat: "every day", time: "8 am", details: "for ten days"}], "Take the antibiotic every day at 8 am for ten days"),
    {file: [{kind: "todo", t: "Take the antibiotic", d: "2027-01-06", s: "08:00", q: "Did you take the antibiotic?", rep: "d", until: "2027-01-15"}]});
  const vet = x => ({kind: "event", title: "Vet", day: "Friday", time: "3", ...x}), n = async (x, text, more = []) => (await heard([vet(x), ...more], text)).file.map(r => [r.n, r.chk])[0];
  assert.deepEqual(await n({details: "on Friday at 3"}, "Vet on Friday at 3"), [undefined, undefined]);
  assert.deepEqual(await n({details: "in room 3"}, "Vet Friday at 3 in room 3"), ["in room 3", undefined]);
  // Words nobody said: what was said instead, or with several things nothing, and it's worth a look.
  assert.deepEqual(await n({details: "at the Elm Street clinic"}, "Vet Friday at 3, the place on Elm"), ["Vet Friday at 3, the place on Elm", undefined]);
  assert.deepEqual(await n({details: "at the Elm Street clinic"}, "Vet Friday at 3, the place on Elm, and buy milk", [{kind: "todo", title: "Buy milk"}]), [undefined, true]);
  // A name longer than GI Hub keeps isn't lost past the end.
  const call = "Call the insurance company about the claim from the fall and ask whether the second estimate has to come from their own shop or can be from anywhere", [r] = (await heard([{kind: "todo", title: call}], call)).file;
  assert.deepEqual([r.t.length <= 120, r.t.endsWith("…"), call.startsWith(r.t.slice(0, -1)), r.n], [true, true, true, call]);
});

test("something more said about what was just saved goes in its details", async () => {
  for (const [text, x, fix] of [
    ["With Casey", {kind: "fix", details: "With Casey"}, {n: "With Casey"}], ["It's in room 3 at 10", {kind: "fix", time: "10", details: "in room 3"}, {s: "10:00", n: "in room 3"}],
    ["Send it to Casey not to Sage", {kind: "fix", details: "Send it to Casey not to Sage"}, {n: "Send it to Casey not to Sage"}],
    ["Ask about the crown too", {kind: "event", title: "Dentist", details: "Ask about the crown too"}, {n: "Ask about the crown too"}],
    // The AI calls a fact a note; "it's" is what was just saved.
    ["It's in room 3", {kind: "note", title: "It's in room 3"}, {n: "It's in room 3"}], ["Oh and it's at the new office", {kind: "note", title: "It's at the new office"}, {n: "It's at the new office"}],
  ]) assert.deepEqual(await heard([x], text, DENTIST), {fix}, text);
  // A fact with nothing to say so is its own note, unless it was said back to "Say a change".
  for (const [text, title, n] of [["Bring the blue folder", "Bring the blue folder", "Bring the blue folder"], ["Add a note to bring the blue folder", "bring the blue folder", "Bring the blue folder"], ["The address is 12 Main Street", "The address is 12 Main Street", "The address is 12 Main Street"]]) {
    assert.deepEqual(await heard([{kind: "note", title}], text, DENTIST), {file: [{kind: "note", t: n}]}, text);
    assert.deepEqual(await heard([{kind: "note", title}], text, DENTIST, TUE, true), {fix: {n}}, text);
  }
  // Nothing in it: still a question. An end this can't use isn't a detail either.
  assert.deepEqual(await heard([{kind: "fix", details: "that's wrong"}], "No, that's wrong", DENTIST), {ask: "fix"});
  assert.deepEqual(await heard([{kind: "fix", details: "for six weeks"}], "for six weeks", DENTIST), {ask: "fix"});
});

test("an end said after it counts from the start it has", async () => {
  for (const [text, end, e] of [["Until 10 30", "10 30", "10:30"], ["Until 10 30", "Until 10 30", "10:30"], ["It's an hour long", "an hour long", "10:30"], ["it goes till noon", "till noon", "12:00"], ["45 minutes", "45 minutes", "10:15"]])
    assert.deepEqual(await heard([{kind: "fix", end}], text, DENTIST), {fix: {e}}, text);
  assert.deepEqual(await heard([{kind: "fix", end: "5"}], "until 5", {...DENTIST, s: "16:00"}), {fix: {e: "17:00"}});
  // The only time said is its end, never a new start.
  const meeting = {kind: "event", t: "Team meeting", d: "2027-01-05", s: "15:00"};
  for (const [text, end, e] of [["it ends at 4", "4", "16:00"], ["it ends at 4", "at 4", "16:00"], ["until 4:30", "4:30", "16:30"], ["it goes until 5 pm", "until 5 pm", "17:00"], ["it's over at 4:30 pm", "4:30 pm", "16:30"], ["it finishes at 4", "4", "16:00"], ["we're done by 5", "5", "17:00"]])
    assert.deepEqual(await heard([{kind: "fix", end}], text, meeting), {fix: {e}}, text);
  assert.deepEqual(await heard([{kind: "fix", end: "4"}], "it starts at 2 and ends at 4", meeting), {fix: {s: "14:00", e: "16:00"}});
  assert.deepEqual(await heard([{kind: "event", title: "Clinic", day: "Friday", end: "4:30"}], "Clinic Friday until 4:30"), {file: [{kind: "event", t: "Clinic", d: "2027-01-08", chk: true}]});
  assert.deepEqual(await heard([{kind: "event", title: "Clinic", day: "Friday", end: "4"}], "Clinic Friday at 14:00 until 4"), {file: [{kind: "event", t: "Clinic", d: "2027-01-08", s: "14:00", e: "16:00", chk: true}]});
  // More than ten hours on, from an hour with no am or pm: worth a look. A working day isn't.
  assert.deepEqual(await heard([{kind: "fix", end: "10 30"}], "until 10 30", {...DENTIST, s: "10:30"}), {fix: {e: "22:30", chk: true}});
  assert.deepEqual(await heard([{kind: "fix", end: "2"}], "it ends at 2", meeting), {fix: {e: "02:00", chk: true}});
  assert.deepEqual(await heard([{kind: "event", title: "Clinic", day: "Friday", time: "8", end: "5"}], "Clinic Friday 8 to 5"), {file: [{kind: "event", t: "Clinic", d: "2027-01-08", s: "08:00", e: "17:00"}]});
  assert.deepEqual(await heard([{kind: "event", title: "Shift", day: "Friday", time: "7 pm", end: "7 am"}], "Shift Friday 7 pm to 7 am"), {file: [{kind: "event", t: "Shift", d: "2027-01-08", s: "19:00", e: "07:00"}]});
  // So much later is a move, not how long it is.
  assert.deepEqual(await heard([{kind: "fix", end: "half an hour later"}], "make it half an hour later", meeting), {fix: {s: "15:30"}});
  // For something to do, it's when to ask.
  assert.deepEqual(await heard([{kind: "todo", title: "Send the form", day: "tomorrow", end: "4 pm"}], "Send the form by 4 pm tomorrow"), {file: [{kind: "todo", t: "Send the form", d: "2027-01-06", s: "16:00", q: "Did you send the form?"}]});
  // With no start there's nothing to count from.
  assert.deepEqual(await heard([{kind: "fix", end: "5"}], "until 5", {...DENTIST, s: undefined}), {ask: "fix"});
});

test("so much later or earlier is counted from what it has, whatever the AI made of it", async () => {
  const meeting = {kind: "event", t: "Team meeting", d: "2027-01-12", s: "15:00", e: "16:00"};
  for (const [text, x, fix] of [
    ["push it back an hour", {kind: "move", title: "Team meeting", time: "16:00"}, {s: "16:00"}],
    ["make it half an hour later", {kind: "fix", end: "half an hour later"}, {s: "15:30"}],
    ["no, an hour earlier", {kind: "fix", time: "15:00", end: "an hour earlier"}, {s: "14:00"}],
    ["an hour later", {kind: "unclear"}, {s: "16:00"}],
    ["push it back a week", {kind: "fix", day: "a week"}, {d: "2027-01-19"}],
    ["a month later", {kind: "fix", day: "a month later"}, {d: "2027-02-12"}],
    ["push the meeting back an hour", {kind: "move", title: "meeting", time: "16:00"}, {s: "16:00"}],
    ["ten hours later", {kind: "fix"}, {d: "2027-01-13", s: "01:00"}],
    ["move it back an hour", {kind: "fix"}, {s: "16:00", chk: true}],
    ["make it an hour longer", {kind: "fix", end: "an hour longer"}, {e: "17:00"}],
    ["half an hour shorter", {kind: "fix", end: "half an hour"}, {e: "15:30"}],
    ["an hour later and it's in room 3", {kind: "fix", time: "16:00", details: "in room 3"}, {n: "in room 3", s: "16:00"}],
  ]) assert.deepEqual(await heard([x], text, meeting), {fix}, text);
  // Nothing to count from, or a time that makes no sense: it asks.
  const day = {kind: "event", t: "Conference", d: "2027-01-12"}, bare = {...meeting, e: undefined};
  for (const [text, last] of [["an hour later", day], ["make it an hour longer", bare], ["two hours shorter", meeting], ["a month earlier", meeting]]) assert.deepEqual(await heard([{kind: "fix"}], text, last), {ask: "fix"}, text);
  assert.deepEqual(await heard([{kind: "fix"}], "a day later", day), {fix: {d: "2027-01-13"}});
  // About another thing, it's never this one that moves.
  assert.deepEqual(await heard([{kind: "move", title: "physio", time: "17:00"}], "push physio back an hour", meeting), {ask: "when", title: "Physio"});
  assert.deepEqual(await heard([{kind: "move", title: "physio", time: "17:00"}], "push the physio back an hour", meeting), {ask: "when", title: "Physio"});
  // Something else said as well is not lost.
  assert.deepEqual(await heard([{kind: "todo", title: "Call the bank", day: "a week later"}], "call the bank a week later", meeting), {claude: "unsure"});
});

test("taking its reminders off never takes the thing itself out", async () => {
  for (const [text, x] of [["Take out the reminders", {kind: "undo"}], ["Take out the reminders", {kind: "fix", alerts: []}], ["Cancel the reminders", {kind: "cancel", title: "reminders"}], ["No reminders", {kind: "unclear"}], ["Turn the alerts off", {kind: "fix"}],
    ["I don't need a reminder", {kind: "fix"}], ["Don't remind me", {kind: "undo"}]]) assert.deepEqual(await heard([x], text, DENTIST), {fix: {al: []}}, text + " " + x.kind);
  // One of them by name isn't something it can place.
  assert.deepEqual(await heard([{kind: "undo"}], "Take out the day before reminder", DENTIST), {claude: "unsure"});
  assert.deepEqual(await heard([{kind: "event", title: "Dentist", day: "Friday", time: "9:30"}], "Dentist Friday at 9:30, don't remind me"), {file: [{...DENTIST, al: []}]});
  assert.deepEqual(await heard([{kind: "fix", alerts: ["the day before"]}], "Only remind me the day before", DENTIST), {fix: {al: ["1d@19:00"]}});
});

test("it can be given another name", async () => {
  for (const [text, title] of [["Call it staff meeting", "staff meeting"], ["Rename it staff meeting", "staff meeting"], ["Change the name to staff meeting", "Staff meeting"]]) assert.deepEqual(await heard([{kind: "fix", title}], text, DENTIST), {fix: {t: "Staff meeting"}}, text);
});

test("a to-do's reminder counted from a day is its day, and one with nothing to count from is Claude's", async () => {
  const form = {kind: "todo", title: "Send the form", alerts: ["two days before Christmas"]}, text = "Remind me to send the form two days before Christmas";
  assert.deepEqual(await heard([form], text, null, "2026-12-10T09:00:00-05:00"), {file: [{kind: "todo", t: "Send the form", d: "2026-12-23", q: "Did you send the form?"}]});
  // That day has gone by.
  assert.deepEqual(await heard([form], text, null, "2026-12-24T09:00:00-05:00"), {claude: "unsure"});
  assert.deepEqual(await heard([{...form, alerts: ["the day before"]}], "Remind me to send the form the day before"), {claude: "unsure"});
  // An event has a day of its own: a reminder counted from another isn't one it can set.
  const [r] = (await heard([{kind: "event", title: "Dinner", day: "February 20", time: "6 pm", alerts: ["two days before Valentine's Day"]}], "Dinner February 20 at 6 pm remind me two days before Valentine's Day")).file;
  assert.deepEqual([r.d, r.al, r.chk], ["2027-02-20", undefined, true]);
});

test("a game said after a game is another game, never a change to the first", async () => {
  const soccer = {kind: "event", t: "Soccer", d: "2027-01-07", s: "21:00"};
  assert.deepEqual(await heard([{kind: "event", title: "Soccer", day: "January 14", time: "8 pm"}], "Soccer January 14 at 8 pm", soccer),
    {file: [{kind: "event", t: "Soccer", d: "2027-01-14", s: "20:00"}]});
  // The same day again is a correction, and so is another day with words that say so.
  assert.deepEqual(await heard([{kind: "event", title: "Soccer", day: "Thursday", time: "9:30 pm"}], "Soccer Thursday at 9:30 pm", soccer), {fix: {s: "21:30"}});
  assert.deepEqual(await heard([{kind: "event", title: "Soccer", day: "Friday", time: "9 pm"}], "No, I meant soccer Friday at 9 pm", soccer), {fix: {d: "2027-01-08"}});
});

test("cancelling the thing just saved by name takes it out; undo takes back what was just done", async () => {
  assert.deepEqual(await heard([{kind: "cancel", title: "Dentist"}], "Cancel the dentist", DENTIST), {cut: true});
  assert.deepEqual(await heard([{kind: "cancel"}], "Cancel that one", DENTIST), {undo: true});
  assert.deepEqual(await heard([{kind: "undo"}], "Take that back would you", DENTIST), {undo: true});
  // An undo only in words that take something back: a small AI hears one in the same thing said again.
  const MILK = {kind: "todo", t: "Buy milk", d: "2027-01-06", s: "08:00", auto: true};
  for (const t of ["Forget the milk", "Don't buy milk", "No milk after all"]) assert.deepEqual(await heard([{kind: "undo"}], t, MILK), {undo: true}, t);
  for (const t of ["Buy some milk", "Milk"]) assert.deepEqual(await heard([{kind: "undo"}], t, MILK), {claude: "unsure"}, t);
});

test("plain words for undo need no AI, and with nothing to undo they never become a note or an event", async () => {
  for (const t of ["Undo that", "undo", "Never mind", "Nevermind.", "Scratch that", "Oh no, delete that please", "Put it back", "Take it out", "Forget it"]) {
    assert.deepEqual(await heard(null, t, DENTIST), {undo: true}, t);
    assert.deepEqual(await heard([{kind: "unclear"}], t), {ask: "undo"}, t);
  }
  for (const t of ["Scratch that, make it 9:30", "Undo the dentist change", "Delete the old photos", "Put the bins back"]) assert.notDeepEqual(await heard([{kind: "fix", time: "9:30"}], t, DENTIST), {undo: true}, t);
});

test("a correction says only what changes", async () => {
  assert.deepEqual(await heard([{kind: "fix", time: "9:45"}], "No, 9:45", DENTIST), {fix: {s: "09:45"}});
  assert.deepEqual(await heard([{kind: "fix", repeat: "every year"}], "It's every year", DENTIST), {fix: {rep: {rep: "y"}}});
  // Just once, or don't repeat it: the repeat goes.
  assert.deepEqual(await heard([{kind: "fix", repeat: "just once"}], "No, just once", {...DENTIST, rep: "w"}), {fix: {rep: null}});
  assert.deepEqual(await heard([{kind: "fix"}], "Don't repeat it", {...DENTIST, rep: "w"}), {fix: {rep: null}});
  assert.deepEqual(await heard([{kind: "fix"}], "Make it all day", DENTIST), {fix: {s: null}});
  assert.deepEqual(await heard([{kind: "fix", day: "all day"}], "No, it's an all-day thing", DENTIST), {fix: {s: null}});
  for (const t of ["Hmm", "No, that's wrong"]) assert.deepEqual(await heard([{kind: "fix"}], t, DENTIST), {ask: "fix"}, t);
});

test("reminders asked for make a to-do an event, and a day makes a note one or the other", async () => {
  const slides = {kind: "todo", t: "Finish the slides", d: "2027-01-14", s: "08:00"};
  assert.deepEqual(await heard([{kind: "fix", alerts: ["the day before"]}], "Remind me the day before", slides), {fix: {becomes: "event", al: ["1d@19:00"]}});
  assert.deepEqual(await heard([{kind: "fix", day: "Friday"}], "For Friday", {kind: "note", t: "Return the library book"}), {fix: {becomes: "todo", d: "2027-01-08"}});
  assert.deepEqual(await heard([{kind: "fix", day: "Friday", time: "7 pm"}], "Friday at 7 pm", {kind: "note", t: "Trivia at the pub"}), {fix: {becomes: "event", d: "2027-01-08", s: "19:00"}});
});

test("what isn't the quick sorter's kind of thing goes to Claude, whatever the AI called it", async () => {
  assert.deepEqual(await heard([{kind: "event", title: "Call with Morgan", day: "Friday"}], "Morgan is taking my Friday call"), {claude: "swap"});
  assert.deepEqual(await heard([{kind: "note", title: "Lactulose"}], "Pearl: lactulose is first line"), {claude: "pearl"});
  assert.deepEqual(await heard([{kind: "event", title: "Yoga", day: "Friday", time: "6 am"}, {kind: "unclear"}], "Yoga Friday at 6 am and the thing"), {claude: "mixed"});
  // No answer at all, from either model.
  assert.deepEqual(await heard(null, "Dentist Friday at 9"), {claude: "down"});
  assert.deepEqual(await heard([], "Dentist Friday at 9"), {claude: "down"});
});

test("a part of the day said beside the day settles an hour with no am or pm, and there's nothing to check", async () => {
  for (const [text, x, want] of [
    ["Call mom tomorrow night at 8", {title: "Call mom", day: "tomorrow night", time: "8"}, {t: "Call mom", d: "2027-01-06", s: "20:00"}], ["Call mom tomorrow night at 8", {title: "Call mom", day: "tomorrow", time: "8"}, {t: "Call mom", d: "2027-01-06", s: "20:00"}],
    ["Run tomorrow morning at 6", {title: "Run", day: "tomorrow morning", time: "6"}, {t: "Run", d: "2027-01-06", s: "06:00"}], ["Run tomorrow morning at 6", {title: "Run", day: "tomorrow", time: "6"}, {t: "Run", d: "2027-01-06", s: "06:00"}],
    ["Run at 6 tomorrow morning", {title: "Run", day: "tomorrow morning", time: "6"}, {t: "Run", d: "2027-01-06", s: "06:00"}], ["Run at 6 in the morning on Friday", {title: "Run", day: "Friday", time: "6"}, {t: "Run", d: "2027-01-08", s: "06:00"}],
    ["Soccer Friday night 8 to 10", {title: "Soccer", day: "Friday night", time: "8 to 10"}, {t: "Soccer", d: "2027-01-08", s: "20:00", e: "22:00"}], ["Soccer every Thursday night at 9", {title: "Soccer", repeat: "every Thursday night", time: "9"}, {t: "Soccer", d: "2027-01-07", s: "21:00", rep: "w"}],
    ["Soccer every Thursday night at 9", {title: "Soccer", repeat: "every Thursday", time: "9"}, {t: "Soccer", d: "2027-01-07", s: "21:00", rep: "w"}], ["Dinner with Sage tonight at 7", {title: "Dinner with Sage", day: "tonight", time: "7"}, {t: "Dinner with Sage", d: "2027-01-05", s: "19:00"}],
    ["Dinner with Sage tonight at 7", {title: "Dinner with Sage", time: "7"}, {t: "Dinner with Sage", d: "2027-01-05", s: "19:00"}], ["Friday evening clinic at 5:30", {title: "Clinic", day: "Friday evening", time: "5:30"}, {t: "Clinic", d: "2027-01-08", s: "17:30"}],
    ["Rounds Friday at 8, remind me the night before", {title: "Rounds", day: "Friday", time: "8", alerts: ["the night before"]}, {t: "Rounds", d: "2027-01-08", s: "08:00", al: ["1d@19:00"]}],
  ]) assert.deepEqual(await heard([{kind: "event", ...x}], text), {file: [{kind: "event", ...want}]}, text + " " + JSON.stringify(x));
  // A night shift at 8 starts in the evening, as a dinner does; midnight's day is worth a look.
  for (const [text, x, s] of [["Night shift Friday at 8", {title: "Night shift", day: "Friday", time: "8"}, "20:00"], ["Pick up Casey tonight at 12", {title: "Pick up Casey", day: "tonight", time: "12"}, "00:00"]]) {
    const [r] = (await heard([{kind: "event", ...x}], text)).file; assert.deepEqual([r.s, r.chk], [s, true], text);
    if (s === "00:00") assert.equal(r.d, "2027-01-06", "tonight's midnight begins tomorrow");
  }
  // Two things on one day: which of them is the night's can't be told, so both are worth a look.
  const two = (await heard([{kind: "event", title: "Coffee", day: "Friday", time: "9"}, {kind: "event", title: "Movie", day: "Friday night", time: "8"}], "Coffee Friday at 9 and movie Friday night at 8")).file;
  assert.deepEqual(two.map(r => [r.s, !!r.chk]), [["09:00", true], ["20:00", false]]);
  // A day the AI left out isn't guessed at quietly.
  assert.equal((await heard([{kind: "todo", title: "Call mom", time: "8 pm"}], "Call mom on Friday at 8 pm")).file[0].chk, true);
});

test("a day or time that was said and can't be read is never dropped quietly", async () => {
  // A day it doesn't know is Claude's to work out, not a question: it was said.
  for (const d of ["in the spring", "Good Friday", "the second week of February", "in a few weeks"]) assert.deepEqual(await heard([{kind: "event", title: "Dinner", day: d}], "Dinner " + d), {claude: "unsure"}, d);
  assert.deepEqual(await heard([{kind: "todo", title: "Book the cabin", day: "Easter Monday"}], "Book the cabin Easter Monday"), {claude: "unsure"});
  assert.deepEqual(await heard([{kind: "move", title: "dentist", day: "the spring"}], "Move the dentist to the spring"), {claude: "unsure"});
  assert.deepEqual(await heard([{kind: "event", title: "Dinner"}], "Dinner with Sage"), {ask: "when", title: "Dinner"});
  // Nor is one that has gone by, its number taken for a time.
  for (const [day, text] of [["two days before New Year's Day", "Send the form two days before New Year's Day"], ["last Friday at 5", "Send the form last Friday at 5"], ["a week before the 5th", "Send the form a week before the 5th"]])
    assert.deepEqual(await heard([{kind: "todo", title: "Send the form", day}], text, null, "2026-12-31T09:00:00-05:00"), {claude: "unsure"}, day);
  assert.equal((await heard([{kind: "todo", title: "Send the form", day: "the end of the day"}], "Send the form by the end of the day")).file[0].s, "17:00");
  // A time it doesn't know is worth a look.
  for (const [text, x, chk] of [["Drinks Friday around suppertime", {title: "Drinks", day: "Friday", time: "around suppertime"}, true], ["Conference Friday all day", {title: "Conference", day: "Friday", time: "all day"}, undefined], ["Drinks Friday at 8ish", {title: "Drinks", day: "Friday", time: "8ish"}, true]])
    assert.equal((await heard([{kind: "event", ...x}], text)).file[0].chk, chk, text);
  assert.deepEqual(await heard([{kind: "event", title: "Plumber", day: "Friday", time: "between 2 and 4"}], "The plumber comes Friday between 2 and 4"), {file: [{kind: "event", t: "Plumber", d: "2027-01-08", s: "14:00", e: "16:00"}]});
});

test("a time in words the AI left out is found, and a holiday in an event's name is its day", async () => {
  const todo = (t, d, s) => ({kind: "todo", t, d, s, q: "Did you " + t.toLowerCase() + "?"});
  for (const [text, x, want] of [
    ["Pick up the parcel after work tomorrow", {title: "Pick up the parcel", day: "tomorrow"}, todo("Pick up the parcel", "2027-01-06", "17:00")], ["Call the lab tomorrow afternoon", {title: "Call the lab", day: "tomorrow"}, todo("Call the lab", "2027-01-06", "13:00")],
    ["Call the lab first thing Friday", {title: "Call the lab", day: "Friday"}, todo("Call the lab", "2027-01-08", "08:00")], ["Call the lab Friday in the evening", {title: "Call the lab", day: "Friday"}, todo("Call the lab", "2027-01-08", "19:00")], ["Call the lab by noon tomorrow", {title: "Call the lab", day: "tomorrow"}, todo("Call the lab", "2027-01-06", "12:00")],
  ]) assert.deepEqual(await heard([{kind: "todo", ...x}], text), {file: [want]}, text);
  // Said of the reminder, or part of a name, it isn't when the thing is.
  assert.equal((await heard([{kind: "event", title: "Dentist", day: "Friday", alerts: ["the night before"]}], "Dentist Friday remind me the night before")).file[0].s, undefined);
  assert.equal((await heard([{kind: "event", title: "Afternoon tea", day: "Friday"}], "Afternoon tea Friday")).file[0].s, undefined);
  assert.deepEqual((await heard([{kind: "event", title: "Halloween party at Rowan's", time: "8 pm"}], "Halloween party at Rowan's 8 pm")).file.map(r => [r.d, r.s, r.chk]), [["2027-10-31", "20:00", true]]);
  assert.deepEqual(await heard([{kind: "todo", title: "Buy Christmas presents"}], "Buy Christmas presents"), {file: [{kind: "todo", t: "Buy Christmas presents", q: "Did you buy Christmas presents?"}]});
});

test("a reminder in minutes or hours can be asked for afterwards", async () => {
  for (const [alerts, al] of [[["an hour before", "the day before"], ["60", "1d@19:00"]], [["30 minutes before"], ["30"]], [["two hours before"], ["120"]]])
    assert.deepEqual(await heard([{kind: "fix", alerts}], "remind me " + alerts.join(" and "), DENTIST), {fix: {al}}, alerts.join());
  // All day: there's no hour before it.
  assert.deepEqual(await heard([{kind: "fix", alerts: ["an hour before", "the day before"]}], "remind me an hour before and the day before", {...DENTIST, s: undefined}), {fix: {al: ["1d@19:00"], chk: true}});
});

test("an hour corrected in the same breath is in the half of the day the first one was said in", async () => {
  for (const [text, x, s, e] of [
    ["Soccer Thursday at 9 pm, no wait, 9:40", {time: "9:40"}, "21:40"], ["Flight Thursday at 6 am, sorry, 6:45", {time: "6:45"}, "06:45"], ["Soccer Thursday at 9 pm, actually make that 10", {time: "10"}, "22:00"],
    ["Soccer Thursday at 9 pm, no wait, 9:40 am", {time: "9:40 am"}, "09:40"], ["Soccer Thursday at 9, no wait, 9:40", {time: "9:40"}, "09:40"],
    ["Soccer Thursday at 9:40, not at 8 pm till 11", {time: "9:40", end: "11"}, "21:40", "23:00"],
  ]) { const [r] = (await heard([{kind: "event", title: text.split(" ")[0], day: "Thursday", ...x}], text)).file; assert.deepEqual([r.s, r.e], [s, e], text); }
  // Nothing corrected: each hour is its own.
  assert.equal((await heard([{kind: "event", title: "Shift", day: "Thursday", time: "8", end: "4 pm"}], "Shift Thursday from 8 to 4 pm")).file[0].s, "08:00");
  // The same in a correction, whatever half the thing was in.
  assert.deepEqual(await heard([{kind: "fix", time: "9:40"}], "9 pm, no, 9:40", {...DENTIST, s: "09:00"}), {fix: {s: "21:40"}});
});

test("a corrected hour with no am or pm stays in the half of the day it was in, unless a new day is said", async () => {
  const {pathToFileURL} = require("node:url"), {understand} = await import(pathToFileURL(require("node:path").join(__dirname, "..", "agenda", "quick.mjs")).href);
  const said = "2026-11-09T14:00:00-06:00", fix = (last, text, x) => understand([{kind: "fix", ...x}], text, said, {last: {kind: "event", t: "Soccer", d: "2026-11-12", ...last}}).fix;
  assert.equal(fix({s: "20:00"}, "no, 8:30", {time: "8:30"}).s, "20:30");
  assert.equal(fix({s: "09:30"}, "no, 9:45", {time: "9:45"}).s, "09:45");
  assert.equal(fix({s: "06:30", t: "Flight"}, "no, 5:45", {time: "5:45"}).s, "05:45");
  // Said outright, far from what it was, or on another day: the usual reading.
  assert.equal(fix({s: "20:00"}, "no, 8:30 in the morning", {time: "8:30 in the morning"}).s, "08:30");
  assert.equal(fix({s: "14:00"}, "no, 10", {time: "10"}).s, "10:00");
  assert.equal(fix({s: "20:00"}, "no, Friday at 9", {day: "Friday", time: "9"}).s, "09:00");
  // 08:00 is only what a to-do gets when no time was said.
  assert.equal(fix({kind: "todo", t: "Call the bank", s: "08:00"}, "no, at 6", {time: "6"}).s, "18:00");
});
