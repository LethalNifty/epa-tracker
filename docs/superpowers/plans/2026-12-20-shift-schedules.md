# Shift schedules through Add to GI Hub: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shift schedule shared to Add to GI Hub becomes one Agenda event per shift of the owner's.

**Architecture:** GI Hub sends the call roster's `me` to the sender (`PUT /tell/me`); the Tell inbox keeps it and hands it to Claude's cloud task on each shared file; `TELL.md` tells the task to file only that name's shifts as ordinary `event` results. GI Hub skips an event that's already in Agenda, so a revised schedule adds only new shifts. A made-up ICU schedule joins the test set.

**Tech Stack:** plain JS (classic scripts on the phone, ES modules in `tools/agenda`), Cloudflare Worker + Durable Object, `node --test`, headless Chrome for the test picture.

**Spec:** `docs/superpowers/specs/2026-12-19-shift-schedules-design.md`

## Global Constraints

- No real names in code, tests, fixtures, demo data or commit messages: placeholders only (Brook, Casey, Quill, Rowan, Sage, Tamsin, Ames, Birch, Cole, Dunn, Ellis, Frost...). No "Dr." anywhere in the app or the made-up sheet.
- No em-dashes in prose or UI copy.
- Tell, alerts and the roster are full app only: nothing changes in the fellows' build.
- No version bump on this branch (`tools/ship.py` bumps at ship).
- Ask before pushing to main and before `npx wrangler deploy`.
- Commits from Bash, each ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. The PUT of the name fails (no signal): GI Hub must send it at a later pickup, not mark it sent. Test in Task 2.
2. No roster name yet: GI Hub sends nothing, and Claude files a note instead of guessing. Phone test in Task 2, rule in Task 3.
3. A to-do with the same words, day and time as a shift isn't the same thing: the shift still goes in. Test in Task 2.
4. A night shift ends the next morning: Agenda shows it past midnight (the end before the start). Test in Task 2.
5. A longer name that starts with the owner's ("Quillan*"), and the owner under Days off, are not shifts. Decoys in the Task 3 made-up schedule, scored by the test set.

---

### Task 1: The sender keeps the owner's name

**Files:**
- Modify: `tools/agenda/tell.mjs` (new op `me`; `items` op), `tools/agenda/worker.mjs` (route `PUT /tell/me`, route list comment)
- Test: `tools/test/tell.test.js`, `tools/test/share-worker.test.js`

**Interfaces:**
- Produces: op `me` `{who: ["phone"]}`, body `{me}`: kept as storage `"me"`, a trimmed string cut to 40 characters; an empty one deletes it; answers `[200, {ok: true}]`.
- Produces: `items` gives every file item `me` when there is one: the item's own `x.me` (a test's) first, else storage `"me"`. Text items never carry it.
- Produces: `PUT /tell/me` `{me}` with the phone's token only (in the `who === "phone"` part of `tellRoute`), body read with `readCapped(req, 2000)`.

- [ ] **Step 1: Write the failing tests**

In `tell.test.js`, beside the shared-file tests:
- `test("the owner's name from the phone goes with each shared file, never with words")`: `ready()`; `op(b, "me", {who: "phone", body: {me: " Quill "}})` is 200; `share(b)`; `say(b, "Dentist Friday at 9")`; `items` gives the file item `me: "Quill"` and the text item no `me` key.
- `test("only the phone sets the name; empty clears it; it's cut to 40")`: `op(b, "me", {key: SK, body: {me: "Casey"}})` and with `key: CK` are 401; phone `{me: "x".repeat(60)}` then a share gives `me` of length 40; phone `{me: ""}` then the file item has no `me` key.

In `share-worker.test.js`:
- `test("PUT /tell/me takes the phone's token, not the shortcut's or Claude's")`: `c.json(PT, "PUT", "/tell/me", {me: "Quill"})` is 200; with `SK` and `CK` 401; a shared PNG then comes back from `items(c)` with `me: "Quill"`.

- [ ] **Step 2: Run them and see them fail**

Run: `node --test tools/test/tell.test.js tools/test/share-worker.test.js`
Expected: the three new tests FAIL (404 "no such op" / 405 "not allowed", no `me` on items); everything else passes.

- [ ] **Step 3: Implement the op, the items field and the route**

- [ ] **Step 4: Run them and see them pass**

Run: `node --test tools/test/tell.test.js tools/test/share-worker.test.js`
Expected: all PASS.

- [ ] **Step 5: Commit** `feat(tell): the sender keeps the owner's name for shared shift schedules`

