# Study pace: a few pages every night, a finish date that moves (design)

Approved by the user on 2026-12-02 ("yeah build it") from the draft at
https://claude.ai/artifact/3UJDtQfA15dKBzmRKYzUNE.

## Why

The reading paused for about six weeks (bookmark at the start of Mayo Ch 7, 39 of 460 pages).
Today's Study tab spreads what the current block is due over the nights left in it, capped at
10 pages, so after a break it asks for 10 pages a night and says "N behind". That makes
restarting feel heavy. The user wants less reading per night over a longer stretch, without
finishing "SUPER late": 3 pages a night, reading every night except Thursday (soccer) and call
nights.

## Goals

- Tonight is always the user's pages a night (default 3), from the bookmark, snapped to a
  chapter end as today (STUDY_SNAP).
- Reading nights: every night but Thursday. Call nights (on call at 20:00) and pauses are off,
  as today.
- A missed night never adds pages to a later night. It moves the finish date instead.
- Study shows the finish date: on Tonight's footer, and on Plan's Finish line with a Pages a
  night switch (2, 3, 4, 5), each option showing its own finish date.
- Plan's block list becomes "Up next": the next chapters in book order, each with the night it
  starts.
- Reading carries on past June 2027 until the book is done: the 20:00 reminder, the Week card,
  the Agenda's reading rows and the Nights calendar keep working into Year 2.

## Non-goals

- No change to the book's order or the plan's chapters (STUDY_PLAN stays as is).
- No change to the question sets, pearls, cards or the fellows' edition (Study never shows
  there).
- No catch-up, ahead or behind anywhere.

## Approaches

1. **Book order, fixed pages a night (chosen).** One bookmark, as today. Simple, and at 3 a
   night the reading still runs about a block and a half behind the rotation in a way that
   lands pancreas and gallstones on Advanced Endoscopy and most liver chapters on Hepatology.
2. Each block's own chapters first, leftovers saved for the end. Same finish date and a better
   rotation match, but the run order would change with the log, which means rebuilding how the
   app tracks the bookmark (every run index in the views and tests). Not worth it.
3. Keep the catch-up spread with a lower cap. Still piles up after a break, which is the
   problem.

## The design

- `study.per`: pages a night, 2 to 5, default 3 (STUDY_PER). Saved in the study state, kept by
  the Store's normalizer and by backups.
- STUDY_NIGHTS becomes every night but Thursday. The "after" night kind and STUDY_LAST go: the
  plan runs until the book is read ("complete").
- `studyShare(cursor, per)`: per pages from the cursor, snapped.
- `studyAhead(day, st, stretches, opts)`: the reading nights from tonight on, each with its
  pages, as if each goes to plan. Tonight counts unless its pages are read. Used by the Nights
  calendar, the Agenda and Up next.
- Finish date: the same walk, except that past the call schedule GI Hub has (the end of the
  last block with a call night) it skips nights at that block's share of call nights
  (Thursdays aside), so the date isn't five weeks too early. With no call known, about 5 call
  nights a block.
- Tonight's footer: "39 of 460 pages" and "Finish Jul 3".
- Nights calendar: past nights not read are plain, no longer marked missed. Past Year 1 the
  header gives the dates without a block number.
- Plan: Up next (8 rows), The book, Finish line (Done by date, pages and reading nights left,
  the 2 to 5 switch with each date, Plan and Pace lanes against the old Jun 2 plan, a note on
  how it's counted), Questions (each set's count and the month it comes up), Pause ("Paused
  nights move the finish date. Nothing piles up.").
- The weekly notification's "Reading: X of Y pages last week": Y is pages a night times that
  week's reading nights.
- Removed: studyPlanDelta, studyDeltaLabel, studyPace (the four-week pace), the ahead state.

## Left to the builder

- Exact copy beyond what's above, CSS for the switch (from the draft), test names.
- Where helpers live: plan math in study.js (pure), views in study-view.js, the Store field in
  app.js.
