"use strict";
// What GI Hub says back to something said (tools/agenda/say.mjs): the pop-up's
// lines, the first its headline, and the same as a notification. The copy is
// the draft the user approved on 2026-12-24.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {ROOT} = require("./harness");

const say = () => import(pathToFileURL(path.join(ROOT, "tools", "agenda", "say.mjs")).href);
// Tuesday 5 January 2027, 13:10 in Winnipeg.
const C = {now: Date.UTC(2027, 0, 5, 18, 10), off: -300};
const DENTIST = {id: "a1", kind: "event", t: "Dentist", d: "2027-01-08", s: "09:30"};
const PARKING = {id: "a2", kind: "todo", t: "Pay the parking", d: "2027-02-01", s: "08:00", auto: true, rep: "m"};
const added = async (x, c = C) => (await say()).sayAdded([x], c).lines;
const alerts = async (x, c = C) => (await added({...DENTIST, ...x}, c)).at(-1);

test("the approved pop-ups, word for word", async () => {
  const {sayAdded, sayChanged, sayAsk} = await say();
  assert.deepEqual(sayAdded([DENTIST], C).lines, ["Event added", "Dentist", "Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"]);
  assert.deepEqual(sayChanged(DENTIST, {...DENTIST, s: "09:45"}, C).lines, ["Event changed", "Dentist", "Fri 8 Jan, 09:45 (was 09:30)", "Alerts Thu 19:00 and Fri 09:15"]);
  assert.deepEqual(sayAdded([PARKING], C).lines, ["To-do added, repeats monthly", "Pay the parking", "Next on Mon 1 Feb, then the 1st of each month", "Alert at 08:00 that day"]);
  assert.deepEqual(sayAsk("what", {text: "7 AM."}).lines, ["What is 7 AM for?", "Only \"7 AM\" came through."]);
  assert.deepEqual(sayAdded([{id: "a3", kind: "todo", t: "Call the pharmacy", d: "2027-01-06", s: "07:00"}], C).lines,
    ["To-do added", "Call the pharmacy", "Wed 6 Jan, 07:00 (tomorrow)", "Alert at 07:00"]);
  assert.deepEqual(sayChanged(DENTIST, {...DENTIST, d: "2027-01-12", s: "14:00"}, C).lines,
    ["Event moved", "Dentist", "Tue 12 Jan, 14:00 (was Fri 8 Jan, 09:30)", "Alerts Mon 19:00 and Tue 13:30"]);
});

test("the day is said plainly: today, tomorrow, and the year when it's far", async () => {
  const when = async x => (await added({...DENTIST, ...x}))[2];
  assert.equal(await when({d: "2027-01-05", s: "16:00"}), "Tue 5 Jan, 16:00 (today)");
  assert.equal(await when({d: "2027-01-06"}), "Wed 6 Jan, 09:30 (tomorrow)");
  assert.equal(await when({d: "2028-01-04"}), "Tue 4 Jan 2028, 09:30");
  assert.equal(await when({e: "10:30"}), "Fri 8 Jan, 09:30 to 10:30");
  assert.equal(await when({s: "21:00", e: "01:00"}), "Fri 8 Jan, 21:00 to 01:00");
  assert.equal(await when({s: "21:00", e: "01:00", d2: "2027-01-09"}), "Fri 8 Jan, 21:00 to 01:00");
  assert.equal(await when({s: undefined}), "Fri 8 Jan, all day");
  assert.equal(await when({s: undefined, d2: "2027-01-11"}), "Fri 8 Jan to Mon 11 Jan");
  assert.equal(await when({s: "18:00", e: "09:00", d2: "2027-01-11"}), "Fri 8 Jan, 18:00 to Mon 11 Jan, 09:00");
  assert.equal(await when({d: "2027-01-11", rep: "w", every: 2, until: "2027-06-28"}), "Next on Mon 11 Jan, 09:30, then every 2 weeks until Mon 28 Jun");
  // Changed long after it began, the next time is what's said.
  assert.equal(await when({d: "2026-10-05", rep: "w"}), "Next on Mon 11 Jan, 09:30, then every Monday");
});

