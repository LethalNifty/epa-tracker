"use strict";
// GI Hub reminders: the words a push notification shows. Shared by the
// service worker, which shows it, and the app, which previews the next one.
// A push says only what kind of reminder it is and when; the EPAs, shifts and
// names come from the brief the app keeps on this phone (remind.js).
const NOTE_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const NOTE_WEEK = 7 * 86400000;
const notePad = n => String(n).padStart(2, "0");
const noteHM = t => { const d = new Date(t); return notePad(d.getHours()) + ":" + notePad(d.getMinutes()); };
const noteWd = t => NOTE_DAYS[new Date(t).getDay()];
const noteDay = t => { const d = new Date(t); return d.getFullYear() + "-" + notePad(d.getMonth() + 1) + "-" + notePad(d.getDate()); };
const noteLong = st => st.e - st.s > 24 * 3600000;
const NOTE_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NOTE_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const noteParts = iso => iso.split("-").map(Number);
const noteDate = iso => { const [y, m, d] = noteParts(iso); return `${NOTE_DAYS[new Date(y, m - 1, d).getDay()]} ${d} ${NOTE_MONTHS[m - 1]}`; };
// Whole days from now's day to a day, by the calendar.
const noteDaysTo = (iso, now) => { const [y, m, d] = noteParts(iso), a = new Date(now);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); };
// How far off a day is: Today, Tomorrow, its weekday within the week, whole
// weeks (up to eight), whole months on the same date, or else the days.
function noteWhen(iso, now) {
  const n = noteDaysTo(iso, now), [y, m, d] = noteParts(iso), a = new Date(now);
  if (n <= 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n < 7) return NOTE_WEEKDAYS[new Date(y, m - 1, d).getDay()];
  if (n % 7 === 0 && n <= 56) return n === 7 ? "In 1 week" : `In ${n / 7} weeks`;
  const mo = (y - a.getFullYear()) * 12 + m - 1 - a.getMonth();
  if (mo >= 1 && d === a.getDate()) return mo === 1 ? "In 1 month" : `In ${mo} months`;
  return `In ${n} days`;
}
// The time left before an event, in minutes, as the notification says it.
const noteLeft = m => m < 2 ? "Starting now." : m < 60 ? `In ${m} minutes.` :
  `In ${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}.`;

