"use strict";
// Tell GI Hub on the phone. What you say to the Back Tap shortcut goes to the
// reminder sender (tools/agenda), which files it on the spot, or leaves it for
// Claude's cloud task. This tells the sender what Agenda has, so it knows what
// you mean; picks up what was filed, puts it in GI Hub once, or changes the very
// thing it names, and confirms it with the next plan upload, so the sender stops
// reminding from its own copy. Kept under gi-tell-v1, apart from the app's data
// so it never goes in a backup: {on, keys: {shortcut, claude} | null, added:
// [entry], seen: [ids], ack: [ids], wait, me}; me is the roster name last given
// to the sender (for shift schedules). The sender keeps only the keys'
// fingerprints. Loaded after alerts.js; reads agenda.js, pearls.js and app.js
// when it runs. Full app only: the fellows' build leaves this file out.

const TELL_STORE = "gi-tell-v1";
const TELL_EVERY = 20000;             // at most one pickup every 20 seconds
const TELL_AHEAD = 90;                // a change looks for what it means from today to 90 days ahead
const TELL_SEEN_MAX = 500, TELL_ACK_MAX = 200, TELL_ADDED_MAX = 40, TELL_CHOICES = 4;
const TELL_ID = /^a[a-z0-9]{10}$/;
// Words that say nothing about which event a change means.
const TELL_SKIP = new Set(["the", "my", "with", "and", "for", "appointment", "appt"]);

// tellKept: what's kept. tellBusy: making keys, for Settings. tellLast: the
// last pickup, and tellNext the timer for one asked for too soon after it.
// tellShow: a key shown whole, on a phone that can't copy. tellResult: the test
// set's score, once asked for.
let tellKept = null, tellBusy = false, tellLast = -Infinity, tellNext = null, tellErr = null, tellShow = null, tellResult = null;
function tellLoad() {
  if (tellKept) return tellKept;
  let k = null;
  try { k = JSON.parse(localStorage.getItem(TELL_STORE) || "null"); } catch (e) {}
  const arr = v => Array.isArray(v) ? v : [], keys = k && k.keys;
  tellKept = {on: !!(k && k.on), keys: keys && typeof keys.shortcut === "string" && typeof keys.claude === "string" ? {shortcut: keys.shortcut, claude: keys.claude} : null,
    added: arr(k && k.added), seen: arr(k && k.seen), ack: arr(k && k.ack), wait: (k && k.wait) || null,
    out: arr(k && k.out).filter(x => x && typeof x.text === "string" && typeof x.at === "string"),
    me: k && typeof k.me === "string" ? k.me : ""};
  return tellKept;
}
// The name the call sheets know you by (the call roster's, from its first
// check), for Claude to find your shifts on a shared shift schedule; "" with none.
const tellMe = () => typeof RosterStore === "object" && RosterStore.state && typeof RosterStore.state.me === "string"
  ? RosterStore.state.me.trim().slice(0, 40) : "";
function tellSave() { try { localStorage.setItem(TELL_STORE, JSON.stringify(tellKept)); } catch (e) {} }
const tellOn = () => alertsOn() && !!(tellLoad().on && tellKept.keys);

// ---- The keys -------------------------------------------------------------------------------------
async function tellFp(key) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
}
// Turn on, or New keys: two fresh keys, and only their fingerprints to the
// sender. The old keys stop working as soon as the new ones are in.
function tellNewKeys() {
  tellErr = null; tellBusy = true; tellShow = null;
  return alertsRun(async () => {
    const keys = {shortcut: alertsToken(), claude: alertsToken()};
    try {
      const r = await alertsAsk("PUT", "/tell", {shortcut: await tellFp(keys.shortcut), claude: await tellFp(keys.claude)});
      // New keys: the name goes to the sender again at the next pickup, and what Agenda has now.
      if (r.status === 200) { const k = tellLoad(); k.on = true; k.keys = keys; k.me = ""; tellSave(); alertsHave(null); alertsSync(); }
      else { tellErr = alertsNoGo(r.status); if (r.status === 401) alertsGone = true; }
    } finally { tellBusy = false; }
    if (setSheet) quietRedraw(true);
  });
}
const tellTurnOn = tellNewKeys;
// Turn off: neither key opens anything any more. With no signal it stays on.
function tellTurnOff() {
  tellErr = null; tellShow = null;
  return alertsRun(async () => {
    const r = await alertsAsk("DELETE", "/tell");
    if (r.status === 200 || r.status === 401) { const k = tellLoad(); k.on = false; k.keys = null; k.wait = null; tellSave(); alertsHave(null); showToast("Tell GI Hub off"); }
    else tellErr = alertsNoGo(r.status);
    if (setSheet) quietRedraw(true);
  });
}
// Copy: the whole key on the clipboard. A phone that can't copy shows it whole instead.
function tellCopy(which) {
  const k = tellLoad().keys, key = k && k[which];
  if (!key) return;
  const redraw = () => { route.keepScroll = true; render(); };
  try {
    navigator.clipboard.writeText(key).then(() => { showToast(which === "shortcut" ? "Shortcut key copied" : "Claude key copied"); redraw(); },
      () => { tellShow = which; redraw(); });
  } catch (e) { tellShow = which; }
}