test("the alerts it says are the ones that will go", async () => {
  assert.equal(await alerts({al: []}), "No alerts");
  assert.equal(await alerts({al: ["60"]}), "Alert Fri 08:30");
  assert.equal(await alerts({d: "2027-02-01", al: ["2w@19:00", "1d@19:00", "60"]}), "Alerts 18 Jan 19:00, Sun 19:00 and Mon 08:30");
  assert.equal(await alerts({s: undefined, al: ["0d@08:00"]}), "Alert at 08:00 that day");
  assert.equal(await alerts({s: undefined}), "Alert Thu 19:00");
  // Tomorrow at 09:30: tonight's and tomorrow's. Today at 16:00: last night's has gone.
  assert.equal(await alerts({d: "2027-01-06"}), "Alerts Tue 19:00 and Wed 09:00");
  assert.equal(await alerts({d: "2027-01-05", s: "16:00"}), "Alert Tue 15:30");
  // In 20 minutes: its half hour was ten minutes ago, and the sender still sends that one.
  assert.equal(await alerts({d: "2027-01-05", s: "13:30"}), "Alert any minute now");
  assert.equal(await alerts({d: "2027-01-05", s: "13:20"}), "No alert, it starts in 10 minutes");
  assert.equal(await alerts({d: "2027-01-05", s: "09:00"}), "That's already past, so no alerts");
  assert.equal(await alerts({d: "2027-01-05", s: undefined}), "No alert, it's today");
  // A repeat: this time's, or the next one's when this one's have gone.
  assert.equal(await alerts({d: "2027-01-05", s: "13:20", rep: "w"}), "Alerts 11 Jan 19:00 and 12 Jan 12:50");
  assert.equal((await added({...PARKING, rep: undefined, d: "2027-01-05", s: "14:00"})).at(-1), "Alert at 14:00 today");
  assert.equal((await added({...PARKING, rep: undefined, d: "2027-01-06"})).slice(2).join(" / "), "Wed 6 Jan (tomorrow) / Alert at 08:00 that day");
});

test("a note says what it kept, and one marked to check says so", async () => {
  assert.deepEqual(await added({id: "a4", kind: "note", t: "The gate code is on the fridge"}), ["Note kept", "The gate code is on the fridge", "No day, no alert"]);
  assert.equal((await added({id: "a4", kind: "note", t: "x".repeat(300)}))[1].length, 120);
  assert.deepEqual((await added({...DENTIST, chk: true})).slice(-2), ["Alerts Thu 19:00 and Fri 09:00", "Check the day and time"]);
});

test("what else was said about it is read back too, before anything to check", async () => {
  const {sayAdded, sayChanged, sayBack} = await say(), rest = ["Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"];
  assert.deepEqual(await added({...DENTIST, n: "in room 3", chk: true}), ["Event added", "Dentist", ...rest, "Details: in room 3", "Check the day and time"]);
  assert.equal((await added({id: "a3", kind: "todo", t: "Pick up the parcel", d: "2027-01-06", s: "08:00", auto: true, n: "the code is 4471"})).at(-1), "Details: the code is 4471");
  assert.equal((await added({...DENTIST, n: "bring the card and ".repeat(20)})).at(-1).length, 100);
  assert.deepEqual(sayAdded([{...DENTIST, n: "in room 3"}, DENTIST], C).lines.slice(1), ["Event: Dentist, Fri 8 Jan, 09:30", "Event: Dentist, Fri 8 Jan, 09:30"]);
  // Said since: only the new ones.
  assert.deepEqual(sayChanged(DENTIST, {...DENTIST, n: "in room 3"}, C).lines, ["Event changed", "Dentist", ...rest, "Details: in room 3"]);
  assert.equal(sayChanged({...DENTIST, n: "bring the card"}, {...DENTIST, n: "bring the card · in room 3"}, C).lines.at(-1), "Details: in room 3");
  assert.deepEqual(sayChanged({...DENTIST, n: "in room 3"}, {...DENTIST, n: "in room 3", s: "10:00"}, C).lines.length, 4);
  assert.deepEqual(sayBack(DENTIST, C, {...DENTIST, n: "in room 3"}).lines, ["Changed back", "Dentist", ...rest]);
  // A note's are lines of its own.
  const note = {id: "a4", kind: "note", t: "The gate code is 4471"};
  assert.deepEqual(sayChanged(note, {...note, t: note.t + "\nit changes in March"}, C).lines, ["Note changed", "The gate code is 4471", "Added: it changes in March", "No day, no alert"]);
  assert.deepEqual(sayChanged(note, {...note, t: "The gate code is 5512"}, C).lines, ["Note changed", "The gate code is 5512", "No day, no alert"]);
});

