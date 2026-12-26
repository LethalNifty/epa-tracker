# Tell GI Hub: setting it up

Once, in this order. Everything here is free: the sender is the reminder
sender's free Cloudflare Worker, Claude runs on your own plan, and the
answers on the spot come from Cloudflare's free AI, enough for a few
hundred things said a day (past that, Claude files them).

Two keys come out of step 1: the Shortcut key and the Claude key. The
Claude key goes in step 2 only, the Shortcut key in the four shortcuts only
(steps 4, 7 and 8). Never paste them anywhere else: not in a chat, not in
this repository. If one gets out, New keys in Settings makes both again
(then redo the network secret in step 2 and the shortcuts' headers, steps 4,
7 and 8).

## 1. Turn it on in GI Hub

Settings (the gear on Week), Tell GI Hub, Turn on Tell GI Hub. Reminders
must be on first. GI Hub makes both keys and gives the sender only their
fingerprints. Copy each one when a step asks for it.

## 2. Claude's task

First its environment, at claude.ai/code on the phone (so the Claude key
never leaves it): the environment button under the message box, New
environment, name Tell GI Hub, network access None, Add environment. Then
open that environment's settings, Network secrets, Add secret:

- Secret type: Bearer (the default)
- Allowed websites: `gi-hub-agenda.lethalnifty.workers.dev`
- Custom headers: the row already reads `Authorization` with the prefix
  `Bearer`, so paste only the Claude key from step 1 as the Value, then Add

None is enough: a network secret's host is reachable at any level, and the
repository comes in through GitHub's own proxy.

Then the task, at claude.ai/code/routines, New task:

- Name: Tell GI Hub
- Prompt, pasted as is:

  ```
  Read tools/agenda/TELL.md in this repository and do exactly what it says, once. Then stop.
  ```

- Trigger: API. Create shows the token once, so copy it then. The Fire URL,
  ending in `/fire`, is in the task's API trigger panel. Both are for step 3.
- Repository (under Advanced settings, General): this one
  (LethalNifty/epa-tracker), then Cloud environment: Tell GI Hub. If the
  list says No repositories found, first install the Claude GitHub App at
  `github.com/apps/claude/installations/new`: LethalNifty, Only select
  repositories, epa-tracker.
- Model: Sonnet 5.5
- Connectors: remove every one. The task needs none, and an included
  connector could act during a run.

## 3. Tell the sender how to start it

From `tools/agenda` on the desktop, run each and paste what it asks for:

```bash
npx wrangler secret put TASK_URL
```

The routine's API address, ending in `/fire`.

```bash
npx wrangler secret put TASK_TOKEN
```

The routine's token.

Until both are in, Week says "Waiting for Claude: the task isn't set up
yet" once something has waited a quarter hour.

## 4. The two shortcuts

Tell GI Hub is the one you double tap. It runs the other, GI Hub Answer, to
show what came of what you said, so make that one first.

### GI Hub Answer

In Shortcuts, a new shortcut called GI Hub Answer (name it before the last
card, which picks it by name). It's ten cards. A new card lands at the
bottom: drag it up when it belongs inside an If. Where a step says "in"
something, tap the word that's there and pick that one instead. The first
three cards all give a Dictionary Value: to see which one another card uses,
tap it, then Reveal Action.

1. Get Dictionary Value: `id` in Shortcut Input.
2. Get Dictionary Value: `say` in Shortcut Input.
3. Get Dictionary Value: `pick` in Shortcut Input.
4. If the third Dictionary Value does not have any value:
5. Stop This Shortcut, inside that If.
6. After its End If, Choose from List: the third Dictionary Value. Tap its
   arrow and set Prompt to the second one.
7. If Selected Item contains Say: tap Selected Item and set its Type to Text
   first, or "contains" isn't in the list.
8. Dictate Text, inside that If.
9. After its End If, Get Contents of URL: `https://gi-hub-agenda.lethalnifty.workers.dev/inbox`
   - Method: POST
   - Header: `Authorization`, value `Bearer `, a space, then the Shortcut
     key from step 1
   - Request Body: JSON, with four fields: `re`, Text, the first Dictionary
     Value; `pick`, Text, the Selected Item; `text`, Text, the Dictated
     Text; and `show`, Number, 1
10. Run Shortcut: GI Hub Answer. Tap its arrow and set Input to the
    Contents of URL. That shows the next answer the same way.

Good needs no card of its own: the sender's answer to it has no buttons, so
card 4 stops there.

### Tell GI Hub

In Reminders, make a list called To GI Hub. Then in Shortcuts, a new
shortcut called Tell GI Hub:

