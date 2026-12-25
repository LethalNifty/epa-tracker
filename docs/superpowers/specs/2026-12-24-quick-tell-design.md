# The double tap answers on the spot: design

Asked for 2026-12-24. The user wasn't sure the double tap (Tell GI Hub) "did the right thing": it
says only "Sent to GI Hub", and the real answer comes about two minutes later without saying what
kind of thing it made. They saw three clickable drafts, picked A (GI Hub and the iPhone's calendar
side by side) and said yes to building it, the double tap first. Nothing goes live until they have
seen it and said yes.

## In plain words

1. **Say it.** Double tap, talk. Within a couple of seconds the phone says what it made:
   "Event added. Dentist. Fri 8 Jan, 09:30. Alerts Thu 19:00 and Fri 09:00."
2. **It's saved already.** Tap Good, or just put the phone away.
3. **Fix it by talking.** Say a change ("no, 9:45", "an hour later", "it's in room 3"), or Undo. Or
   double tap again later: "the dentist is at 9:45", "undo that". What else is said goes in its
   details, is read back, and comes out again with Undo.
4. **It asks when it has to.** "What is 7 AM for?": Say the rest, Keep it as a note, Bin it. Until
   you answer it's kept as a note, so nothing said is lost.
5. **Claude still does the hard ones** (call swaps, scope cases, pearls, ideas, anything unclear),
   in a few minutes as now, and the answer says so.
6. **In GI Hub** a Just added card shows each new thing with its kind, day and real alert times, and
   two buttons: Fix and Right. A sheet that's open can turn an event into a to-do or a note. To-dos
   can repeat.

## Goals

- The kind (Event, To-do, Note), the day and the alert times are said every time.
- "Scratch that", "make it 9:30", "every month on the 1st" and "undo that" work.
- What the answer says about alerts is true even if GI Hub isn't opened.
- It keeps working when the quick part fails: Claude files it, as today.

## Not in this

The rest of draft A (the Agenda screen, Away days, calendar sharing with the iPhone), changing one
time of a repeating event by voice, the fellows' edition.

## What must never happen

- Something said is lost, or saved twice.
- A change lands on the wrong event without saying which one it changed, or without a way back.
- An alert goes at the old time after a change was confirmed out loud, or a real one is dropped.
- It costs money, or a key, a name or the words said end up in the public repo.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Picked** | The sender asks two small free AI models to pick the words out of what was said, works out the dates in its own code, saves, and answers in the same request | About 1.5 s, free, private to the sender's own provider. The models are small, so plain code checks them and anything odd goes to Claude |
| B | Claude's cloud task, started sooner | Better reader, but starting a run takes over a minute, so it can't answer on the spot |
| C | The iPhone's own AI inside the shortcut | Not tested, a long shortcut to build by hand, and nothing to fall back on |

Tried first on 130 made-up sentences: the two models agreed on 123 and every one of those was right;
in the 7 where they differed the first was right each time. About 16 of the 10,000 free units a
sentence. So the first answers, the second double-checks, and a disagreement is marked to check.

Tried again on the finished code, with 85 sentences written first and never seen: 81 right on the
first run. Three of the misses came out marked to check (no day read for "Halloween party 8 pm",
"after work" lost, a correction that lost "an hour before") and were fixed afterwards; the fourth,
the vague "the thing with Morgan", is kept as a note instead of asked about.

Then 67 more, about details, ends and small corrections. They found what the first sets hadn't: a
to-do's details dropped, long notes cut, an end taken for the start ("it goes till 5 pm"), "an hour
later" not understood, "take out the reminders" taking the event out. All fixed, each with a test.
The tests replay 282 of the real answers.

## The parts

**`tools/agenda/words.mjs`**: words to days, times, repeats and alerts, by `TELL.md`'s rules. The AI
never works out a date.

**`tools/agenda/quick.mjs`**: the prompt, and `understand`, which checks the AI's answer against the
words and says what to do: save it, change what was just saved, take it back, ask, or leave it to Claude.

**`tools/agenda/say.mjs`**: the words back: the pop-up's lines and the notification's.

**`tools/agenda/talk.mjs`**: what GI Hub has as far as the sender knows (`known`), and the three
things that can be done to it (add, change, take out), each with its way back. It never sees what was
typed in the details, so it only adds a line there or takes its own out again. Pure functions.

**`tell.mjs`** (the inbox): two more things kept, two more things it can do.

| Key | What |
|---|---|
| `have` | the phone's events and to-dos from today to 90 days ahead: names, days, times, repeats and alerts, never notes. Sent with the reminder plan while Tell GI Hub is on. Forgotten when it's turned off |
| `talk` | the last 20 things said (a day at most), what came of each, and the answers it offered |

`quick` (the Worker only) files what the AI read, or records the question. `pick` does what was tapped.

**`worker.mjs`**: `POST /inbox` with `{text, at}` stores it as today, then asks both models (8 s at
most), files, and adds `{id, say, lines, pick}` to the answer. `show` says the caller shows the answer
itself; without it (today's shortcut) the answer goes as a notification. `{re, pick}` is a button;
`{re, pick, text}` is Say a change or Say the rest.

**Changes to something the phone already has** go to it as a change of that very item (by id, not by
name) and the sender's alerts follow at once: the old ones in the phone's plan are held back until the
phone confirms, and the new ones go from the sender.

**The phone**: `alerts.js` sends `have` with the plan. `tell.js` takes repeats, changes by id and undo,
draws the Just added card and shows the answer in the + box. `agenda.js` lets to-dos repeat: each time
is ticked on its own day (`todo.did`), so ticking one leaves the next. `agenda-view.js` lets an open
sheet change kind. `notify.js` shows the sender's words.

**Order it can go live in, each step safe on its own:** the app; then the sender (it answers on the spot
only once the phone has sent `have`, so an older app keeps today's way); then the shortcut (until it's
changed, the answer comes as a notification).

## Also fixed

- The phone's stamp is sometimes exactly 12:00:00 when it isn't noon. Then the sender uses its own clock.
- `TELL.md` gets repeats and spoken corrections, which it had no rule for, and the test set covers them.

## How it's checked

Tests for every rule and every way back; the whole path run in Node the way Cloudflare runs it, with the
AI's real recorded answers; one more set of unseen sentences against the real models at the end; the app
in the preview at phone size. What only the iPhone can show (how fast it feels, how the pop-up looks) is
said as not proven yet.