test("several at once are counted, then one line each", async () => {
  const {sayAdded} = await say();
  assert.deepEqual(sayAdded([DENTIST, {id: "a5", kind: "todo", t: "Groceries", d: "2027-01-06", s: "08:00", auto: true}, PARKING, {id: "a4", kind: "note", t: "Gate code"}], C).lines,
    ["4 things added", "Event: Dentist, Fri 8 Jan, 09:30", "To-do: Groceries, Wed 6 Jan (tomorrow)", "To-do: Pay the parking, Mon 1 Feb, then the 1st of each month", "Note: Gate code"]);
  const many = sayAdded(Array(9).fill(DENTIST), C).lines;
  assert.deepEqual([many.length, many[0], many.at(-1)], [8, "9 things added", "and 3 more"]);
  assert.equal(sayAdded([DENTIST, {...DENTIST, chk: true}], C).lines[2], "Event: Dentist, Fri 8 Jan, 09:30 (check this)");
});

test("a change says what it was", async () => {
  const {sayChanged} = await say(), to = (x, old = DENTIST) => sayChanged(old, {...old, ...x}, C).lines;
  assert.deepEqual(to({t: "Dentist, cleaning"}), ["Event changed", "Dentist, cleaning (was Dentist)", "Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"]);
  assert.deepEqual(to({e: "10:00"})[2], "Fri 8 Jan, 09:30 to 10:00");
  assert.deepEqual(to({e: "10:15"}, {...DENTIST, e: "10:00"})[2], "Fri 8 Jan, 09:30 to 10:15 (was 09:30 to 10:00)");
  assert.deepEqual(to({d: "2027-01-06"}).slice(0, 3), ["Event moved", "Dentist", "Wed 6 Jan, 09:30 (tomorrow, was Fri 8 Jan, 09:30)"]);
  assert.deepEqual(to({al: ["60"]}), ["Event changed", "Dentist", "Fri 8 Jan, 09:30", "Alert Fri 08:30"]);
  assert.deepEqual(to({s: undefined})[2], "Fri 8 Jan, all day (was 09:30)");
  assert.deepEqual(to({rep: "w"}).slice(0, 3), ["Event changed, repeats weekly", "Dentist", "Next on Fri 8 Jan, 09:30, then every Friday"]);
  assert.deepEqual(to({rep: undefined}, {...DENTIST, rep: "w"}).slice(0, 3), ["Event changed", "Dentist", "Fri 8 Jan, 09:30, just once"]);
  assert.deepEqual(sayChanged(PARKING, {id: "a2", kind: "event", t: "Pay the parking", d: "2027-02-01", al: ["0d@08:00"], rep: "m"}, C).lines,
    ["Changed to an event", "Pay the parking", "Next on Mon 1 Feb, all day, then the 1st of each month", "Alert at 08:00 that day"]);
  assert.equal(sayChanged(DENTIST, {id: "a1", kind: "todo", t: "Dentist", d: "2027-01-08", s: "09:30"}, C).lines[0], "Changed to a to-do");
  assert.deepEqual(sayChanged(DENTIST, {id: "a1", kind: "note", t: "Dentist Friday 9 30"}, C).lines, ["Changed to a note", "Dentist Friday 9 30", "No day, no alert"]);
});

test("taken out, cancelled, put back, and already there", async () => {
  const {sayCut, sayBack, sayHave, sayGone} = await say();
  assert.deepEqual(sayCut(DENTIST, C).lines, ["Taken out", "Dentist, Fri 8 Jan, 09:30"]);
  assert.deepEqual(sayCut(PARKING, C).lines, ["Taken out, with all its repeats", "Pay the parking"]);
  assert.deepEqual(sayCut(DENTIST, C, true).lines, ["Event cancelled", "Dentist, Fri 8 Jan, 09:30"]);
  // A note the phone has: its words aren't here any more.
  assert.deepEqual(sayCut({id: "a4", kind: "note"}, C).lines, ["Taken out", "The note"]);
  // What it was changed from, or nothing: it had gone.
  assert.deepEqual(sayBack(DENTIST, C, {...DENTIST, s: "09:45"}).lines, ["Back to Fri 8 Jan, 09:30", "Dentist", "Alerts Thu 19:00 and Fri 09:00"]);
  assert.deepEqual(sayBack(DENTIST, C, {...DENTIST, t: "Dentist, cleaning"}).lines, ["Changed back", "Dentist", "Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"]);
  assert.deepEqual(sayBack(DENTIST, C, {...DENTIST, kind: "todo"}).lines[0], "Back to an event");
  assert.deepEqual(sayBack(DENTIST, C, null).lines, ["Back in", "Dentist", "Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"]);
  assert.deepEqual(sayBack({id: "a4", kind: "note", t: "Gate code"}, C, null).lines, ["Back in", "Gate code", "No day, no alert"]);
  assert.deepEqual(sayHave(DENTIST, C).lines, ["Already in GI Hub", "Dentist", "Fri 8 Jan, 09:30", "Alerts Thu 19:00 and Fri 09:00"]);
  assert.deepEqual(sayGone("Dentist").lines, ["Nothing changed", "Dentist isn't in GI Hub any more."]);
});

