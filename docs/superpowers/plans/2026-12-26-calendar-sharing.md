# Calendar sharing with the iPhone: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, inline (the user has not asked for subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The iPhone's events show in GI Hub's Agenda, and GI Hub's events, calls and reading nights show in the iPhone's Calendar.

**Architecture:** In: a shortcut posts the iPhone's events as text to the sender, which reads them (`tools/agenda/calendar.mjs`), keeps one copy in its Durable Object and hands it to the phone, which keeps them apart from GI Hub's own (`cal-in.js`) and draws them as rows Agenda already knows. Out: the phone writes a calendar file (`cal-out.js`) and the sender stores it with the fingerprint of its address and serves it to whoever has the address.

**Tech Stack:** plain browser JS and CSS, a Cloudflare Worker with one Durable Object, `node --test` with `tools/test/harness.js` and `tools/test/tell-rig.js`.

**Spec:** `docs/superpowers/specs/2026-12-26-calendar-sharing-design.md`.

**Where:** branch `calendar-share`, worktree `..\epa-calendar-share`, cut from `23311f2` (epa-v96).

## Global Constraints

- Nothing is pushed, deployed or shipped. Tests never touch the live sender.
- No calendar address, key, token, email or account id in the repository, a log, a test or a chat: tests make theirs as they run. Invented events only.
- No em-dashes in prose or UI copy; no real names; `epa-v96` stays in `sw.js` and `app.js`; the only `.ics` in the repository stays `call-sample.ics`.
- An iPhone event is never in `Store.state`, `tellHave`, `alertPlan` or the calendar that goes out.
- Everything here is full app only: `cal-in.js` and `cal-out.js` in the fellows' build's `OWNER_ONLY`, styles in one block headed `/* iPhone Calendar`, every use elsewhere behind `!FELLOWS` or `typeof`.
- Nothing under 12 px on Agenda, targets 44 px, no sideways scroll at 390, 393, 402, 430 and 440 px.
- Limits: copy 200,000 bytes and 1000 events, kept 3 days; calendar file 500,000 characters, kept 30 days; names 120 letters.
- Exact copy: `White outlines are events from your iPhone, copied`, `It's from your iPhone, so change it there. GI Hub has it at the next copy.`, `Open Calendar`, `Copy now`, `On call`, `Reading`.

## Review Focus

1. An ordinary week copied in Toronto and opened in Winnipeg, in winter and in summer: every hour right, every all-day event on its date (Task 4).
2. The shortcut run while the iPhone is locked, giving nothing or half its lines: what's shown stays, and Settings says why (Tasks 1, 2, 4).
3. A name with a comma, a semicolon, a line break, an emoji or 200 letters, both ways (Tasks 1, 6).
4. The calendar's address asked for with the old key, no `.ics`, `http`, `HEAD`, or while another write is under way (Task 3).
5. Two quick changes to sharing with no signal between them: the phone and the sender end up agreeing on one address (Task 7).

---

### Task 1: Reading what the shortcut sends

**Files:** Create `tools/agenda/calendar.mjs`; test `tools/test/calendar-worker.test.js`.

**Interfaces produced:** `calendarOf(text, now) → {off, items} | {no}`: `off` minutes from UTC or null; `items` `[{t, s, e, c}]` soonest first, `s` and `e` `"YYYY-MM-DDTHH:MM"`, or both `"YYYY-MM-DD"` for all day (`e` its last day); `no` a sentence saying what's wrong. `isCopy(text) → boolean`: a calendar, not something said. `COPY_BYTES`, `COPY_KEEP`, `FEED_MAX`, `FEED_KEEP`.

- [ ] Tests: five blocks read, with the iPhone's narrow spaces; each way of writing a date (12 and 24 hours, month first, day first, year first, `p.m.`, `Sept.`, a weekday before); `off` at -300, -240, 330 and null at exactly 12:00; all day for 23:59 and for midnight, one day and three; GI Hub's own calendar dropped, the same event in two calendars once, no calendars at all taken; a name of 200 letters cut to 120, one with no name; refused with its own reason: nothing at all, no first line, dates it can't read, an odd number of dates, one name too many, an end before its start, every time noon today, 1001 events. `isCopy` false for anything said, with a date in it too. Watch them fail, code, commit.

