# Pearls send themselves

31 December 2026. The user, on 28 December: "Pearls, go ahead and do that", to the
idea noted on 22 November (each pearl goes as it's caught, never who said it, and
Sunday's run makes the cards); on 31 December: "keep working after on the next task".

## Why

No pearl had become a card by the end of December. Every Sunday asked for four
steps by hand: Send, Save to Files, the right Drive folder, then the PC. The one
file ever sent landed in the wrong folder and waited there for 26 days.

## What it does

- A pearl goes to the PC by itself, a few seconds after it's saved (once its Undo
  is gone), or as soon as there's signal. Its words, topic and day go. Who said it
  never does.
- Changed before its card is written: it goes again, and the new words are used.
  Deleted before then: no card.
- One that may hold a patient detail stays on the phone, marked Check, until the
  user fixes it or says it's fine. Changed into one after it went, it's withdrawn.
- Each pearl says how far it has come: On its way, For Sunday, Card to check, In Anki.
- Sunday stays the day for cards. The 17:00 reminder says how many become cards
  tonight, or asks for this week's.

Not part of it: cards on other days, a card that follows a pearl changed after its
card was written, pearls in the fellows' version, voice recordings.

## Ways to do it

1. **The road missed questions take (picked).** The phone hands pearls to the sender
   as an approval of a pile no batch can have, and the PC's sync, every 15 minutes,
   takes them. The sender doesn't change. A pearl's words wait there until the PC
   takes them, like the words of a card edited on the phone.
2. Straight into Google Drive. Needs a Google sign-in inside GI Hub, with access to
   the user's files, that can expire on its own.
3. Keep the file and mend the folder. Still four steps every Sunday, which is what failed.

## How

- **Phone** (`cards.js`, `pearls.js`, `pearls-view.js`): the PC's list says which
  pearls it has (`pearls: {got, on, in, no}`; `got` hands back the phone's own mark for
  the words). Any pearl the PC hasn't heard of goes, old ones and ones "sent" as a
  file that never got there too. No `pearls` in the list (older card tools), or
  reminders off: Send works as before.
- **PC** (`tools/anki/pearls.py` in the Claude Code repository): the sync keeps them in
  `pearls.json` beside the ledger. The sender hands approvals over in no order, so the
  phone's own time on each decides which words are newest, and a deleted one stays
  deleted. `G pearls` lists them with any file sent the old way.
- **Going live** is two things: GI Hub, and the card tools on the PC with Sunday's
  task. Either can go first.

## What could go wrong

- No signal, or the PC asleep: it waits on the phone, or in the sender, and goes later.
- A patient detail the check doesn't see. It knows chart numbers, birth dates, beds and
  rooms, and Mr or Mrs with a name (made-up ones, 32 good and 11 bad: no good one held
  back). A plain name gets by, and there's no Send tap after it any more. The catch
  sheet still says "No patient details". Told to the user before it goes live.
- Undo on a pearl told to Tell GI Hub would have refused, since it counts as sent within
  seconds. It takes it back from the PC too, until its card is written.
- The PC loses its list: the phone sends everything again. A pearl that has had a card
  gets no second one.
