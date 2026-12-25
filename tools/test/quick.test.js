"use strict";
// The sender's quick sorter (tools/agenda/quick.mjs): what the AI picked out of
// something said, checked against the words and made into something to save,
// change, take back, ask about or leave to Claude. fixtures/quick-answers.json
// holds 215 made-up things said, what the two real models answered on
// 2026-12-24 (gemma, asked first, and glm, the double-check), and what the
// first one's answer comes to, each checked right by hand.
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
// One thing said, with the AI's items for it as given.
const heard = async (items, text, last = null, said = TUE) => (await quick()).understand(items, text, said, {last});

test("215 things said come out right from the real model's recorded answers", async () => {
  const {readAnswer, understand, whole} = await quick();
  assert.equal(ROWS.length, 215);
  for (const x of ROWS) assert.deepEqual(understand(readAnswer(x.gemma), whole(x.say, x.scrap), x.at, {last: x.last || null}), x.out, (x.scrap ? x.scrap + " + " : "") + x.say);
});

test("the two models agree on all but a few, so a disagreement is worth a look", async () => {
  const {readAnswer, understand, whole, agree} = await quick();
  const read = (x, a) => understand(readAnswer(a), whole(x.say, x.scrap), x.at, {last: x.last || null});
  const differ = ROWS.filter(x => !agree(read(x, x.gemma), read(x, x.glm)));
  assert.ok(differ.length > 0 && differ.length <= 14, differ.map(x => x.say).join(" | "));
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