### Task 2: Keeping a copy and handing it over

**Files:** Modify `tools/agenda/tell.mjs`, `tools/agenda/worker.mjs`, `tools/agenda/calendar.mjs`; test `tools/test/calendar-worker.test.js`.

**Interfaces:** `POST /calendar` (Shortcut key) answers in plain text; with the phone's token `PUT /calendar` on, `DELETE /calendar` off, `GET /calendar` `{id, at, off, items}` or 404, `DELETE /calendar/<id>` taken; `GET /results` carries `cal: {id?, err?: {at, why}}` while it's on. Storage: `cal` `{on, id?, err?}`, `calCopy`.

- [ ] Tests: refused until it's on; on, kept and handed over once; a newer one replaces it; a refused one changes nothing and says why in `results`, gone after a good one; taken with an old id does nothing; off forgets both; Tell GI Hub off and `DELETE /sub` forget both; gone after 3 days; the Claude key and a stranger refused before anything is read; too long refused; a calendar sent to `/inbox` refused with the address to use, kept nowhere, and no AI asked. Code, commit.

### Task 3: Serving GI Hub's calendar

**Files:** Modify `tools/agenda/tell.mjs`, `tools/agenda/worker.mjs`, `tools/agenda/calendar.mjs`, `tools/agenda/wrangler.toml`; test `tools/test/calendar-worker.test.js`.

