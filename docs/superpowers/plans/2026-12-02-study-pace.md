# Study pace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Study reads a fixed number of pages a night (default 3) every night but Thursday, a missed night moves a finish date instead of piling up, and reading carries on past June 2027 until the book is done.

**Architecture:** The plan math stays pure in `study.js`: a fixed share from the bookmark, a forward walk of the nights ahead (`studyAhead`), and a finish date that thins nights past the known call schedule (`studyFinish`). `study-view.js` shows the finish date on Tonight and a new Plan tab (Up next, Finish line with a 2 to 5 switch, question months). `alerts.js` and `agenda.js` drop their Year 1 limits.

**Tech Stack:** Classic browser scripts sharing one global scope, no build; tests with `node --test` through `tools/test/harness.js` (`load`, `click`, `html`, `saved`, `val`, `run`).

**Spec:** `docs/superpowers/specs/2026-12-02-study-pace-design.md`

## Global Constraints

- No real names in code, tests, fixtures or commits. No em-dashes in UI copy (copy.test.js checks); page ranges keep their en-dash ("35–37").
- Study never shows in the fellows' edition: touch no fellows code.
- No version bump on this branch (`tools/ship.py` bumps at ship time).
- Every task ends with `node --test "tools/test/*.test.js"` all passing.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Pages a night: 2, 3, 4 or 5 (`STUDY_PERS`), default 3 (`STUDY_PER`). Reading nights: every night but Thursday.
- Unknown call guess: `STUDY_CALL_GUESS = 5 / 24` (about 5 call nights in a block's 24 non-Thursday nights).
- Exact copy: hero footer `39 of 460 pages` + `Finish Jul 3`; Plan headings `Up next` (aside `3 a night`), `Finish line`; Up next note `In book order. Tap a chapter to set where you stopped.`; pause note `Paused nights move the finish date. Nothing piles up.`; Tonight footer sentence `Reading nights are every night but Thursday; call nights are skipped. Reading extra on any night moves the finish date up.`

## Review Focus

1. Every phone today has a saved study with no `per`: it must read 3 a night and back up without inventing a field (Task 2 backup test).
2. The book fully read: hero, Finish line, Up next and the reminders must show Done or nothing, never "Finish undefined" (Task 2 complete test, Task 3 alerts test).
3. No call shifts at all (call cleared): the finish date still comes out, thinned by the guess (Task 1 finish test b).
4. Tonight is Thursday or a call night: the footer still gives the finish, Up next's first row names the next reading night, not "Tonight" (Task 2 night-off test).
5. July 2027 on (past Block 13): Study, the Nights header, the Agenda row and the 20:00 reminder keep working (Task 3 tests).

---

### Task 1: The pace model

Fixed pages a night, every night but Thursday, no end date, the walk ahead and the finish date; Tonight's footer shows the finish; nothing is "ahead", "behind" or "missed".

**Files:**
- Modify: `study.js` (constants at the top; `studyNightKind`, `studyNextNight`, `studyBlockOf`, `studyShare`, `studyTonight`, `studyNights`, `studyWeekRead`, `studyBriefNights`; delete `studyPlanDelta`; add `studyPer`, `studyAhead`, `studyCallHorizon`, `studyFinish`)
- Modify: `study-view.js` (`STUDY_WHY`, `studyDeltaLabel` deleted, `studyDueTonight`, `studyHeroHTML` footer and its ahead branch, `studyBookHTML`'s `tn`, `studyPauseHTML` note, `viewStudy` footer note, `studyCardHTML` ahead branch and STUDY_LAST check)
- Test: `tools/test/study.test.js`, `tools/test/study-ui.test.js`, `tools/test/remind.test.js`, `tools/test/studyq.test.js`

**Interfaces:**
- Produces:
  - `STUDY_NIGHTS = [0, 1, 2, 3, 5, 6]`, `STUDY_PER = 3`, `STUDY_PERS = [2, 3, 4, 5]`, `STUDY_CALL_GUESS = 5 / 24`
  - `studyPer(st) -> number`: `st.per` when it is in STUDY_PERS, else STUDY_PER (st may be null)
  - `studyShare(cursor, per) -> {from, to} | null`: `studySnap(cursor, min(per, total - cursor))`, null once the book is read
  - `studyBlockOf(day) -> number`: 4 before STUDY_START, else the 28-day block counted from YEAR1_START with no upper limit (14 is Jul 1 to Jul 28, 2027)
  - `studyTonight(...)` as before minus `ahead`; `keep` only on nights off
  - `studyAhead(day, st, stretches, opts = {}) -> [{day: Date, from, to}]`: opts `{per, until, thin}`
  - `studyCallHorizon(stretches) -> {end: Date | null, lost: number | null, rate: number}`
  - `studyFinish(day, st, stretches, per) -> null | {date: Date, nights: [{day, from, to}]}`
  - `studyNights` states: `done | extra | past | today | future` (no `missed`)

- [ ] **Step 1: Rewrite the study.test.js tests the new pace changes, and add the new ones**

Change (old test name → new test and assertions):
- "reading nights: Mon, Tue, Wed, Fri from 30 Sep" → "reading nights: every night but Thursday, from 30 Sep, with no end date": `before` 2026-09-29; `read` 09-30, 10-02, 10-03, 10-04, 10-05, 2027-07-02, 2028-01-04; `thu` 10-01.
- "Block 4 has 13 reading nights from 30 Sep" → 19.
- "the first night: 52 pages ..." → "the first night is 3 pages, pp. 35–37": `[t.from, t.to, t.n]` = `[0, 3, 3]`, `studyPP(0, 3)` = `"35–37"`, `t.done` false, `t.next.from` 3.
- "before the start, the card previews Wednesday": next `[0, 3]`.
- "done once the bookmark reaches the end of tonight": `[t.from, t.to]` = `[0, 3]` (rest unchanged).
- "unfinished pages carry into the next block" → "after a break, tonight is still 3 pages from the bookmark": `tonight("2026-12-02", {"2026-10-19": 39})` gives `[39, 42, 3]` and `studyPP(39, 42)` = `"83–85"`.
- "the last night of a block is capped at 10 pages" → "tonight is the saved pages a night": with extra `{per: 5}` → `[39, 44]`; `{per: 2}` → `[39, 41]`.
- Delete "ahead: ..." and "plan delta: ...".
- "the nights grid: the block in Monday-to-Sunday weeks ..." keeps its length, first/last keys and `out` keys; then: Wed 30 Sep `state` "today", `pages` 3; Thu 1 Oct `pages` 0; every block reading night has `pages` between 2 and 4 and its `run[0]` equals the previous reading night's `run[1]`; Fri 23 Oct is `read`, `future`, `pages > 0`.
- "last week's reading runs Monday to Sunday ...": `last.planned` 18 (six reading nights, 12 to 18 Oct, at 3).
- "a week across two blocks ..." → "a week's plan is pages a night times its reading nights": week of Mon 19 Oct with a call night Tue 20 Oct (`[{s: H("2026-10-20", 17), e: H("2026-10-21", 8)}]`) → `planned` 15; with `{per: 4}` → 20; week of 21 Sep → 0; week of 4 Jan 2027 with `{"2027-01-01": 460}` → 0.
- "the nights grid marks done, missed and extra" → "... done, extra and past": `by("2026-10-02")` = "past".
- "the brief writes out tonight and 13 days after": `b[0].pp` "35–37"; add `b[2].pp` "35–37" and `b[3].kind` "read" (a night not read leaves the same pages; Saturday reads).
- "the brief names Yamada ...": `b[0].pp` "466–468".

Add:
```js
test("pages a night: the saved 2 to 5, else 3", () => {
  assert.deepEqual([v("studyPer({per: 4})"), v("studyPer({per: 2})"), v("studyPer({per: 9})"), v("studyPer({})"), v("studyPer(null)")], [4, 2, 3, 3, 3]);
  assert.deepEqual(v("studyShare(458, 3)"), {from: 458, to: 460});
  assert.equal(v("studyShare(460, 3)"), null);
});
test("the block for a day runs on past Year 1", () => {
  assert.deepEqual([v(`studyBlockOf(${D("2026-09-28")})`), v(`studyBlockOf(${D("2026-12-02")})`), v(`studyBlockOf(${D("2027-07-02")})`)], [4, 6, 14]);
});
// Call on Tue 8 Dec 2026, 17:00 to 08:00.
const DEC8 = `[{s: ${H("2026-12-08", 17)}, e: ${H("2026-12-09", 8)}}]`;
test("the nights ahead: tonight unless it's read, then each reading night, call nights skipped", () => {
  const keys = a => a.map(n => [v(`fmtDate(new Date(${JSON.stringify(n.day)}))`), n.from, n.to]);
  const a = v(`studyAhead(${D("2026-12-02")}, ${st({"2026-10-19": 39})}, ${DEC8}, {until: ${D("2026-12-09")}})`);
  assert.deepEqual(keys(a), [["2026-12-02", 39, 42], ["2026-12-04", 42, 45], ["2026-12-05", 45, 48], ["2026-12-06", 48, 52],
    ["2026-12-07", 52, 55], ["2026-12-09", 55, 58]]);
  const read = v(`studyAhead(${D("2026-12-02")}, ${st({"2026-10-19": 39, "2026-12-02": 42})}, ${DEC8}, {until: ${D("2026-12-04")}})`);
  assert.deepEqual(keys(read), [["2026-12-04", 42, 45]]);
  const part = v(`studyAhead(${D("2026-12-02")}, ${st({"2026-10-19": 39, "2026-12-02": 40})}, ${DEC8}, {until: ${D("2026-12-04")}})`);
  assert.deepEqual(keys(part), [["2026-12-02", 39, 42], ["2026-12-04", 42, 45]]);
});
test("the call schedule GI Hub knows runs to the end of the last block with call", () => {
  const nights = ["2026-11-25", "2026-11-30", "2026-12-08", "2026-12-14", "2026-12-16"].map(d => `{s: ${H(d, 17)}, e: ${H(d, 17)} + 15 * 3600000}`);
  const h = v(`(() => { const h = studyCallHorizon([${nights}]); return {end: fmtDate(h.end), lost: h.lost, rate: h.rate}; })()`);
  assert.deepEqual(h, {end: "2026-12-16", lost: 5, rate: 5 / 24});
  assert.deepEqual(v("studyCallHorizon([])"), {end: null, lost: null, rate: 5 / 24});
});
test("finish: the last reading night, allowing for call past the schedule GI Hub knows", () => {
  const fin = (log, str, per) => v(`(() => { const f = studyFinish(${D("2027-03-01")}, ${st(log)}, ${str}${per ? ", " + per : ""});
    return f && {date: fmtDate(f.date), n: f.nights.length}; })()`);
  // A day shift on Sat 13 Mar (not a night): the schedule runs to Block 10's end with no call nights.
  const day = `[{s: ${H("2027-03-13", 8)}, e: ${H("2027-03-13", 17)}}]`;
  assert.deepEqual(fin({"2027-02-28": 454}, day), {date: "2027-03-02", n: 2});
  assert.deepEqual(fin({"2027-02-28": 454}, day, 5), {date: "2027-03-01", n: 1});
  // No call known: after tonight, nights count at 19/24 (skip Tue, read Wed, Fri, Sat).
  assert.deepEqual(fin({"2027-02-28": 448}, "[]"), {date: "2027-03-06", n: 4});
  assert.equal(fin({"2027-02-28": 460}, "[]"), null);
});
```

- [ ] **Step 2: Rewrite the pinned UI and notification values, and add the footer and grid tests**

`tools/test/study-ui.test.js`: `35–38` → `35–37` (first night, before-the-start preview, Week card); Done saves `{"2026-09-30": 3}` and toasts `Done · through Mayo p. 37`; the off night offers `I read pp. 38–40`; "a night across four readings" becomes "a night across three readings ..." with `{per: 5}` and log `{"2026-10-16": 33, "2026-10-19": 36}` on 2026-10-19 and no pause: hero `Stop 3 of 3 · Yamada 123` / `PEG: Complications`, `pp.` `2471–2473`, `3 pages · Yamada PDF 2540–2542`, pits `["tn", "tn", "tn"]`, `<span>Tonight</span><span>6 pages</span>`, stops `done | Yamada 59 | Short Bowel Syndrome | 1181`, `done | Yamada 123 | PEG: Selection and Preparation | 2462–2463`, `cur | Yamada 123 | PEG: Complications | 2471–2473`, button `Done · through Yamada p. 2473`, Week card `<b>pp. 2471–2473</b><span class="sc-sub">Stop 3 of 3 · Yamada 123 · PEG: Complications</span>`; the two-book night: second stop `463–464`, `<span>3 pages</span>`, `Done · through Yamada p. 464`; the Yamada night: `466–468`, `3 pages · Yamada PDF 543–545`; halfway: pits `["lit", "lit", "tn"]`, `3 pages · Mayo PDF 50–52 · <span class="flu">read to p. 36</span>`.

Add:
```js
test("Tonight's footer gives the book and the finish date, never ahead or behind", () => {
  const html = study("2026-12-02", withStudy({"2026-10-19": 39})).html();
  assert.match(html, /<div class="ov mono sm-foot"><span>39 of 460 pages<\/span><span class="ok">Finish [A-Z][a-z]{2} \d{1,2}<\/span><\/div>/);
  assert.doesNotMatch(html, /behind|ahead|On plan/);
  assert.match(html, /Reading nights are every night but Thursday; call nights are skipped\. Reading extra on any night moves the finish date up\./);
});
test("a night not read is just past in the grid", () => {
  const html = study("2026-10-05", withStudy({"2026-09-30": 3})).html();
  assert.doesNotMatch(html, /s-missed/);
  assert.match(html, /<div class="ng k-read s-past[^"]*" title="Fri 2 Oct">/);
});
```

`tools/test/remind.test.js`: `Tonight: pp. 35–37`, body `Mayo 3 · Esophageal Motility. 3 pages.`; Yamada `Tonight: Yamada pp. 466–468`, body `Yamada 23 · Nutrition Support. 3 pages.`
`tools/test/studyq.test.js`: `Read pp. 35–37 first`, quiz key `"0-3"`, reminder body `Mayo 3 · Esophageal Motility. 3 pages, then 2 questions.`, the Yamada comment `466-468`.

- [ ] **Step 3: Run the suite to see the new tests fail**

Run: `node --test "tools/test/*.test.js" 2>&1 | tail -40`
Expected: FAIL in study.test.js, study-ui.test.js, remind.test.js, studyq.test.js (e.g. `studyPer is not defined`, `35–38` vs `35–37`); every other file passes.

- [ ] **Step 4: Implement the model in study.js**

- Constants as in Interfaces; delete STUDY_CAP. `studyNightKind` loses the `after` branch (STUDY_LAST stays declared until Task 2 removes the old Finish card). `studyNextNight` drops its STUDY_LAST bound (60 days stays).
- `studyShare(cursor, per)`, `studyPer(st)`, `studyBlockOf(day)` as in Interfaces (`Math.floor((midnight(day) - YEAR1_START) / (28 days)) + 1`, at least 4).
- `studyTonight`: tonight's share is `studyShare(c0, studyPer(s))`; delete `ahead`; `next` uses `studyShare(from, per)`; a night off keeps `keep = next pages, else studyKeepGoing(now)`.
- `studyAhead(day, st, stretches, opts)`: per = `opts.per || studyPer(st)`; nothing once read. Tonight first when it is a reading night: `c0 = min(cursorBefore(today), now)`, `to = studySnap(c0, min(per, total - c0)).to`, pushed as `{day, from: c0, to}` only when `now < to`. Then each day after, up to 1500 days, `until` included, while pages are left: skip unless `studyNightKind` is `read`; with `opts.thin`, a night after the horizon's end (every night after tonight when `end` is null) adds `1 - rate` credit and reads only when credit reaches 1 (compare with `>= 1 - 1e-9`, then subtract 1); a read pushes `{day, from: c, to: studySnap(c, min(per, total - c)).to}`.
- `studyCallHorizon(stretches)`: none → `{end: null, lost: null, rate: STUDY_CALL_GUESS}`; else the block of the last stretch's start (`studyBlockOf`), count its non-Thursday days and those `studyCallNight` → `{end: blockEnd(b), lost, rate: lost / possible}`.
- `studyFinish(day, st, stretches, per)`: null when read; else `nights = studyAhead(day, st, stretches, {per, thin: true})` and `date` = the last night's day.
- `studyNights`: today's cell keeps `pages = t.kind === "read" ? t.n : 0` and `run = [t.from, t.to]`; future cells take their `{from, to}` from `studyAhead(day, s, stretches, {until: last})` by date key; a past reading night not read is `past`.
- `studyWeekRead(mon, st, stretches)`: `planned = min(studyPer(s) * studyCountNights(mon, sun, stretches, s.pauses), total - cursorBefore(mon))`, at least 0.
- `studyBriefNights`: a future reading night is `studyShare(now, per)` (the same pages until they're read); delete the `ahead` kind.
- Delete `studyPlanDelta`.

- [ ] **Step 5: Update study-view.js**

- `STUDY_WHY` loses `after`. Delete `studyDeltaLabel`. `studyDueTonight`: `t.kind === "read" && !t.done`.
- `studyHeroHTML`: delete the `t.ahead` branch; the footer, unless complete, is `<span>${t.now} of ${S.total} pages</span><span class="ok">Finish ${MONTHS[m]} ${d}</span>` from `studyFinish(today, s, str)`.
- `studyBookHTML`: `tn = t.kind === "read" && !t.done ? t : null`. `studyCardHTML`: drop the `after`/STUDY_LAST line and the ahead branch.
- `studyPauseHTML` note and `viewStudy`'s reading-nights sentence: the exact copy in Global Constraints.

- [ ] **Step 6: Run the suite**

Run: `node --test "tools/test/*.test.js" 2>&1 | tail -15`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add study.js study-view.js tools/test/study.test.js tools/test/study-ui.test.js tools/test/remind.test.js tools/test/studyq.test.js
git commit -m "feat(study): 3 pages a night every night but Thursday, and a finish date instead of catch-up"
```

### Task 2: Plan tab and the pages-a-night switch

**Files:**
- Modify: `app.js` (Store normalizer keeps `per`; `setStudyPer`)
- Modify: `study.js` (delete `studyPace`, STUDY_LAST)
- Modify: `study-view.js` (`studyNextHTML` replaces `studyBlockHTML` in `viewStudy`; new `studyFinishHTML`; `studyQuestionsHTML` months; `studyDispatch` `studyper`)
- Modify: `app.css` (switch styles after `.studyfin` rules; delete the three `.ng.s-missed` rules)
- Test: `tools/test/study-ui.test.js`, `tools/test/study.test.js` (delete the pace test)

**Interfaces:**
- Consumes: `studyPer`, `studyAhead`, `studyFinish`, `studyCallHorizon`, `STUDY_PERS` (Task 1)
- Produces: `Store.setStudyPer(n)` (keeps 2 to 5, saves); `study.per` survives load, backup and import; action `studyper` with `data-n`

- [ ] **Step 1: Write the failing tests (study-ui.test.js)**

```js
const plan = (today, st) => { const h = study(today, st); h.click("studytab", {tab: "p"}); return h; };
test("Plan: Up next lists the next chapters in book order, with the night each starts", () => {
  const html = plan("2026-12-02", withStudy({"2026-10-19": 39})).html();
  const rows = [...html.matchAll(/<button class="chrow[^"]*" data-action="studystop" data-id="([^"]+)">.*?<span class="chp mono">([^<]*)<\/span><\/button>/g)].map(m => [m[1], m[2]]);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.slice(0, 2), [["c7", "Tonight"], ["c8", "Mon 7 Dec"]]);
  assert.match(html, /<h2>Up next<\/h2><span class="mono">3 a night<\/span>/);
  assert.match(html, /In book order\. Tap a chapter to set where you stopped\./);
  assert.doesNotMatch(html, /from Block \d/);
});
test("Finish line: the date at your pages a night, and a 2 to 5 switch with each date", () => {
  const h = plan("2027-03-01", withStudy({"2027-02-28": 448}));
  let html = h.html();
  assert.match(html, /Done by<\/div><div class="fin-val ok">Mar 6, 2027<\/div>/);
  assert.match(html, /<div class="fin-val">12<\/div><div class="fin-note">4 reading nights<\/div>/);
  const opts = [...html.matchAll(/data-action="studyper" data-n="(\d)"[^>]*><b>\d<\/b><span class="pd mono">([^<]*)<\/span>/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(opts, [["2", "Mar 9"], ["3", "Mar 6"], ["4", "Mar 5"], ["5", "Mar 5"]]);
  h.click("studyper", {n: "4"});
  assert.equal(h.saved().study.per, 4);
  assert.match(h.html(), /fin-val ok">Mar 5, 2027</);
  h.click("studytab", {tab: "t"});
  assert.match(h.html(), /<b>412–415<\/b>/);
});
test("Questions show the month each set comes up", () => {
  const html = plan("2026-12-02", withStudy({"2026-10-19": 39})).html();
  assert.match(html, /Small Bowel and Nutrition<\/span><span class="mono qdue">8 · Dec<\/span>/);
  assert.doesNotMatch(html, /qdue">\d+ · Blk/);
});
test("a night off still gives the finish, and Up next starts on the next reading night", () => {
  const h = study("2026-12-03", withStudy({"2026-10-19": 39}));
  assert.match(h.html(), /<span class="ok">Finish [A-Z][a-z]{2} \d{1,2}<\/span>/);
  h.click("studytab", {tab: "p"});
  assert.match(h.html(), /data-id="c7">.*?<span class="chp mono">Fri 4 Dec<\/span>/);
});
test("the book read: the Finish line says Done, with no switch", () => {
  const html = plan("2027-05-20", withStudy({"2027-05-19": 460})).html();
  assert.match(html, /<h2>Finish line<\/h2>/);
  assert.match(html, /fin-val ok">Done</);
  assert.doesNotMatch(html, /data-action="studyper"/);
});
```

And in "study rides in the backup ...", after the existing asserts:
```js
  const per = n => JSON.stringify({v: 1, obs: {}, lines: {}, study: {log: {}, q: {}, pauses: [], per: n}});
  h.val(`Store.importJSON(${JSON.stringify(per(4))}).ok`);
  assert.equal(h.saved().study.per, 4);
  h.val(`Store.importJSON(${JSON.stringify(per(9))}).ok`);
  assert.equal("per" in h.saved().study, false);
```
Delete study.test.js "pace needs a week; ...".

- [ ] **Step 2: Run to see them fail**

Run: `node --test tools/test/study-ui.test.js 2>&1 | tail -30`
Expected: FAIL on the five new tests and the backup test (no Up next, no switch, `per` dropped).

- [ ] **Step 3: Implement**

- `app.js`: the normalizer adds `per` only when `STUDY_PERS.includes(sd.per)`; `setStudyPer(n)` sets it when valid and saves.
- `study-view.js`:
  - `studyNextHTML(st)`: the first item whose end is past the bookmark and the 7 after it (8 rows, `chrow`, the first with ` now`, `data-action="studystop" data-id`), a progress bar of pages read, and `chp` = `Tonight` when the night that reads the item's first unread page (`studyAhead(today, s, str)`, by `from <= i < to`) is today, else `studyDay(night)`. Heading and note as in Global Constraints. `viewStudy` calls it where it called `studyBlockHTML`; delete `studyBlockHTML`.
  - `studyFinishHTML(st)`: complete → `fin-val ok` "Done" only. Else, with `f = studyFinish(today, s, str, n)` for each n in STUDY_PERS: `Done by` = `${Mon} ${d}, ${yyyy}` and `${Day} · at ${per} a night`; `Pages left` = pages left and `${f.nights.length} reading nights`; label `Pages a night` and `<div class="segtabs four perctl" role="group" aria-label="Pages a night">` with a button per n: `class="on"` when chosen, `data-action="studyper" data-n="${n}" aria-pressed`, `<b>${n}</b><span class="pd mono">${Mon d}</span>`; Plan and Pace lanes from Sep 30 to 24 days after the later of the finish and STUDY_END (`Plan` to Jun 2, `Pace` to the finish), today line, axis `Sep 30`, `Today` (only when more than 26% in and 16% short of Jun 2), `Jun 2`; note: `Thursdays, call nights and pauses are off. ` + (horizon end ? `Past your call schedule (to ${Mon d}), it allows for ${lost} call night(s) a block. ` : `With no call schedule yet, it allows for about 5 call nights a block. `) + `A missed night moves this date; it never adds pages to tonight.`
  - `studyQuestionsHTML`: an unread set shows `${sec.q} · ${Mon}` from the night in `studyFinish(today, s, str)` that reads its first page.
  - `studyDispatch`: `studyper` → `Store.setStudyPer(+d.n)`.
- `study.js`: delete `studyPace` and STUDY_LAST.
- `app.css`: the switch rules from the draft (`.perlbl`, `.perctl`, `.perctl button`, `b`, `.pd`, `.on .pd`, `.studyfin .lanes`); delete `.ng.s-missed`.

- [ ] **Step 4: Run the suite**

Run: `node --test "tools/test/*.test.js" 2>&1 | tail -15`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add app.js app.css study.js study-view.js tools/test/study.test.js tools/test/study-ui.test.js
git commit -m "feat(study): Plan shows Up next, the finish date and a 2 to 5 pages-a-night switch"
```

### Task 3: Reading past Year 1

**Files:**
- Modify: `alerts.js:68`, `agenda.js:454`, `study-view.js` (`studyNightsHTML` block and header, `studyHeroHTML` week label)
- Modify: `docs/APP-BRIEF.md` (the Study section: nights, pace, finish date)
- Test: `tools/test/alerts.test.js`, `tools/test/agenda.test.js`, `tools/test/study-ui.test.js`

**Interfaces:**
- Consumes: `studyBlockOf` past Year 1, `studyCursorNow`, `studySeq` (Task 1)

- [ ] **Step 1: Write the failing tests**

alerts.test.js: the second half of "no 20:00 reading reminder on a night you're on call, and none after the plan's last day" becomes its own test:
```js
test("reading reminders run past June until the book is read", () => {
  const at0 = (log) => { const h = load({today: "2027-05-31", state: state({}, {study: {log, q: {}, pauses: []}})}); h.setNow("2027-05-31T07:00"); return h; };
  const days = planOf(at0({}), ["study"]).map(a => a[1].slice(0, 10));
  assert.deepEqual(days.slice(0, 6), ["2027-05-31", "2027-06-01", "2027-06-02", "2027-06-04", "2027-06-05", "2027-06-06"]);
  assert.ok(days.includes("2027-07-02"));
  assert.deepEqual(planOf(at0({"2027-05-30": 460}), ["study"]), []);
});
```
(Rename the remaining first half "no 20:00 reading reminder on a night you're on call".)

agenda.test.js:
```js
test("a reading night past Year 1 still has its pages", () => {
  const h = load({today: "2027-07-02", state: state({}, {study: {log: {"2027-06-30": 400}, q: {}, pauses: []}})});
  const read = rows(h, "2027-07-02").find(x => x.k === "read");
  assert.equal(read.from, "20:00");
  assert.match(read.t, /pp?\. \d/);
});
```

study-ui.test.js:
```js
test("past Year 1 the nights grid is named by its dates", () => {
  const html = study("2027-07-02", withStudy({"2027-06-30": 400})).html();
  assert.match(html, /<h2>Nights<\/h2><span class="mono">Jul 1 – Jul 28<\/span>/);
  assert.doesNotMatch(html, /Block 1[34]|Year 1/);
  assert.equal((html.match(/class="ng /g) || []).length, 35);
});
```

- [ ] **Step 2: Run to see them fail**

Run: `node --test tools/test/alerts.test.js tools/test/agenda.test.js tools/test/study-ui.test.js 2>&1 | tail -30`
Expected: FAIL: reminders stop on Jun 2, no read row on 2 Jul 2027, the grid shows Block 13.

- [ ] **Step 3: Implement**

- `alerts.js`: a reading night gets its 20:00 reminder while `studyCursorNow(study.log) < studySeq().total`, with no STUDY_END check.
- `agenda.js`: `studyNights(b, ...)` without `Math.min(13, b)`.
- `study-view.js`: `studyNightsHTML` uses `b = t.block` (at least 4) and the header `b <= 13 ? "Block ${b} · ${blockDates(b)}" : blockDates(b)`; the hero's week label is empty when `blockFor(today)` is null (not "Year 1").
- `docs/APP-BRIEF.md`: the Study paragraph says pages a night (2 to 5, default 3), every night but Thursday, call nights and pauses off, the finish date and the switch, and that reading runs until the book is done.

- [ ] **Step 4: Run the suite**

Run: `node --test "tools/test/*.test.js" 2>&1 | tail -15`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add alerts.js agenda.js study-view.js docs/APP-BRIEF.md tools/test/alerts.test.js tools/test/agenda.test.js tools/test/study-ui.test.js
git commit -m "feat(study): reading, its reminder and the Agenda row carry on past June until the book is done"
```