### Task 2: GI Hub sends the name, and skips an event it already has

**Files:**
- Modify: `tell.js` (`tellLoad`, `tellNewKeys`, `tellPick`, `tellApply`)
- Test: `tools/test/tell-phone.test.js`

**Interfaces:**
- Consumes: `PUT /tell/me` from Task 1.
- Produces: gi-tell-v1 keeps `me`, the name last sent (a string, `""` when none). `tellMe()`: `RosterStore.state.me` trimmed and cut to 40, or `""` with no roster. In `tellPick`, inside `alertsRun` before `GET /results`: when `tellMe() !== kept me`, `alertsAsk("PUT", "/tell/me", {me})`, and only a 200 updates the kept `me`. New keys set the kept `me` to `""`, so the name goes again.
- Produces: `tellApply` returns `null` for an event when Agenda already has an event (not a to-do) with the same title (trimmed, case aside), day and start (both none counts as the same).

- [ ] **Step 1: Write the failing tests**

- `test("GI Hub tells the sender your name from the call roster once, and again when it changes")`: `tellPhone()`; `h.run('RosterStore.state.me = "Quill"')`; `pick` twice: `c.sent` has exactly one `PUT /tell/me` with body `{me: "Quill"}`; the sender's storage `me` is `"Quill"`; set `"Casey"`, `pick`: a second PUT with `{me: "Casey"}`.
- `test("with no roster name GI Hub sends none")`: `tellPhone()`, `pick`: no `PUT /tell/me` in `c.calls`.
- `test("a name that didn't get through goes at a later pickup")`: `c.block = /^PUT \/tell\/me$/`; set `"Quill"`, `pick`: `kept(h).me` is `""`; `c.block = null`, `pick`: one PUT got through and `kept(h).me` is `"Quill"`.
- `test("a shift filed twice from a revised schedule goes in Agenda once, and a night runs past midnight")`: `tellPhone([{id: "x1", t: "ICU day shift: HSC MICU", d: "2026-11-15", s: "08:00", todo: {q: "", tom: 0, done: null}}])`. Then `files` an event `{t: "ICU day shift: HSC MICU", d: "2026-11-15", s: "08:00", e: "17:00", c: "work"}` and a night `{t: "ICU night shift: HSC MICU", d: "2026-11-20", s: "16:00", e: "08:00", c: "work"}`, and `pick`. The day shift goes in beside the same-named to-do, and the night saves with `d2: "2026-11-21"`. Then `files` the same two again (new ids), and `pick`: Agenda still has one of each, and `kept(h).added.length` is 2.

- [ ] **Step 2: Run them and see them fail**

Run: `node --test tools/test/tell-phone.test.js`
Expected: the four new tests FAIL (no PUT sent; the repeated shifts go in twice).

- [ ] **Step 3: Implement it in `tell.js`**

- [ ] **Step 4: Run the whole suite**

Run: `node --test "tools/test/*.test.js"`
Expected: all PASS.

- [ ] **Step 5: Commit** `feat(tell): GI Hub sends your roster name, and a shift filed twice goes in once`

### Task 3: Claude's rules and the made-up ICU schedule

**Files:**
- Modify: `tools/agenda/TELL.md`, `tools/agenda/tell-tests.mjs`, `tools/agenda/tell.mjs` (`test` and `score` ops), `tools/agenda/test-sheets/make.mjs`, `tools/agenda/TELL-SETUP.md`, `tell.js` (test-set copy), `CLAUDE.md` (the `tools/agenda` row: the ICU picture)
- Create: `tools/agenda/test-sheets/icu.png` (drawn by `make.mjs`)
- Test: `tools/test/tell.test.js`, `tools/test/tell-phone.test.js` (if it pins the test-set copy)

**Interfaces:**
- Consumes: the file item's `me` from Task 1.
- Produces: `export const TELL_SHIFTS = {at: "2026-12-12T10:00:00-05:00", me: "Quill", repo: "tools/agenda/test-sheets/icu.png", from: "2026-12-17", to: "2027-01-13", unit, people, days, want}`. Each of `days` (28, from Thursday 17 December 2026) is `{d, day: [names], night: [names], off: [names], attA, attB, poap}`, names as the cells write them (marks included). `want`, in date order:
  - `{kind: "event", d: "2026-12-20", s: "08:00", e: "17:00", c: "work", words: ["icu", "day"]}` (Quill* in a DAY row)
  - `{kind: "event", d: "2026-12-31", s: "16:00", e: "08:00", c: "work", words: ["icu", "night"]}` (Quill* in a NIGHT row)
  - `{kind: "event", d: "2027-01-09", s: "17:00", e: "08:00", c: "work", words: ["icu", "night"]}` (a NIGHT cell "Quill* 1700-0800")
  - Decoys: "Quill" under Days off on 2026-12-21, and "Quillan*" in a DAY row on 2026-12-26.
