# Calendar sharing with the iPhone: design

The last part of the Agenda redo. The user picked direction A, Side by side, on 2026-12-24 because
of email invites, which a web app can't take. On 2026-12-26, asked whether to start building it, with
a version to try first and nothing live without their yes, they answered: "yes, start building the
calendar sharing". Building and a version to try is all that covers.

## In plain words

1. **Your iPhone's events show in Agenda** as white outlines with an iPhone tag: email invites,
   shared calendars, all of them. A shortcut of three cards copies them over when you open or close
   Calendar or Mail, and at 07:00.
2. **GI Hub's events, your calls and reading nights show in the iPhone's Calendar,** and so in its
   widget and on the Watch. The iPhone subscribes to a calendar at a long secret address.
3. **You change each event where it was made.** An iPhone event opens in GI Hub to look at, and says so.
4. **Nothing is copied back to where it came from, and nothing rings twice.** The iPhone rings for its
   own events, GI Hub for its own.
5. **Each half has its own switch** in Settings, off until turned on. Turning one off takes away what
   the sender kept for it.

## What leaves the phone

| | Today | With sharing on |
|---|---|---|
| GI Hub's events | The sender has their names, days and times | The same, a year ahead, readable by anyone who has the secret address |
| Your calls | The sender knows when each one starts, five weeks ahead | When each one starts and ends, as "On call" and nothing else, at the same address |
| Reading nights | The sender knows which nights, five weeks ahead | "Reading" at 20:00 on those nights, at the same address |
| The iPhone's events | Nothing | Name, times and which calendar, held by the sender until GI Hub is next opened, 3 days at most |
| Never | Notes, staff, sites, pagers, places, who's invited, to-dos, work hours, pearls, scopes | The same |

Events, calls and reading each have a switch, shown before Turn on, so nothing goes out unseen.

Names go exactly as they're written, and a hospital's calendar can have patients in it. So both cards say
"No patient names or numbers" before Turn on, and the shortcut's first card says how a calendar is left
out: a filter, Calendar, is not, its name, with the card on All (on Any that calendar would go too).
Settings lists the calendars that came over, so a slip shows, and says that switching one off there only
hides it, with how to leave it out. (Added after the main session's review, 2026-12-26.)

## Goals

- An invite accepted in Mail is in Agenda the same day without typing it again.
- The iPhone's widget and the Watch know about GI Hub.
- Setting it up by hand on an iPhone is short: three cards and two for when it runs, nothing dragged, one
  number typed.
- Free, like the rest.

## Not in this

Changing an iPhone event from GI Hub, or the other way; answering invites; the iPhone's own
reminders; the calendars' own colours (Shortcuts doesn't give them); an iPhone event setting work
hours or reading aside (that's I'm away on a GI Hub event); saying "cancel" about an iPhone event to
the double tap; the fellows' edition.

## What must never happen

- The secret address, or the name of an iPhone event, in the repository, a log, a test or a chat.
- An iPhone event in GI Hub's own list, its backup, its alerts, what the double tap knows, or the
  calendar that goes out.
- A copy that failed or came back empty wipes what's shown.
- An old address still answers after New address or Turn off.
- Turn off says it's done while the sender still holds names.
- Reminders, the double tap or the shortcuts already made behave differently.

## Approaches

| | How | Why not, or why |
|---|---|---|
| **A shortcut in, a secret address out (picked)** | A shortcut reads the iPhone's events and gives them to the sender; the iPhone subscribes to a calendar the sender serves | Free, no password kept anywhere, works with every account on the iPhone. Hours late, not minutes |
| A public iCloud calendar | GI Hub reads it | The whole calendar becomes public to anyone with its link, and invites to other accounts aren't in it |
| The sender signs in to iCloud | It reads and writes the real calendar | It would hold a password to everything in that account |
| A shortcut writes GI Hub's events into the iPhone | Real events, with alerts | Shortcuts can't tell which it made before, so changes and repeats pile up as copies |
| Files by hand | Add from file, both ways | The user would stop doing it |

The phone, not the sender, makes the calendar that goes out: it already knows repeats, days away, call
and reading, and the sender only stores and hands over text. The sender, not the phone, reads what
the shortcut sends: it can answer in the shortcut itself, "Copied 23 events" or which card is wrong,
while the user is still there setting it up.

## Part 1: the iPhone's events in Agenda

### The shortcut, Calendar to GI Hub

1. **Find Calendar Events**, 7 changed to 90 days.
2. **Text**, five lines, each a variable: Current Date, then Calendar Events four times, set to Title,
   Start Date, End Date and Calendar.
3. **The web card copied from Tell GI Hub** (it brings the key along), the last word of its address
   changed from `inbox` to `calendar`, and its `text` set to Text. The copied card's other fields
   don't matter. (Not an address copied from GI Hub first: copying the card would replace it.)