**Interfaces:** `PUT /feed` `{h, text}`, `DELETE /feed` (phone's token); `GET` and `HEAD /feed/<43 letters>.ics`. Storage: `feed` `{h, text, at}`.

- [ ] Tests: served as `text/calendar` with `private, no-store`, `nosniff` and no CORS headers; `HEAD` with no body; after a new `h` the old address answers exactly what any unknown path does, as do a wrong one, no `.ics`, a longer one, `http`, `POST`; not a calendar or too long refused and the last one kept; off, `DELETE /sub` and 30 days without an upload forget it; the phone's token is never enough to read it; nothing here writes to the console; `wrangler.toml` has its logs off. Code, commit.

### Task 4: The iPhone's events in GI Hub

**Files:** Create `cal-in.js`; modify `tell.js` (`tellPick`, `tellTurnOff`), `agenda.js` (`agDay`, `agNext`), `index.html`, `sw.js`, `tools/fellows/build.mjs`; test `tools/test/cal-in.test.js`, `copy.test.js`, `fellows-build.test.js`.

**Interfaces produced:** store `gi-cal-in-v1` `{on, id, at, items: [{t, c, s, e} | {t, c, d, d2}], hide: {name: bool}, err}`; `cinOn()`, `cinTake(copy)`, `cinPick(cal)`, `cinRows(iso, own)` → rows of kind `ev` or `all` with `c: "ph"`, `ph: true`, `id: "p<n>"`, `sub` the calendar; `cinTurnOn()`, `cinTurnOff()`, `cinDrop()`, `cinHidden(name)`.

- [ ] Tests with the rig: a copy picked up on opening, confirmed, and there offline afterwards; replaced by the next, a moved one moved, a deleted one gone, this morning's kept; a copy that starts at midnight replaces today whole; Toronto in July opened in Winnipeg, and the same zone across a clock change; all day on its dates; across midnight, to midnight, three days with the middle one on top; hidden calendars; GI Hub's own name and start once, call and reading too; Next takes one with a time, never an all-day one; `Store.state`, the backup, `tellHave` and `alertPlan` unchanged by any of it; off takes them out and tells the sender, without signal says so and stays; Tell GI Hub off drops them. Code, commit.

### Task 5: On screen

**Files:** Modify `agenda-view.js`, `app.js`, `app.css`, `cal-in.js`; test `tools/test/cal-in.test.js`.

**Interfaces:** `cinCapHTML(shown)`, `cinOldHTML()`, `cinSheet`, `cinSheetHTML()`, `ipcDispatch(act, d)` (`ipcopen`, `ipcclose`).

- [ ] Tests: the tag, the time and the calendar in Day, none in 3 days; the marks in Week and Month; a block to midnight ends there; the line under the view only when one is in it, with today's time or the day; the line at the top only after the sender was asked and over a day; the sheet's words and its link, closed by Close, by a tapped reminder, and held against a redraw; a name with `<b>` in it stays words; nothing of it with the feature off, view by view the same as before. Then the styles. Commit.

### Task 6: GI Hub's calendar file

**Files:** Create `cal-out.js`; modify `index.html`, `sw.js`, `tools/fellows/build.mjs`; test `tools/test/cal-out.test.js`.

**Interfaces produced:** `coutList(now, parts) → [{u, t, a, z}]` (`a`, `z`: `YYYYMMDD`, `YYYYMMDDTHHMMSS`, or with `Z`; `z` null with no end); `coutText(list, now) → string`.

- [ ] Tests, read back with `agParseICS`: each kind of event and repeat, days left out, across midnight, days away, 4 weeks back to 12 months on; calls whole and in UTC, `On call` with no name or number in the file; `Reading` on the nights the plan has; each switch; to-dos, details, work hours and iPhone events nowhere in it; commas, semicolons, a line break, an emoji folded whole; every line 75 bytes at most, CRLF, no `VALARM`; the same list gives the same text; a daily event a year long and 2000 events stop under the limit. Code, commit.

### Task 7: Sending it

**Files:** Modify `cal-out.js`, `remind.js` (`remindAfterRender`), `alerts.js` (`alertsDisconnect`); test `tools/test/cal-out.test.js`.

**Interfaces produced:** store `gi-cal-out-v1` `{on, key, parts: {ev, call, read}, sig, at, live}` (`live`: the last four letters of the address the sender last took); `coutOn()`, `coutAddr()`, `coutSync()`, `coutTurnOn()`, `coutTurnOff()`, `coutNew()`, `coutPart(k)`.

- [ ] Tests with the rig: on, the address serves what the phone has; nothing sent before it's on; a change goes at once, nothing goes twice, a day later it goes again; a new address stops the old one; with no signal the old one still answers, the phone says so, and the next try settles on the new one; off, and reminders off, drop it or say why not and stay on; a call and a reading night turned off are gone from it; the key only in its own store, never in the backup. Code, commit.

### Task 8: Settings

**Files:** Create nothing; modify `cal-in.js`, `cal-out.js`, `settings.js`, `app.css`; test `tools/test/cal-in.test.js`, `tools/test/cal-out.test.js`.

- [ ] Tests: the group after Tell GI Hub, each half's words off, waiting, on and failed; what's needed first; a switch for each calendar with holidays off; the three switches before Turn on; Copy for both addresses, shown whole on a phone that can't copy; the secret one never on the page otherwise. Code, styles, commit.

### Task 9: Words for the user and the next session

**Files:** Modify `tools/agenda/TELL-SETUP.md`, `CLAUDE.md`, `docs/APP-BRIEF.md`; `tools/test/copy.test.js` where it lists files.

- [ ] TELL-SETUP: section 4's shorter pop-up steps (no Set Variable, no If Good, `contains`), a section on calendar sharing both ways, and what to look at when it's off. The rest: files, storage and addresses. Commit.

### Task 10: Prove it

- [ ] All JavaScript and Python tests, the sender's dry run, the fellows' build made and compared with the one before.
- [ ] Every view at five widths with iPhone events on a full day, on the built app; the sheets and Settings; before and after with the feature off, to the pixel.
- [ ] Time: a redraw of Month with 1000 iPhone events, and one with nothing changed.
- [ ] A review of the whole branch against this plan and the spec (a self-review: no subagent). One pass of fixes, each with a test.
- [ ] A private page of the built app, and one of the shortcut's cards. Notes and memory.