function noteSite(name, x) {
  if (!x || !x.att) return `${name}: attending not listed.`;
  return `${name}: ${x.att}${x.res ? " with " + x.res : ", no resident"}.`;
}
// An hour before a stretch: who's on at each site, sign-out, and when it ends.
function noteCall(st, now) {
  const seg = st.segs.find(x => x.e > now) || st.segs[0];
  const title = st.s <= now ? `On call now, off ${noteWd(st.e)} ${noteHM(st.e)}` :
    noteLong(st) ? `Weekend call from ${noteHM(st.s)}` : `On call from ${noteHM(st.s)}`;
  const parts = [noteSite("HSC", seg.hsc), noteSite("St. B", seg.stb)];
  if (seg.so) parts.push(`Sign-out from ${seg.so.replace(/\s+\+\s+/g, " and ")}.`);
  if (noteLong(st) && st.s > now) parts.push(`Off ${noteWd(st.e)} ${noteHM(st.e)}.`);
  return {title, body: parts.join(" "), tag: "gi-call-" + st.s, url: "./#call"};
}
const noteDue = w => w.rows.map(r => r.label + (r.n > 1 ? " ×" + r.n : "")).join(", ");
// Last week's reading: of the Monday-to-Sunday weeks the app wrote, the one
// that ended before now. A brief from before those carries a single week.
function noteLastRead(s, now) {
  if (!s) return null;
  if (!s.weeks) return s.week || null;
  return s.weeks.find(x => x.start + NOTE_WEEK <= now && now < x.start + 2 * NOTE_WEEK) || null;
}
// Monday morning: the week's EPAs, call in the next seven days, last week's reading.
function noteWeek(w, brief, now) {
  const due = w.rows.length ? `Due: ${noteDue(w)}.` : "Nothing due this week. Log anything you get.";
  const calls = (brief.call || []).filter(st => st.s >= now && st.s < now + NOTE_WEEK);
  const call = calls.length ? " Call: " + calls.map(st => `${noteWd(st.s)} ${noteHM(st.s)}${noteLong(st) ? " (weekend)" : ""}`).join(", ") + "." : "";
  const lw = noteLastRead(brief.study, now), read = lw && (lw.read || lw.planned) ? ` Reading: ${lw.read} of ${lw.planned} pages last week.` : "";
  return {title: "This week's EPAs", body: `Block ${w.block}, week ${w.week}. ` + due + call + read, tag: "gi-week-" + now, url: "./"};
}
// Wednesday morning, the last day of each block week: what's still due, to ask for today.
function noteAsk(w) {
  const tag = "gi-ask-" + w.start, url = "./";
  if (!w.rows.length) return {title: "This week's EPAs are covered", body: `Nothing still due for block ${w.block}, week ${w.week}. Log anything extra you get.`, tag, url};
  return {title: "Ask for your EPAs today", body: `Last day of block ${w.block}, week ${w.week}. Still due: ${noteDue(w)}.`, tag, url};
}
// 20:00 on a reading night: a question from pages already read, then tonight's
// Mayo pages, or that they're done. With no question to ask, just the pages.
// The brief carries tonight and the next 13 days, written out by study.js.
const notePp = n => (n.n === 1 ? "p. " : "pp. ") + n.pp;
const NOTE_STUDY_GENERIC = {title: "Tonight's reading", body: "Open GI Hub for tonight's pages.", tag: "gi-study", url: "./#study"};
// The question it asks: the first of the brief's (quizQuick, the best first)
// whose day has come, and that no reminder asked in the past week. One a day: a
// second reminder that day asks the same one, or nothing once it's answered.
// asked: {question: the day a reminder last asked it}, kept by the service worker.
const NOTE_AGAIN = 7;
function noteQuick(list, now, asked) {
  const day = noteDay(now), since = noteDay(now - (NOTE_AGAIN - 1) * 864e5), had = asked || {}, open = (list || []).filter(x => x.d < day);
  const today = Object.keys(had).find(id => had[id] === day);
  return open.find(x => today ? x.id === today : !(had[x.id] >= since)) || null;
}
function noteStudy(brief, now, asked) {
  const nights = brief && brief.study && brief.study.nights || [];
  const day = new Date(now), key = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const i = nights.findIndex(x => x.d === key), n = nights[i];
  if (!n) return NOTE_STUDY_GENERIC;
  const tag = "gi-study-" + key, url = "./#study";
  const nx = nights.slice(i + 1).find(x => x.kind === "read" && x.pp);
  const next = nx ? `Next: ${NOTE_DAYS[new Date(nx.d).getDay()]}, ${notePp(nx)}.` : "";
  if (n.kind === "complete") return {title: "Mayo pass 1 is read", body: "All the pages are done. Questions next.", tag, url};
  const ask = n.kind === "read" && (n.done || n.pp) ? noteQuick(brief.study.quick, now, asked) : null;
  if (ask) return {title: "Quick one, " + (n.done ? "reading's done" : `then ${n.book ? n.book + " " : ""}${notePp(n)}`), body: ask.t, tag, url, ask: ask.id};
  if (n.kind === "read" && n.done) return {title: "Reading done for tonight", body: next || "Nothing more tonight.", tag, url};
  if (n.kind === "read" && n.pp) return {title: `Tonight: ${n.book ? n.book + " " : ""}${notePp(n)}`,
    body: `${n.what}. ${n.n} page${n.n === 1 ? "" : "s"}` + (n.qn ? `, then ${n.qn} question${n.qn === 1 ? "" : "s"}.` : "."), tag, url};
  if (n.kind === "skip") return {title: "Skipped tonight", body: next || "The pages move to the next reading night.", tag, url};
  if (n.kind === "pause") return {title: "Reading paused", body: "No pages tonight.", tag, url};
  return {title: "No reading tonight", body: next, tag, url};
}
// Sunday 17:00: how many pearls become cards tonight (or are still to send, when
// they can't go by themselves), or a nudge to catch this week's.
const NOTE_PEARLS_GENERIC = {title: "Pearls", body: "Open GI Hub to catch this week's pearls.", tag: "gi-pearls", url: "./#pearls"};
function notePearls(brief, now) {
  const {unsent: n = 0, next = 0, kept = 0} = brief.pearls || {}, one = kept === 1;
  const day = new Date(now), tag = "gi-pearls-" + new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime(), url = "./#pearls";
  if (next) return {title: next === 1 ? "1 pearl becomes a card tonight" : `${next} pearls become cards tonight`, tag, url,
    body: kept ? `${kept} stayed on this phone: ${one ? "it" : "they"} may hold a patient detail.` : "Caught another this week? Add it in GI Hub before 20:00."};
  if (kept) return {title: `${kept} pearl${one ? "" : "s"} to check`, body: `${one ? "It" : "They"} may hold a patient detail, so ${one ? "it" : "they"} stayed on this phone.`, tag, url};
  if (n) return {title: `${n} pearl${n === 1 ? "" : "s"} to send`, body: "Send them from GI Hub so they're in Drive for tonight's cards.", tag, url};
  return {title: "Any pearls this week?", body: "Catch them in GI Hub while you still remember.", tag, url};
}
// Events, from the brief's agenda (alertOccurrences). Minutes before: the title,
// the start and the note, and the time left (one that arrives late says what's
// truly left). A start that moved after the sender last heard keeps the time
// the phone has now and drops the countdown. One that's gone, or a phone with
// no brief, still says when. One added or changed out loud that GI Hub hasn't
// picked up yet: the sender's copy carries its title (w), and r says which
// change it's from. Each alert has its own tag, so the 30-minute one never
// quietly takes the place of the hour before.
const noteWhat = o => o.s ? `${o.t} at ${o.s}` : `${o.t} (all day)`;
const noteId = x => String(x.id).split("@")[0];
// Whether GI Hub has made this change (the brief's took: the last ones it picked
// up). Until then the sender's words are the right ones; after, its own are.
const noteMade = (brief, r) => !r || !!(brief && (brief.took || []).includes(r));
function noteEv(msg, brief, now) {
  const its = (brief && brief.agenda) || [], own = noteMade(brief, msg.r) && its.find(x => x.id === msg.id);
  const o = own || (typeof msg.w === "string" && msg.w && msg.s ? {t: msg.w, s: noteHM(msg.s), n: (its.find(x => noteId(x) === noteId(msg)) || {}).n || ""} : null);
  if (!o || !o.s) return {title: msg.s ? `Coming up at ${noteHM(msg.s)}` : "Coming up soon", body: "Open GI Hub's Agenda for what's on.",
    tag: "gi-ev", url: "./#agenda"};
  const left = msg.s && Number.isFinite(now) ? Math.round((msg.s - now) / 60000) : 30;
  const soon = msg.s && noteHM(msg.s) !== o.s ? "" : noteLeft(left);
  const lead = Number.isFinite(msg.t) && Number.isFinite(msg.s) ? "-" + Math.round((msg.s - msg.t) / 60000) : "";
  return {title: noteWhat(o), body: [soon, o.n].filter(Boolean).join(" "), tag: "gi-ev-" + msg.id + lead, url: "./#agenda"};
}
// A day or more before (19:00 the evening before, unless you picked others):
// the events of that day whose alert this is, all day first. It says how far
// off the day is when it arrives (one that comes after midnight says Today),
// and the date when that's two days or more. One the sender still has at a
// time since changed names every event that day with such an alert. Ones added
// or changed out loud that GI Hub hasn't picked up yet come in the sender's copy
// (w), and those no longer on that day are left out (gone).
const noteAhead = x => !x.todo && (Array.isArray(x.ahead) ? x.ahead.length > 0 : !!x.eve);
function noteEve(msg, brief, now) {
  const known = msg.d && Number.isFinite(now), day = known ? noteWhen(msg.d, now) : "Tomorrow", far = known && noteDaysTo(msg.d, now) >= 2;
  const said = (Array.isArray(msg.w) ? msg.w : []).filter(x => x && typeof x.t === "string" && x.t);
  const off = new Set([...(Array.isArray(msg.gone) ? msg.gone : []), ...said.filter(x => x.r)].filter(x => !noteMade(brief, x.r)).map(x => x.id));
  const that = brief && msg.d ? (brief.agenda || []).filter(x => x.d === msg.d && noteAhead(x) && !off.has(noteId(x))) : [];
  const own = that.filter(x => Array.isArray(x.ahead) ? x.ahead.includes(msg.t) : x.eve), list = own.length ? own : that;
  for (const x of said) if (!(x.r && noteMade(brief, x.r)) && !list.some(y => noteId(y) === x.id)) list.push({id: x.id, t: x.t, s: x.s || null, n: ""});
  if (!list.length) return far ? {title: "Coming up " + noteDate(msg.d), body: "Open GI Hub's Agenda for what's on.", tag: "gi-eve", url: "./#agenda"}
    : {title: day + "'s agenda", body: "Open GI Hub's Agenda for what's on " + day.toLowerCase() + ".", tag: "gi-eve", url: "./#agenda"};
  list.sort((a, b) => ((a.s || "") > (b.s || "") ? 1 : (a.s || "") < (b.s || "") ? -1 : 0));
  const tag = "gi-eve-" + msg.d + (Number.isFinite(msg.t) ? "@" + noteDay(msg.t) + "T" + noteHM(msg.t) : ""), url = "./#agenda";
  const date = far ? noteDate(msg.d) : "";
  if (list.length === 1) return {title: day + ": " + noteWhat(list[0]), body: [date && date + ".", list[0].n || ""].filter(Boolean).join(" "), tag, url};
  return {title: `${day}: ${list.length} things`, body: (date ? date + ": " : "") + list.map(noteWhat).join(", ") + ".", tag, url};
}
// A to-do at its time: its question, or the to-do and Did you do it. The
// answers wait in GI Hub (Week, or the to-do's sheet). One the phone hasn't
// picked up yet, or a change of one (Tell GI Hub), has its words in the sender's
// copy, w and q.
function noteTodo(msg, brief) {
  const o = brief && noteMade(brief, msg.r) && (brief.agenda || []).find(x => x.id === msg.id && x.todo);
  const q = o ? o.q || "" : msg.q || "", t = o ? o.t : msg.w || "";
  return {title: q || t || "A to-do", body: (q ? "" : "Did you do it? ") + "Tap for Done, Tomorrow or Drop it.", tag: "gi-todo-" + (msg.id || ""), url: "./"};
}
// ---- An event filed again ----
// The event Agenda has (one of list) that a filed one (r) is: the same name,
// day and start, or the day's one shift of that name when r comes off a newer
// schedule, whose start may have moved. GI Hub finds it the same way to change it.
const noteName = x => String(x.t || "").trim().toLowerCase();
function noteHas(list, r) {
  const day = list.filter(x => !x.todo && x.d === r.d && noteName(x) === noteName(r));
  return day.find(x => (x.s || null) === (r.s || null)) || (r.shift && day.length === 1 && day[0].s && !day[0].rep ? day[0] : null);
}
// What r changes about that one (x): only what it gives and what's different
// (one that repeats now is a change too), and never a repeating event.
function noteNew(x, r) {
  const f = {};
  if (x.rep) return f;
  if (r.rep) for (const k of ["rep", "every", "until", "days", "nth"]) if (r[k]) f[k] = r[k];
  for (const k of ["s", "e", "d2"]) if (r[k] && r[k] !== x[k]) f[k] = r[k];
  if (r.n && !(x.n || "").includes(r.n)) f.n = r.n;
  if (Array.isArray(r.al) && JSON.stringify(r.al) !== JSON.stringify(x.al || null)) f.al = r.al;
  return f;
}
// Those changes in words: "Sun 15 Nov, now 08:00 to 20:00. Attendings Birch and Cole".
const noteNews = (x, f) => noteDate(x.d) + (f.s || f.e ? ", now " + [f.s || x.s, f.e || x.e].filter(Boolean).join(" to ") : "") +
  (f.d2 ? ", now until " + noteDate(f.d2) : "") + (f.rep ? ", now repeating" : "") + (f.al ? ", new alerts" : "") + (f.n ? ". " + f.n.replace(/\.$/, "") : "");
