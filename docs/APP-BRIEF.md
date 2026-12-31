# GI Hub: app brief

A short description of this app for another fellow (or their Claude) to compare it with their own.

- Code: https://github.com/LethalNifty/epa-tracker (public; no personal data in it, see Privacy)
- Live: https://lethalnifty.github.io/epa-tracker (opens empty on a new phone; anything entered stays on that phone)

## What it is

A one-person iPhone web app for an adult GI fellow in Royal College Competence by Design. It's added to the home screen and works offline. It has no accounts and no server. It does five things:

- tracks EPA observations against the Royal College requirements
- plans each week around them
- runs a board-study reading plan
- logs scopes
- keeps guidelines and the local biopsy protocol one tap away

## The tabs

**Week (home):**
- the block and week ("Block 4 · Week 3 of 4")
- a "monitor" at the top with the current stage's progress dial, and when the last weeks' pace would finish against June 30
- what comes first under it follows the day: What to ask for in the daytime, tonight's reading on a reading-night evening, the Call card on a call afternoon
- What to ask for: pick where you are (follow-ups, new patients, scopes, ward and call) for the EPAs and checklist lines that suit it; it remembers where you were on each weekday and picks Ward and call during a call shift; before you pick, it lists the cases this week still needs
- this week's EPAs to aim for, from a coach that recalculates the block plan from what's logged
- tonight's reading
- the next call shift and who's on at each site
- a weekly recap
- a list of forms still pending in Entrada after 14+ days, so you can chase them; a spare form (one an EPA no longer needs) is shown but not counted
- a form that comes back below the mark (3/5 or lower) is marked Not achieved: it stays on its EPA's page, greyed and apart, never counts, and still tells its assessor's turnaround
- Next: your next event in Agenda this week, one line that opens it
- a gear for Settings: the version (and whether this phone has the live one, with Update now if not), backup export and import, patient age range for the procedure log (off unless switched on, or turned on by importing a log that has ages), reminders, Tell GI Hub and the iPhone's Calendar

