"use strict";
// GI Hub in the iPhone's Calendar, and so in its widget and on the Watch: your
// events, your calls and your reading nights as a calendar file, made here and
// served by the reminder sender (tools/agenda/calendar.mjs) at an address that
// works like a key, which the iPhone subscribes to. Names and times only: no
// details, no to-dos or work hours, not who's on call or what's read, and none
// of the iPhone's own events (cal-in.js), which would come back to it. It has no
// alerts: GI Hub's own reminders ring for these.
// Loaded after cal-in.js. Full app only: the fellows' build leaves this file out.

// ---- What's in it -----------------------------------------------------------------------------------------
// From four weeks back to a year ahead: [{u, t, a, z}], soonest first. u: the
// same name for the same thing every time it's made; a and z: its start and end
// as the file has them, a day ("20261110"), an hour by whatever clock the
// iPhone is on ("20261110T093000"), or for a call, which is a moment, UTC
// ("20261110T220000Z"); z is null with no end.
const COUT_BACK = 28, COUT_AHEAD = 366, COUT_MAX = 450000;
const coutDay = iso => iso.replace(/-/g, ""), coutAt = (iso, hm) => `${coutDay(iso)}T${hm.replace(":", "")}00`;
const coutUtc = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, "");
function coutList(now, parts) {
  const today = fmtDate(new Date(now)), from = agAddDays(today, -COUT_BACK), days = [], out = [];
  for (let k = 0; k <= COUT_BACK + COUT_AHEAD; k++) days.push(agAddDays(from, k));
  const put = (at, u, t, a, z) => out.push({at, u, t, a, z});
  if (parts.ev) for (const it of agItems()) {
    if (it.todo) continue;
    // What began before the first day and runs into it counts too.
    const len = it.d2 ? agDiff(it.d, it.d2) : 0, first = agAddDays(from, -len);
    const starts = !it.rep ? [it.d].filter(d => d >= first && d <= days[days.length - 1])
      : Array.from({length: len}, (_, k) => agAddDays(first, k)).concat(days).filter(d => agStartsOn(it, d));
    for (const d of starts) {
      const over = agAddDays(d, len + 1);
      put(agStamp(d, it.s || "00:00"), it.id + "-" + coutDay(d), it.t, it.s ? coutAt(d, it.s) : coutDay(d),
        !it.s ? coutDay(over) : it.e ? coutAt(agAddDays(d, len), it.e) : len ? coutAt(over, "00:00") : null);
    }
  }
  const a = agStamp(from, "00:00"), z = agStamp(agAddDays(today, COUT_AHEAD + 1), "00:00");
  if (parts.call) for (const st of callStretches(CallStore.list())) if (st.e > a && st.s < z) put(st.s, "call-" + coutUtc(st.s), "On call", coutUtc(st.s), coutUtc(st.e));
  // The nights the reminders have: the plan is only that far ahead.
  if (parts.read) for (const x of alertPlan(now)) if (x.kind === "study") { const d = fmtDate(new Date(x.t)); put(x.t, "read-" + coutDay(d), "Reading", coutAt(d, "20:00"), null); }
  return out.sort((p, q) => p.at - q.at || (p.u < q.u ? -1 : 1)).map(({u, t, a, z}) => ({u, t, a, z}));
}

// ---- The file ---------------------------------------------------------------------------------------------
const COUT_HEAD = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GI Hub//Agenda//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "NAME:GI Hub", "X-WR-CALNAME:GI Hub",
  "X-APPLE-CALENDAR-COLOR:#D58CFF", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
const coutWords = t => t.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/[\\;,]/g, "\\$&");
// A line over 75 bytes goes on in the next one, which starts with a space; never cut inside a letter.
function coutFold(line) {
  let out = "", n = 0;
  for (const c of line) {
    const p = c.codePointAt(0), w = p < 128 ? 1 : p < 2048 ? 2 : p < 65536 ? 3 : 4;
    if (n + w > 75) { out += "\r\n "; n = 1; }
    out += c; n += w;
  }
  return out;
}
// The list as a calendar file. One with more in it than the sender takes leaves out the furthest off.
function coutText(list, now) {
  const stamp = "DTSTAMP:" + coutUtc(now), foot = "END:VCALENDAR\r\n", when = (k, v) => v.length === 8 ? `${k};VALUE=DATE:${v}` : `${k}:${v}`;
  let out = COUT_HEAD.join("\r\n") + "\r\n";
  for (const x of list) {
    const one = ["BEGIN:VEVENT", `UID:${x.u}@gi-hub`, stamp, when("DTSTART", x.a), ...(x.z ? [when("DTEND", x.z)] : []), "SUMMARY:" + coutWords(x.t), "END:VEVENT"].map(coutFold).join("\r\n") + "\r\n";
    if (out.length + one.length + foot.length > COUT_MAX) break;
    out += one;
  }
  return out + foot;
}

