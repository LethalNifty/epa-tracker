"use strict";
// The sender's quick sorter (tools/agenda/quick.mjs): what the AI picked out of
// something said, checked against the words and made into something to save,
// change, take back, ask about or leave to Claude. fixtures/quick-answers.json
// holds 128 made-up things said, what the two real models answered on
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

test("128 things said come out right from the real model's recorded answers", async () => {
  const {readAnswer, understand, whole} = await quick();
  assert.equal(ROWS.length, 128);
  for (const x of ROWS) assert.deepEqual(understand(readAnswer(x.gemma), whole(x.say, x.scrap), x.at, {last: x.last || null}), x.out, (x.scrap ? x.scrap + " + " : "") + x.say);
});

test("the two models agree on all but a few, so a disagreement is worth a look", async () => {
  const {readAnswer, understand, whole, agree} = await quick();
  const read = (x, a) => understand(readAnswer(a), whole(x.say, x.scrap), x.at, {last: x.last || null});
  const differ = ROWS.filter(x => !agree(read(x, x.gemma), read(x, x.glm)));
  assert.ok(differ.length > 0 && differ.length <= 7, differ.map(x => x.say).join(" | "));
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