It runs when Calendar or the mail app is opened or closed, and at 07:00, with Allow Running When
Locked. (Opened too: locking the iPhone with the app still in front is reported not to count as closing
it on iOS 27.2.1, so what was missed goes over the next time either is opened.) On
iOS 27 these are two Automation cards at the top of the same shortcut. So an invite accepted in Mail
comes over without Calendar being opened. A variable with several events in it puts each on its own
line. The dates in the middle divide the blocks, so no separators are typed.

### What the sender does with it

- `POST /calendar` with the Shortcut key, and only once the phone has turned this half on. An address
  of its own, so a slip never hands the calendar to the AI or to Claude's inbox. A calendar sent to
  `/inbox` by mistake (the address not changed) is refused there too, and says which address to use.
- It reads the text (`calendarOf`): the first line is the phone's own time, which gives its distance
  from UTC; then as many names, starts, ends and calendars as there are events. Dates are taken as an
  iPhone writes them in English: "Dec 28, 2026 at 3:00 PM", "28 Dec 2026 at 15:00", "2026-12-28 3:00 p.m.",
  with whatever spaces it uses.
- All day: midnight to 23:59, or midnight to midnight. Its last day is the day it ends.
- Dropped: a calendar called GI Hub, and the same event in a second calendar.
- Refused, with the reason in the answer and in Settings, and nothing changed: no events at all (a
  locked iPhone may give none), names and dates that don't add up, an end before its start, more than
  1000 events, or every time reading noon today (the false noon the iPhone's own date step gave the
  double tap).
- It keeps the last good copy until GI Hub takes it, 3 days at most. A newer one replaces it.

### What GI Hub does with it

- `GET /results`, asked already whenever GI Hub opens, says a copy is waiting. GI Hub fetches it, keeps
  it in a store of its own (`gi-cal-in-v1`: never the backup), and has the sender delete it.
- A copy replaces everything from the time it was made on, so a change or a deletion on the iPhone
  is in GI Hub at the next copy. What had already started stays as it was, for a month, unless the copy
  has something else like it (still going, say, or over today): then it has all of those.
- Times become moments: by the phone's own time zone when it's the one the copy was made in, or by
  the copy's distance from UTC when it isn't. So an event copied in Toronto shows at the right hour in
  Winnipeg. All-day events stay on their dates.
- The middle days of something several days long go on top, like an all-day event.
- Not shown: a calendar switched off in Settings (one with "holiday" in its name starts off, since GI
  Hub has its own), and anything with the name and start of something already in GI Hub that day.

### On screen

- **Day:** the block with a dark fill, a white outline, "iPhone" on a small white tag, its time and its
  calendar's name. All-day the same, on top.
- **3 days, Week, Month:** the white outline where it's a block or a bar, a hollow white square in a
  list, a white dot under a date. No tag.
- **Week's Next line** counts it.
- **A tap** opens a sheet to look at: when, which calendar, "It's from your iPhone, so change it
  there. GI Hub has it at the next copy.", and Open Calendar.
- **Under the view,** when one is in it: "White outlines are events from your iPhone, copied today at
  12:00."
- **No copy for over a day:** a line at the top says since when, with Copy now, which runs the shortcut.

## Part 2: GI Hub in the iPhone's Calendar

- The phone writes a calendar file: events (repeats written out one by one, days away among them), "On
  call" from start to end, "Reading" at 20:00. From 4 weeks back to 12 months ahead. Names and times
  only: no notes, no alerts, no links.
- It's sent (`PUT /feed`) when what's in it changed, and once a day at least, so the sender knows GI Hub
  is still in use. After a failure, a minute's wait.
- The address is `/feed/` and 43 random letters. The sender keeps only its fingerprint, next to the
  text, in one record: New address replaces both in one write, so the old one stops that instant.
  Anything else, an old address, a typo, or `http`, gets the same "not found".
- The address is on the phone and nowhere else: not in the backup, and shown only as its last four
  letters with Copy.
- GI Hub's events keep their hour wherever the iPhone is, as in Agenda. Calls are moments, so they move
  with the time zone, as they do in Agenda.
- 30 days without GI Hub being opened, and the sender forgets it. It comes back when GI Hub is opened.
- The sender's request logs are switched off in its settings, since they'd hold the address.

On the iPhone: Calendar, Calendars, Add Calendar, Add Subscription Calendar, paste, Find. Its name stays
GI Hub, which keeps it from being copied back in. Then its Info button, Event Alerts off. It's fetched
hourly when the iPhone's Fetch New Data is set to Hourly; on Automatically, only while it's charging on
Wi-Fi. The address is pasted rather than tapped as a `webcal` link: that kind may be asked for over
plain `http` first, with the secret in it.

