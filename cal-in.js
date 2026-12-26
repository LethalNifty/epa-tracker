"use strict";
// The iPhone's events in Agenda: email invites and shared calendars, which a
// web app can't read. A shortcut, Calendar to GI Hub, reads them and gives them
// to the reminder sender (tools/agenda/calendar.mjs); this picks up the copy
// waiting there, keeps it and has the sender forget it. They're only shown:
// changed on the iPhone, and never among GI Hub's own events, so never in its
// alerts, its backup, what the double tap knows or the calendar that goes out
// (cal-out.js). Kept under gi-cal-in-v1: {on, id, at, n, items: [{t, c, s, e} at a
// time | {t, c, d, d2} for whole days], show: {calendar: true or false}, err: {at,
// why}}; id, at and n are the last copy's, err why a later one was no good.
// Loaded after tell.js, whose pickup asks the sender (cinPick) and whose
// Shortcut key the copy comes with; agenda.js draws the rows. Full app only:
// the fellows' build leaves this file out.

const CIN_STORE = "gi-cal-in-v1", CIN_KEEP = 31 * 864e5;

// cinKept: what's kept. cinErr: why turning it on or off didn't work, for
// Settings. cinAsked: the sender has said, since GI Hub opened, whether there's a
// newer copy. cinSheet: the one open to look at.
let cinKept = null, cinErr = null, cinAsked = false, cinSheet = null;
const cinFine = x => !!x && typeof x.t === "string" && typeof x.c === "string" &&
  (x.d ? agValidIso(x.d) && agValidIso(x.d2) && x.d2 >= x.d : Number.isFinite(x.s) && Number.isFinite(x.e) && x.e >= x.s);
const cinWhy = e => e && typeof e.why === "string" && Number.isFinite(e.at) ? {at: e.at, why: e.why} : null;
function cinLoad() {
  if (cinKept) return cinKept;
  let k = null;
  try { k = JSON.parse(localStorage.getItem(CIN_STORE) || "null"); } catch (e) {}
  if (!k || typeof k !== "object") k = {};
  cinKept = {on: !!k.on, id: typeof k.id === "string" ? k.id : null, at: +k.at || 0, n: +k.n || 0, items: Array.isArray(k.items) ? k.items.filter(cinFine) : [],
    show: k.show && typeof k.show === "object" ? k.show : {}, err: cinWhy(k.err)};
  return cinKept;
}
// Whether it's really kept: a phone with no room says no.
function cinSave() { try { localStorage.setItem(CIN_STORE, JSON.stringify(cinKept)); return true; } catch (e) { return false; } }
const cinOn = () => tellOn() && cinLoad().on;

// ---- On and off --------------------------------------------------------------------------------------
function cinTurnOn() {
  cinErr = null;
  return alertsRun(async () => {
    const r = await alertsAsk("PUT", "/calendar", {on: true});
    if (r.status === 200) { cinLoad().on = true; cinSave(); }
    else { cinErr = alertsNoGo(r.status); if (r.status === 401) alertsGone = true; }
    if (setSheet) quietRedraw(true);
  });
}
// Off once the sender has dropped the copy it may hold; with no signal it stays on.
function cinTurnOff() {
  cinErr = null;
  return alertsRun(async () => {
    const r = await alertsAsk("DELETE", "/calendar");
    if (r.status === 200 || r.status === 401) { cinDrop(); showToast("iPhone events off"); }
    else cinErr = alertsNoGo(r.status);
    if (setSheet) quietRedraw(true);
  });
}
// The sender has dropped its part (here, or with Tell GI Hub or reminders turned off): so does the phone.
function cinDrop() {
  cinKept = null; cinErr = null; cinSheet = null;
  try { localStorage.removeItem(CIN_STORE); } catch (e) {}
}