test("a question says what came through, and what it needs", async () => {
  const {sayAsk, sayWhich, sayNone, sayRepeats} = await say();
  assert.deepEqual(sayAsk("what", {text: "on Friday"}).lines, ["What is Friday for?", "Only \"on Friday\" came through."]);
  assert.deepEqual(sayAsk("what", {text: "The thing with the thing"}).lines, ["What was that?", "Only \"The thing with the thing\" came through."]);
  assert.equal(sayAsk("what", {text: "blah ".repeat(60)}).lines[1].length < 140, true);
  assert.deepEqual(sayAsk("when", {text: "dentist appointment", title: "Dentist"}).lines, ["When is \"Dentist\"?", "No day or time came through."]);
  assert.deepEqual(sayAsk("fix", {text: "no that's wrong", x: DENTIST, c: C}).lines, ["What should change?", "It's Dentist, Fri 8 Jan, 09:30 now."]);
  assert.deepEqual(sayAsk("undo", {text: "undo that"}).lines, ["Nothing to undo", "Nothing was saved in the last 10 minutes."]);
  assert.deepEqual(sayWhich("dentist", {to: {d: "2027-01-12", s: "14:00"}}, C).lines, ["Which dentist?", "To move to Tue 12 Jan, 14:00."]);
  assert.deepEqual(sayWhich("dentist", {to: {s: "14:00"}}, C).lines, ["Which dentist?", "To move to 14:00."]);
  assert.deepEqual(sayWhich("vet", {to: {e: "17:30"}}, C).lines, ["Which vet?", "To end at 17:30."]);
  assert.deepEqual(sayWhich("vet", {cancel: true}, C).lines, ["Which vet?", "To cancel."]);
  assert.deepEqual(sayNone("haircut").lines, ["No \"haircut\" in GI Hub", "Nothing by that name in the next 90 days."]);
  assert.deepEqual(sayNone("haircut", true).lines, ["No other \"haircut\" in GI Hub", "Nothing else by that name in the next 90 days."]);
  assert.deepEqual(sayRepeats({...DENTIST, t: "Book club", rep: "w"}).lines, ["Book club repeats", "The double tap only changes things that come once. Open it in GI Hub to change or skip it."]);
});

test("one thing in a list, a scrap in the bin, and what's only undone in GI Hub", async () => {
  const {sayOne, sayBin, sayThere} = await say();
  assert.equal(sayOne(DENTIST, C), "Dentist, Fri 8 Jan, 09:30");
  assert.equal(sayOne({...DENTIST, d: "2027-01-06"}, C), "Dentist, Wed 6 Jan, 09:30 (tomorrow)");
  assert.deepEqual(sayBin("  7 AM. ").lines, ["Taken out", "7 AM."]);
  assert.equal(sayBin("x".repeat(300)).lines[1].length, 120);
  assert.deepEqual(sayThere().lines, ["Undo that one in GI Hub", "The double tap can't take back what Claude filed there."]);
});

test("what's left for Claude says why, and when", async () => {
  const {sayClaude} = await say();
  assert.deepEqual(sayClaude("swap").lines, ["Left for Claude", "It's about call. Claude files it in a few minutes."]);
  for (const [why, a] of [["pearl", "It's a pearl."], ["idea", "It's an idea."], ["scope", "It's a scope case."], ["down", "The quick part didn't answer."], ["mixed", "It needs a closer read."], ["unsure", "It needs a closer read."]])
    assert.deepEqual(sayClaude(why).lines, ["Left for Claude", a + " Claude files it in a few minutes."]);
});

