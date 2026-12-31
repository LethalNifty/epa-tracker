# A missed quiz question becomes a card

2026-12-30. Idea 7 of the study ideas, after the reminder's question (v99). Full app only. The other half is in the card tools' own repo (`missed.py`, CARDS.md there).

## What it does

A quiz question that lost marks gets an Anki card, made on the PC and approved in Study > Cards like any other. If a card in Anki asks it already, no second one is made. Once its card is in Anki, GI Hub stops asking that question.

- **Missed** means any mark short of full, from tonight's quiz, the quick questions, the reminder's question or an old one marked again. Every question missed before this counts too: the first few nights catch up on those.
- **It says so** under the question at the finish and in every list of questions: "Card on its way", then "In Anki". Nothing for one whose card you cut, which keeps being asked.
- **Study > Cards** counts those still to be written under On their way.
- **On a card for a question,** the tag says "You missed this" (or "On your quiz"), and the back shows the question. Never the front: it could give the answer away.

## How it travels

- **To the PC:** the ids and the day each was missed, sent as an approval of a pile no batch can have (`p0000000000`). So the sender carries it like any approval, and isn't changed. The quiz's Close sends it; one missed from a reminder goes at the next look, since its Undo still shows.
- **Back:** the PC's list says of each question it knows `in` (a card in Anki asks it), `on` (being made, or here to check) or `no` (its cards were cut, or the question is gone). The phone sends those it missed that are in none of the three, so a lost message puts itself right.
- **The link** between a card and its question is the mark the PC already wrote in a card's note, "GI Hub quiz c8-04."
- **Either half can go live first.** A PC that sends no `quiz` in its list is never told of a missed question, and today's app ignores the new part of the list.

## On the PC

Each evening the Claude task that looks at edits also gets the questions missed, ten a night at most, newest first: the question, its answer, the page and the eight cards likeliest to ask it. It names the card that does, or writes what's missing. Both reviewers check that, and that every point of the answer has a card. The question itself never leaves the PC, the locked file on the phone, and that task.

## Not in this

Making a card on the phone, a button to ask for one, and any change to the reviews in Anki.

## Checked

- `tools/test/cards.test.js`, "Missed quiz questions"; on the PC's side `test_missed.py`.
- The whole way round on one computer with made-up questions (`tools/preview/cards-loop.mjs`, the real card tools in a temporary folder, a stand-in Anki): missed, told, found or written, approved, in Anki, not asked again. Today's app with the new card tools too, and the new app's saved data opened by today's.
- Not seen before it's live: a real night of the Claude task with missed questions in it.
