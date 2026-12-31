# Pearls

Teaching points staff say on the wards, caught on the phone and turned into
GI Boards Anki cards on the computer.

## On the phone (GI Hub)

- **Catch:** + then **Catch a pearl**. One box (type or use the keyboard mic),
  the date filled in, an optional "who said it" and an optional Guides topic
  guessed from the words. Teaching point only, no patient details: the app
  flags anything the Endo number guard would remove (long numbers, MRN, PHIN,
  date of birth), a birth date, a bed or room number, and names after Mr, Mrs,
  Ms or Miss. It can't see a plain name.
- **Keep:** Study's Pearls row opens the Pearls page (search, edit, delete with
  Undo). A pearl tagged with a topic also shows on that topic's card in Guides.
  Pearls are in the backup.
- **They send themselves,** a few seconds after they're saved (once Undo is
  gone) or as soon as there's signal: words, topic and day. One that may hold a
  patient detail stays on the phone, marked Check, until you fix it or tap
  "It's fine, send it". Changed or deleted before its card is written, it
  changes or goes on the computer too; after that, only here. Each says how far
  it has come: On its way, For Sunday, Card to check, In Anki.
- **Send, by hand,** shows only when they can't go by themselves: reminders are
  off, or the computer's card tools don't ask for them yet. **Send N pearls**
  hands a text file to the share sheet. Save it to Files, in Google Drive at
  `My Drive › Fellowship › GI Anki › pearls`. Only a finished share marks the
  pearls sent; Undo puts them back, and an edited pearl can be sent again.

Who said it never leaves the phone, either way.

## How they travel by themselves

As an approval of a pile no batch can have, `p0000000001` (`cards.js`), so the
reminder sender carries them like any approval and knows nothing of pearls.

- **To the computer:** `{id: {d: "pearl", on, topic, text, t, h}}`, or
  `{id: {d: "gone", t}}` for one deleted. `t` is when the phone sent it:
  approvals are handed over in no order, so the newest stands. `h` stands for
  its words, topic and day.
- **Back,** in the computer's list: `pearls: {got: {id: h}, on: [], in: [],
  no: []}`. Those are the ones it has, waiting for Sunday; a card is written;
  a card is in Anki; its cards were all cut. The phone sends any pearl in none
  of these in its current words, so nothing is lost if the computer loses its
  list, or if a file sent by hand never got there.

## The file sent by hand

Named `gi-pearls-YYYY-MM-DD-HHMM.txt`, UTF-8, oldest pearl first:

```
GI Hub pearls
Sent 2026-10-12 · 2 pearls
Format: [id] date · topic, then the pearl. Who said it stays on the phone.

[pmv4tq1ab] 2026-10-11 · Ascites, SBP, hyponatremia and HRS-AKI
Albumin 1.5 g/kg on day 1 and 1 g/kg on day 3 for SBP

[pmv4tq2cd] 2026-10-12 · No topic
A pearl can run
over several lines.
```

- Each pearl starts with a header line `[id] YYYY-MM-DD · topic`, matching
  `^\[(p[a-z0-9]+)\] (\d{4}-\d{2}-\d{2}) · (.+)$`. The topic is the Guides
  topic's name, or `No topic`.
- The pearl's text follows on one or more lines. Blank lines inside a pearl
  are folded away, so a blank line always ends a pearl.
- The id is stable for the life of the pearl. A pearl sent again (after Undo,
  or Send again on an edited pearl) keeps its id, so the computer side can skip
  pearls already made into cards.

## On the computer

The card tools' sync, every 15 minutes, keeps the pearls that come by
themselves in `GI Anki\pearls.json` (`tools/anki/pearls.py` in the Claude Code
repository). Every Sunday at 20:00 the scheduled task `gi-hub-pearl-cards`
follows the cards runbook (`CARDS.md` there): the new ones, with any from a file
in the Drive folder, become a pearls batch, checked against current Canadian
then American guidelines and by the two reviewers. The cards then wait for your
OK in Study > Cards, or in the GI Studio on the computer, and go to GI Boards
with the tag `pearl`. Saying "pearl cards" runs the same steps on any other
day.