// ---- Its address, and the sender ------------------------------------------------------------------------
// Kept under gi-cal-out-v1, apart from the app's data so it never goes in a
// backup: {on, key, parts, sig, at, live}. key: the 43 random letters in the
// address, made here and kept nowhere else (the sender has their fingerprint);
// parts: what's in it; sig: the fingerprint of the calendar the sender last
// took, and at, when; live: the last four letters of the address it's at there,
// which is still the old one until a new one has got through.
const COUT_STORE = "gi-cal-out-v1", COUT_KEY = /^[A-Za-z0-9_-]{43}$/, COUT_PARTS = ["ev", "call", "read"];
const COUT_FULL = "This iPhone has no room left to keep the address.";
// coutErr: why turning it off, or sending it, didn't work, for Settings.
// coutMade: what the calendar was last made from, so a redraw with nothing new
// makes nothing. coutWait: when the next try is, after one that failed.
let coutKept = null, coutErr = null, coutMade = null, coutSyncing = false, coutWait = 0;
function coutLoad() {
  if (coutKept) return coutKept;
  let k = null;
  try { k = JSON.parse(localStorage.getItem(COUT_STORE) || "null"); } catch (e) {}
  if (!k || typeof k !== "object") k = {};
  const key = typeof k.key === "string" && COUT_KEY.test(k.key) ? k.key : null, parts = k.parts && typeof k.parts === "object" ? k.parts : {};
  coutKept = {on: !!(k.on && key), key, parts: Object.fromEntries(COUT_PARTS.map(p => [p, parts[p] !== false])),
    sig: typeof k.sig === "string" ? k.sig : null, at: +k.at || 0, live: typeof k.live === "string" ? k.live : null};
  return coutKept;
}
function coutSave() { try { localStorage.setItem(COUT_STORE, JSON.stringify(coutKept)); return true; } catch (e) { return false; } }
const coutOn = () => alertsOn() && coutLoad().on, coutAddr = () => `${ALERTS_URL}/feed/${coutLoad().key}.ics`;
// Whether the calendar is at this address yet.
const coutLive = () => coutOn() && coutKept.live === coutKept.key.slice(-4);

// On, or at another address: made here, and the next redraw sends it.
function coutTurnOn() { Object.assign(coutLoad(), {on: true, key: alertsToken(), sig: null, live: null}); coutAgain(); }
function coutNew() { Object.assign(coutLoad(), {key: alertsToken(), sig: null}); coutAgain(); }
function coutAgain() { coutErr = null; coutMade = null; coutWait = 0; coutSave(); }
function coutPart(p) { const {parts} = coutLoad(); parts[p] = !parts[p]; coutSave(); }
// Off once the sender has dropped it, and never at that address again; with no signal it stays on.
function coutTurnOff() {
  coutErr = null;
  return alertsRun(async () => {
    const r = await alertsAsk("DELETE", "/feed");
    if (r.status === 200 || r.status === 401) { coutDrop(); showToast("GI Hub's calendar off"); }
    else coutErr = alertsNoGo(r.status);
    if (setSheet) quietRedraw(true);
  });
}
// The sender has dropped it: so does the phone, all but what was in it.
function coutDrop() { Object.assign(coutLoad(), {on: false, key: null, sig: null, at: 0, live: null}); coutErr = null; coutMade = null; coutSave(); }