// ---- What GI Hub has -----------------------------------------------------------------------------------
// What Agenda has, for the sender to know what you mean and answer at once: it
// goes with the plan (alerts.js). The events and the to-dos not done that come
// from today to 90 days ahead, soonest first, and whatever was said in the last
// day, however far off. Names, days and times only: never an event's details,
// nor a note's words.
const TELL_HAVE_MAX = 400, TELL_SAYS = ["d2", "s", "e", "al", "c", "rep", "every", "until", "days", "nth"];
// The day one comes next, as far as that looks, or null.
function tellComes(it, today) {
  const left = iso => !(it.todo && agTodoDone(it, iso));
  if (!it.rep) return (it.d2 || it.d) >= today && it.d <= agAddDays(today, TELL_AHEAD) && left(it.d) ? it.d : null;
  for (let k = 0; k <= TELL_AHEAD; k++) { const iso = agAddDays(today, k); if (agStartsOn(it, iso) && left(iso)) return iso; }
  return null;
}
function tellHave(now) {
  const today = fmtDate(new Date(now)), said = new Set(tellLoad().added.filter(e => e.on && e.at > now - TELL_SHOW).map(e => e.on)), out = [];
  for (const it of agState().items) {
    const on = tellComes(it, today) || (said.has(it.id) && !(it.todo && it.todo.done) ? it.d : null);
    if (!on) continue;
    const x = {id: it.id, kind: it.todo ? "todo" : "event", t: it.t, d: it.d};
    for (const k of TELL_SAYS) if (it[k]) x[k] = it[k];
    if (it.todo && it.todo.q) x.q = it.todo.q;
    // The days left out or done that are over say nothing any more.
    for (const [k, days] of [["skip", it.skip], ["did", it.todo && it.todo.did]]) { const ahead = (days || []).filter(d => d >= today); if (ahead.length) x[k] = ahead; }
    out.push([on + (it.s || ""), x]);
  }
  const notes = [...said].filter(id => { const x = tellThing(id); return x && !x.d; }).map(id => ({id, kind: "note"}));
  return [...out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(x => x[1]), ...notes].slice(0, TELL_HAVE_MAX);
}

// ---- Picking up -----------------------------------------------------------------------------------
// What was filed, at most once every 20 seconds (force: a push said there's
// something); asked for sooner, it looks once more when those are up, so what
// you just said isn't missed. Each result goes in once, then waits in ack to be
// confirmed by the next plan upload. Redraws only when something changed,
// nothing is open and no field has focus, so a pickup never pulls a sheet or
// the keyboard away.
function tellPick(force) {
  if (!tellOn() || alertsGone) return Promise.resolve();
  tellFlush();
  const now = callNow(), since = now - tellLast;
  if (!force && since < TELL_EVERY) {
    if (!tellNext) tellNext = setTimeout(() => { tellNext = null; tellPick(); }, TELL_EVERY - since);
    return Promise.resolve();
  }
  tellLast = now;
  return alertsRun(async () => {
    // Your roster name, whenever it isn't the one the sender has: kept as sent only once it's there.
    const me = tellMe();
    if (me !== tellLoad().me && (await alertsAsk("PUT", "/tell/me", {me})).status === 200) { tellLoad().me = me; tellSave(); }
    const r = await alertsAsk("GET", "/results");
    if (r.status === 401) { alertsGone = true; return; }
    if (r.status !== 200 || !r.data || !Array.isArray(r.data.results)) return;
    const k = tellLoad(), seen = new Set(k.seen);
    let fresh = 0;
    for (const res of r.data.results) {
      if (!res || typeof res.id !== "string" || !TELL_ID.test(res.id)) continue;
      if (!seen.has(res.id)) {
        // A call schedule or swap comes with its pictures or not at all: without
        // them it waits for the next pickup, unconfirmed.
        const roster = res.kind === "call" || res.kind === "callswap";
        const e = !roster ? tellApply(res, callNow()) : typeof rosterTake === "function" ? await rosterTake(res, callNow()) : null;
        if (e === undefined) continue;
        seen.add(res.id); k.seen.push(res.id);
        if (e) { tellRow(e); fresh++; }
      }
      if (!k.ack.includes(res.id)) k.ack.push(res.id);
    }
    const was = JSON.stringify(k.wait);
    k.seen = k.seen.slice(-TELL_SEEN_MAX); k.ack = k.ack.slice(-TELL_ACK_MAX); k.added = tellTrim(k.added);
    k.wait = r.data.wait || null;
    tellSave();
    if (fresh || was !== JSON.stringify(k.wait)) quietRedraw();
    alertsSync();
  });
}
// Picked up and waiting to be confirmed by the next plan upload (alerts.js).
const tellAcks = () => tellLoad().ack.slice();
function tellAcked(ids) {
  const k = tellLoad(), done = new Set(ids);
  k.ack = k.ack.filter(id => !done.has(id));
  tellSave();
}

