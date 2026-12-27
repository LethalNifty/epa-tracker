# Study, one step at a time: design (part A)

Picked 2026-12-27 from a page of eight ideas taken from popular study apps: "I like all of your
options. Start with all except the last big one, let's see how that goes". Part A is five of them, on
the phone only. Part B (the 20:00 reminder asks a question; a missed question becomes a card) waits
until the user has tried part A.

## In plain words

1. **One next step.** Tonight is three steps: Read, Quiz, Anki. The one you're on is open, with one big
   button that does it. The rest fold to a line, and a step done opens again from its line. Guidelines,
   pearls and the block's nights fold into rows below, and the week shows as seven squares.
2. **One question at a time.** The quiz fills the screen: the question in big type, Show answer, then
   Missed or Got it by the thumb. Part marks sit in a row above them. Undo goes back one. Closed early, it
   carries on from there. The whole quiz as a list opens from the finish screen or the Quiz step.
3. **A short night counts.** A switch on Tonight: Full night, or Short night (one page, one question).
   Same tick in the week. After three reading nights in a row with nothing read, short is offered first.
4. **Five quick questions.** On a night with no reading (call, a shift, away, soccer, skipped), five from
   pages already read, the missed ones first. An offer, never a duty.
5. **A finish screen.** What was saved, what's worth another look, what's next. It stays until closed.

## Rules

- **Nothing on the phone changes meaning.** `log`, `q`, `qa`, `pauses` and `per` stay as they are. New
  fields only, each absent until used: `short` {day: true or false}, `qr` {question: its later marks},
  `five` {day, questions}, `anki` {day, done}, `stop` (the day the reading ended early). `studyExtras`
  (study.js) cleans them on load.
- **A question's first mark stays put.** `qa` keeps it. Asked again on a later day, the new mark joins `qr`
  (the last six). Everything that shows a mark (the lists, Missed, Marks by section) shows the newest, so a
  question got right the second time leaves the missed list and counts as right.
- **Done moves on.** It saves the pages and opens the quiz at once, with what was saved and an Undo above
  the first question. Pages without questions go straight to the finish. Reading past tonight's pages adds no
  questions. "Stopped somewhere else" short of tonight's last page ends the reading there, and the quiz asks
  only about what was read. Pages read on a night off get the same steps and a quiz on them.
- **Short night.** One page from the bookmark, no rounding to a chapter's end. The choice is saved for
  that day only. It changes what tonight is everywhere at once (Study, Week, Agenda, the reminder's
  words, the finish date), because they all ask `studyTonight` or `studyAhead`. A night marked "Not
  tonight" counts toward the three; call, shifts, days away, Thursdays and pauses don't. The finish date it
  leads to is said once, under the switch. A week's planned pages (Monday's reminder) count one page for
  a short night, so it never reads as falling short.
- **The one question on a short night** is from tonight's page, or, if that page has none, one from
  before (picked like the five).
- **The five.** Only pages read before today, nothing answered today. Up to three missed (the most marks
  lost first, then the longest ago), then the longest not asked, from different chapters where it can. If
  there are fewer than five, the title says how many. The set is saved when started, so it carries on
  where it stopped. No count of what's waiting, no red, nothing about being behind.
- **Saved means read back.** The finish screen reads the phone's storage again and compares. If something
  didn't save it says so, with Try again.
- **Anki is the user's own tick.** GI Hub can open Anki (`anki://`) but can't see the reviews. If the link
  does nothing, a line says to open Anki from the Home Screen. "Already done" ticks it without opening
  Anki. Nothing waits for it: the finish screen comes after the quiz, and Anki is its next button.
- **Parts on their own lines.** Most of the real questions have parts, (a) up to (f). Each gets a line with its
  letter in front, full screen and in the list, and the answer's lines follow the same order, those with no
  letter last. Split when shown (`studyqParts`, `studyqPoints`), never in the file. A letter out of turn, as in
  "For (a), which came first?", stays in its sentence.
- **One tap, one mark.** For a third of a second after the answer or the next question comes up, taps on it
  do nothing, so a double tap can't mark a question that hasn't been read.
- **Not in the fellows' version.** The quiz files and all the new styles are left out of their build.

## Where it lives

| File | What |
|---|---|
| `study.js` | short nights, the run of missed nights, cleaning the new fields |
| `studyq.js` | a question's parts, and its answer in the same order |
| `quiz.js` (full app only) | which questions: tonight's, the five; marks and the newest mark; reading back what was saved |
| `quiz-view.js` (full app only) | tonight as steps, the switch, the week row, the rows under it, the five's card, the quiz full screen, the finish screen, taps |
| `study-view.js` | the page around them, the stop you're on, the quiz as a list, the night off with nothing to ask, Week's card |
| `app.js` | the Store's new setters; the overlay in `render`, `sheetsUp`, `closeSheets`, `dispatch` |
| `app.css` | one block, "Quiz in Study", left out of the fellows' build |

## Sizes

The real set (256 questions, lengths only looked at): half run past 200 characters, the longest 444;
answers have a median of 5 lines, up to 13; only 7 are worth a single mark, 3.5 is common, 4 the most. So
the question's type steps down with its length, once more when a long answer comes up so both fit, and the
middle scrolls between a fixed top and bottom. Text at least 12 px, buttons at least 44 px, at 440 x 956 and
390 x 844.