## Settings

A group called iPhone Calendar, after Tell GI Hub:

- **iPhone events in Agenda.** Off: what it does, what's sent, Turn on. On, before the first copy: the
  three cards and Copy address. After it: when the last copy came, how many events and to when; why
  the last one failed, if it did; a switch for each calendar; Copy now; Turn off. It needs Tell GI Hub,
  whose key the shortcut uses.
- **GI Hub in the iPhone's Calendar.** Three switches, Turn on. On: the address's last four letters
  and Copy, how to subscribe, New address, Turn off. It needs reminders, not Tell GI Hub.

Turn off counts only once the sender has dropped what it kept: without signal it says so and stays on, as
Tell GI Hub's does. With either half on, turning reminders off works the same way, since that drops both.
Turning Tell GI Hub off drops the first half, whose key it is. New address without signal says the old one
still answers, and the new one goes in by itself when there is signal.

## What I decided, and what it costs if that's wrong

| | Decided | If that's wrong |
|---|---|---|
| Calls go out | On, as "On call" from start to end, with a switch shown first. The user was shown this and picked it | One tap in Settings, and they're gone from the iPhone within the hour |
| To-dos | Don't go out: they aren't events, and one ticked in GI Hub would sit on the iPhone for an hour | They'd ask for them |
| How far | 90 days in, 12 months out | A number in the shortcut, a number in the code |
| An empty copy | Refused | With no events for 90 days, the last one stays until there's a new one |
| Earlier today | An event that had started before the first copy isn't there, since the iPhone gives only what's to come | The first day only |
| Holiday calendars | Hidden until switched on | One tap |
| Birthdays | Shown, like any calendar | One tap |
| The switch for a calendar | Hides it in Agenda. To keep one off the sender altogether, it's left out in the shortcut's first card. Settings says both, above the switches | A hidden one still passes through the sender |
| Patient names | Said in words, before each half is on. Nothing in the code looks for them | One in an event's name passes through the sender, or sits in GI Hub's calendar there, until the event or the half is gone |
| Same name, same start | Counts as the same event in Agenda, and GI Hub's is the one shown | Two different things with one name at one hour show once |
| Something already in both | The iPhone's Calendar shows it twice, its own and GI Hub's: GI Hub's calendar has all that's in GI Hub, whatever is on the iPhone | They'd delete it in GI Hub, where it isn't needed any more |
| Alerts | The calendar carries none, and the user turns Event Alerts off for it | Something would ring twice |
| Said by double tap | Reaches the iPhone's Calendar once GI Hub has been opened, since the phone makes the file | Up to a day late for someone who never opens it |
| The words | "iPhone", never the calendar's account | None seen |

## Only the real iPhone can show

1. Whether the copy runs while the iPhone is locked, and how soon a change in GI Hub reaches Calendar.
2. Whether an invite not answered yet, or declined, comes across.
3. Whether anything rings twice with Event Alerts off.
4. Whether GI Hub's calendar shows in the widget and on the Watch.
5. Whether Shortcuts asks about sharing a large amount of data.
6. Whether Copy now and Open Calendar open from the Home Screen app.
7. That the Text card gives one line for each event.

## How it's checked

Tests first for each part, on invented events and addresses made up as each test runs. The calendar
file is read back by GI Hub's own importer in the tests. Every view at the widths used for the Agenda
screen, before and after. The fellows' build searched for anything of this. The preview uses invented
events and no sender.

## Read for this

- [Subscribing to a calendar on iPhone](https://support.apple.com/en-us/102301), [a calendar's alerts and Unsubscribe](https://support.apple.com/guide/iphone/set-up-multiple-calendars-iph3d1110d4/ios)
- [How often the iPhone fetches, and where that's set](https://support.apple.com/en-us/102578), [several Automation cards in one shortcut on iOS 27](https://www.macstories.net/stories/ios-and-ipados-27-review/13/), [App Is Closed missed when the iPhone is locked](https://developer.apple.com/forums/thread/865131) (one person's report; only its title and a search summary read, the page didn't load)
- [Find Calendar Events](https://matthewcassinelli.com/actions/find-calendar-events/), [its filters, All or Any](https://support.apple.com/guide/shortcuts/add-filter-parameters-apdbdab3433f/ios), [when a shortcut can run by itself](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios), [iOS 27's changes to Shortcuts](https://support.apple.com/en-us/149045), [what a shortcut may share](https://support.apple.com/guide/shortcuts/apd961a4fc65/ios)
- [The sender's logs hold request addresses](https://developers.cloudflare.com/workers/observability/logs/workers-logs/), [switching them off](https://developers.cloudflare.com/workers/wrangler/configuration/)
- Tried on the live sender on 2026-12-26: it answers plain `http` too, so the calendar's address has to refuse it