// ---- A copy ----------------------------------------------------------------------------------------------
const cinStart = x => x.d ? agStamp(x.d, "00:00") : x.s, cinEnd = x => x.d ? agStamp(agAddDays(x.d2, 1), "00:00") : x.e;
// A copy in place of the last: everything from when it was made on is as it says,
// so what moved has moved and what was deleted is gone. What had started by then
// may not be in it (the iPhone is asked for what's to come), so that stays as it
// was, for a month, unless the copy has another of its kind: whole days or hours,
// over by then or still going, from today or before. Then it has them all; but for
// what was over before today, which no copy clears. Its times are this phone's, or,
// copied in another time zone (half an hour off or more: less is a shortcut that
// took its time), moved to this one.
function cinTake(copy) {
  const k = cinLoad(), at = copy.at, here = copy.off === null || Math.abs(copy.off + new Date(at).getTimezoneOffset()) < 30;
  const ms = w => here ? agStamp(w.slice(0, 10), w.slice(11)) : Date.parse(w + ":00Z") - copy.off * 60000;
  const items = copy.items.map(x => String(x.s).length === 10 ? {t: x.t, c: x.c, d: x.s, d2: x.e} : {t: x.t, c: x.c, s: ms(String(x.s)), e: ms(String(x.e))}).filter(cinFine);
  const midnight = agStamp(fmtDate(new Date(at)), "00:00"), over = x => cinEnd(x) <= at, before = x => cinStart(x) < midnight;
  const kind = x => over(x) && before(x) ? "past" : [!!x.d, over(x), before(x)].join(), gives = new Set(items.filter(x => cinStart(x) < at).map(kind));
  gives.delete("past");
  const name = x => x.t + "\n" + cinStart(x), had = new Set(items.map(name));
  k.items = k.items.filter(x => cinStart(x) < at && !gives.has(kind(x)) && cinEnd(x) > at - CIN_KEEP && !had.has(name(x))).concat(items).sort((p, q) => cinStart(p) - cinStart(q));
  k.id = copy.id; k.at = at; k.n = items.length;
}
// What the sender said of it (cal in GET /results): a copy waiting is fetched and
// kept, and only then does the sender forget it. True when there's something new to show.
async function cinPick(cal) {
  const k = cinLoad();
  if (!k.on || !cal) return false;
  const was = JSON.stringify([k.id, k.err]) + cinOldHTML();
  cinAsked = true;
  k.err = cinWhy(cal.err);
  if (cal.id && cal.id !== k.id) {
    const r = await alertsAsk("GET", "/calendar");
    if (r.status === 200 && r.data && Array.isArray(r.data.items)) cinTake(r.data);
  }
  const news = was !== JSON.stringify([k.id, k.err]) + cinOldHTML(), safe = cinSave();
  if (safe && cal.id && cal.id === k.id) await alertsAsk("DELETE", "/calendar/" + cal.id);
  return news;
}

// ---- Which calendars ------------------------------------------------------------------------------------
// Each is shown until it's switched off, but for one of holidays: Agenda has its own.
const cinShown = c => { const v = cinLoad().show[c]; return typeof v === "boolean" ? v : !/holiday/i.test(c); };
function cinShow(c, on) { cinLoad().show[c] = on; cinSave(); }
const cinCals = () => [...new Set(cinLoad().items.map(x => x.c))].filter(Boolean).sort().map(c => [c, cinShown(c)]);

// ---- A day's rows ------------------------------------------------------------------------------------------
// Its events on a day, as agenda.js makes GI Hub's own: c "ph" colours them, ph
// says whose they are, sub is their calendar. One that takes the whole day,
// midnight to midnight, goes on top. What GI Hub has already that day by name and
// start (own) is GI Hub's: call and reading too, should its calendar come back
// from the iPhone under another name.
function cinRows(iso, own) {
  const k = cinLoad(), out = [];
  if (!k.on || !k.items.length) return out;
  const a = agStamp(iso, "00:00"), z = agStamp(agAddDays(iso, 1), "00:00"), name = (t, from) => t.trim().toLowerCase() + "\n" + (from || "");
  const had = new Set(own.map(r => r.k === "read" ? name("Reading", "20:00") : name(r.t, r.from)));
  k.items.forEach((x, i) => {
    if (x.d ? iso < x.d || iso > x.d2 : x.s >= z || (x.e <= a && x.s < a)) return;
    const cont = x.d ? iso > x.d : x.s < a, more = x.d ? iso < x.d2 : x.e > z, all = !!x.d || (cont && more);
    const r = {k: all ? "all" : "ev", t: x.t, sub: x.c, id: "p" + i, from: all || cont ? null : agHM(x.s),
      to: all || more || x.e === x.s ? null : x.e === z ? "24:00" : agHM(x.e), cont, more, allDay: all, c: "ph", ph: true};
    if (all && more) r.last = x.d2 || fmtDate(new Date(x.e - 1));
    if (cinShown(x.c) && !had.has(name(r.t, r.from))) out.push(r);
  });
  return out;
}

