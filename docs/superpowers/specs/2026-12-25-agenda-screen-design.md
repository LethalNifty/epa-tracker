# The Agenda screen, redone: design

Asked for 2026-12-24 with the double tap ("redo the Agenda tab"). The user picked direction A, Side
by side. The double tap went live on 2026-12-25 (epa-v95). This is the screen. They tried a clickable
draft of it on their phone and answered on 2026-12-25: "This looks nice, build it". No changes asked.
The draft is the design.
Nothing goes live until they have tried the built version and said yes to that.

## In plain words

1. **The title is the date.** The day, the days of the week or the month shown, since the tab already
   says Agenda. The line over it is the block of the day shown. Today is a button only when you're
   somewhere else.
2. **+ Add is always in view.** A pill at the top right. Scroll, and it moves into the bar at the top,
   with Today and the date.
3. **Bigger arrows** (44 px, 26 before) at the two ends of the row under Day, Week and Month. In Day
   they move a week, since each day there can be tapped.
4. **To-dos are rows with a tick** over the hours. One tap is done, with Undo; tap again, not done.
5. **I'm away:** a switch under All day in an event's sheet. On, those days have no work hours, no
   08:00 EPA reminder and no reading, and say so.
6. **Week, 7 days, is a list:** every name in full, and each day with a strip of its hours (morning,
   afternoon, evening). 3 days keeps the columns of hours.
7. **Month is dates with dots and bars,** then the chosen day's rows, then what's later in the month,
   names in full. Five months to pick from.
8. **Pink is now or today, purple is what's chosen.** Nothing under 12 px, the tab bar's names too.
9. **Work hours are off on every day the hospitals keep.** Boxing Day (and the weekday kept for it)
   and Terry Fox Day still showed work.
10. **Save sits on the sheet's foot,** so no field shows under it.

## Goals

- Readable at arm's length on 390 to 440 px, no name cut in the middle of a word.
- A day away is quiet: nothing on it that isn't really on.
- Everything Agenda could do before, it still does.

## Not in this

Events from the iPhone's calendar (they come with calendar sharing), swiping between days, saying
"I'm away" to the double tap (the sender's work), the fellows' edition, the shortcut's pop-up.

## What must never happen

- An event, a to-do or a note is lost, or changed by opening or drawing the screen.
- A call, an event's own alert or a to-do's ask is dropped because of a day away.
- A saved Agenda from epa-v95, or a backup, opens differently: away is off until it's turned on.
- The shortcut's answers change shape: `show`, `re`, `pick`, `text` in; `id`, `say`, `pick` out.

## What I decided that the draft doesn't show

| | Decided | If that's wrong |
|---|---|---|
| Nights away | They're nights off in Study itself, like a night on call: no 20:00 reminder, "You're away tonight", and the finish date moves. A missed night never adds pages | They'd pause reading by hand to get the date back |
| The EPA reminders | Monday 08:00 and Wednesday 08:00 don't go on a day away, and aren't moved to the first day back | Week still lists the same EPAs |
| What still goes | Call, events, to-dos and Sunday's pearls | One quiet line on a Sunday away |
| Repeating days away | Followed for two years, as late shifts are | None seen |
| Call requests | Still offers every all-day event as days off, away or not | One extra chip |
| The fellows' edition | Its tab bar keeps its size. Nothing else here shows there | Two sizes to keep in step |
| A day away and on call | The night says call | None seen |

## Small faults fixed on the way

- **Said again:** after Undo or a spoken cancel, the same words got "What should change?" though
  nothing was in Agenda. Tried on the two real models, it was wider: told what was just saved, they
  take the same words for a correction, or an undo ("Buy milk" said twice took it out), and after Undo
  on the card in GI Hub nothing came back at all. Now the same words are read on their own: added if
  it's gone, "Already in GI Hub" if it isn't. Words about something taken out put it back, however it
  went. An undo needs a word that takes something back. In the sender, so it goes live only with a
  deploy, on its own yes.
- **One name for two things:** an event and a note whose ids match after the first letter counted as
  one thing, so changing one could drop the other. Real ids never match; now it can't happen at all.
- **Two things said in the same instant** (sender): the saved list is read after the only wait.
- **The setup page** says how to get the shortcut back if it vanishes.