// After each redraw, as alerts.js does with its plan: a calendar that isn't the
// one the sender has goes to it, one at a time, with a minute's wait after a
// failure. Its fingerprint has today in it, so it goes once a day whatever
// happens: the sender forgets one it hasn't been sent for a month.
const coutFrom = () => JSON.stringify([fmtDate(new Date(callNow())), coutLoad().key, coutKept.parts, agItems(), CallStore.list(), Store.state.study]);
function coutSync() {
  if (coutSyncing || alertsBusy || alertsGone || !coutOn() || callNow() < coutWait || coutFrom() === coutMade) return;
  coutSyncing = true;
  alertsRun(async () => {
    try { await coutSend(); } finally { coutSyncing = false; }
    coutSync();
  });
}
async function coutSend() {
  if (!coutOn()) return;
  const k = coutKept, key = k.key, from = coutFrom(), now = callNow(), list = coutList(now, k.parts), sig = await tellFp(JSON.stringify([fmtDate(new Date(now)), key, list]));
  if (sig !== k.sig) {
    // An address the phone couldn't keep would be one nobody can turn off.
    const kept = coutSave(), r = kept ? await alertsAsk("PUT", "/feed", {h: await tellFp(key), text: coutText(list, now)}) : {status: 0};
    if (r.status === 200) { Object.assign(k, {sig, at: now, live: key.slice(-4)}); coutSave(); coutErr = null; }
    else {
      coutWait = now + ALERTS_RETRY; coutErr = !kept ? COUT_FULL : r.status ? alertsNoGo(r.status) : null;
      if (r.status === 401) alertsGone = true;
    }
    if (setSheet) quietRedraw(true);
    if (r.status !== 200) return;
  }
  coutMade = from;
}

// ---- Settings ------------------------------------------------------------------------------------------------
// Its card in the iPhone Calendar group (cal-in.js): what the sender would keep
// and who could read it, before it's on; then the address, how to add it to the
// iPhone, and what's in it.
const COUT_WHAT = `<p class="rnote">Your events, call and reading nights in the iPhone's own Calendar, so you see them when you answer an invite. A change gets there an hour later at best.</p>` +
  `<p class="rnote">The sender keeps a year of them: names, days and times. Never notes, staff names or pager numbers. Whoever has the address can read it, so it's long and secret, and a new one stops the old.</p>` +
  `<p class="rnote"><b>No patient names or numbers.</b> Event names go exactly as you wrote them.</p>`;
const COUT_HOW = `<p class="rnote">In the iPhone's Calendar, tap Calendars, Add Calendar, then Add Subscription Calendar. Paste, tap Find, and keep the name GI Hub. Then tap the info button beside it and turn Event Alerts off, so nothing rings twice.</p>`;
const COUT_SAYS = {ev: ["Events", "Not to-dos or work hours"], call: ["Call", "As On call, from start to end"], read: ["Reading nights", "As Reading, at 20:00"]};
function coutSetHTML() {
  const k = coutLoad(), ready = alertsOn() && !alertsGone, on = ready && k.on;
  const sws = `<div class="ipc-sws">${COUT_PARTS.map(p => ipcSw(k.parts[p], "ipcoutpart", `data-p="${p}"`, ...COUT_SAYS[p])).join("")}</div>`;
  let body;
  if (!ready) body = `<p class="rnote">It uses the reminder sender: turn reminders on first.</p>`;
  else if (!on) body = COUT_WHAT + sws + `<button class="btn primary" data-action="ipcouton">Turn on GI Hub's calendar</button>`;
  else body = ipcAddrHTML("ipccopy", k.key.slice(-4) + ".ics", coutAddr()) +
    (coutLive() ? COUT_HOW : `<p class="rnote">${!coutWait ? "Sending it." : coutErr ? "Not sent yet: GI Hub tries again by itself." : "Not sent yet: it goes by itself once there's signal."} ` +
      (k.live ? `Until then the old address, ending <b>${esc(k.live)}.ics</b>, still works.` : "The address works after that.") + `</p>`) +
    sws + (coutLive() ? `<p class="rnote">Last sent ${cinWhen(k.at)}.</p>` : "") +
    `<div class="rbtns"><button class="btn" data-action="ipcnew">New address</button><button class="btn danger" data-action="ipcoutoff">Turn off</button></div>`;
  return ipcCard("GI Hub in the iPhone's Calendar", on, body, ready ? coutErr : null);
}

if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", () => { if (!FELLOWS && coutOn()) { coutWait = 0; coutSync(); } });