// ---- On screen --------------------------------------------------------------------------------------------
// When something was copied: "today at 12:00", "yesterday at 17:00", "Thu 24 Dec at 17:00".
function cinWhen(t) {
  const d = fmtDate(new Date(t)), today = fmtDate(new Date(callNow()));
  return (d === today ? "today" : d === agAddDays(today, -1) ? "yesterday" : tellDay(d)) + " at " + agHM(t);
}
// Under Agenda, when one of them is in what's drawn (html).
const cinCapHTML = html => /\bc-ph\b/.test(html) ? `<p class="ipc-cap">White outlines are events from your iPhone, copied ${cinWhen(cinLoad().at)}.</p>` : "";
// The shortcut run from here, by its name.
const CIN_RUN = "shortcuts://run-shortcut?name=Calendar%20to%20GI%20Hub", CIN_OLD = 864e5;
// At the top of Agenda once the last copy is over a day old: it hasn't run by
// itself, or came to nothing. Said only when the sender has none newer.
function cinOldHTML() {
  const k = cinLoad();
  if (!k.on || !k.at || !cinAsked || callNow() - k.at <= CIN_OLD) return "";
  return `<div class="card ipc-old"><p>Your iPhone's events were last copied ${cinWhen(k.at)}.${k.err ? " " + esc(k.err.why) : ""}</p><a class="btn" href="${CIN_RUN}">Copy now</a></div>`;
}
// One of them, to look at: its days and times (said as tell.js says GI Hub's own),
// its calendar, and the iPhone's Calendar opened on its day.
function cinSheetHTML() {
  const x = cinSheet, day = t => fmtDate(new Date(t)), fresh = agSheetFresh ? " fresh" : "";
  const when = tellSpan(x.d ? {d: x.d, d2: x.d2 > x.d ? x.d2 : null} : {d: day(x.s), d2: day(x.e) > day(x.s) ? day(x.e) : null, s: agHM(x.s), e: x.e > x.s ? agHM(x.e) : null}, callNow());
  return `<div class="scrim${fresh}" data-action="ipcclose"></div><div class="sheet ipcsheet${fresh}" role="dialog" aria-modal="true" aria-label="From your iPhone">` +
    `<div class="grab"></div><div class="shead"><b>From your iPhone</b><button class="iconbtn" data-action="ipcclose" aria-label="Close">${ic("x")}</button></div>` +
    `<b class="ipc-name">${esc(x.t)}</b><p>${esc(when)}</p>${x.c ? `<p>${esc(x.c)}</p>` : ""}` +
    `<p class="ssub">It's from your iPhone, so change it there. GI Hub has it at the next copy.</p>` +
    // calshow: takes a moment as seconds since 2001.
    `<div class="sactions"><a class="btn primary" href="calshow:${Math.floor((x.d ? agStamp(x.d, "12:00") : x.s) / 1000) - 978307200}">Open Calendar</a></div></div>`;
}

// ---- Settings ------------------------------------------------------------------------------------------------
// The iPhone Calendar group: a card for each half, this one and cal-out.js's,
// and what they share: the card, a switch, and an address by its last letters
// with Copy. The button says so itself once it's copied, for a few seconds
// (setSheet.ipcOk: the address copied): a message at the foot of the page is
// behind Settings. A phone that can't copy shows it whole until Settings closes
// (setSheet.ipc: which one).
const ipcCard = (name, on, body, err) => `<div class="card pad remind ipcset"><div class="ipc-h"><b>${name}</b><span class="mono${on ? " ok" : ""}">${on ? "On" : "Off"}</span></div>` +
  body + (err ? `<div class="err" role="alert">${esc(err)}</div>` : "") + `</div>`;
const ipcSw = (on, act, data, name, note) => `<button class="ag-sw" role="switch" aria-checked="${on}" data-action="${act}" ${data}><span><b>${name}</b>` +
  (note ? `<small>${note}</small>` : "") + `</span><i></i></button>`;
const ipcAddrHTML = (act, end, addr) => `<div class="rrow tellkey"><span class="mono">Address</span><span>ending <b>${esc(end)}</b></span>` +
  `<button class="textbtn" data-action="${act}">${setSheet && setSheet.ipcOk === addr ? "Copied" : "Copy"}</button></div>` +
  (setSheet && setSheet.ipc === act ? `<input class="tellshow mono" type="text" readonly value="${esc(addr)}" aria-label="Address">` : "");