1. Dictate Text.
2. Add New Reminder: tap the grey Reminder, which is its name, and pick
   Dictated Text, in the list To GI Hub. Dictated Text in the box after
   "with" only adds a note, and with no name the shortcut stops with No
   title was provided.
3. Find Reminders. It starts as Filter New Reminder: tap New Reminder and
   Clear, so it reads Find All Reminders. Then two filters, with All true:
   List is To GI Hub, and Is Not Completed (tap the second filter's List,
   pick Is Completed, then set it to is not).
4. Repeat with Each, in the same shortcut:
   1. Format Date: the Repeat Item's Date Created (Creation Date on some
      phones), ISO 8601, with the time.
   2. Get Contents of URL: `https://gi-hub-agenda.lethalnifty.workers.dev/inbox`
      - Method: POST
      - Header: `Authorization`, value `Bearer `, a space, then the
        Shortcut key from step 1
      - Request Body: JSON, with `text` set to the Repeat Item's Title
        (once picked, it shows as just Repeat Item), `at` set to the
        Formatted Date, and `show`, a Number, 1
   3. Get Dictionary Value: `ok` in the Contents of URL.
   4. If the Dictionary Value has any value: Remove Reminders (the Repeat
      Item), then, right under it, Run Shortcut: GI Hub Answer, its Input
      the Contents of URL.

### The shortcut you have

A Tell GI Hub made before GI Hub Answer still works: what it made comes as
a notification a moment later. For the pop-up, make GI Hub Answer, then
change two things in Tell GI Hub: add `show`, a Number, 1, to the Request
Body, and put Run Shortcut: GI Hub Answer, its Input the Contents of URL,
right under Remove Reminders, in place of Show Notification. The web card
can be copied from here to GI Hub Answer, so the address and the key come
along: tap its icon, Copy, then paste it there.

### The first run

It asks for the microphone, Reminders, the sender, running GI Hub Answer and
deleting reminders: allow each, Always Allow where it's offered. If it still asks
before every delete: iPhone Settings, Apps, Shortcuts, Advanced, Allow
Deleting Without Confirmation. When the delete question offers Add To
Calendar, skip it: GI Hub is the calendar.

With no signal, what you said waits in To GI Hub and goes the next time the
shortcut runs; what GI Hub made of it then comes as a notification. The same
words sent twice count once.

## 5. Back Tap

iPhone Settings, Accessibility, Touch, Back Tap, Double Tap: Tell GI Hub.

### If the double tap does nothing

Look there first: a new phone, or a phone restored from a backup, can come
back with Double Tap set to None.

If Tell GI Hub isn't in Shortcuts any more: iPhone Settings, Apps,
Shortcuts, Restore brings it back (iOS 27). Then open it and look at Add
New Reminder. It can come back pointing at another list, and then what you
say never reaches GI Hub: tap the list's name and pick To GI Hub.

## 6. Try it

Open GI Hub once, so the sender knows what's in Agenda. Then double tap the
back of the phone and say "Dentist Friday at 9". In a second or two it shows
what it made, with Good, Say a change and Undo. Tap Say a change and say
"9:30": it shows the new time. Tap Good. Then double tap again and say
"cancel the dentist": it's gone.

Anything you say is on the Just added card, on Week and Agenda, until you
tap Right there. A pearl, an idea, a scope case, a call swap or a long story
says Left for Claude: GI Hub tells you once it's filed, in a few minutes.

Then Settings, Tell GI Hub, Run the test set:
30 sentences, two made-up call sheets and a made-up ICU schedule go through Claude like anything
said or shared, but never into GI Hub. A few minutes later, Check the test
shows how many came out right, with the misses. Run it again after any change to `TELL.md`.

## 7. Add to GI Hub (the Share Sheet)

