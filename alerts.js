"use strict";
// GI Hub's reminders, sent by the reminder sender (tools/agenda/worker.mjs):
// every reminder this phone wants over the next five weeks, as kinds and times
// only, and joining the sender. The words stay on the phone, in the brief
// remind.js saves, so no titles, names or notes leave it; only with Tell GI Hub
// on does what Agenda has ahead go with the plan (tellHave in tell.js: names,
// days and times, never notes). Loaded after remind.js; reads agenda.js,
// call.js, study.js and app.js when it runs. Full app only: the fellows' build
// leaves this file out.

const ALERT_DAYS = 35;                // how far ahead the sender is told: five weeks

const alertDay = (d0, k, h = 0) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + k, h);
const alertMidnight = now => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

// How many days before its event an alert can go, at most (a month as 31).
const alertReach = al => Math.max(1, ...al.filter(agAlertDay).map(c => { const b = agAlertBase(c); return +b.slice(0, -1) * AG_ALERT_DAYS[b.slice(-1)]; }));
// Each time an event starts with an alert that goes in the plan's days, or
// the day before them (one that arrives late still finds its words): its id
// with the day, the day, the start ("HH:MM", null all day), title, note, and
// when its alerts go: ahead, those a day or more before (they go together by
// day and time), and soon, those minutes before. One at or after the start
// never goes. A to-do still to ask (not done that day, fewer than two
// Tomorrows) is there on its day with todo and its question instead. The
// service worker writes the notification from this.
function alertOccurrences(now) {
  const d0 = alertMidnight(now), from = alertDay(d0, -1).getTime(), to = alertDay(d0, ALERT_DAYS).getTime(), out = [];
  const its = agState().items.map(it => {
    const al = it.todo ? [] : agAlerts(it);
    return {it, al, last: it.todo ? ALERT_DAYS : al.length ? ALERT_DAYS + alertReach(al) : -1};
  });
  const most = Math.max(ALERT_DAYS, ...its.map(x => x.last));
  for (let k = 0; k <= most; k++) {
    const iso = fmtDate(alertDay(d0, k));
    for (const {it, al, last} of its) {
      if (k > last || !agStartsOn(it, iso)) continue;
      if (it.todo) {
        if (!agTodoDone(it, iso) && it.todo.tom < 2) out.push({id: it.id + "@" + iso, d: iso, s: it.s, t: it.t, n: it.n, todo: true, q: it.todo.q});
        continue;
      }
      const by = agAlertBy(iso, it.s), ahead = [], soon = [];
      for (const c of al) {
        const t = agAlertAt(c, iso, it.s);
        // Minutes before can be at the start; a day or more before never at or after it.
        if (t !== null && (!agAlertDay(c) || t < by) && t >= from && t < to) (agAlertDay(c) ? ahead : soon).push(t);
      }
      if (ahead.length || soon.length)
        out.push({id: it.id + "@" + iso, d: iso, s: it.s, t: it.t, n: it.n, ahead: ahead.sort((a, b) => a - b), soon: soon.sort((a, b) => a - b)});
    }
  }
  return out;
}

