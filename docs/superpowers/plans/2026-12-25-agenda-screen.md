# The Agenda screen, redone: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, inline (the user has not asked for subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Agenda screen in GI Hub is the draft the user approved, with "I'm away" doing what it says.

**Architecture:** `agenda.js` keeps the facts (away on an item, days kept by the hospitals, a to-do unticked) and `agenda-view.js` draws them; `study.js` takes nights away as nights off, so reminders and the finish date follow; `alerts.js` leaves two weekly reminders out. No new file is loaded.

**Tech Stack:** plain browser JS and CSS, `node --test` with `tools/test/harness.js`; two small fixes in the sender (`tools/agenda`).

**Spec:** `docs/superpowers/specs/2026-12-25-agenda-screen-design.md`. The draft's own code (view-new.js, agenda-new.css, build_new.py) is in the session notes folder, `agenda-screen-draft-source`.

**Where:** branch `agenda-screen`, worktree `..\epa-agenda-screen`, cut from `c678b8d` (epa-v95).

## Global Constraints

- Nothing is pushed, deployed or shipped. Tests never touch the live sender.
- No em-dashes in prose or UI copy; no real names; no key, token, email or account id anywhere.
- `CACHE` in `sw.js` and `APP_VERSION` stay `epa-v95` on the branch.
- Nothing under 12 px on Agenda; targets 44 px; no sideways scroll at 390, 393, 402, 430 and 440 px.
- Exact copy: `I'm away`, `Hides work hours, the EPA brief and reading reminders`, `Away until Mon 18 Jan`, `No work hours, EPA brief or reading`, `You're away tonight.`, `Marked done`, `Later in January`, `Open the day`.
- The shortcut's contract stays: `show`, `re`, `pick`, `text` in; `id`, `say`, `pick` out.

## Review Focus

1. Every day of a trip away at once: the plan of reminders still has something in it, and the call that starts on the last day still rings (Task 3).
2. An away event given a time, made a to-do or a note, changed or undone by voice: away goes or stays with it, never stuck on (Task 1, 4).
3. A day with everything (holiday, away, call from midnight, five overlapping events, a night shift running on): no label under a block, nothing cut (Task 6, 11).
4. A repeating to-do ticked, unticked and undone on one day only (Task 5).
5. A saved state from epa-v95 opened, drawn in all three views and closed: byte for byte the same (Task 6).

---

### Task 1: Days away and the days the hospitals keep

**Files:** Modify `agenda.js`; test `tools/test/away.test.js` (new), `tools/test/agenda.test.js`.

**Interfaces produced:** item field `away: true` (only on an all-day event; absent otherwise); `agAwayOn(iso) → item | null`; `agAwayNights() → [{s, e, away: true}]` (first midnight to the midnight after the last day, repeats for two years); rows of kind `all` carry `away` and `last` (the last day, when it isn't this one or it's away).

- [ ] Tests: kept, dropped with a time, dropped on a to-do, survives saving and reopening; work and reading rows gone on each day away and back after; `Boxing Day`, `Boxing Day (observed)` 2026-12-28 and `Terry Fox Day` name the day and have no work. Watch them fail, code, commit.

### Task 2: Nights away are nights off

**Files:** Modify `study.js`, `study-view.js`; test `tools/test/away.test.js`.

**Interfaces:** `studyStretchList()` adds `agAwayNights()`; `studyNightKind` returns `"away"` after call and shift, before Thursday; `studyCallNight` and `studyCallHorizon` leave away out.

- [ ] Tests: the kind of night, no pages planned, the finish date one reading night later for each, the call horizon unchanged, the words on Study and on Week, the Nights grid's mark and its `Away` key only when there is one. Code, commit.

### Task 3: Reminders on days away

**Files:** Modify `alerts.js`; test `tools/test/away.test.js`.

- [ ] Tests: no `week` or `ask` on a day away, no `study`; `pearls`, `call`, `ev`, `eve` and `todo` still there; the next one to come still found with all five weeks away. Code, commit.

### Task 4: The switch in the sheet

**Files:** Modify `agenda-view.js`, `app.js` (`DRAFT_OF.ag`); test `tools/test/away.test.js`.

- [ ] Tests: the switch shows only with All day on, turns, saves, opens on, goes when a time is given, survives in unsent words; made a to-do or a note it's gone, a spoken change keeps it. Code, commit.

### Task 5: A to-do's tick

**Files:** Modify `agenda.js` (`agTodoAnswer` takes `"undone"`), `agenda-view.js` (`agtick`); test `tools/test/todo.test.js`.

- [ ] Tests: done with Undo, tapped again not done, one day only of one that repeats, a day it doesn't come on does nothing. Code, commit.

### Task 6: Day, Week and Month

**Files:** Modify `agenda-view.js`; rewrite the parts of `agenda-ui`, `agenda-colour`, `todo`, `tell-card`, `agenda` tests that name the old views.

**Interfaces:** `agShown() → {t, here, unit}`, `agTodayBtn(here)`, `agAddBtn()` (used by Task 7), `agDateHTML`, `agUnderHTML`, `agTopRowsHTML`, `agWeekDayHTML`, `agHoursHTML`, `agLineHTML`; gone: `agNavHTML`, `agMarks`, `agMarksHTML`, `agRange`, `agLegendHTML`.

- [ ] Tests first for the title and block line, Today, the arrows (a week in Day), the strip's marks, what has the whole day, the hours, blocks and their labels, the 7-day list, 3 days, Month's dates, five months, later in the month. Then the draft's code. Commit.

### Task 7: Today and + Add in the bar

**Files:** Modify `live.js`; test in the browser checks (the harness has no page to scroll).

- [ ] The bar's buttons dispatch like the page's, only on Agenda, and not while a sheet is up. Commit.

### Task 8: Styles

**Files:** Modify `app.css`; test `tools/test/agenda-ui.test.js` (no rule under 12 px among Agenda's own; no style left for a name no screen uses).

- [ ] The draft's rules in Agenda's own place, today's `kal-*`, `.ws`, `.mk`, `.m-*`, `.cm-*` and `.phadd` out where nothing uses them. `.bnav-in.seven .nv` 12 px, `.nv` as it was. Commit.

### Task 9: Small faults

**Files:** Modify `agenda.js` (`agPut`), `tools/agenda/reply.mjs`, `tools/agenda/tell.mjs`, `tools/agenda/TELL-SETUP.md`; test `tools/test/kinds.test.js`, `tools/test/tell-quick.test.js`.

- [ ] A test for each fault, seen to fail. Then the fix. Commit each.

### Task 10: The app's own description

**Files:** Modify `docs/APP-BRIEF.md`, `CLAUDE.md` where they describe Agenda.

- [ ] Commit.

### Task 11: Prove it

- [ ] All JavaScript and Python tests; the fellows' build made and its screens checked for anything of this.
- [ ] 135 views at five widths and 56 taps at 390 and 440 on the built app, sheets with the keys up, before and after pictures.
- [ ] Review of the whole branch against this plan (a self-review: no subagent). One pass of fixes, each with a test.
- [ ] A private page of the built app for the user's phone. Notes and memory.