**Agenda (calendar):**
- the title is the day, the days of the week or the month shown, with its block over it; Today is a button only when that's somewhere else; + Add is at the top right, and both move into the bar at the top once the page scrolls
- Day: the week's dates from Monday, each with marks for what's on it; what has the whole day (all-day events, Manitoba's holidays) and the day's to-dos, each with a tick (one tap is done, with Undo; tapped again, not done); then its hours drawn to scale (07:00 to 22:00, wider for anything earlier or later): work hours from your usual week named for the rotation and call as bands, your events and the night's reading as blocks as long as they last, a line at now; tap an empty hour for a new event there
- today's hours start just before now, with the ones gone by in one row that names what was in them and opens them; other days start in the morning, and a night shift's last hours don't open the next day (or the week) at midnight
- Week: 7 days from Monday as a list, every name in full, each day with a strip of its hours (morning, afternoon, evening); or 3 days' hours side by side from the chosen one; a day opens with a tap
- Month: five months to pick from, then a Monday-first grid of dates, each with a dot for each thing (three at most) and a bar for call and all-day events; the chosen day's rows under it, then what's later in the month by name
- an arrow at each end of the row goes back and on, a week at a time in Day; pink is now and today, purple what you've chosen; colours by kind: call in blue stripes, reading an amber outline, holidays red, to-dos an outline, work hours grey
- + Add: a new event, or a to-do or note from the switch at the top of its sheet (Event | To-do | Note), which also changes what an open one is
- your own events: timed, all day, over several days or past midnight, repeating weekly, every 2 weeks, monthly or yearly, until a day or not (Tell GI Hub also hears daily, "every Tuesday and Thursday" and "the first Thursday of every month"), with a note and a colour (Work, Personal by default, Social or Travel; Tell GI Hub picks it from what was said); add, edit and delete with Undo
- I'm away: a switch on an all-day event; those days have no work hours, no weekly EPA reminder and no reading (nights off, so the finish date moves), and say so; call, events and to-dos still show and still remind
- Add from file: an invite or calendar export (.ics), times converted from the sender's zone; a GI call file goes to Call
- your usual week: work blocks per day (Thursday half day), shown in each view; none on a day the hospitals keep as a holiday
- alerts for your events: 19:00 the evening before (one notification lists the day) and 30 minutes before unless you pick others, up to eight per event: 30 min, 1 hour, Day of, Day before, 1 week, 2 weeks or 1 month before, each one a day or more before at its own time (19:00 unless changed, Day of 07:00); a line under the chips says when each goes; an all-day event gets only those a day or more before; Tell GI Hub hears "remind me two weeks before and the day before"
- to-dos: a day and time, once or repeating (each time ticked on its own day); at that time one notification asks whether it's done (Done, Tomorrow or Drop it), and Week asks too for the rest of that day; one never answered stays on its day in Agenda, unasked
- Notes: things to keep that aren't on a day yet, each one tap from becoming an event or a to-do
- the iPhone's own events (full app only, off until turned on): email invites and shared calendars as white outlines, to look at and never to change; a shortcut copies the next 90 days over when Calendar or Mail is opened or closed and once a morning, and each calendar has a switch in Settings
- GI Hub's calendar in the iPhone's (full app only, off until turned on): events, call as On call and reading nights as Reading, a year ahead, read-only, at a secret address the iPhone subscribes to; New address stops the old one
- Tell GI Hub (full app only): say it to a Back Tap shortcut or type it on the + (Tell), and in a second or two it says what it made: events, to-dos, notes, and moves and cancels of what's there, with Good, Say a change and Undo (what else was said goes in its details), or a question when something's missing or two things have that name; pearls, ideas, scope cases, call swaps and anything it can't place go to Claude's cloud task, which files them in a few minutes, as it does a picture, PDF or spreadsheet shared to Add to GI Hub (the call schedule straight from email, a texted swap as a screenshot); a Just added card at the top of Week and Agenda shows each thing, with Fix and Right (Undo on a change); a revised shift schedule changes the hours and names of the shifts it has, and the notification says what's new, changed or the same; a call schedule or swap waits for a check before it changes Call

**EPAs:**
- the Checklist: every EPA by stage (Transition to Discipline, Foundations, Core, Transition to Practice) by short name, with a ring and approved and pending against the required count; each EPA's page has the Royal College wording
- the Year plan: the finish line, then the block calendar from the block you're in, the finished ones folded over it

**Study** (Tonight | Plan):
- pass 1 of Mayo Board Review in book order, with Yamada pages where Mayo is thin: your pages a night (2 to 5, default 3) every night but Thursday, with call nights, late work shifts in Agenda (on at 20:00 and three hours more, like an ICU night), days away and pauses off, until the book is done (past June 2027 if need be)
- Tonight is three steps, Read, Quiz and Anki, with one big button for the one you're on; a step done folds to a line that opens it again
- Read: the stop you're on (book and chapter, title, pages, PDF pages) and a bar of its pages, filled once read and an outline for the one you're on; a night across books lists every stop below it, read ones ticked
- Full night or Short night (one page, one question): a short night gets the same tick, moves the finish date by about a day, and is offered first after three reading nights in a row with nothing read
- Quiz: three or four Royal College-style short-answer questions on those pages, hidden until the pages are read, then one at a time, full screen: Show answer, then Missed or Got it, or part marks; Undo goes back one, and closing it early keeps your place
- the finish screen: what was saved (read back from the phone's storage), what's worth another look, the finish date and what's next; it stays until it's closed
- Anki: a link to the app and your own tick
- on a night off (call, a shift, away, Thursday, a pause, or skipped), five quick questions from pages already read, the missed ones first; an offer, with no count of what's waiting
- a missed question becomes an Anki card, made on your PC that evening and approved in Study > Cards, unless Anki has one for it; once it's in Anki, GI Hub stops asking it
- Stopped somewhere else and Not tonight; a missed night moves the finish date and never adds pages to tonight
- the footer: pages read of the book and the finish date, which past the call schedule GI Hub has allows for call nights at the average of the blocks it knows
- This week: a tick for each night read, a word for each night off
- rows that open: the guidelines for tonight's reading, Pearls, and Nights (the block's reading nights as a calendar, Monday to Sunday, with the days before and after the block faint)
- Pearls: teaching points caught on the wards, searchable. They go to the computer by themselves, become Anki cards on Sundays, and say how far each has come (`docs/PEARLS.md`)
- Plan: Up next (the next chapters in book order, with the night each starts), the whole book (with the month each chapter comes up), the finish date with a pages-a-night switch (2 to 5, each with its date), question scores (with the month each set comes up) and the bank, and pausing

**Endo:**
- a scope log: say the case out loud and the app reads the procedure, staff surname, findings, interventions and how far you got; confirm and save
- anything the lists don't have goes in as Other with your own words (search Why, Found or Did, then Add as Other); it shows on the card, in the PDF and the spreadsheet
- Progress charts; a tap on a colon-depth dot shows that case: the day, how far you got, who with, and what else was done
- a PDF procedure log (totals, therapeutic techniques including EMR and ESD, cecal intubation, milestones, every case in full) for the program or a job application, and a spreadsheet export, both built in the app

**Guides** (Guidelines | Trials | IBD drugs | Biopsy):
- a guideline library (titles, years, links and our own one-line notes), opening on this block's topics (first what your reading bookmark covers in it, then the rotation's) with every section folded to one row
- landmark trials, every IBD drug sold in Canada (a card says so when Health Canada has a newer monograph than the one it uses), and the local biopsy protocol
- each trial opens to why they did it, the question, who was in it, who to use it for, the result, what it changed and two or three limitations; the trials the weekly check adds open the same way
- one search box that finds guidelines, trials, drugs, biopsy protocols and your pearls together
- a weekly check adds new guidelines without an app update