// Every reminder from local midnight today for ALERT_DAYS days, soonest
// first: Monday and Wednesday at 08:00 except on a day you're away, Sunday at
// 17:00, 20:00 on reading nights until the book is read, an hour before each
// call, each event's alerts (with ids, the events an evening's reminder is
// for), and each to-do's one ask at its time. The same all day, so redrawing
// the app never sends it again.
const alertAt = (day, hm) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), +hm.slice(0, 2), +hm.slice(3)).getTime();
function alertPlan(now) {
  const d0 = alertMidnight(now), from = d0.getTime(), to = alertDay(d0, ALERT_DAYS).getTime(), out = [];
  const str = callStretches(CallStore.list()), taken = studyStretchList();
  // Paused and "Not tonight" nights have no reading, so no 20:00 reminder either.
  const sd = Store.state.study || {}, pauses = sd.pauses || [], reading = studyCursorNow(sd.log) < studySeq().total;
  for (let k = 0; k < ALERT_DAYS; k++) {
    const day = alertDay(d0, k), wd = day.getDay(), epa = {1: "week", 3: "ask"}[wd];
    if (epa && !agAwayOn(fmtDate(day))) out.push({t: alertDay(d0, k, 8).getTime(), kind: epa});
    if (wd === 0) out.push({t: alertDay(d0, k, 17).getTime(), kind: "pearls"});
    if (reading && studyNightKind(day, taken, pauses) === "read") out.push({t: studyEveningMs(day), kind: "study"});
  }
  for (const st of str) out.push({t: st.s - HOUR_MS, kind: "call", s: st.s});
  const eves = new Map();
  for (const o of alertOccurrences(now)) {
    const day = agDate(o.d);
    if (o.todo) { out.push({t: alertAt(day, o.s), kind: "todo", id: o.id}); continue; }
    for (const t of o.soon) out.push({t, kind: "ev", s: alertAt(day, o.s), id: o.id});
    // A day or more before: one reminder for a day and time, however many events it names.
    for (const t of o.ahead) {
      const id = o.id.split("@")[0], had = eves.get(t + o.d);
      if (had) had.ids.push(id);
      else { const a = {t, kind: "eve", d: o.d, ids: [id]}; eves.set(t + o.d, a); out.push(a); }
    }
  }
  return out.filter(a => a.t >= from && a.t < to).sort((a, b) => a.t - b.t);
}

// ---- Joining the sender ----------------------------------------------------------------------------
// The sender's address (tools/agenda/wrangler.toml). The phone keeps
// {tok, key, sent} under gi-alerts-v1, apart from the app's data so it never
// goes in a backup: the token that shows the sender it's this phone (made here
// at random; the sender keeps only its fingerprint, and the first phone to
// connect holds it), the sender's public key this phone subscribed with, the
// last plan the sender took, and the last list of what Agenda has it kept (have).
const ALERTS_URL = "https://gi-hub-agenda.lethalnifty.workers.dev", ALERTS_STORE = "gi-alerts-v1";
const ALERTS_RETRY = 60000;           // after a failed upload, a minute before the next try

// alertsKept: what's kept. alertsGone: the sender said it no longer reaches
// this phone. alertsBusy: turning on, for Settings. alertsWork: the sender
// work in flight, one piece at a time, in order (tests wait on it). alertsHad:
// the last list offered since GI Hub opened, kept or not, so an older sender
// that keeps none isn't asked over and over.
let alertsKept = null, alertsGone = false, alertsBusy = false, alertsWork = null, alertsSyncing = false, alertsWait = 0, alertsHad = null;
function alertsLoad() {
  if (alertsKept) return alertsKept;
  try { alertsKept = JSON.parse(localStorage.getItem(ALERTS_STORE) || "null"); } catch (e) {}
  if (!alertsKept || typeof alertsKept !== "object") alertsKept = {};
  return alertsKept;
}
function alertsSave() {
  try { if (alertsKept.tok) localStorage.setItem(ALERTS_STORE, JSON.stringify(alertsKept)); else localStorage.removeItem(ALERTS_STORE); } catch (e) {}
}
const alertsOn = () => !FELLOWS && !!(alertsLoad().tok && alertsKept.key);
// 32 random bytes in base64url: the 43 characters the sender expects.
function alertsToken() {
  let s = "";
  for (const b of crypto.getRandomValues(new Uint8Array(32))) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const alertsNoGo = st => st === 0 ? "Couldn't reach GI Hub's sender. Try again when you have signal." :
  st === 401 ? "GI Hub's sender is connected to another phone. Ask Claude to free it." : `GI Hub's sender answered with error ${st}. Try again later.`;

// One request: {status, data}; status 0 with no connection, or no answer in 30 seconds.
async function alertsAsk(method, p, body, tok = alertsLoad().tok) {
  if (typeof fetch !== "function") return {status: 0, data: null};
  const ctl = typeof AbortController === "function" ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), 30000);
  try {
    const headers = {};
    if (tok) headers.Authorization = "Bearer " + tok;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(ALERTS_URL + p, {method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl ? ctl.signal : undefined});
    let data = null;
    try { data = JSON.parse(await res.text()); } catch (e) {}
    return {status: res.status, data};
  } catch (e) { return {status: 0, data: null}; }
  finally { clearTimeout(t); }
}
// One file from the sender (a shared sheet's picture): {status, bytes, type};
// status 0 with no connection, or not all of it in time (a minute).
async function alertsBytes(p, tok = alertsLoad().tok, ms = 60000) {
  if (typeof fetch !== "function") return {status: 0, bytes: null, type: ""};
  const ctl = typeof AbortController === "function" ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(ALERTS_URL + p, {method: "GET", headers: tok ? {Authorization: "Bearer " + tok} : {}, signal: ctl ? ctl.signal : undefined});
    if (res.status !== 200) return {status: res.status, bytes: null, type: ""};
    return {status: 200, bytes: await res.arrayBuffer(), type: (res.headers && res.headers.get("Content-Type")) || ""};
  } catch (e) { return {status: 0, bytes: null, type: ""}; }
  finally { clearTimeout(t); }
}
function alertsRun(fn) {
  alertsWork = (alertsWork || Promise.resolve()).then(fn).catch(() => {});
  return alertsWork;
}