// ---- Putting it in GI Hub ----------------------------------------------------------------------------
const tellDay = iso => { const d = agDate(iso); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const tellWhen = (d, s) => tellDay(d) + (s ? ", " + s : "");
const tellHM = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const tellSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// One thing by the id the sender knows it by: an event or a to-do, or the note
// it became (the same ten characters after an n). A copy, or null; a note has no day.
const tellNoteId = id => "n" + id.slice(1);
function tellThing(id) {
  const a = agState(), x = a.items.find(y => y.id === id) || a.notes.find(y => y.id === tellNoteId(id));
  return x ? JSON.parse(JSON.stringify(x)) : null;
}
// Makes it x (null: gone), where it was in the list if it was there.
function tellPut(id, x) {
  const a = agState(), put = (list, key, y) => { const i = list.findIndex(z => z.id === key); if (i >= 0) list.splice(i, 1, ...(y ? [y] : [])); else if (y) list.push(y); };
  put(a.items, id, x && x.d ? x : null);
  put(a.notes, tellNoteId(id), x && !x.d ? x : null);
  if (a.notes.length > AG_NOTES_MAX) a.notes.splice(0, a.notes.length - AG_NOTES_MAX);
  Store.save();
}
// What's there with the sender's fields put on it (to; null clears one), as
// Agenda keeps it. What only the phone has stays: the details, with new ones
// after them, a note's words when it becomes something with another name, and the
// days left out or done that are over. A to-do at a new day or time asks again.
function tellWith(id, x, to, now) {
  const today = fmtDate(new Date(now)), had = x || {}, own = had.n || "", kind = to.kind || (!had.d ? "note" : had.todo ? "todo" : "event");
  const t = to.t || had.t || "", ts = x ? had.ts || "" : new Date(now).toISOString();
  if (kind === "note") return t ? {id: tellNoteId(id), t: (own && !t.includes(own) ? t + "\n" + own : t).slice(0, AG_NOTE_T), ts} : null;
  const words = had.t || "", kept = had.d ? own : words === t ? "" : words.startsWith(t + "\n") ? words.slice(t.length + 1) : words;
  const n = !to.n || kept.includes(to.n) ? kept : !kept || to.n.includes(kept) ? to.n : `${kept} · ${to.n}`;
  const days = (k, mine) => k in to ? [...(mine || []).filter(d => d < today), ...(to[k] || [])] : mine;
  const y = {...had, ...to, id, t, n, ts, skip: days("skip", had.skip), todo: null};
  if (kind === "todo") {
    const was = had.todo || {}, again = !had.todo || ["d", "s"].some(k => k in to && to[k] !== had[k]);
    y.todo = {q: "q" in to ? to.q || "" : was.q || "", tom: again ? 0 : was.tom, done: again ? null : was.done, did: days("did", was.did)};
  }
  return agItemClean(y);
}
// What a thing is, in a line, and what became of it: from was to is (null: gone).
const tellLine = x => !x.d ? "Note: " + x.t : `${x.todo ? "To-do: " : ""}${x.t}, ${tellWhen(x.d, x.s)}` + (x.d2 ? ` to ${tellDay(x.d2)}` : "") + (x.rep ? `, ${agRepWords(x)}` : "");
function tellNews(was, is) {
  if (!is) return `Cancelled: ${!was.d ? was.t : `${was.t}, ${tellWhen(was.d, was.s)}`}`;
  const kind = x => !x.d ? "a note" : x.todo ? "a to-do" : "an event", f = {};
  if (kind(is) !== kind(was)) return `Now ${kind(is)}: ${!is.d ? is.t : `${is.t}, ${tellWhen(is.d, is.s)}`}`;
  if (!is.d) return "Changed: " + is.t;
  if (is.d !== was.d || is.s !== was.s) return `Moved: ${is.t} to ${tellWhen(is.d, is.s)}`;
  for (const k of ["e", "d2", "al", "rep"]) if (is[k] && !tellSame(is[k], was[k])) f[k] = is[k];
  if (is.n && is.n !== was.n) f.n = was.n && is.n.startsWith(was.n + " · ") ? is.n.slice(was.n.length + 3) : is.n;
  return `Changed: ${is.t}, ${noteNews(is, f)}`;
}
// Something said about a thing GI Hub has, by its id (r.on): cancelled, its fields
// changed (to), or put back (undo) as the sender knew it (x) on the phone's own
// copy, which has its details. What was done, for the card, or null when nothing was.
function tellSet(r, e, now) {
  const before = tellThing(r.on), chk = r.chk ? " (check this)" : "", entry = {...e, on: r.on};
  if (r.cancel) {
    if (!before) return null;
    tellPut(r.on, null);
    return {...entry, line: tellNews(before, null) + chk, undo: {put: before}};
  }
  const back = r.kind === "undo", had = before || (back ? (tellLoad().added.filter(x => x.on === r.on && x.undo && x.undo.put).at(-1) || {undo: {}}).undo.put : null);
  if (!had && !back) return {...e, line: `Not changed: ${r.m} isn't in GI Hub any more`};
  const is = tellWith(r.on, had, back ? {...Object.fromEntries([...TELL_SAYS, "q", "skip", "did"].map(k => [k, null])), ...r.x} : r.to || {}, now);
  if (!is || tellSame(is, before)) return null;
  tellPut(r.on, is);
  return before ? {...entry, kind: "change", line: tellNews(before, is) + chk, undo: {put: before}} : {...entry, kind: tellKind(is), line: "Back: " + tellLine(is), undo: {del: r.on}};
}
const tellKind = x => !x.d ? "note" : x.todo ? "todo" : "event";
// On the card, one row a thing: what's said next about one that's there is the
// same row's. Added out loud and changed since, it's still just added; changed
// again, Undo still goes to where it was first; taken out or put back again,
// there's nothing to show (ok), and its copy stays for a spoken undo.
function tellRow(e) {
  const k = tellLoad(), was = e.on && k.added.find(x => x.on === e.on && !x.ok && x.undo), is = e.on && tellThing(e.on);
  if (was && was.undo.del && is) Object.assign(e, {kind: tellKind(is), line: tellLine(is), undo: was.undo});
  else if (was && (was.undo.del || e.undo.del || tellSame(was.undo.put, is))) e.ok = true;
  else if (was && is) Object.assign(e, {line: tellNews(was.undo.put, is), undo: was.undo});
  k.added = [...k.added.filter(x => !e.on || x.on !== e.on), e];
}
// An event Agenda has, filed again (a revised shift schedule, or said twice):
// it takes on what's new, and Undo puts back what it was. Null with nothing new.
function tellAgain(x, r, e) {
  const f = noteNew(x, r), before = tellThing(x.id);
  if (!Object.keys(f).length) return null;
  const line = `Changed: ${x.t}, ${noteNews(x, f)}` + (r.chk ? " (check this)" : "");
  // A newer schedule's names take the old ones' place; words said since go after the note you had.
  if (f.n && !r.shift && x.n) f.n = `${x.n} · ${f.n}`;
  // A last day that was only an end past midnight follows the new hours.
  if (!f.d2 && x.e && x.e <= x.s && x.d2 === agAddDays(x.d, 1)) f.d2 = null;
  agUpdate(x.id, f);
  return {...e, line, undo: {put: before}};
}
// One result into GI Hub, once: the entry for the card {id, kind, line, at, on?,
// chk?, undo?, ok?, ask?, scope?}, or null when it's already here. on is the
// thing it's about; undo says how to take it back ({del: its id} for one added,
// {put: a copy} for one changed or cancelled). Events and to-dos keep the
// result's id; a pearl and a note take it with their own first letter. An idea is
// the desktop's; a scope case waits on the card for you to check it in Endo.
function tellApply(r, now) {
  const e = {id: r.id, kind: r.kind, line: typeof r.line === "string" ? r.line : "", at: now}, a = agState(), ts = new Date(now).toISOString();
  if (r.chk) e.chk = true;
  if (r.kind === "event" || r.kind === "todo") {
    if (a.items.some(x => x.id === r.id)) return null;
    const has = r.kind === "event" ? noteHas(a.items, r) : null;
    if (has) return tellAgain(has, r, e);
    const it = agItemClean({...r, ts, todo: r.kind === "todo" ? {q: r.q, did: r.did} : null});
    if (!it || it.id !== r.id) return null;
    a.items.push(it); Store.save();
    return {...e, on: it.id, undo: {del: it.id}};
  }
  if (r.kind === "pearl") {
    const id = "p" + r.id.slice(1), list = Store.state.pearls;
    if (list.some(p => p.id === id)) return null;
    const p = pearlClean({id, d: r.d, t: r.t, topic: r.topic || "", who: r.who || "", sent: null, ts});
    if (!p) return null;
    list.push(p); Store.save();
    return {...e, undo: {pearl: id}};
  }
  if (r.kind === "note") {
    const id = "n" + r.id.slice(1);
    if (a.notes.some(x => x.id === id) || !agAddNote(r.t, id)) return null;
    return {...e, on: r.id, undo: {del: r.id}};
  }
  if (r.kind === "undo" || (r.kind === "change" && typeof r.on === "string")) return tellSet(r, e, now);
  if (r.kind === "scope") return typeof r.text === "string" && r.text ? {...e, scope: {text: r.text, d: r.d}} : null;
  if (r.kind === "idea") return e;
  if (r.kind === "change") return tellChange(r, e, now);
  return null;
}
// The one-off events and to-dos not done, from today to 90 days ahead, whose
// titles hold every word of the change's (3 letters or more, not the,
// appointment and the like), soonest first. Repeating events are never changed this way.
function tellMatch(m, today) {
  const words = (String(m).toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => w.length >= 3 && !TELL_SKIP.has(w));
  if (!words.length) return [];
  const end = agAddDays(today, TELL_AHEAD), key = x => x.d + (x.s || "");
  return agState().items.filter(it => !it.rep && !(it.todo && it.todo.done) && (it.d2 || it.d) >= today && it.d <= end &&
    words.every(w => it.t.toLowerCase().includes(w))).sort((x, y) => key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0);
}
function tellWhat(r) {
  if (r.cancel) return "cancel";
  const to = r.to || {};
  return to.d ? "move to " + tellWhen(to.d, to.s) : to.s ? "move to " + to.s : "end at " + to.e;
}
// A change: one match changes (cancel removes it; Undo puts back what it was);
// none becomes a note to do by hand; several wait on the card for you to pick.
function tellChange(r, e, now) {
  const found = tellMatch(r.m || "", fmtDate(new Date(now)));
  if (!found.length) {
    const id = "n" + r.id.slice(1);
    if (agState().notes.some(x => x.id === id)) return null;
    agAddNote(`Couldn't find "${r.m}" to ${tellWhat(r)}`, id);
    return {...e, line: `Not found: ${r.m}, added to Notes`, undo: {note: id}};
  }
  if (found.length > 1) {
    const what = tellWhat(r);
    return {...e, line: `Which ${r.m}? ${what[0].toUpperCase() + what.slice(1)}`,
      ask: {...(r.cancel ? {cancel: true} : {to: r.to || {}}), choices: found.slice(0, TELL_CHOICES).map(x => ({id: x.id, t: x.t, d: x.d, s: x.s}))}};
  }
  return tellDo(found[0], r, e, now);
}
// A change by name to the one it means.
const tellDo = (it, r, e, now) => tellSet({...r, on: it.id, to: tellMove(it, r.to || {})}, e, now);
// What a change by name sets: a new day moves it whole (its last day with it); a
// new start keeps its length, past midnight too; a new end is only that.
function tellMove(it, to) {
  const d = to.d || it.d, f = {d};
  if (it.todo) return to.s ? {d, s: to.s} : f;
  if (to.s && it.s && it.e && !to.e) {
    const len = agDiff(it.d, it.d2 || it.d) * 1440 + agMin(it.e) - agMin(it.s), end = agMin(to.s) + len;
    return {...f, s: to.s, e: tellHM(((end % 1440) + 1440) % 1440), d2: end >= 1440 ? agAddDays(d, Math.floor(end / 1440)) : null};
  }
  if (it.d2) f.d2 = agAddDays(it.d2, agDiff(it.d, d));
  if (to.s) f.s = to.s;
  if (to.e && (to.s || it.s)) f.e = to.e;
  return f;
}

// ---- The Claude added card ----------------------------------------------------------------------------
// At the top of Week: what Claude added in the last day, newest first (in the
// order it filed them within one pickup), each with Undo; a scope case with
// Check in Endo, a change that matched several with its choices. Under it,
// when Claude is slow or its last start failed: Waiting for Claude.
// A row that waits on you (a scope case to check, a question to answer) stays
// past the day until you deal with it, and the 40 rows kept never push it out.
const TELL_SHOW = 24 * 3600000;
const tellWaits = e => !!(e.scope || e.ask || (e.call && typeof RosterStore === "object" && RosterStore.state.pend[e.call]));
function tellTrim(list) {
  let drop = list.length - TELL_ADDED_MAX;
  return list.filter(e => { if (drop > 0 && !tellWaits(e)) { drop--; return false; } return true; });
}
function tellRowHTML(e) {
  if (e.call && typeof rosterRowHTML === "function") return rosterRowHTML(e);
  const id = esc(e.id), line = esc(e.line.replace(/ \(check this\)$/, ""));
  // A changed event's row opens the one it changed.
  const item = e.kind === "event" && e.undo && e.undo.put ? e.undo.put.id : e.id;
  const open = (e.kind === "event" || e.kind === "todo") && agState().items.some(x => x.id === item);
  const what = open ? `<button class="tellopen" data-action="agopen" data-id="${esc(item)}"><b>${line}</b></button>` : `<b>${line}</b>`;
  const undo = `<button class="textbtn" data-action="telundo" data-id="${id}">Undo</button>`;
  const acts = e.ask ? "" : e.scope ? `<button class="pick ghost" data-action="telscope" data-id="${id}">Check in Endo</button>${undo}` : undo;
  const picks = e.ask ? `<div class="tellpicks">` + e.ask.choices.map(c =>
    `<button class="pick ghost" data-action="telpick" data-id="${id}" data-item="${esc(c.id)}">${esc(c.t)}, ${esc(tellWhen(c.d, c.s))}</button>`).join("") +
    `<button class="pick ghost" data-action="telpick" data-id="${id}" data-item="">Neither</button></div>` : "";
  return `<div class="tellrow"><div class="tellwhat">${what}${e.chk ? `<span class="tellchk mono">Check this</span>` : ""}</div>` +
    (acts ? `<div class="tella">${acts}</div>` : "") + picks + `</div>`;
}
function tellCardHTML() {
  const k = tellLoad(), now = callNow();
  const rows = k.added.map((e, i) => [e, i]).filter(([e]) => !e.ok && (e.at > now - TELL_SHOW || tellWaits(e))).sort((x, y) => y[0].at - x[0].at || x[1] - y[1])
    .map(([e]) => tellRowHTML(e)).filter(Boolean);
  const w = tellOn() && k.wait;
  if (!rows.length && !w) return "";
  const why = w && w.err === "setup" ? ": the task isn't set up yet" : w && w.err ? `: it couldn't start (error ${esc(String(w.err))})` : "";
  return `<section class="sec tellsec">` + (rows.length ? `<div class="card tellcard"><p class="tellhead mono">Claude added</p>${rows.join("")}</div>` : "") +
    (w ? `<p class="tellwait mono">Waiting for Claude${why}</p>` : "") + `</section>`;
}
// Undo: what was added goes; a change puts back what it was (a cancelled event
// comes back); a pearl goes unless it was sent; an idea leaves the desktop's
// list. The row goes either way.
function tellUndo(id) {
  const k = tellLoad(), e = k.added.find(x => x.id === id);
  if (!e) return;
  const u = e.undo || {};
  let msg = "Undone";
  if (u.del) tellPut(u.del, null);
  else if (u.put) { const x = u.put.d ? agItemClean(u.put) : u.put; if (x) tellPut(e.on || u.put.id, x); }
  else if (u.note) agRemoveNote(u.note);
  else if (u.roster) { if (typeof rosterUndo === "function") rosterUndo(u.roster); }
  else if (u.pearl) {
    const p = Store.state.pearls.find(x => x.id === u.pearl);
    if (p && p.sent) msg = "Already sent, so it stays in Pearls";
    else if (p) { Store.state.pearls = Store.state.pearls.filter(x => x !== p); Store.save(); }
  }
  if (e.kind === "idea") alertsRun(() => alertsAsk("DELETE", "/idea/" + e.id));
  k.added = k.added.filter(x => x !== e); tellSave();
  showToast(msg);
}
// Which one a change meant: it applies to that one, and the row says what it
// did, with Undo, for a day from now. Neither: nothing changes and the question goes.
function tellChoose(id, item) {
  const k = tellLoad(), e = k.added.find(x => x.id === id && x.ask);
  if (!e) return;
  const it = item && agState().items.find(x => x.id === item), {ask, ...rest} = e;
  k.added = k.added.filter(x => x !== e);
  const did = it && tellDo(it, {...ask, chk: e.chk}, {...rest, at: callNow()}, callNow());
  if (did) tellRow(did);
  else if (item) showToast(it ? "It's there already" : "That one's gone");
  tellSave();
}
// A scope case: the + sheet's Case box with its words, read as the day it was
// said. The case is the Case box's now (kept as a draft like anything typed
// there), so its row goes.
function tellScope(id) {
  const k = tellLoad(), e = k.added.find(x => x.id === id && x.scope);
  if (!e) return;
  scopeCap = {text: e.scope.text, cards: [], removed: 0, day: e.scope.d};
  scopeOpenCapture();
  scopeRead();
  k.added = k.added.filter(x => x !== e); tellSave();
}

// ---- Settings -------------------------------------------------------------------------------------
const TELL_WHAT = `<p class="rnote">Say it to the Back Tap shortcut. Claude files it in a few minutes: events, to-dos, pearls, scope cases and notes.</p>`;
function tellKeyHTML(which, label) {
  const key = tellKept.keys[which];
  return `<div class="rrow tellkey"><span class="mono">${label}</span><span>ending <b>${esc(key.slice(-4))}</b></span>` +
    `<button class="textbtn" data-action="telcopy" data-which="${which}">Copy</button></div>` +
    (tellShow === which ? `<input class="tellshow mono" type="text" readonly value="${esc(key)}" aria-label="${label}">` : "");
}
// What was wanted or filed, in short: the kind, day, start and end, any reminders,
// and an event's colour when one was wanted (one filed with none is Personal).
const tellBrief = (x, got) => [x.kind, ...[x.d, x.s].filter(Boolean).map(v => Array.isArray(v) ? v.join(" or ") : v),
  ...(x.e ? ["to " + x.e] : []),
  ...(Array.isArray(x.al) ? [x.al.length ? "alerts " + x.al.join(" ") : "no alerts"] : []),
  ...(x.kind === "event" && (x.c || got) ? [(AG_COLOUR_CHIPS.find(([k]) => k === (x.c || "pers")) || [, x.c])[1]] : [])].join(" ");
// A miss in words: what was wanted and what came, or, for the made-up sheets, what was read wrong.
const tellMissWords = m => Array.isArray(m.words) ? m.words.join("; ") :
  `Wanted ${(m.want || []).map(w => tellBrief(w)).join(", ")}; got ${m.got && m.got.length ? m.got.map(r => tellBrief(r, true)).join(", ") : "nothing"}`;
function tellTestHTML() {
  const s = tellResult, miss = m => `<li><b>${esc(m.say)}</b><span class="mono">${esc(tellMissWords(m))}</span></li>`;
  return `<p class="rnote">The test set: 25 made-up things said, a pair of made-up call sheets and a made-up ICU schedule, to see how Claude files them. Check it a few minutes after you run it.</p>` +
    `<div class="rbtns"><button class="btn" data-action="teltest">Run the test set</button><button class="btn" data-action="telscore">Check the test</button></div>` +
    (s ? `<p class="rnote"><b>${s.right} of ${s.n} right</b>${s.done < s.n ? `, ${s.done} filed so far` : ""}.</p>` +
      (s.misses && s.misses.length ? `<ul class="tellmiss">${s.misses.map(miss).join("")}</ul>` : "") : "");
}
// After Reminders: the keys to copy, New keys, Turn off and the test set; or
// turning it on; or, with reminders off, that they come first.
function tellGroupHTML() {
  const st = remindState();
  if (st === "none" || st === "install") return "";
  const ready = alertsOn() && !alertsGone, on = ready && tellOn();
  let body;
  if (!ready) body = `<p class="rnote">Tell GI Hub uses the reminder sender: turn reminders on first.</p>`;
  else if (tellBusy) body = `<p class="rnote">Making the keys…</p>`;
  else if (!on) body = TELL_WHAT + `<button class="btn primary" data-action="telon">Turn on Tell GI Hub</button>`;
  else body = TELL_WHAT + tellKeyHTML("shortcut", "Shortcut key") + tellKeyHTML("claude", "Claude key") +
    `<div class="rbtns"><button class="btn" data-action="telkeys">New keys</button><button class="btn danger" data-action="teloff">Turn off</button></div>` + tellTestHTML();
  return `<div class="setgrp"><div class="set-h mono"><span>Tell GI Hub</span><span${on ? ` class="ok"` : ""}>${on ? "On" : "Off"}</span></div>` +
    `<div class="card pad remind tell">${body}${tellErr ? `<div class="err" role="alert">${esc(tellErr)}</div>` : ""}</div></div>`;
}
// The test set into the inbox; then, a few minutes later, how Claude did.
function tellTestRun() {
  tellErr = null;
  return alertsRun(async () => {
    const r = await alertsAsk("POST", "/tell/test");
    if (r.status === 200) { tellResult = null; showToast("Test set sent. Check it in a few minutes."); }
    else tellErr = alertsNoGo(r.status);
    if (setSheet) quietRedraw(true);
  });
}
function tellTestScore() {
  tellErr = null;
  return alertsRun(async () => {
    const r = await alertsAsk("GET", "/tell/test");
    if (r.status === 200 && r.data && Number.isFinite(r.data.n)) tellResult = r.data;
    else tellErr = alertsNoGo(r.status);
    if (setSheet) quietRedraw(true);
  });
}

// ---- The + box -------------------------------------------------------------------------------------
// With Tell GI Hub on, the + has a fourth switch, Tell: a box for what you'd
// say to the shortcut, for when talking out loud won't do. It goes to the same
// inbox with the phone's token, said at the phone's clock and offset.
// tellSheet: {text, busy, err, focus} while the + flow has it (app.js plusOn "t").
let tellSheet = null;
function tellOpen() {
  if (!tellSheet) { tellSheet = {text: "", busy: false, err: null, focus: true}; draftsInto("tell", tellSheet); }
}
// ---- Waiting for signal -----------------------------------------------------------------------------
// Said with no signal, it waits here in order, with the time it was said, and
// goes by itself the next time GI Hub has signal: opening, coming back, or the
// phone coming online.
const TELL_OUT_MAX = 20;
let tellFlushing = false;
function tellFlush() {
  const k = tellLoad();
  if (tellFlushing || !k.out.length || !tellOn() || alertsGone) return Promise.resolve();
  tellFlushing = true;
  return alertsRun(async () => {
    let sent = 0;
    try {
      while (k.out.length) {
        const x = k.out[0], r = await alertsAsk("POST", "/inbox", {text: x.text, at: x.at});
        if (r.status === 401) { alertsGone = true; break; }
        if (r.status !== 200) break;
        k.out.shift(); tellSave(); sent++;
      }
    } finally { tellFlushing = false; }
    if (sent) { showToast(sent === 1 ? "Sent to Claude what you said earlier" : `Sent to Claude the ${sent} things you said earlier`); quietRedraw(); }
  });
}
if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", () => { if (!FELLOWS) tellFlush(); });
// The phone's clock with its offset: 2026-11-09T14:05:00-05:00.
function tellAt(ms) {
  const d = new Date(ms), off = -d.getTimezoneOffset(), p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` +
    (off < 0 ? "-" : "+") + p(Math.floor(Math.abs(off) / 60)) + ":" + p(Math.abs(off) % 60);
}
function tellSheetHTML() {
  const s = tellSheet, waiting = tellLoad().out.length;
  return `<div class="scrim" data-action="telclose"></div>` +
    `<div class="sheet tellsheet" role="dialog" aria-modal="true" aria-label="Tell GI Hub">` + plusHeadHTML("telclose") +
    (s.restored ? draftStripHTML("tell", s.restored) : "") +
    `<p class="ssub">What you'd say to the shortcut. Claude files it in a few minutes. No patient names or numbers.</p>` +
    (waiting ? `<p class="ssub tellwait">${waiting === 1 ? "One thing" : waiting + " things"} waiting for signal to go to Claude.</p>` : "") +
    `<section class="monitor capmon" aria-label="Tell GI Hub"><div class="monitor-in">` +
    `<div class="ov mono"><span>${tellDay(fmtDate(getToday()))}</span><span>Tell</span></div>` +
    `<textarea id="tellbox" class="capbox" rows="4" maxlength="4000" data-tel="text" placeholder="Dentist Friday at 3" ` +
    `autocapitalize="sentences" aria-label="Say or type what to tell GI Hub">${esc(s.text)}</textarea>` +
    `<div class="cap-f"><span class="cap-hint">${ic("mic", "sm")}<span>Tap the mic on your keyboard and say it.</span></span></div></div></section>` +
    (s.err ? `<div class="err" role="alert">${esc(s.err)}</div>` : "") +
    `<div class="sactions"><button class="btn primary" data-action="telsay"${s.busy ? " disabled" : ""}>${s.busy ? "Sending…" : "Send to Claude"}</button></div></div>`;
}
// Typing keeps the words; nothing redraws.
function tellField(t) {
  if (!tellSheet || !t.dataset || t.dataset.tel !== "text") return false;
  tellSheet.text = t.value;
  return true;
}
// Switching to Tell brings the keyboard up on its box, one tap from the mic.
function tellAfterRender() {
  if (!tellSheet || !tellSheet.focus || plusOn !== "t") return;
  tellSheet.focus = false;
  const box = document.getElementById("tellbox");
  if (box && box.focus) try { box.focus({preventScroll: true}); } catch (e) {}
}
// Sent: the + closes and says so. No signal: it waits to go by itself, and the
// + closes too. Not taken: the box keeps the words and says why (a toast does,
// if the box was closed meanwhile).
function tellSay() {
  const s = tellSheet;
  if (!s || s.busy) return;
  const text = s.text.trim();
  if (!text) { s.err = "Type or say something first."; return; }
  s.busy = true; s.err = null;
  alertsRun(async () => {
    const at = tellAt(callNow()), r = await alertsAsk("POST", "/inbox", {text, at});
    if (r.status === 401) alertsGone = true;
    const waits = r.status === 0;
    if (waits) { const k = tellLoad(); k.out = [...k.out, {text, at}].slice(-TELL_OUT_MAX); tellSave(); }
    const err = r.status === 200 || waits ? null : "Not sent. " + alertsNoGo(r.status);
    s.busy = false;
    if (!err) draftsLetGo("tell", s);
    if (tellSheet === s) { if (err) s.err = err; else tellSheet = null; }
    if (waits) showToast("No signal. It goes to Claude by itself once you have signal.");
    else if (!err) showToast("Sent to Claude. It files it in a few minutes.");
    else if (tellSheet !== s) showToast(err);
    // Not over someone typing on another part of the +.
    const a = document.activeElement;
    if (plusOn === "t" || !(a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA"))) { route.keepScroll = true; render(); }
  });
}

// ---- Taps -------------------------------------------------------------------------------------------
// Every tel* action. Returns false when it redraws by itself.
function tellDispatch(act, d) {
  if (act === "telon") tellTurnOn();
  else if (act === "telkeys") { if (confirm("Make new keys? The shortcut and Claude's task stop working until you paste the new ones in.")) tellNewKeys(); }
  else if (act === "teloff") tellTurnOff();
  else if (act === "telcopy") tellCopy(d.which);
  else if (act === "teltest") tellTestRun();
  else if (act === "telscore") tellTestScore();
  else if (act === "telundo") tellUndo(d.id);
  else if (act === "telpick") tellChoose(d.id, d.item);
  else if (act === "telscope") tellScope(d.id);
  else if (act === "telsay") tellSay();
  else if (act === "telclose") { draftsLetGo("tell", tellSheet); tellSheet = null; }
  return true;
}