**+ (floating button):** Case | EPA | Pearl across the top of one sheet. Case logs a scope by voice. An observation: pick the EPA (this week's first; each chip shows its short name, and the picked one its full title), the date (Today and Yesterday chips), the assessor's surname (suggested from past entries), a note, and whether it's pending, approved or not achieved. After saving, the toast offers Log another with the same day and assessor. Checklist lines ticked with a form belong to it: pending while it's pending, gone if it's deleted or not achieved; editing a form can attach or take off its lines (taking over a tick made by hand).

**Reminders (Web Push):**
- Monday 8 AM: the week's EPAs, call in the next seven days, and last week's reading (Monday to Sunday)
- Wednesday 8 AM: what's still due
- an hour before call: who's on
- 8 PM on reading nights: a question from the last pages read (full app only, the missed ones first, one a day), then tonight's pages; a tap opens it, then its answer, which is never on the lock screen
- Sunday 5 PM: how many pearls become cards tonight (or a nudge to catch this week's)
- events: 7 PM the evening before and 30 minutes before, or the alerts you picked (each its own notification, saying how far off it is)
- Settings turns them on in one tap (permission, then a test reminder), sends a test, and says when they've stopped reaching the phone
- each reminder also puts a badge on the app icon for forms that passed 14 days pending since the app was last open; opening it clears the badge

## How it's built

- Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies. Classic scripts load in order from `index.html` and share one global scope.
- **Data:**
  - one localStorage store holds observations, the study bookmark, the scope log, guide state and pearls
  - backups are a JSON file, handed to the iPhone share sheet
  - the app nudges after 30 days without a backup
- **EPA list:** extracted from the Royal College GI EPA guide PDF (`tools/extract_pdf.py`).
- **Offline:**
  - a cache-first service worker (`sw.js`)
  - the cache name changes with every release, and the app reloads itself when an update lands
- **Hosting:** GitHub Pages from `main`.
- **Reminders:**
  - a free Cloudflare Worker (`tools/agenda/`) sends every reminder on the minute, from the list of the next five weeks that the phone works out (`alerts.js`) and uploads when it changes
  - it makes and keeps its own key pair, and holds one phone, the first to connect with its token
  - each push carries only the kind of reminder and the time
  - the phone writes the words from what it has saved, and picks the 8 PM question itself, so no question reaches the sender
- **Tell GI Hub:**
  - the same Worker keeps an inbox (a Durable Object) for what's said to the shortcut or typed on the +, and for files shared to Add to GI Hub, whose bytes wait in KV until the phone has them (3 days at most), then go
  - two small free models on Cloudflare pick the words out of what's said and the Worker works out the days and times, files it and answers at once; only those words go to the models
  - what that leaves waits: a minute after the last thing said, it starts a Claude Code routine on the owner's plan, which files it by `tools/agenda/TELL.md`
  - it keeps the names, days and times of what's ahead in Agenda (never notes), to know what's meant, until Tell GI Hub is turned off
  - the phone picks up the results, puts each in once, and confirms them with its next plan upload; until then the sender alerts for them itself
  - two keys made on the phone, one for the shortcut and one for Claude's task; the sender keeps only their fingerprints
- **Calendar sharing:**
  - in: the shortcut gives the same Worker the names, times and calendars of the iPhone's events; it keeps the last good copy until the phone takes it (3 days at most); the phone keeps it apart from GI Hub's own events, so never in the backup, the alerts or what goes out
  - out: the phone writes a calendar file (`cal-out.js`) and sends it when it changed and once a day; the Worker serves it over https to whoever has the address, of which it keeps only the fingerprint, and forgets it after 30 days without GI Hub
- **Tests:** about 1,500, using Node's built-in runner with a small vm harness and no DOM (`node --test tools/test/*.test.js`).

**File map:**

| File | What it holds |
|---|---|
| `app.js` | the store, the screens, what each tap does |
| `search.js` | one search: matching, ranking and highlighting for every search box |
| `settings.js` | the Settings sheet: version and update check, backup, reminders |
| `coach.js` | block calendar and weekly plan math (pure) |
| `call.js` | call schedule from a per-block `.ics`, the Call card |
| `study.js`, `study-view.js` | reading plan math, the Study tab |
| `studyq.js` | encrypted study questions |
| `quiz.js`, `quiz-view.js` | tonight in steps, which questions to ask, the quiz full screen, the finish screen, the five on a night off (full app only) |
| `scope*.js` | Endo: dictation reader, charts, PDF and CSV |
| `guides*.js` | Guides tab and the biopsy protocol |
| `pearls.js`, `pearls-view.js` | Pearls: catching, the Pearls page, how far each has come, the file sent by hand (they go by themselves in `cards.js`) |
| `remind.js`, `notify.js` | push reminders on the phone: the brief, the words, Settings |
| `alerts.js` | the reminder plan the phone gives the sender, and joining it (full app only) |
| `tell.js` | Tell GI Hub: its keys, telling the sender what Agenda has, picking up what was filed, the Just added card, the + Tell box with its answers (full app only) |
| `cal-in.js` | the iPhone's events in Agenda: the copy a shortcut sends, its rows, the sheet to look at one, and the iPhone Calendar group in Settings (full app only) |
| `cal-out.js` | GI Hub's calendar as a file for the iPhone, its secret address, sending it (full app only) |
| `roster.js` | the call roster from shared sheets: both sites' day and night teams every day, your shifts, swaps, what changed, the kept pictures (full app only) |
| `roster-view.js` | the call checks, Who's on, Find someone and the sheets on Call (full app only) |
| `live.js` | page transitions, sheet stacking, per-tab lighting |

## Privacy, by design

- Names, paging numbers and the call schedule live only on the phone, never in the code, tests or repository.
- Push messages carry no names.
- Tell GI Hub's words and shared files pass briefly through the sender and Claude's task (a shared file is deleted there once the phone has it); Claude leaves out patient names, chart numbers and dates of birth, and a scope case's notification says only that it's there.
- Calendar sharing sends event names exactly as they're written, both ways, so both of its cards in Settings say no patient names or numbers before anything is turned on, and the shortcut's first card can leave a calendar out. A calendar switched off in Settings is only hidden in Agenda: its events are still sent.
- With calendar sharing on, the sender holds the names and times of the iPhone's events until GI Hub opens, and a year of GI Hub's own (names, days, times, On call and Reading; never notes, staff or places) for whoever has its address.
- The study questions are encrypted in the public repo (`studyq.json`). The password lives only on the phone.
- The repo holds guideline titles, links and our own notes, never the guideline text.

## Look

- **Current look ("Afterglow"):** a deep night background with a violet-to-peach sunset glow, glass cards, and a glowing arc for stage progress.
  - One rounded typeface (Outfit) throughout, served from the app so it works offline.
  - Pages move like iOS pages, and sheets stack over the page.
- **Before it ("Lumen"):** dark, like an endoscopy tower, with an imaging light per tab. Kept at tag `v12-pre-afterglow`.

## Ideas on the list

- Past Royal College exam questions as the nightly pre-questions
- Making the repository private

## For comparing

If you send yours back, the same headings make the comparison easy:
- What it is
- The tabs
- How it's built
- Privacy
- Look
- Ideas