// What the sender doesn't have yet, as the upload that tells it, or null: the
// plan, what Tell GI Hub picked up (ack: the sender stops reminding from its own
// copy), and what Agenda has now (have), which goes whenever it changed and
// always with an ack, since what was filed is then nowhere else.
function alertsNews() {
  const now = callNow(), tell = typeof tellOn === "function" && tellOn(), body = {list: alertPlan(now)}, ack = tell ? tellAcks() : [], have = tell ? tellHave(now) : null;
  const sent = JSON.stringify(body.list), had = have && JSON.stringify(have), more = had && had !== alertsKept.have && had !== alertsHad;
  if (sent === alertsKept.sent && !ack.length && !more) return null;
  if (ack.length) body.ack = ack;
  if (have && (ack.length || more)) body.have = have;
  return {body, sent, had: body.have ? had : null};
}
// It goes to the sender. A failure waits a minute; a refused token means the
// sender no longer knows this phone.
async function alertsSend() {
  const news = alertsNews();
  if (!news) return;
  const r = await alertsAsk("PUT", "/alerts", news.body);
  if (r.status === 200) {
    alertsKept.sent = news.sent;
    if (news.had) { alertsHad = news.had; alertsKept.have = r.data && r.data.have ? news.had : null; }
    alertsSave(); alertsWait = 0;
    if (news.body.ack) tellAcked(news.body.ack);
    return;
  }
  alertsWait = callNow() + ALERTS_RETRY;
  if (r.status === 401) alertsGone = true;
}
// The last list of what Agenda has that the sender kept (null: none, when Tell
// GI Hub is turned on, or off, and it starts over).
function alertsHave(text) { alertsHad = text; alertsKept.have = text; alertsSave(); }
// After each redraw: what's new goes to the sender. One upload at a time,
// a change saved while one is on its way goes straight after it, and after a
// failure nothing for a minute (and again whenever GI Hub opens).
// It only changes with what's saved or at midnight, so redraws cost nothing.
function alertsSync() {
  if (alertsSyncing || alertsBusy || alertsGone || !alertsOn() || callNow() < alertsWait) return;
  if (!alertsNews()) return;
  alertsSyncing = true;
  alertsRun(async () => {
    try { await alertsSend(); } finally { alertsSyncing = false; }
    if (alertsGone && (route.page === "week" || setSheet)) quietRedraw(true);
    else alertsSync();
  });
}
// GI Hub opened on a connected phone: does the sender still reach it, with the
// key it subscribed with, and does it still have the plan?
function alertsCheck() {
  if (!alertsOn()) return Promise.resolve();
  return alertsRun(async () => {
    const r = await alertsAsk("GET", "/status");
    if (r.status === 401) alertsGone = true;
    else if (r.status === 200 && r.data) {
      alertsGone = !r.data.sub || r.data.key !== alertsKept.key;
      if (!r.data.kept && alertsKept.sent) { alertsKept.sent = null; alertsHave(null); }
    }
    alertsWait = 0;
  });
}

