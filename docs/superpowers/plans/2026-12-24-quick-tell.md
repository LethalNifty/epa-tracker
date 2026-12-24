# The double tap answers on the spot: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, inline (the user has not asked for subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Say something to the double tap and, within a couple of seconds, be told exactly what was saved, with a way to change it or take it back.

**Architecture:** The sender stores what was said as it does today, then asks two small Workers AI models to pick the words out, turns them into dates in its own code, files the result through the same inbox and answers in the same request. What it can't place stays for Claude. Changes reach the phone as changes of one item by id, and the sender's alerts follow them until the phone confirms.

**Tech Stack:** Cloudflare Worker + Durable Object + Workers AI (`tools/agenda`), plain browser JS (GI Hub), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-24-quick-tell-design.md`

**Where:** branch `quick-tell`, worktree `..\epa-quick-tell`.

## Global Constraints

- Nothing is pushed, deployed, shipped, or changed in the cloud task or the phone's shortcut. Tests never touch the live sender.
- No em-dashes in prose or UI copy; no real names; no key, token, email or account id anywhere.
- Free plan only: under 10,000 AI units a day (about 16 a sentence), 10 ms of CPU a request, one KV write per changed plan.
- Never shown in the fellows' edition: `alerts.js` and `tell.js` stay in `OWNER_ONLY`; anything new in `agenda*.js` or `notify.js` must be harmless there.
- `CACHE` in `sw.js` and `APP_VERSION` stay `epa-v94` on the branch.
- Something said is never lost: until it is filed or left to Claude it is in the inbox, and a question keeps the words as a note.
- An older app keeps today's way: the quick answer runs only once the phone has sent `have`.

## Review Focus

1. The same words sent twice (the shortcut re-sends what it couldn't delete): one item, the same answer again, no second AI call (Task 5, 6).
2. The pop-up ignored and GI Hub opened in between: "no, 9:45" or "undo that" still lands on the right item, once (Task 3, 8).
3. The AI down, slow, or out of free units: the words are kept, Claude files them, the answer says so, and the shortcut never sees an error (Task 6).
4. A change confirmed out loud and GI Hub never opened: the old alert doesn't go, the new one does, and an evening alert shared with another event names only what is still on (Task 3, 6, 8).
5. The app new and the sender old, or the reverse: nothing breaks and nothing is dropped (Task 5, 8, 9).

---

### Task 1: The sorter in the sender

**Files:** Create `tools/agenda/words.mjs`, `tools/agenda/quick.mjs`; modify `tools/agenda/tell.mjs` (`saidParse`); test `tools/test/words.test.js`, `tools/test/quick.test.js`.

**Interfaces produced:**
- `words.mjs`: `plain, dayOf, timeOf, endOf, rangeOf, repOf, alertOf, addDays, weekday, hm, minutes, monthsBack, startsOn(x, iso)`.
- `quick.mjs`: `messages(text, {last}) → [{role, content}]`, `SCHEMA`, `readAnswer(a) → items | null`, `whole(text, scrap)`, `noNames(t)`, `understand(items, text, said, {last}) → {file} | {fix} | {undo} | {ask, title} | {claude}`, `agree(a, b) → boolean` (two readings that would save the same thing).

- [ ] Move the trial's two files and its eight word tests in; add tests for `understand` on recorded answers: the four from the approved draft, a correction, an undo, each question, a call swap left to Claude, a patient's name never kept.
- [ ] Test and fix the noon stamp: exactly `12:00:00`, same day, more than two minutes from the sender's clock → the sender's clock at the stamp's offset; real noon and a stamp from another day stay.
- [ ] Run `node --test tools/test/words.test.js tools/test/quick.test.js tools/test/tell.test.js`. Commit.

### Task 2: Repeats in what's filed

**Files:** Modify `tools/agenda/tell.mjs` (`resultClean`, `resultLine`); test `tools/test/tell.test.js`.

- `resultClean` keeps `rep` (`d w m y`), `every` (2 to 99), `until` (from `d` on), `days`, `nth` on events and to-dos, by `agRepClean`'s rules, and moves `d` on to the first day that fits.
- `resultLine` ends with the repeat in words: `Book club, Mon 4 Jan, 19:00, every 2 weeks`.

- [ ] Tests, then code, then `tell.test.js`. Commit.

### Task 3: What GI Hub has, and changing it (`talk.mjs`)

**Files:** Create `tools/agenda/talk.mjs`; test `tools/test/talk.test.js`.

**Interfaces produced** (`st` is `{have, results, now, item}`; an *item* is `{id, kind, t, d, d2?, s?, e?, al?, n?, c?, q?, rep?, every?, until?, days?, nth?, skip?, did?}`):
- `haveClean(list) → [item]`, 400 at most, never a note's text.
- `known(have, results) → Map(id → item)`: the phone's list, then what it hasn't confirmed, in order.
- `match(map, words, today) → {one: [item], rep: [item]}`: the phone's own rule (`tellMatch`), soonest first.
- `addResult(st, r) → did`, `setItem(st, x, to) → did`, `cutItem(st, x) → did`, `back(st, did) → did` (the opposite, itself reversible).
- New result kinds: `{kind: "change", on, m, to | cancel, old, now}` and `{kind: "undo", of, on, old, now}`. A result the phone was never given is changed or dropped in place instead.
- `alertsNow(have, results, now) → {pending, off}`: `pending` as today's `pendingAlerts` with repeats and `gone`; `off: [{k, id, ack?, left}]`, the plan's alerts that no longer hold (`left`: something else still shares that evening's alert).

- [ ] Tests: each action before the phone has the item and after it; each taken back, and put back again; a fix after a fix; a cancel then Put it back; an evening alert shared by two events when one moves; a repeating event's next alerts; confirmed results stop.
- [ ] Code. `pendingAlerts` in `tell.mjs` gives way to `alertsNow`. Run with `tell.test.js`. Commit.

### Task 4: The words back (`say.mjs`)

**Files:** Create `tools/agenda/say.mjs`; test `tools/test/say.test.js`.

**Interfaces produced:** `sayAdded(items, now)`, `sayChanged(old, x, now)`, `sayCut(x)`, `sayHave(x)`, `sayAsk(kind, {text, title})`, `sayWhich(m, what)`, `sayNone(m)`, `sayRepeats(x)`, `sayClaude(why)`, each `→ {lines: [string]}`; `pushWords({lines}) → {title, body}`.

Exact copy, from the approved draft: `Event added`, `To-do added, repeats monthly`, `Event moved`, `Event changed`, `What is 7 AM for?`, `Only "7 AM" came through.`, `Fri 8 Jan, 09:30`, `Alerts Thu 19:00 and Fri 09:00`, `Next on Mon 1 Feb, then the 1st of each month`, `Alert at 08:00 that day`, `(was Fri 8 Jan, 09:30)`.

- [ ] Tests with that copy, today and tomorrow named, a year when it's more than 300 days off, no alerts, alerts already past. Code. Commit.

### Task 5: The inbox answers

**Files:** Modify `tools/agenda/tell.mjs`; test `tools/test/tell-quick.test.js`, `tools/test/tell.test.js`.

**Interfaces produced** (ops):
- `say` also takes `re`; answers `{ok, id, text, last}` when the quick path can run (`have` is there), `{ok, dup, id, lines, pick}` for a resend that was answered. The old answers stay for an older app.
- `quick` (worker) `{id, a, b}` → `{lines, pick, push}`; files, asks, or leaves it to Claude.
- `pick` (shortcut, phone) `{re, pick}` → `{lines, pick}`.
- `ack` also takes `have`; `off` forgets `have` and `talk`; `results` marks what it gives (`out`); `tick` returns `{fire, pending, off}`; `items` gives Claude `after` for a correction it has to read; `file` turns a change by name into one by id when exactly one matches.

- [ ] Tests: every path of the approved draft; Good, Undo and Put it back on each; a question answered, kept and binned; which one; nothing by that name; a repeating one; the same thing twice; a resend; ten minutes later it's no longer "the last thing"; Claude filing first; no `have`, no quick answer.
- [ ] Code. Commit.

### Task 6: The Worker asks the models and answers

**Files:** Modify `tools/agenda/worker.mjs`, `tools/agenda/wrangler.toml` (`[ai] binding = "AI"`); test `tools/test/agenda-worker.test.js`.

- `POST /inbox` JSON `{text, at, re?, pick?, show?}` → `{ok, id, say, lines, pick}`; 8 seconds at most, the second model waited for at most 1.5 s after the first; over 500 characters goes straight to Claude.
- No `show`: the answer goes as an `added` push carrying `say: {title, body}` beside today's `lines`.
- `PUT /alerts` passes `have` on. `sendDue` skips an alert in `off`, unless the plan it reads is as new as the phone's confirming it, and gives a shared evening alert `gone: [ids]`.

- [ ] Tests with a stand-in `env.AI`: an answer, a slow one, a failing one, none; a push only without `show`; old alerts held back; a shared evening alert. Code. Commit.

### Task 7: To-dos that repeat

**Files:** Modify `agenda.js`, `agenda-view.js`, `alerts.js`; test `tools/test/todo.test.js`.

- `todo.did: [days]` (60 kept). `agTodoAnswer(id, how, now, on)`: Done ticks that day; Tomorrow leaves that day out and adds a one-off for the day after; Drop it leaves that day out. Rows, Week's ask, `agNext` and `alertOccurrences` go by the day.
- The to-do sheet gets Repeats and Until, as the event sheet has.

- [ ] Tests, code, `todo`, `agenda*`, `alerts`, `remind` tests. Commit.

### Task 8: The phone takes it in

**Files:** Modify `alerts.js`, `tell.js`, `notify.js`, `app.js` (pick up on focus); test `tools/test/tell-phone.test.js`, `tools/test/alerts.test.js`.

- `alertsHave(now) → [item]` goes with the plan while Tell GI Hub is on, whenever it changed.
- `tellApply` takes repeats, `change` with `on` (its `to` as given) and `undo`.
- `noticeFor`: `say` words as sent; `gone` ids are left out of what the brief says.

- [ ] Tests, code. Commit.

### Task 9: Just added, Fix, and the + box

**Files:** Modify `tell.js`, `agenda-view.js`, `app.css`; test `tools/test/tell-phone.test.js`, `tools/test/agenda-ui.test.js`, `tools/test/fellows-build.test.js`.

- The card, on Week and at the top of Agenda: kind tag, name, day, real alert times, Fix and Right; changes keep Undo.
- The sheet opens for a note too, and any saved thing can switch between Event, To-do and Note; saving converts it.
- The + box shows the answer with its buttons; without `say` in the reply (an older sender) it says what it says today.

- [ ] Tests, code, screenshots at 360, 390 and 430 px. Commit.

### Task 10: Rules, setup, test set

**Files:** Modify `tools/agenda/TELL.md`, `tools/agenda/TELL-SETUP.md`, `tools/agenda/tell-tests.mjs`, `CLAUDE.md`, `docs/APP-BRIEF.md`; test `tools/test/tell.test.js`.

- [ ] Repeats, spoken corrections and `after` in the rules; five sentences more in the test set; the shortcut's new steps, each named as iPhone names it; the doc lines. Commit.

### Task 11: Prove it

- [ ] About 40 new sentences, written before running, against both real models through the final code. Report the first score.
- [ ] Every test, the fellows' build test, the preview at phone size, no script errors.
- [ ] The one-file preview and what the pop-ups say, for the user to try. Ask before anything goes live.
