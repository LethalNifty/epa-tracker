// What Tell GI Hub files: one result made whole, from Claude or from the quick
// sorter, in the fields GI Hub reads: an event, a to-do, a change, a scope case,
// a pearl, an idea, a note, a call schedule or a call swap. Its days, alerts and
// repeats are GI Hub's own (agenda.js), and only what's real is kept. Pure: the
// inbox (tell.mjs) and what GI Hub has (talk.mjs) both read it.
import {addDays, dayWords, firstOn, monthsBack, repWords, startsOn, weekday} from "./words.mjs";

export const TEXT_MAX = 4000, MINUTE = 60000, DAY = 864e5;
export const ITEM_ID = /^i[a-z0-9]{10}$/;
const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

// A fresh id: the prefix and ten random letters and digits.
export function tellId(prefix) {
  let s = prefix;
  for (const b of crypto.getRandomValues(new Uint8Array(10))) s += ID_CHARS[b % 36];
  return s;
}
export const pad = n => String(n).padStart(2, "0");

// An instant written as the phone's wall clock with its offset: 2026-11-09T14:05:00-05:00.
export function saidAt(t, off) {
  const d = new Date(t + off * MINUTE), a = Math.abs(off);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:` +
    `${pad(d.getUTCSeconds())}${off < 0 ? "-" : "+"}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

// ---- Days, from the date alone --------------------------------------------------------------------
const ISO = /^\d{4}-\d{2}-\d{2}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const dayMs = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const isoOf = ms => new Date(ms).toISOString().slice(0, 10);
export const realDay = v => typeof v === "string" && ISO.test(v) && isoOf(dayMs(v)) === v;
export const hm = v => typeof v === "string" && HM.test(v) ? v : null;

// ---- An event's reminders --------------------------------------------------------------------------
// In GI Hub's own words (agenda.js): minutes before as "30" (a day at most, "0"
// at the start), a day or more before as "1d@19:00", "2w@08:00" or "1m@19:00"
// ("0d" is the day itself). Each once, eight at most, the furthest first, and
// none in minutes for an all-day event. None said: GI Hub's usual two.
const AL_USUAL = ["1d@19:00", "30"];
const AL_MAX = 8, AL_MOST = {d: 60, w: 8, m: 6}, AL_DAYS = {d: 1, w: 7, m: 31};
export const alDay = c => c.includes("@");
function alNorm(c) {
  if (c === "eve") return "1d@19:00";
  if (Number.isInteger(c)) c = String(c);
  if (typeof c !== "string") return null;
  if (/^\d{1,4}$/.test(c)) return +c <= 1440 ? String(+c) : null;
  const m = /^(\d{1,2})([dwm])@(\d\d:\d\d)$/.exec(c);
  if (!m || !HM.test(m[3])) return null;
  let n = +m[1], u = m[2];
  if (u === "d" && n > 0 && n % 7 === 0 && n / 7 <= AL_MOST.w) { n /= 7; u = "w"; }
  return n <= AL_MOST[u] && (u === "d" || n >= 1) ? `${n}${u}@${m[3]}` : null;
}
// How long before its event's day an alert goes, in minutes (a month as 31 days).
const alLead = c => { if (!alDay(c)) return +c; const b = c.split("@")[0];
  return +b.slice(0, -1) * AL_DAYS[b.slice(-1)] * 1440 - (+c.slice(-5, -3) * 60 + +c.slice(-2)); };
export const alClean = (v, timed) => [...new Set(v.map(alNorm).filter(c => c && (timed || alDay(c))))]
  .sort((a, b) => alDay(b) - alDay(a) || alLead(b) - alLead(a)).slice(0, AL_MAX);
// The day an alert a day or more before goes on, for an event on iso.
export const alDayOf = (c, iso) => { const b = c.split("@")[0], n = +b.slice(0, -1), u = b.slice(-1);
  return u === "m" ? monthsBack(iso, n) : addDays(iso, -n * AL_DAYS[u]); };

// ---- A repeat --------------------------------------------------------------------------------------
// As GI Hub keeps one (agenda.js): rep, daily, weekly, monthly or yearly, and
// only the extras that say something: every (every 2 weeks), until (the last
// day it can start), a weekly one's days (0 Sunday), a monthly one's weekday
// (nth; n -1 is the last).
const REPS = ["d", "w", "m", "y"];
function repParts(x) {
  if (!REPS.includes(x.rep)) return {};
  const out = {rep: x.rep}, nth = x.nth && typeof x.nth === "object" ? x.nth : {}, whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (whole(x.every, 2, 99)) out.every = x.every;
  if (x.rep === "w" && Array.isArray(x.days)) { const ds = [...new Set(x.days.filter(n => whole(n, 0, 6)))].sort(); if (ds.length) out.days = ds; }
  if (x.rep === "m" && whole(nth.wd, 0, 6) && (nth.n === -1 || whole(nth.n, 1, 5))) out.nth = {n: nth.n, wd: nth.wd};
  return out;
}
// The repeat from a day on, and that day; first: moved on to the first day that fits the repeat.
export function repClean(x, d, first = true) {
  const out = {...repParts(x), d};
  if (!out.rep) return out;
  if (first) out.d = firstOn(d, out);
  if (out.days && out.days.length === 1 && out.days[0] === weekday(out.d)) delete out.days;
  if (realDay(x.until) && x.until >= out.d) out.until = x.until;
  return out;
}

// ---- What Claude files --------------------------------------------------------------------------
export const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const cut = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
const IDEA_FOR = ["gihub", "heidi"];
// A name is one line of 120 characters: {t, more}, more being what it leaves out
// (a long line in full, or the lines after it), which goes with the details.
const NAME_MAX = 120;
export function named(t) {
  const [line, ...rest] = t.split("\n");
  return line.length <= NAME_MAX ? {t: line, more: rest.join(" · ")} : {t: line.slice(0, NAME_MAX - 1).replace(/\s+\S*$/, "") + "…", more: t.replace(/\n/g, " · ")};
}
// Details are kept in parts, " · " between them: a's with those of b's it doesn't have, or without b's.
const parts = n => String(n || "").split(" · ").filter(Boolean);
export const join = (a, b) => [...parts(a), ...parts(b).filter(p => !(a || "").includes(p))].join(" · ");
export const without = (a, b) => { const out = parts(b); return parts(a).filter(p => !out.includes(p)).join(" · "); };

// ---- Call schedules -------------------------------------------------------------------------------
// A call result is the whole block as read from one share's sheets: each
// sheet's site, dates and file, every day's day and night teams at each site,
// the notes and whose they are, the footers' full names and rules, and lines
// worth a look. A swap moves slots from one person to another ("me" is you).
// Names stay as written: the phone works out whose shifts are whose.
const SITES = ["hsc", "stb"], SWAP_SITES = ["both", "hsc", "stb"], SLOTS = ["night", "day"];
const DAYS_MAX = 62;
export const rec = v => v && typeof v === "object" ? v : {};
export const list = v => Array.isArray(v) ? v : [];
const name = v => str(v, 40);
const names = v => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).map(name).filter(Boolean).slice(0, 4);
function siteDay(x) {
  const dy = rec(x.day), nt = rec(x.night), day = {fellows: names(dy.fellows), res: names(dy.res), att: name(dy.att)}, tpn = names(dy.tpn);
  if (tpn.length) day.tpn = tpn;
  return {day, night: {fellow: name(nt.fellow), res: names(nt.res), att: name(nt.att)}};
}
function callClean(raw, near) {
  const sheets = list(raw.sheets).map(rec).filter(x => SITES.includes(x.site) && near(x.from) && near(x.to) && x.from <= x.to &&
    dayMs(x.to) - dayMs(x.from) < DAYS_MAX * DAY).slice(0, 6)
    .map(x => ({site: x.site, from: x.from, to: x.to, ...(typeof x.file === "string" && ITEM_ID.test(x.file) ? {file: x.file} : {})}));
  // A site's day counts only inside one of that site's sheets.
  const covers = (site, d) => sheets.some(x => x.site === site && x.from <= d && d <= x.to);
  const days = [];
  for (const x of list(raw.days).map(rec)) {
    if (!near(x.d) || days.some(y => y.d === x.d)) continue;
    const e = {d: x.d};
    for (const site of SITES) if (x[site] && typeof x[site] === "object" && covers(site, x.d)) e[site] = siteDay(x[site]);
    if (e.hsc || e.stb) days.push(e);
  }
  days.sort((a, b) => a.d < b.d ? -1 : 1).splice(DAYS_MAX);
  if (!sheets.length || !days.length) return null;
  const notes = list(raw.notes).map(rec).filter(x => SITES.includes(x.site) && near(x.d) && covers(x.site, x.d) && name(x.who) && str(x.t, 120))
    .slice(0, 100).map(x => ({d: x.d, site: x.site, who: name(x.who), t: str(x.t, 120)}));
  const people = [];
  for (const x of list(raw.people).map(rec)) {
    const n = name(x.n), full = str(x.full, 80);
    if (n && full && people.length < 80 && !people.some(y => y.n === n)) people.push({n, full});
  }
  const rules = list(raw.rules).map(rec).filter(x => SITES.includes(x.site) && str(x.t, 300)).slice(0, 6).map(x => ({site: x.site, t: str(x.t, 300)}));
  const look = list(raw.look).map(x => str(x, 200)).filter(Boolean).slice(0, 20);
  return {kind: "call", sheets, days, notes, people, rules, look};
}
// Every slot has a day, a night or day slot and two people, or none is kept:
// half a swap would be wrong. No site is both.
function swapClean(raw, near) {
  const slots = [];
  for (const x of list(raw.slots).map(rec)) {
    const site = x.site == null ? "both" : x.site, from = name(x.from), to = name(x.to);
    if (!near(x.d) || !SWAP_SITES.includes(site) || !SLOTS.includes(x.slot) || !from || !to || from.toLowerCase() === to.toLowerCase()) return null;
    slots.push({d: x.d, site, slot: x.slot, from, to});
  }
  return slots.length && slots.length <= 8 ? {kind: "callswap", slots} : null;
}
// When a to-do asks with no time said: the next 08:00, or on the day it was
// said and after 08:00, the next whole hour.
export function todoTime(d, said) {
  const today = said.slice(0, 10), now = said.slice(11, 16), h = +now.slice(0, 2) + 1;
  if (!d) return {d: now < "08:00" ? today : addDays(today, 1), s: "08:00"};
  return d !== today || now < "08:00" ? {d, s: "08:00"} : h <= 23 ? {d, s: pad(h) + ":00"} : {d: addDays(d, 1), s: "08:00"};
}
const STAY_MAX = 366;   // days from the first to the last: a rotation, a leave
// One result from Claude made whole, for the item it came from, or null:
// only the fields GI Hub reads, cut to size, real days near when it was said.
export function resultClean(raw, item) {
  if (!raw || typeof raw !== "object") return null;
  const sd = item.said.slice(0, 10), shm = item.said.slice(11, 16);
  const day = v => realDay(v) && v >= addDays(sd, -1) && v <= addDays(sd, 400) ? v : null;
  const near = v => realDay(v) && v >= addDays(sd, -60) && v <= addDays(sd, 400);
  let r;
  if (raw.kind === "event") {
    const t = str(raw.t, 120), d = day(raw.d), s = hm(raw.s), e = s ? hm(raw.e) : null, d2 = day(raw.d2), n = str(raw.n, 500);
    if (!t || !d) return null;
    r = {kind: "event", t, ...repClean(raw, d)};
    if (d2 && d2 > r.d && d2 <= addDays(r.d, STAY_MAX)) r.d2 = d2;
    if (s) r.s = s;
    if (e) r.e = e;
    if (n) r.n = n;
    // Its colour when it's work, social or travel; none is Personal.
    if (["work", "soc", "trav"].includes(raw.c)) r.c = raw.c;
    // Reminders said are the event's only ones; none it could read is none said.
    if (Array.isArray(raw.al)) { const al = alClean(raw.al, !!s); if (al.length || !raw.al.length) r.al = al; }
  } else if (raw.kind === "todo") {
    const t = str(raw.t, 120), q = str(raw.q, 140), n = str(raw.n, 500);
    let d = raw.d == null ? null : day(raw.d), s = hm(raw.s);
    if (!t || (raw.d != null && !d)) return null;
    const auto = !s;   // no time said
    if (auto) ({d, s} = todoTime(d, item.said));
    // A time but no day: the next time it comes round.
    else if (!d) d = s > shm ? sd : addDays(sd, 1);
    r = {kind: "todo", t, ...repClean(raw, d), s};
    if (auto) r.auto = true;
    if (q) r.q = q;
    if (n) r.n = n;
  } else if (raw.kind === "change") {
    const m = str(raw.m, 80), to = {}, x = raw.to && typeof raw.to === "object" ? raw.to : {};
    if (day(x.d)) to.d = x.d;
    if (hm(x.s)) to.s = x.s;
    if (hm(x.e)) to.e = x.e;
    if (!m || (raw.cancel !== true && !Object.keys(to).length)) return null;
    r = raw.cancel === true ? {kind: "change", m, cancel: true} : {kind: "change", m, to};
  } else if (raw.kind === "scope") {
    const text = str(raw.text, 2000);
    if (!text) return null;
    r = {kind: "scope", text, d: day(raw.d) || sd};
  } else if (raw.kind === "pearl") {
    const t = str(raw.t, 2000), topic = str(raw.topic, 60), who = str(raw.who, 60);
    if (!t) return null;
    r = {kind: "pearl", t, d: sd};
    if (topic) r.topic = topic;
    if (who) r.who = who;
  } else if (raw.kind === "idea") {
    const t = str(raw.t, 500);
    if (!t) return null;
    r = {kind: "idea", for: IDEA_FOR.includes(raw.for) ? raw.for : "gihub", t};
  } else if (raw.kind === "note") {
    const t = str(raw.t, TEXT_MAX);
    if (!t) return null;
    r = {kind: "note", t};
  } else if (raw.kind === "call") {
    if (!(r = callClean(raw, near))) return null;
  } else if (raw.kind === "callswap") {
    if (!(r = swapClean(raw, near))) return null;
  } else return null;
  if (raw.chk === true && ["event", "todo", "change"].includes(r.kind)) r.chk = true;
  r = {id: tellId("a"), item: item.id, ...r, said: item.said, off: item.off};
  const w = [...new Set(list(raw.with).filter(x => typeof x === "string" && ITEM_ID.test(x) && x !== item.id))].slice(0, 10);
  if (w.length) r.with = w;
  r.line = resultLine(r);
  return r;
}
// What a result says in the "added" notification and on the Just added card.
// A scope case never says more than that it's there, a call schedule or swap
// no more than its dates.
export function resultLine(r) {
  const when = (d, s) => dayWords(d) + (s ? ", " + s : ""), rep = r.rep ? ", " + repWords(r) : "";
  let line;
  if (r.kind === "event") line = `${r.t}, ${when(r.d, r.s)}` + (r.d2 ? ` to ${dayWords(r.d2)}` : "") + rep;
  else if (r.kind === "todo") line = `To-do: ${r.t}, ${when(r.d, r.s)}` + rep;
  else if (r.kind === "change") line = r.cancel ? `Cancel: ${r.m}` : r.to.d || r.to.s ? `Move ${r.m} to ${r.to.d ? when(r.to.d, r.to.s) : r.to.s}` : r.to.e ? `Change ${r.m}: ends at ${r.to.e}` : `Change ${r.m}`;
  else if (r.kind === "undo") line = "Back: " + (r.x.d ? `${r.m}, ${when(r.x.d, r.x.s)}` : r.m);
  else if (r.kind === "scope") line = "Scope case, check it in Endo";
  else if (r.kind === "pearl") line = "Pearl: " + cut(r.t, 60);
  else if (r.kind === "idea") line = `${r.for === "heidi" ? "Heidi" : "GI Hub"} idea, waits for the desktop`;
  else if (r.kind === "call") line = `Call schedule, ${dayWords(r.sheets.map(x => x.from).sort()[0])} to ${dayWords(r.sheets.map(x => x.to).sort().at(-1))}, check it in Call`;
  else if (r.kind === "callswap") {
    const ds = [...new Set(r.slots.map(x => x.d))];
    line = ds.length === 1 ? `Call swap on ${dayWords(ds[0])}, check it in Call` : `Call swap, ${ds.length} days, check it in Call`;
  }
  else line = "Note: " + cut(r.t, 60);
  return r.chk ? line + " (check this)" : line;
}