test("what was done, whatever it was: each thing before and after", async () => {
  const {sayDone, sayUndone, sayAdded, sayChanged, sayCut, sayHave, sayBack} = await say();
  const later = {...DENTIST, s: "09:45"}, vet = {id: "a6", kind: "event", t: "Vet", d: "2027-01-11", s: "16:00"};
  const add = x => ({id: x.id, was: null, now: x}), gone = x => ({id: x.id, was: x, now: null});
  assert.deepEqual(sayDone([add(DENTIST)], C), sayAdded([DENTIST], C));
  assert.deepEqual(sayDone([{...add(DENTIST), chk: true}], C), sayAdded([{...DENTIST, chk: true}], C));
  assert.deepEqual(sayDone([{id: "a1", was: DENTIST, now: later}], C), sayChanged(DENTIST, later, C));
  assert.deepEqual(sayDone([{id: "a1", was: DENTIST, now: later, chk: true}], C).lines.at(-1), "Check the day and time");
  assert.deepEqual(sayDone([gone(DENTIST)], C), sayCut(DENTIST, C, true));
  assert.deepEqual(sayDone([{id: "a1", was: DENTIST, now: DENTIST}], C), sayHave(DENTIST, C));
  assert.deepEqual(sayDone([add(DENTIST), add(vet)], C).lines[0], "2 things added");
  assert.deepEqual(sayDone([add(DENTIST), gone(PARKING), {id: "a6", was: vet, now: {...vet, d: "2027-01-12"}}, {id: "a6", was: vet, now: {...vet, e: "17:00"}}, {id: "a1", was: DENTIST, now: DENTIST}], C).lines,
    ["5 things done", "Event: Dentist, Fri 8 Jan, 09:30", "Cancelled: Pay the parking", "Moved: Vet, Tue 12 Jan, 16:00", "Changed: Vet, Mon 11 Jan, 16:00 to 17:00", "Already there: Dentist, Fri 8 Jan, 09:30"]);
  // Taken back: what was added goes, what had gone comes back, what changed is as it was.
  assert.deepEqual(sayUndone([gone(DENTIST)], C), sayCut(DENTIST, C));
  assert.deepEqual(sayUndone([add(DENTIST)], C), sayBack(DENTIST, C, null));
  assert.deepEqual(sayUndone([{id: "a1", was: later, now: DENTIST}], C), sayBack(DENTIST, C, later));
  assert.deepEqual(sayUndone([gone(DENTIST), gone(vet)], C).lines, ["2 things taken out", "Dentist, Fri 8 Jan, 09:30", "Vet, Mon 11 Jan, 16:00"]);
  assert.deepEqual(sayUndone([gone(DENTIST), {id: "a6", was: {...vet, d: "2027-01-12"}, now: vet}, add(PARKING)], C).lines,
    ["Put back as it was", "Taken out: Dentist, Fri 8 Jan, 09:30", "Back: Vet, Mon 11 Jan, 16:00", "Back: Pay the parking, Mon 1 Feb, then the 1st of each month"]);
});

test("what's too old to change from here says where to", async () => {
  const {sayOld} = await say();
  assert.deepEqual(sayOld().lines, ["That was too long ago", "Open GI Hub to change it."]);
});

test("as a notification: the name in the title, the rest under it", async () => {
  const {sayAdded, sayAsk, sayClaude, sayChanged, sayCut, pushWords} = await say();
  assert.deepEqual(pushWords(sayAdded([DENTIST], C)), {title: "Event added: Dentist", body: "Fri 8 Jan, 09:30. Alerts Thu 19:00 and Fri 09:00."});
  assert.deepEqual(pushWords(sayAdded([PARKING], C)), {title: "To-do added, repeats monthly: Pay the parking", body: "Next on Mon 1 Feb, then the 1st of each month. Alert at 08:00 that day."});
  assert.deepEqual(pushWords(sayChanged(DENTIST, {...DENTIST, s: "09:45"}, C)).title, "Event changed: Dentist");
  assert.deepEqual(pushWords(sayCut(DENTIST, C)), {title: "Taken out", body: "Dentist, Fri 8 Jan, 09:30."});
  // Nothing to tap in a notification: it says the words are kept.
  assert.deepEqual(pushWords(sayAsk("what", {text: "7 AM"})), {title: "What is 7 AM for?", body: "Only \"7 AM\" came through. Kept as a note for now."});
  assert.deepEqual(pushWords(sayAsk("undo", {text: "undo that"})), {title: "Nothing to undo", body: "Nothing was saved in the last 10 minutes."});
  assert.deepEqual(pushWords(sayClaude("swap")), {title: "Left for Claude", body: "It's about call. Claude files it in a few minutes."});
});