function ipcCopy(act, addr) {
  const s = setSheet, redraw = () => { route.keepScroll = true; render(); }, whole = () => { if (setSheet) setSheet.ipc = act; };
  const done = () => { if (s) { s.ipcOk = addr; setTimeout(() => { s.ipcOk = null; if (setSheet === s) quietRedraw(true); }, 4000); } };
  try { navigator.clipboard.writeText(addr).then(() => { done(); redraw(); }, () => { whole(); redraw(); }); }
  catch (e) { whole(); }
}
function ipcGroupHTML() {
  const st = remindState();
  if (st === "none" || st === "install") return "";
  return `<div class="setgrp"><div class="set-h mono"><span>iPhone Calendar</span></div>` + cinSetHTML() + coutSetHTML() + `</div>`;
}
// The iPhone's events: what's sent, before it's on; the shortcut to make, until
// a copy has come; then the last copy, and which calendars show.
const CIN_WHAT = `<p class="rnote">Email invites and your iPhone's other calendars, in Agenda as white outlines. A shortcut copies them when you open or close Calendar or Mail.</p>` +
  `<p class="rnote">It sends the next 90 days: names, times and which calendar. Never notes, places or who's invited. The sender keeps a copy until GI Hub opens, 3 days at most.</p>` +
  `<p class="rnote"><b>No patient names or numbers.</b> Event names go exactly as written, so leave out a calendar that has any.</p>`;
// Leaving a calendar out, so none of it is sent. Its switch in Settings only hides it in Agenda.
const CIN_LEAVE = "add a filter: Calendar, is not, its name. Keep it on All, not Any.";
const CIN_CARDS = `<p class="rnote">Make a shortcut named Calendar to GI Hub from these cards, and run it once.</p>` +
  `<ol class="ipc-steps"><li><b>Find Calendar Events</b>, with 7 days changed to 90. To leave a calendar out, ${CIN_LEAVE}</li>` +
  `<li><b>Text</b>, five lines: Current Date, then Calendar Events as Title, Start Date, End Date and Calendar.</li>` +
  `<li><b>The web card from Tell GI Hub</b>, copied here. At the end of its address, change inbox to calendar, and set its text to Text.</li>` +
  `<li><b>Automation</b>, so it runs by itself: App, for when Calendar or Mail is opened or closed.</li></ol>`;
function cinSetHTML() {
  const k = cinLoad(), ready = tellOn() && !alertsGone, on = ready && k.on, last = k.items.at(-1);
  const tried = k.err ? `<div class="err">Tried ${cinWhen(k.err.at)}. ${esc(k.err.why)}</div>` : "";
  let body;
  if (!ready) body = `<p class="rnote">It uses Tell GI Hub's key: turn Tell GI Hub on first.</p>`;
  else if (!on) body = CIN_WHAT + `<button class="btn primary" data-action="ipcon">Turn on iPhone events</button>`;
  else if (!k.at) body = CIN_CARDS + ipcAddrHTML("ipcaddr", "/calendar", ALERTS_URL + "/calendar") + tried + `<button class="textbtn" data-action="ipcoff">Turn off</button>`;
  else body = `<p class="rnote">Copied ${cinWhen(k.at)}: ${k.n ? `${k.n} event${k.n === 1 ? "" : "s"}, up to ${tellDay(fmtDate(new Date(cinStart(last))))}` : "nothing there but GI Hub's own events"}.</p>` + tried +
    (cinCals().length ? `<p class="rnote"><b>Off only hides a calendar here:</b> its events are still sent. To leave one out, open the shortcut and in Find Calendar Events ${CIN_LEAVE}</p>` : "") +
    `<div class="ipc-sws">${cinCals().map(([c, shown]) => ipcSw(shown, "ipccal", `data-cal="${esc(c)}"`, esc(c), /holiday/i.test(c) ? "Agenda has its own" : "")).join("")}</div>` +
    `<div class="rbtns"><a class="btn" href="${CIN_RUN}">Copy now</a><button class="btn danger" data-action="ipcoff">Turn off</button></div>`;
  return ipcCard("iPhone events in Agenda", on, body, ready ? cinErr : null);
}

// ---- Taps ---------------------------------------------------------------------------------------------------
// Every ipc* action, cal-out.js's too. Returns false when it redraws by itself.
function ipcDispatch(act, d) {
  if (act === "ipcopen") { cinSheet = cinLoad().items[+String(d.id).slice(1)] || null; agSheetFresh = !!cinSheet; }
  else if (act === "ipcclose") cinSheet = null;
  else if (act === "ipcon") cinTurnOn();
  else if (act === "ipcoff") cinTurnOff();
  else if (act === "ipccal") cinShow(d.cal, !cinShown(d.cal));
  else if (act === "ipcaddr") ipcCopy(act, ALERTS_URL + "/calendar");
  else if (act === "ipcoutpart") coutPart(d.p);
  else if (act === "ipcouton") coutTurnOn();
  else if (act === "ipcoutoff") coutTurnOff();
  else if (act === "ipccopy") ipcCopy(act, coutAddr());
  else if (act === "ipcnew") { if (confirm("Make a new address? The old one stops, so delete GI Hub in the iPhone's Calendar and add it again with the new one.")) { if (setSheet) setSheet.ipc = null; coutNew(); } }
  return true;
}