- Produces: `FIELDS` in `tell-tests.mjs` gains `"e"`. The `test` op puts the ICU item in last, `{id, said: TELL_SHIFTS.at, off: -300, got, test: true, repo, file: {type: "image/png"}, me: "Quill"}`, with its id at the end of `testIds`. `score` scores `[...TELL_TESTS, {say: "The made-up ICU schedule", want: TELL_SHIFTS.want}]`, so `n` is 27.
- `TELL.md`: in step 1, a shared file may carry `me` (what it is, and that it's only for a shift schedule). A new `### A shift schedule` section after `### callswap`. It has a `json` example `event` in placeholder names that `resultClean` keeps exactly as written: one event per shift, in date order; `t`, `d`, `s`, `e`, `c` and `n` as the spec says; the owner's cells (marks after the name count, a longer name and Days off don't); no `me` gives the note "A shift schedule, but Claude doesn't know your name yet: check a call schedule in Call, then share it again"; `me` not on the schedule gives "A shift schedule with none of your shifts on it". The "Something shared that isn't a call schedule" bullet points to the new section. Keep "Never guess which fellow".
- Copy: `TELL-SETUP.md` says "25 sentences, two made-up call sheets and a made-up ICU schedule", and section 7 lists a shift schedule among what to share. `tell.js` says "The test set: 25 made-up things said, a pair of made-up call sheets and a made-up ICU schedule, ...".

- [ ] **Step 1: Write the failing tests** (in `tell.test.js`)

- `test("the made-up ICU schedule is a whole period in placeholder names, with Quill's three shifts and two decoys")`: 28 days, 2026-12-17 to 2027-01-13; the days where a `day` or `night` cell names Quill (an exact name before any mark) are exactly the three want days; Days off has "Quill" on 2026-12-21; a DAY cell on 2026-12-26 has "Quillan*"; every name, marks dropped, is in a placeholder set; `icu.png` exists in the checkout.
- Update `test("the test set puts the made-up sheets in the inbox with their repository paths")`: 28 items; repo items are hsc, stb and icu, the ICU one `[TELL_SHIFTS.repo, TELL_SHIFTS.at, "image/png"]` with `me: "Quill"`; scores `n: 27`.
- `test("the ICU schedule read right scores right, and a missed shift is a miss")`: run the test set; file the three wanted events for the ICU item, and score `right: 1, done: 1`. On a fresh run, file only two: one miss with `say: "The made-up ICU schedule"`.
- `test("a want's end time has to match")`: `tellScore([{say: "x", want: [{kind: "event", d: "2026-12-20", s: "08:00", e: "17:00"}]}], {0: [{kind: "event", t: "ICU day shift", d: "2026-12-20", s: "08:00", e: "16:00"}]})` has `right: 0`, and with `e: "17:00"` it has `right: 1`.
- Update `test("the cloud task's rules name every kind and field the sender keeps")`: the field list adds `me`, and the words add "A shift schedule". Update `test("the setup steps make the Add to GI Hub shortcut and count the new test set")` to the new count words.

- [ ] **Step 2: Run them and see them fail**

Run: `node --test tools/test/tell.test.js`
Expected: the new and updated tests FAIL (no `TELL_SHIFTS`, no `icu.png`, counts 27/26, no `me` in `TELL.md`).

- [ ] **Step 3: Write `TELL_SHIFTS`, the ops, `TELL.md` and the copy; extend `make.mjs` and draw `icu.png`**

`make.mjs` draws the ICU page in the real layout (title block, the header's lists of people by role, then weekly blocks Monday to Sunday with DAY 0800-1700 rows, NIGHT 1600-0800 rows, DAYS OFF, ATTENDING A, ATTENDING B and POAP) from `TELL_SHIFTS`, beside the two call sheets. Run: `node tools/agenda/test-sheets/make.mjs`.

- [ ] **Step 4: Run the whole suite**

Run: `node --test "tools/test/*.test.js"` and `python -m unittest tools/test/test_ship.py tools/test/test_make_ics.py`
Expected: all PASS.

- [ ] **Step 5: Look at `icu.png`, then commit** `feat(tell): Claude files your shifts from a shared shift schedule; a made-up ICU schedule joins the test set`