// Turn on, Move reminders, or Turn on again: permission, the sender's key, a
// fresh subscription made with it, this phone to the sender, the plan, a test.
function alertsConnect() {
  remindErr = null; alertsBusy = true;
  // Asked in the tap itself: iPhone shows the question only to a tap, not to
  // anything that waited first.
  const asked = new Promise(ok => { const p = Notification.requestPermission(ok); if (p && p.then) p.then(ok); });
  route.keepScroll = true; render();
  return alertsRun(async () => {
    try { remindErr = await alertsJoin(await asked); }
    catch (e) { remindErr = "Couldn't turn on reminders. Open GI Hub from the home screen and try again."; }
    alertsBusy = false;
    route.keepScroll = true; render();
  });
}
// The steps in order, after the permission answer: the message to show when one fails, or null.
async function alertsJoin(perm) {
  if (perm !== "granted") return perm === "denied" ? null : "Reminders need permission to show notifications. Tap the button again.";
  const v = await alertsAsk("GET", "/vapid");
  if (v.status !== 200 || !v.data || typeof v.data.key !== "string") return alertsNoGo(v.status);
  const reg = await navigator.serviceWorker.ready;
  // One subscription per app, tied to one sender's key: the one there goes first.
  const old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe();
  remindSub = null;
  const sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: remindB64(v.data.key)});
  const tok = alertsLoad().tok || alertsToken();
  const r = await alertsAsk("PUT", "/sub", {sub: sub.toJSON(), key: v.data.key}, tok);
  if (r.status !== 200) {
    try { await sub.unsubscribe(); } catch (e) {}
    return alertsNoGo(r.status);
  }
  alertsKept = {tok, key: v.data.key, sent: null}; alertsSave(); alertsHad = null;
  remindSub = sub.toJSON(); alertsGone = false; alertsWait = 0;
  await alertsSend();
  await alertsAsk("POST", "/test");
  showToast("Reminders on. A test reminder is on its way.");
  return null;
}
// Send a test: one test reminder now.
function alertsTest() {
  remindErr = null;
  return alertsRun(async () => {
    const r = await alertsAsk("POST", "/test"), push = r.data && r.data.status;
    if (r.status === 200 && push >= 200 && push < 300) showToast("Test reminder sent");
    else if (r.status === 401 || r.status === 404 || push === 404 || push === 410) alertsGone = true;
    else remindErr = r.status === 200 ? `The push service turned the test away (error ${push}). Try again later.` : alertsNoGo(r.status);
    route.keepScroll = true; render();
  });
}
// Turn off: the sender forgets this phone's subscription and plan, and any
// calendar shared through it (cal-in.js, cal-out.js), and the subscription goes.
// The sender keeps holding this phone's token, and the phone keeps it too, so only
// this phone can turn reminders back on.
function alertsDisconnect() {
  remindErr = null;
  return alertsRun(async () => {
    const r = alertsOn() ? await alertsAsk("DELETE", "/sub") : null;
    // With a calendar shared, the sender holds more than reminders: they stay on until it has let go of it.
    if (r && r.status !== 204 && r.status !== 401 && (cinLoad().on || coutLoad().on)) { remindErr = alertsNoGo(r.status); route.keepScroll = true; render(); return; }
    try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    try { await (await caches.open(REMIND_CACHE)).delete("__gi-push.json"); } catch (e) {}
    alertsKept = alertsLoad().tok ? {tok: alertsKept.tok} : {};
    alertsSave();
    remindSub = null; remindLast = null; alertsGone = false;
    cinDrop(); if (coutLoad().on) coutDrop();
    showToast("Reminders off on this phone");
    route.keepScroll = true; render();
  });
}
