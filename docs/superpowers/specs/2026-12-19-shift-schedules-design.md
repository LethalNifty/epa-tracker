# Shift schedules through Add to GI Hub: design

Short design, 2026-12-19. Proposed in chat on 2026-12-16; the user approved it ("sure").

## Why

The user picks up daytime ICU shifts (HSC MICU). They want those shifts in GI Hub's Agenda by sharing the schedule PDF from Mail to Add to GI Hub, the way the call sheets go, instead of sending the file to a desktop Claude chat. Claude can't read their mail: the Gmail connected to Claude belongs to someone else.

## How it works today

- Add to GI Hub puts a shared file in the sender's inbox (`tools/agenda`). The Tell GI Hub cloud task reads it by `TELL.md` and files results, and GI Hub picks them up with Undo.
- Call sheets: the task copies down every name, and GI Hub picks out the owner by the roster's `me` (the name the first call check asked for).
- Anything else shared is filed "as if the owner had said what it shows". A shift schedule is a grid of everyone's shifts, and the task has no way to know which name is the owner's.

## Goals, non-goals, anti-goals

- **Goal:** share the schedule, and a few minutes later GI Hub has an Agenda event for each of the owner's shifts, with the usual reminders, Undo, and Check this where Claude isn't sure.
- **Non-goals:** taking away a shift that a revised schedule drops; checking shifts against call; reading email; Apple Calendar.
- **Anti-goals:** filing anyone else's shifts; a real name in the repository; anything in the fellows' edition.

## Approaches

1. **GI Hub tells the sender the owner's name, and the task files only the owner's shifts as ordinary events.** Picked: the task looks for one name instead of copying hundreds of cells, and GI Hub needs no new kind of result.
2. The task copies every cell into a new `shifts` result and GI Hub picks out the owner, as with call. Not picked: hundreds of cells copied to keep a handful means more misreads, and the phone would need a new result kind.
3. Mail in (forward the email to GI Hub) or Claude reading the mail. Not picked: mail in needs a domain, which isn't free, and reading mail needs a connector to the user's own mail, which they don't have.

## Design

- **Phone (`tell.js`):** once the call roster knows `me`, GI Hub sends it to the sender (`PUT /tell/me`). It sends again when the name changes and after New keys. gi-tell-v1 keeps the name it sent as `me`.
- **Sender (`tell.mjs`, `worker.mjs`):** the Tell inbox keeps `me` (up to 40 characters; empty clears it). `GET /inbox` gives each shared file `me` when the inbox has it. A test item carries its own placeholder name instead.
- **`TELL.md`:** a shift schedule that isn't the GI call schedule (an ICU's or another rotation's grid of days and names) becomes one `event` per shift of the owner, in date order:
  - `t`: "ICU day shift: HSC MICU", or "ICU night shift: HSC MICU"; another unit in its own words.
  - `d`, `s`, `e`: from the row's times (DAY 0800-1700, NIGHT 1600-0800), unless the cell gives its own ("Name* 1700-0800"). A night ends the next morning (an end before the start).
  - `c`: `work`. `n`: the day's attendings and POAP. `chk`: when unsure.
  - The owner's cells hold `me` as written, with any marks after it (asterisks, "(PA)", a time). A longer name that starts with it doesn't count, and neither does Days off.
  - With no `me`: one note asking the owner to check a call schedule in Call first, then share it again. With `me` nowhere on the schedule: one note saying so.
- **Duplicates (my call):** GI Hub skips an event Claude files that's already in Agenda (same title, day and start). Sharing a revised schedule then adds only the new shifts.
- **Test set:** a made-up ICU schedule picture in the real layout (`tools/agenda/test-sheets/icu.png`, drawn by `make.mjs`), with placeholder names. The owner is "Quill", with three shifts: a day, a night, and a night with its own time in the cell. Decoys: Quill under Days off, and "Quillan*" on a day shift. It's one more entry in `TELL_TESTS`, a shared file instead of words, and `e` joins the fields a want can check.
- **Reminders:** the usual ones (the evening before at 19:00, and 30 minutes before).

## Left to the builder

The copy's wording, how `make.mjs` lays out the made-up grid, and test names.

## Rollout

Ship GI Hub as a new version, and deploy the sender (`npx wrangler deploy` from `tools/agenda`), both on the user's yes. Then the user opens GI Hub once (it sends the name), runs the test set from Settings, and shares the real schedule. Fellows: nothing changes for them (Tell and the sender are full app only).
