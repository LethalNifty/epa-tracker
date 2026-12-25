// What GI Hub has, as far as the sender knows, and what something said does to
// it. The phone sends its events and to-dos with the reminder plan (have); what
// was filed and not yet confirmed (results) goes on top. Something said adds a
// thing, changes it or takes it out, and each of those can be taken back. Until
// the phone has been given a result (out), it simply changes where it waits;
// after that, the phone hears of a change by the thing's own id, saying only
// what's different. Pure: tell.mjs keeps the state and calls these.
//
// A thing is {id, kind: "event" | "todo" | "note", t, d, d2?, s?, e?, al?, n?, c?,
// q?, rep?, every?, until?, days?, nth?, skip?, did?, auto?}: GI Hub's own fields
// (agenda.js); auto marks a to-do whose time nobody said. It keeps its id when it
// becomes another kind. st is {have, results, now, item}: item, what was said.
import {MINUTE, DAY, alClean, alertsOf, hm, realDay, repClean, resultLine, str, tellId, todoTime} from "./items.mjs";
import {addDays, dayWords, hm as clock, minutes, startsOn, weekday} from "./words.mjs";
import {question} from "./quick.mjs";

const PARTS = ["t", "d", "d2", "s", "e", "al", "n", "c", "q", "rep", "every", "until", "days", "nth", "skip", "did"];
const REPEAT = ["rep", "every", "until", "days", "nth"], ADDS = ["event", "todo", "note"];
const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

// ---- What GI Hub has ------------------------------------------------------------------------------------
const HAVE_MAX = 400, THING_ID = /^a[a-z0-9]{1,24}$/;
const dayList = (v, max) => [...new Set((Array.isArray(v) ? v : []).filter(realDay))].sort().slice(-max);
// The phone's list made whole, or null when it isn't one: never a note's words,
// or the details of an event.
export function haveClean(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const x of raw) {
    if (out.length === HAVE_MAX) break;
    if (!x || typeof x.id !== "string" || !THING_ID.test(x.id)) continue;
    if (x.kind === "note") { out.push({id: x.id, kind: "note"}); continue; }
    const t = str(x.t, 120), s = hm(x.s), todo = x.kind === "todo";
    if (!["event", "todo"].includes(x.kind) || !t || !realDay(x.d) || (todo && !s)) continue;
    const y = {id: x.id, kind: x.kind, t, ...repClean(x, x.d, false)};
    if (s) y.s = s;
    if (todo) {
      if (str(x.q, 140)) y.q = str(x.q, 140);
      if (s === "08:00") y.auto = true;
      if (dayList(x.did, 60).length) y.did = dayList(x.did, 60);
    } else {
      if (realDay(x.d2) && x.d2 > x.d) y.d2 = x.d2;
      if (s && hm(x.e)) y.e = x.e;
      if (Array.isArray(x.al)) y.al = alClean(x.al, !!s);
      if (["work", "soc", "trav"].includes(x.c)) y.c = x.c;
    }
    if (y.rep && dayList(x.skip, 200).length) y.skip = dayList(x.skip, 200);
    out.push(y);
  }
  return out;
}
// The thing a filed result is, and which thing a result is about (null: none it can name).
export const itemOf = r => { const x = {id: r.id, kind: r.kind}; for (const k of [...PARTS, "auto"]) if (r[k] !== undefined && r[k] !== null) x[k] = r[k]; return x; };
const about = r => ADDS.includes(r.kind) ? r.id : r.on || null;
// Fields set on a thing; null clears one.
export const put = (x, to) => { const y = {...x, ...to}; for (const k of Object.keys(y)) if (y[k] === null || y[k] === undefined) delete y[k]; return y; };
const differ = (a, b) => { const to = {}; for (const k of ["kind", ...PARTS]) if (!same(a[k], b[k])) to[k] = b[k] === undefined ? null : b[k]; return to; };
// Whether something done ({was, now}) left the thing as it was.
export const still = d => !!d.was && !!d.now && !Object.keys(differ(d.was, d.now)).length;
// Everything GI Hub has or is about to, by id. have null: a phone that never
// says, so what was filed is all there is; otherwise what it confirmed is in have.
export function known(have, results) {
  const map = new Map((have || []).map(x => [x.id, x]));
  for (const r of results) {
    const id = about(r);
    if (!id || (r.ack && have)) continue;
    if (id === r.id) map.set(id, itemOf(r));
    else if (r.kind === "undo") map.set(id, r.x);
    else if (r.cancel) map.delete(id);
    else if (map.has(id)) map.set(id, put(map.get(id), r.to));
  }
  return map;
}

