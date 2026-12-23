# Cards view in Study: design

Asked for 2026-12-22: check new Anki cards in GI Hub instead of opening the Studio's web page, and
have the two reviewers look at anything changed before it goes into Anki. The user saw a tappable
draft, said to write the plan and to finish the work while they fly (2026-12-23).

## In plain words

1. **Cards arrive.** When a new batch has been checked by both reviewers on the PC, it shows up in
   GI Hub under Study, in a third view called Cards. The page pictures come with it, so it works
   with no signal.
2. **You go through them.** Tap to see the answer, then Keep, Edit or Cut (or swipe). Undo steps
   back. Stop whenever you like: what you decided is kept.
3. **You approve.** Hold the button. That is the same approval as holding Bank in the Studio.
4. **What happens next.**
   - Kept as they were: into Anki the next time it is open on the PC.
   - Edited by you: both reviewers look first, on the PC. If they agree, into Anki. If they would
     change something, the card comes back to the phone with theirs beside yours, and you pick.
   - "Ask for a rewrite": they write it, check it, and it comes back for your OK.
   - Cut: never goes in (a card already in Anki is paused instead).
5. **You can see where things are.** Study > Cards lists what is waiting for the PC, what is with
   the reviewers and what went in.

The PC has to be awake with the Claude app and Anki open for steps 4's work. Until then it waits.

## Goals

- Keep, edit, cut and approve on the phone, offline, with the page picture and the reviewers' notes.
- Nothing the user changed reaches Anki before the auditor and the verifier have seen it.
- The Studio keeps working on the same batches.

## Not in this

Daily Anki reviews (they stay in Anki), making cards on the phone, notifications, the fellows'
edition (Cards never shows there), reviewers in the cloud.

## What must never happen

- A card goes into Anki without the user's hold, or an edit goes in without the reviewers.
- A card is added twice, lost between two batches, or changed to something the user didn't see.
- A textbook page picture, a card or a key ends up in the public repo or the fellows' build.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Picked** | Batches ride GI Hub's own sender to the phone; a small script on the PC sends them, collects approvals and adds to Anki; the reviewers run on the PC in a nightly Claude task | Free, private, works offline. Edits wait for the PC to be on |
| B | Show the Studio's page inside GI Hub | Only works while the PC is on, opens the PC to the internet, built for a keyboard |
| C | Reviewers in the cloud, started by the sender the way Tell GI Hub starts Claude | Edits come back in minutes with the PC off. Needs changes inside a feature the user relies on every day, and can't be tested without going live. A good next step if waiting for the PC is annoying |

The user described A ("send it to the computer for the reviewers to look at and then send it to
Anki") and said to go ahead after it was played back.

## The parts

**The sender** (`tools/agenda/cards.mjs`, called from `worker.mjs`). Stores and hands over; it never
reads a card. In the KV namespace AGENDA:

| Key | What | Who writes |
|---|---|---|
| `cards:pc` | fingerprint of the PC's own key | set once at setup |
| `cards:list` | the list: piles, what is on its way, what went in | PC |
| `cards:pile:<id>` | one pile with its pictures, about 1 to 4 MB | PC |
| `cards:ok:<id>` | one approval, until the PC takes it | phone |

Every key has one writer, so KV's slow spreading only delays things. The phone uses the token it
already has; the PC has its own key that opens nothing but `/cards`.

**The PC** (`tools/anki/phone.py`, run as `gi_anki.py phone sync`, every 15 minutes while the PC is
awake). Takes approvals, adds approved cards to Anki through the Studio's own `cards.bank`, and
sends new or changed piles. Only batches with a reviewers' report (`.audit.json`) are sent.

An approval can cover part of a batch, but `bank` takes a whole one. So cards are **moved** out of
their batch into a new one next to it (`<stem>_p1`, `_p2`), carrying their pictures, decisions and
the reviewers' findings: approved cards in one, edited cards in another. What is left stays where
it was. A batch's `.phone.json` says what it waits for: `approved`, `review`, `back` or `stuck`.

Each card carries a short fingerprint of its words. An approval counts only for the exact words the
phone showed; a card that changed since stays in the pile.

**The reviewers' step.** A nightly Claude task runs `gi_anki.py phone edits`. Nothing waiting: it
stops. Otherwise it follows CARDS.md: writes any rewrite asked for, sends the auditor, then the
verifier, and hands their answers to `gi_anki.py phone reviewed`, which moves agreed cards to
`approved` and the rest to `back`. It never banks anything itself.

**The phone** (`cards.js` for the logic, `cards-view.js` for the screens). The list and decisions
live in localStorage (`gi-cards-v1`), the piles in IndexedDB. Approvals made with no signal wait and
go once. Cards is in the switch only once the PC has sent a list.

**Editing on the phone.** `*bold*`, `_italic_` and `[answer: hint]` stand in for Anki's markup.
Blank numbers are kept, because a card's history in Anki hangs on them. If a card can't be written
that way and come back exactly the same, the box shows Anki's own markup instead.

## Turning it on (needs the user's yes, nothing here is done by the build)

1. Send the new sender to Cloudflare.
2. Make the PC's key and give the sender its fingerprint.
3. Windows: run the PC's script every 15 minutes while the PC is awake.
4. Claude app: the nightly check of edits, 9 pm.
5. Put the new GI Hub version live. The fellows' version is a separate question, and shows none of it.

## Left to the builder

Exact wording inside the house style, colours from the app's own set, how often the phone asks
(at most every 2 minutes, and when Study > Cards is opened).
