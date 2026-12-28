# The 20:00 reminder asks a question

2026-12-28. Idea 4 of the study ideas, after the study steps (v98). Full app only.

## What it does

On a reading night the 20:00 reminder asks one question from pages already read. A tap opens that question full screen, then its answer, then Study with tonight's pages. The answer is never on the lock screen.

- **Title:** "Quick one, then pp. 430–432", or "Quick one, reading's done". Tonight's pages stay in the reminder.
- **Words:** the whole question if it fits four lines of about 44 letters, a line for each part. Else how it starts, part (a) and "+ 2 more parts". Else the same, run on. Else it isn't asked. About 240 of the 256 questions can be.
- **Everything else is as before:** with no question to ask (locked, none read yet, a night off) the reminder says what it always said.

## Which question

`quizQuick` (`quiz.js`) lists up to 14, the best first:

1. only pages already read
2. missed or never answered, before got right
3. the latest pages first
4. then the most marks lost

Each carries the last day it was read or answered (`d`), and can be asked from the day after. `noteQuick` (`notify.js`) takes the first that no reminder asked in the past week. One a day: a second push that day asks the same one, or nothing once it's answered.

## Where it goes

- **The sender** still sends only the kind of reminder and the time. It isn't changed, and no question reaches it.
- **The brief** (`gi-brief`, Cache Storage, this phone only) gains `study.quick`: the questions, never an answer. A phone that hasn't saved a new brief yet gets the old words.
- **`__gi-quick.json`**, beside it: which question was asked on which day, kept two weeks. The service worker writes it.
- **`__gi-tap.json`**: the question last tapped, read once, good for two minutes. An iPhone can open the app without the link's page, so the note is what counts. GI Hub looks for it when it opens or comes back, and once more when the questions unlock. If it's about to restart into a new version, it leaves the note for that one.
- **Nothing new** in the saved data or the backup. A mark goes where every other mark goes.

## What a tap opens

- **GI Hub open:** the service worker sends `{go: "study", ask: id}`, and the question comes up over Study.
- **GI Hub closed:** the questions take a moment to unlock, so the question shows from the brief (`held`). Show answer says "Opening the answer…" until they're open, and a finger still tapping there as the marks come up marks nothing.
- **They can't be opened, or it's gone from the file:** Study, and the line "That question couldn't be opened".
- **Marked:** straight to Study, with "Saved: got it", "Saved: missed" or "Saved: 2 of 3 marks", and Undo, which brings the question back with its answer up. If the phone didn't keep the mark, the finish screen says so and tries again.
- **Closed without marking:** nothing is saved, and nothing is said.

## Checked

- `tools/test/reminder-question.test.js`, 32 tests.
- The real service worker in a windowless Chrome with made-up questions: the push, a tap with GI Hub open and closed, the slow unlock, a second push after answering, and the wrong password.
- Not seen before it's live: how iOS itself draws the reminder. iPhones show about four lines, under a "from GI Hub" line.