// ---- Which one was meant ----------------------------------------------------------------------------------
const AHEAD = 90, SKIP = new Set(["the", "my", "with", "and", "for", "appointment", "appt"]);
const nameWords = t => (String(t).toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => w.length >= 3 && !SKIP.has(w));
// The next time a thing comes, from a day on, in the days GI Hub looks ahead; or null.
function next(x, today) {
  if (!x.rep) return (x.d2 || x.d) >= today && x.d <= addDays(today, AHEAD) ? x.d : null;
  for (let k = 0; k <= AHEAD; k++) if (startsOn(x, addDays(today, k))) return addDays(today, k);
  return null;
}
// By name, as the phone finds one (tellMatch in tell.js): every word said is in
// its name; or, when none is that, every word of its name was said ("the vet
// visit"). From today to 90 days ahead, soonest first: one, those that come
// once, and rep, those that repeat.
const inName = (x, said) => said.length > 0 && said.every(w => x.t.toLowerCase().includes(w));
const allSaid = (x, said) => { const own = nameWords(x.t); return own.length > 0 && own.every(w => said.includes(w)); };
export const calls = (x, words) => { const said = nameWords(words); return !!x.t && (inName(x, said) || allSaid(x, said)); };
export function match(map, words, today) {
  const said = nameWords(words), out = {one: [], rep: []};
  const near = [...map.values()].filter(x => x.t && x.kind !== "note").map(x => ({x, on: next(x, today)})).filter(y => y.on);
  let found = near.filter(({x}) => inName(x, said));
  if (!found.length) found = near.filter(({x}) => allSaid(x, said));
  found.sort((a, b) => (a.on + (a.x.s || "") < b.on + (b.x.s || "") ? -1 : 1));
  for (const {x} of found) out[x.rep ? "rep" : "one"].push(x);
  return out;
}
// The one GI Hub has already that a filed thing is (the same name, day and
// start), and what this one adds to it (more, null for nothing); or null. A
// time of something that repeats is one it has, and nothing is added to it.
export function twin(map, r) {
  const name = x => String(x.t || "").trim().toLowerCase();
  for (const x of map.values()) {
    if (x.kind !== r.kind || r.kind === "note" || name(x) !== name(r) || (x.s || null) !== (r.s || null)) continue;
    if (x.rep && !r.rep && startsOn(x, r.d)) return {x, more: null};
    if (x.d !== r.d) continue;
    const more = {};
    for (const k of ["e", "d2", "al"]) if (r[k] && !same(r[k], x[k])) more[k] = r[k];
    if (r.rep && REPEAT.some(k => !same(r[k], x[k]))) for (const k of REPEAT) if (r[k] || x[k]) more[k] = r[k] || null;
    if (r.n && !(x.n || "").includes(r.n)) more.n = [x.n, r.n].filter(Boolean).join(" · ");
    return {x, more: Object.keys(more).length ? more : null};
  }
  return null;
}

// ---- Added, changed, taken out, and back --------------------------------------------------------------------
// Each says what it did, {id, was, now, r?}: the thing before and after (null:
// not there), and r, a result dropped before the phone heard of it.
export function addResult(st, r) {
  r.at = st.now;
  st.results.push(r);
  return {id: r.id, was: null, now: itemOf(r)};
}
// The thing with this id becomes target (null: it goes). At most one result
// about it waits that the phone hasn't been given: that one changes, or makes
// way for one that says how what the phone has differs from what it should have.
function make(st, id, target, chk) {
  const rs = st.results, did = {id, was: known(st.have, rs).get(id) || null, now: target};
  const i = rs.findIndex(r => !r.out && !r.ack && about(r) === id), held = i < 0 ? null : rs[i];
  if (held && held.id === id) {
    if (!target) { rs.splice(i, 1); did.r = held; return did; }
    for (const k of [...PARTS, "auto"]) if (target[k] === undefined) delete held[k]; else held[k] = target[k];
    held.kind = target.kind;
    if (chk) held.chk = true; else delete held.chk;
    held.line = resultLine(held);
    return did;
  }
  if (held) rs.splice(i, 1);
  const base = known(st.have, rs).get(id) || null, tell = {on: id, m: str((base || target || {}).t, 80)};
  let r = null;
  if (target && base) { const to = differ(base, target); if (Object.keys(to).length) r = {kind: "change", ...tell, to, ...(chk ? {chk: true} : {})}; }
  else if (target) r = {kind: "undo", ...tell, x: target};
  else if (base) r = {kind: "change", ...tell, cancel: true};
  if (r) {
    r = {id: tellId("a"), item: st.item.id, ...r, said: st.item.said, off: st.item.off, at: st.now};
    r.line = resultLine(r);
    rs.push(r);
  }
  return did;
}
export const setItem = (st, x, target, chk = false) => make(st, x.id, target, chk);
export const cutItem = (st, x) => make(st, x.id, null);
// What was done, taken back; that can be taken back too. A change puts back
// only what it changed, so what was done on the phone since stays (and any
// words added to its details). Null when the thing isn't there any more.
export function back(st, did) {
  const cur = known(st.have, st.results).get(did.id) || null;
  if (did.r && !cur) { st.results.push({...did.r, at: st.now}); return {id: did.id, was: null, now: itemOf(did.r)}; }
  if (!did.was) return cur && make(st, did.id, null);
  if (!did.now) return cur ? null : make(st, did.id, did.was);
  if (!cur) return null;
  const {n, ...to} = differ(did.now, did.was), target = put(cur, to);
  if (did.was.auto) target.auto = true; else delete target.auto;
  return make(st, did.id, target);
}