For the call schedule, a shift schedule (the ICU's), a texted swap, a booking: a photo, a screenshot, a
PDF or a spreadsheet (the call schedule's `.xlsx`), shared from Mail,
Photos, Files or Messages. In Shortcuts, a new shortcut called Add to GI
Hub:

1. Tap its name at the top, then Details, and turn on
   Show in Share Sheet. The first action now reads Receive Any input from Share Sheet:
   tap Any and choose only Images, PDFs and Files. Text isn't taken: share a
   texted swap as a screenshot, or say it to Tell GI Hub.
2. Format Date: Current Date, Date Format ISO 8601, Include ISO 8601 Time
   on. It comes before the repeat, so the files of one share carry the
   same time, which is how Claude knows they came together.
3. Repeat with Each, with the Shortcut Input:
   1. Get Details of Files: File Extension of the Repeat Item.
   2. Match Text: `^(heic|heif|jpe?g)$` in the File Extension, with Case
      Sensitive off.
   3. If Matches has any value: Convert Image, the Repeat Item to JPEG,
      with Preserve Metadata off, then Set Variable, named Shared File, to
      the Converted Image. That's only for photos: JPEG turns the iPhone's
      own HEIC photos into a kind the sender takes, and without the
      metadata no location goes with it.
   4. Otherwise: Set Variable Shared File to the Repeat Item. Screenshots,
      PDFs and spreadsheets go as they are: Convert Image would send only
      a picture of a PDF's or spreadsheet's blank file icon.
   5. After End If, Get Contents of URL:
      `https://gi-hub-agenda.lethalnifty.workers.dev/inbox`
      - Method: POST
      - Headers: `Authorization`, value `Bearer `, a space, then the
        Shortcut key (copy it again in Settings, Tell GI Hub); and `X-At`,
        value the Formatted Date
      - Request Body: File, set to Shared File
   6. Get Dictionary Value: `ok` in the Contents of URL.
   7. If the Dictionary Value does not have any value: Show Notification
      "Not sent. Share it again when you have signal.", then Stop This
      Shortcut.
4. After End Repeat: Show Notification "Sent to GI Hub".

To try it: in Mail, open the call schedule email, tap one sheet (the
St. Boniface spreadsheet or the HSC PDF), then the share button, Add to GI
Hub. Straight after, the other sheet the same way, so Claude reads them
together. In a few minutes GI Hub tells you the call schedule is ready to
check. The first check asks which fellow is you.

A shift schedule (the ICU's) goes the same way, once that first check is
done: GI Hub then knows your name, and Claude adds only your shifts to
Agenda. A revised one shared later changes the shifts that differ and adds
new ones, each on the Just added card. A shift that's no longer on it stays:
delete that one yourself.

A shared file waits in the sender until GI Hub picks it up: minutes, and
never more than 3 days. Then it's deleted there; GI Hub keeps the call
sheets' pictures and PDFs at the bottom of Call. A spreadsheet comes back
as Claude's drawing of it, a PDF, since GI Hub can't show the spreadsheet
itself.

## 8. Your iPhone's calendar, both ways

Settings (the gear on Week), iPhone Calendar. It has two halves, each with
its own switch. The names here are iOS 27's.

### Your iPhone's events in Agenda

Email invites and the iPhone's other calendars, shown as white outlines. A
shortcut copies them over. Tell GI Hub must be on: the copy goes with its
Shortcut key.

In GI Hub, tap Turn on iPhone events. Then in Shortcuts, a new shortcut
called Calendar to GI Hub (exactly that: Copy now in GI Hub runs it by its
name):

1. Find Calendar Events. It starts with the next 7 days: change the 7 to 90.
   Names go exactly as they're written, many times a day, so leave out any
   calendar with patient names or numbers in it: add a filter, Calendar, is
   not, and its name. One filter for each, before the first run. The card
   then offers All or Any: it has to be All, or that calendar goes too. After
   the run, GI Hub's Settings lists the calendars that came over. Switching
   one off there only hides it: its events are still sent.
2. Text, five lines: Current Date, then Calendar Events four times. Tap each
   of those four and pick what it gives: Title, Start Date, End Date, then
   Calendar. Leave each Date Format on Medium.
3. Get Contents of URL, the web card. Open Tell GI Hub, tap that card's
   icon, Copy, and paste it here: the key comes along. At the end of its
   address, change `inbox` to `calendar`, and set its `text` to the Text
   card. Its other rows don't matter: if it stops at one, swipe left on that
   row to delete it. (With no Copy there, make it by hand: the address from
   GI Hub's Settings; Method POST; Header `Authorization`, value `Bearer `, a
   space, then the Shortcut key; Request Body JSON with one field, `text`,
   Text.)

Run it once with the play button, and allow what it asks. It answers
"Copied 46 events, to 24 Mar.", or says which card to look at.

Then have it run by itself, in the same shortcut: add a card, pick
Automation, then App, and choose Calendar and the app you read email in,
for when they're opened or closed. Both, because locking the iPhone with one
still open may not count as closing it. It goes to the top. Add one more,
Time of Day, at 07:00 every day. If either asks, Run Immediately. Then the
Info button, Privacy, Allow Running When Locked.

You change these events on the iPhone. GI Hub has the change at the next
copy. One you had already put in GI Hub too shows twice in the iPhone's
Calendar: delete it in GI Hub.

### GI Hub in the iPhone's Calendar

Needs only reminders. No patient names or numbers in GI Hub's events either:
their names go out exactly as you wrote them. In GI Hub, switch off anything
you don't want in it, tap Turn on GI Hub's calendar, then Copy beside
Address. Then:

1. In Calendar: the Calendars button, Add Calendar, Add Subscription
   Calendar. Paste, then Find. Keep the name GI Hub: that name is how its
   events are never copied back into GI Hub. Account: iCloud. Then Done.
2. Calendars again, the Info button beside GI Hub: Event Alerts off, so
   nothing rings twice. GI Hub's own alerts stay as they are.
3. iPhone Settings, Apps, Mail, Mail Accounts, Fetch New Data: Hourly. Left
   on Automatically, the iPhone looks only while it's charging on Wi-Fi. To
   see a change at once: Calendars, and pull the list down.

The address works like a key: whoever has it can read that calendar. Never
paste it anywhere else: not in a chat, not in this repository. If it gets
out, New address: the old one stops at once. Then on the iPhone, delete the
old GI Hub calendar (its Info button, Unsubscribe) and add the new address.

### What the sender keeps of it

- Your iPhone's events: the names, times and calendars of the next 90 days,
  until GI Hub opens, 3 days at most.
- GI Hub's calendar: the names, days and times of its events from 4 weeks
  back to a year ahead, On call from start to end, and Reading. Until you
  turn it off, or until GI Hub hasn't been opened for 30 days.
- Never notes, places, who's invited, staff names or pager numbers. And of
  the address, only its fingerprint. But a name is kept as it's written, so
  whatever is in an event's name is in there too.

## Ideas, on the desktop

Ideas for GI Hub or Heidi wait in the sender. From `tools/agenda`:

```bash
npx wrangler kv key list --binding AGENDA --remote --prefix idea:
```

Then, for each name it lists:

```bash
npx wrangler kv key get "idea:<id>" --binding AGENDA --remote
```

```bash
npx wrangler kv key delete "idea:<id>" --binding AGENDA --remote
```

## When something's off

- Week says "Waiting for Claude: it couldn't start (error 401)" or 404:
  `TASK_URL` or `TASK_TOKEN` is wrong. Redo step 3.
- Week says just Waiting for Claude, with no reason: open the task's latest
  run at claude.ai/code/routines. A 401 from gi-hub-agenda there means the
  network secret isn't the current Claude key: delete the secret and add
  it again (step 2), with only the key as its Value.
- The double tap shows nothing: check Tell GI Hub's header has the Shortcut
  key, and that it's still on in Settings. What you said waits in To GI Hub.
- A tap on Undo or Say a change shows nothing: the same key goes in GI Hub
  Answer's header.
- What you say goes in, but nothing pops up: in Tell GI Hub, Run GI Hub
  Answer has to be right under Remove Reminders, not at the top of the
  Repeat, with its Input on Contents of URL; and the web card needs `show`.
- The pop-up cuts the words short: in GI Hub Answer, put Show Notification,
  with the second Dictionary Value in it, before Choose from List.
- It always says Sent to Claude: open GI Hub, so the sender hears what's in
  Agenda.
- It says The quick part didn't answer, again and again: the day's free AI
  is used up, or down. Claude files what you say until it's back; the day
  starts again at 19:00 in Winnipeg.
- Turning Tell GI Hub off in Settings shuts the inbox: both keys stop
  working at once.
- Add to GI Hub stops with an error about the internet connection: share
  it again when you have signal. It says Not sent with good signal: copy
  the Shortcut key into its header again, or, if 50 things already wait
  for Claude, try again later. A photo that's never sent: check the
  Match Text branch converts it to JPEG.
- Add to GI Hub stops with "A TLS error caused the secure connection to
  fail": the address in Get Contents of URL has a typo. Paste it in again
  rather than typing it.
- Claude files a sheet as a note that just says "xlsx" or "pdf": the
  shortcut sent a picture of the file's icon, not the file. Check that
  only the Match Text branch converts, and that the Otherwise branch sends
  the Repeat Item itself.
- Agenda says your iPhone's events were last copied yesterday: tap Copy now.
  If that works, look at the two Automation cards at the top of Calendar to
  GI Hub, and Allow Running When Locked. If it doesn't, Settings, iPhone
  Calendar says why.
- Calendar to GI Hub asks about sharing a lot of data: iPhone Settings, Apps,
  Shortcuts, Advanced, Allow Sharing Large Amounts of Data.
- GI Hub's events aren't in the iPhone's Calendar: in Calendar, Calendars,
  pull the list down. Still none: Settings, iPhone Calendar says when GI Hub
  last sent it. After New address, the old calendar has to be deleted and the
  new address added.
- Something rings twice: Event Alerts is on for GI Hub's calendar (step 8).
- A call check that's Not right: tap Not right. GI Hub throws that reading
  away and keeps the pictures at the bottom of Call. Send the sheets to
  Claude in chat, and import the file it makes with Call's Import.