// ---- When its alerts go -------------------------------------------------------------------------------
// A time on a day as a moment, on the clock it was said by (off: its minutes from UTC).
export const instant = (iso, s, off) => dayMs(iso) + (+s.slice(0, 2) * 60 + +s.slice(3) - off) * MINUTE;
const reach = al => Math.max(1, ...al.filter(alDay).map(c => { const b = c.split("@")[0]; return +b.slice(0, -1) * AL_DAYS[b.slice(-1)]; }));
// Every alert of an event or a to-do ({id, kind, t, d, s, al, q, rep, skip, did}) from
// a moment on for so long, in the reminder plan's own kinds (worker.mjs), soonest
// first: an event's own alerts, or GI Hub's usual two (19:00 the evening before, and
// 30 minutes before a timed one), none a day or more before at or after the start; a
// to-do at its time, on days not done yet. Each says what it's about (w).
export function alertsOf(x, off, from, ahead) {
  const out = [], al = Array.isArray(x.al) ? x.al : AL_USUAL, add = a => { if (a.t >= from && a.t <= from + ahead) out.push(a); };
  const on = iso => {
    if (x.kind === "todo") { if (!(x.did || []).includes(iso)) add({t: instant(iso, x.s, off), kind: "todo", id: x.id + "@" + iso, w: x.t, q: x.q || ""}); return; }
    const s = x.s ? instant(iso, x.s, off) : null, by = s !== null ? s : instant(addDays(iso, 1), "00:00", off);
    for (const c of al) {
      if (!alDay(c)) { if (s !== null) add({t: s - +c * MINUTE, kind: "ev", s, id: x.id + "@" + iso, w: x.t}); continue; }
      const t = instant(alDayOf(c, iso), c.slice(-5), off);
      if (t < by) add({t, kind: "eve", d: iso, w: [{id: x.id, t: x.t, s: x.s || null}]});
    }
  };
  if (!x.rep) on(x.d);
  else {
    const first = isoOf(from + off * MINUTE), end = isoOf(from + off * MINUTE + ahead + reach(al) * DAY);
    for (let iso = x.d > first ? x.d : first; iso <= end; iso = addDays(iso, 1)) if (startsOn(x, iso)) on(iso);
  }
  return out.sort((a, b) => a.t - b.t);
}