// ---- What a correction makes of it ------------------------------------------------------------------------------
// The day, start and end after new ones are said: a new day moves the last day
// with it, a new start keeps the length (past midnight too), a new end is only
// that, and s null makes it all day.
function moved(x, {d = x.d, s, e}) {
  const nights = x.d2 ? Math.round((Date.parse(x.d2) - Date.parse(x.d)) / DAY) : 0, over = x.s && x.e && x.e <= x.s && nights === 1;
  const last = nights && !over ? {d2: addDays(d, nights)} : {};
  if (s === null) return {d, ...last};
  if (s && x.s && x.e && !e) {
    const end = minutes(s) + nights * 1440 + minutes(x.e) - minutes(x.s);
    return {d, s, e: clock(((end % 1440) + 1440) % 1440), ...(end >= 1440 ? {d2: addDays(d, Math.floor(end / 1440))} : {})};
  }
  const from = s || x.s;
  if (!from) return {d, ...last};
  const to = e || x.e;
  return {d, s: from, ...(to ? {e: to} : {}), ...(over && to <= from ? {d2: addDays(d, 1)} : last)};
}
// The thing a correction leaves: f is what understand() (quick.mjs) heard, {t,
// d, s, e, rep, al, becomes}. words: what was said when it was saved, for a note.
export function fixed(x, f, {said, words = ""}) {
  const kind = f.becomes || x.kind, t = f.t || x.t || "";
  if (kind === "note") return {id: x.id, kind, t: f.t || x.kind === "note" ? t : words || [t, x.d && dayWords(x.d), x.s].filter(Boolean).join(", ")};
  const y = {id: x.id, kind, t: t.slice(0, 120), ...(x.n ? {n: x.n} : {})};
  let when;
  if (kind === "todo") {
    y.auto = !f.s && (x.kind === "todo" ? !!x.auto : !x.s);
    when = y.auto ? todoTime(f.d || x.d, said) : {d: f.d || x.d || todoTime(null, said).d, s: f.s || x.s};
    y.q = f.t || x.kind !== "todo" ? question(y.t) : x.q;
  } else {
    // A to-do nobody gave a time is all day as an event, and its morning alert stays.
    const morning = x.kind === "todo" && x.auto && !f.s;
    when = {...moved({...x, ...(morning ? {s: undefined} : {})}, f), ...(f.d2 ? {d2: f.d2} : {})};
    if (!when.d) return null;
    const al = f.al ? alClean(f.al, !!when.s) : null;
    if (f.al ? al.length || !f.al.length : x.al || morning) y.al = al || (morning ? ["0d@" + x.s] : alClean(x.al, !!when.s));
    if (x.c) y.c = x.c;
  }
  // A new day takes "the first Monday" with it: the first Tuesday.
  const rep = f.rep === undefined ? {...x, ...(x.nth && f.d ? {nth: {n: x.nth.n, wd: weekday(f.d)}} : {})} : f.rep || {};
  const r = repClean(rep, when.d), shift = Math.round((Date.parse(r.d) - Date.parse(when.d)) / DAY);
  Object.assign(y, when, r, when.d2 && shift ? {d2: addDays(when.d2, shift)} : {});
  if (y.rep && f.rep === undefined) for (const k of kind === "todo" ? ["skip", "did"] : ["skip"]) if (x[k]) y[k] = x[k];
  for (const k of Object.keys(y)) if (!y[k]) delete y[k];
  return y;
}

// ---- Alerts until the phone has it ---------------------------------------------------------------------------------
// The minute check sends these beside the phone's own plan. pending: for each
// thing something was said about, the alerts of what it is now, as the plan
// writes them, each with what it's about (w), and for a change which one (r, on
// the things an evening names), so a phone that has made it since says what it
// has. over: those things and the result each is by, whose alerts in the
// phone's plan no longer count. Both have when the phone confirmed it (ack) and
// stop once the plan read is at least as new, since that plan has them.
const BACK = 15 * MINUTE, SOON = 40 * DAY;
export function alertsNow(have, results, now) {
  const map = known(have, results), last = new Map(), pending = [], over = [];
  for (const r of results) if (about(r) && r.kind !== "note") last.set(about(r), r);
  for (const [id, r] of last) {
    const x = map.get(id), ack = r.ack ? {ack: r.ack} : {}, by = id === r.id ? {} : {r: r.id};
    over.push({id, r: r.id, ...ack});
    if (!x || x.kind === "note") continue;
    for (const a of alertsOf(x, r.off, now - BACK, BACK + SOON)) pending.push({...a, ...(a.kind === "eve" ? {w: a.w.map(y => ({...y, ...by}))} : by), ...ack});
  }
  return {pending: pending.sort((a, b) => a.t - b.t), over};
}