// What you said was filed (Tell GI Hub). say: on the spot, in the sender's own
// words. From Claude: one thing names itself; several are counted, then listed.
// Events (ev) are held against what Agenda has (the brief's have): one that's
// there is changed, or the same, never "added". fin: something waits in GI Hub
// for you to finish.
const NOTE_LINES = 6;
function noteAdded(msg, brief) {
  if (msg.say && typeof msg.say.title === "string") return {title: msg.say.title, body: String(msg.say.body || ""), tag: "gi-added-" + (msg.t || 0), url: "./"};
  const lines = (Array.isArray(msg.lines) ? msg.lines : []).filter(x => typeof x === "string" && x), have = (brief && brief.have) || [];
  const n = lines.length + (Number.isInteger(msg.more) && msg.more > 0 ? msg.more : 0), fin = msg.fin ? "Open GI Hub to finish." : "";
  const tag = "gi-added-" + (msg.t || 0), url = "./", say = (title, ...body) => ({title, body: body.filter(Boolean).join(" "), tag, url});
  if (!lines.length) return say("Claude filed what you said", fin || "Open GI Hub to see it.");
  const ev = new Map((Array.isArray(msg.ev) ? msg.ev : []).map(r => [r.i, r])), took = (brief && brief.took) || [], added = [], changed = [];
  // GI Hub took these in before the push came: what was new is there by now.
  if ([...ev.values()].some(r => took.includes(r.id))) return say("Claude filed what you said", "It's in GI Hub now.", fin);
  let same = 0;
  for (let i = 0; i < n; i++) {
    const r = ev.get(i), x = r && noteHas(have, r), f = x ? noteNew(x, r) : {};
    if (Object.keys(f).length) changed.push([x.t, noteNews(x, f)]);
    else if (x) same++;
    else added.push(lines[i] || (r ? `${r.t}, ${noteDate(r.d)}${r.s ? ", " + r.s : ""}` : ""));
  }
  const all = added.length + changed.length, rest = same ? `${same} other${same === 1 ? "" : "s"} didn't change.` : "";
  if (!all) return say("Already in Agenda", n === 1 ? lines[0] + "." : `${n} things, nothing changed.`);
  if (all === 1) return changed.length ? say("Changed: " + changed[0][0], changed[0][1] + ".", rest, fin) : say("Added: " + added[0], rest, fin);
  const words = [...changed.map(x => x.join(", ")), ...added.filter(Boolean)].slice(0, NOTE_LINES), more = all - words.length;
  return say(!changed.length ? `Added ${all} things` : !added.length ? `Changed ${all} things` : `Changed ${changed.length}, added ${added.length}`,
    words.join(". ") + (more ? `, and ${more} more` : "") + ".", rest, fin);
}
// msg: {kind: "week" | "ask" | "call" | "study" | "pearls" | "ev" | "eve" | "todo" | "added" | "test", t, s?, d?, id?, w?, q?, r?, gone?, say?, lines?, more?, fin?, ev?};
// brief: what the app saved, or null. asked: see noteQuick.
function noticeFor(msg, brief, now, asked) {
  const kind = msg && msg.kind, b = brief && brief.v === 1 ? brief : null;
  if (kind === "test")
    return {title: "GI Hub reminders are on", body: "Mondays at 08:00: the week's EPAs. Wednesdays at 08:00: what's still due, to ask for. " +
      "An hour before each call: who's on at each site. 20:00 on reading nights: a quick question, then tonight's pages. Sundays at 17:00: the week's pearls. " +
      "Events: 19:00 the evening before and 30 minutes before, or the alerts you pick.", tag: "gi-test", url: "./"};
  if (kind === "ev") return noteEv(msg, b, now);
  if (kind === "eve") return noteEve(msg, b, now);
  if (kind === "todo") return noteTodo(msg, b);
  if (kind === "added") return noteAdded(msg, b);
  if (kind === "study") return b ? noteStudy(b, now, asked) : NOTE_STUDY_GENERIC;
  if (kind === "pearls") return b ? notePearls(b, now) : NOTE_PEARLS_GENERIC;
  if (kind === "call") {
    const list = b ? b.call || [] : [];
    const st = (msg.s && list.find(x => Math.abs(x.s - msg.s) < 60000)) || list.find(x => x.e > now && x.s - now < 3 * 3600000);
    return st ? noteCall(st, now) : {title: msg.s ? `On call from ${noteHM(msg.s)}` : "GI call soon",
      body: "Open GI Hub for who's on at each site.", tag: "gi-call", url: "./#call"};
  }
  if (kind === "week" || kind === "ask") {
    const w = b && (b.weeks || []).find(x => x.start <= now && now < x.start + NOTE_WEEK);
    if (w) return kind === "week" ? noteWeek(w, b, now) : noteAsk(w);
    return kind === "week" ? {title: "This week's EPAs", body: "Open GI Hub for this week's EPAs.", tag: "gi-week", url: "./"}
      : {title: "Ask for your EPAs today", body: "Open GI Hub for what's still due this week.", tag: "gi-ask", url: "./"};
  }
  return {title: "GI Hub", body: "Open GI Hub for this week.", tag: "gi-hub", url: "./"};
}
// The icon badge: forms worth chasing that passed 14 days since GI Hub was last
// open (the brief's chase and seen, from remind.js). Opening the app clears it.
function badgeCount(brief, now) {
  const seen = (brief && brief.seen) || 0;
  return ((brief && brief.chase) || []).filter(t => t > seen && t <= now).length;
}
