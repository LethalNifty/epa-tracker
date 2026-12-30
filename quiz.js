"use strict";
// GI Hub quiz (full app only): which questions to ask tonight, the one on a
// short night, the five quick ones on a night off, those the 20:00 reminder can
// ask, the marks you gave, and whether the phone has them. quiz-view.js draws it.
// Loaded after studyq.js; uses app.js (Store, KEY) when it runs.

const QUIZ_FIVE = 5, QUIZ_MISSED = 3;
const quizTitle = x => studyTitle(STUDY_BY_ID[x.item]);
// The part of a question's marks that got away: 0 (all won) to 1.
const quizLost = (x, mk) => { const of = x.marks || 1; return Math.max(0, of - studyGot(mk, x)) / of; };
// A question on tonight's pages is answered once it has a mark. One from
// before `from` (asked again) needs a mark made today.
function quizAnswered(x, s, day, from = Infinity) {
  const mk = studyQMarks(s)[x.id];
  return !!mk && (x.i >= from || mk.d >= fmtDate(day));
}

// ---- Which questions ----------------------------------------------------------------
// The questions that go with a night's pages (n: day, from, to, short). A short
// night has one: from its page if it can, else one from before.
function quizTonight(n, s) {
  if (n.to <= n.from) return [];
  const here = studyqFor(n.from, n.to);
  if (!n.short) return here;
  const marks = studyQMarks(s), day = fmtDate(n.day), now = x => !!marks[x.id] && marks[x.id].d === day;
  const one = here.find(now) || here.find(x => !marks[x.id]) || StudyQ.list.find(x => x.i < n.from && now(x)) ||
    quizPick(n.day, s, 1)[0] || here[0];
  return one ? [one] : [];
}
// A missed question whose card is in Anki: Anki asks it from then on.
const quizInAnki = (x, marks) => !!marks[x.id] && !marks[x.id].ok && cardsQuiz(x.id) === "in";
// What can be asked again: questions on pages read before today, less any
// answered today, and any Anki asks now.
function quizPool(day, s) {
  const k = fmtDate(day), marks = studyQMarks(s), c = Math.min(studyCursorBefore(s.log, day), studyCursorNow(s.log));
  return StudyQ.list.filter(x => x.i < c && !(marks[x.id] && marks[x.id].d >= k) && !quizInAnki(x, marks));
}
// The day a question's page was read: the first one that took the bookmark past it.
const quizReadOn = (x, log) => Object.keys(log || {}).sort().find(d => log[d] > x.i) || "";
// The quick questions: up to three missed last time (half their marks or more
// lost first, then the longest ago), then those not asked for the longest,
// from different chapters where it can, then more missed ones.
function quizPick(day, s, n = QUIZ_FIVE) {
  const marks = studyQMarks(s), pool = quizPool(day, s), out = [], by = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const missed = pool.filter(x => marks[x.id] && !marks[x.id].ok)
    .map(x => ({x, big: quizLost(x, marks[x.id]) >= .5 ? 0 : 1, d: marks[x.id].d}))
    .sort((a, b) => a.big - b.big || by(a.d, b.d) || a.x.i - b.x.i).map(o => o.x);
  const rest = pool.filter(x => !marks[x.id] || marks[x.id].ok)
    .map(x => ({x, d: marks[x.id] ? marks[x.id].d : quizReadOn(x, s.log)}))
    .sort((a, b) => by(a.d, b.d) || a.x.i - b.x.i).map(o => o.x);
  const take = (list, max, vary) => {
    for (const x of list) {
      if (out.length >= max) return;
      if (!out.includes(x) && !(vary && out.some(y => y.item === x.item))) out.push(x);
    }
  };
  take(missed, Math.min(n, QUIZ_MISSED)); take(rest, n, true); take(rest, n); take(missed, n);
  return out;
}
// Today's quick questions: the set started today, so it carries on where it
// stopped, else a fresh pick.
function quizFive(day, s) {
  const set = s.five && s.five.d === fmtDate(day) ? s.five.ids.map(id => StudyQ.list.find(x => x.id === id)).filter(Boolean) : [];
  const qs = set.length ? set : quizPick(day, s), done = qs.filter(x => quizAnswered(x, s, day)).length;
  return {qs, started: set.length > 0, done, left: qs.length - done};
}
// Why they are there, a row each: missed, not asked for a while, not asked yet.
function quizMix(qs, s, day) {
  const marks = studyQMarks(s), rows = {};
  for (const x of qs) {
    const mk = marks[x.id], k = !mk ? "new" : mk.ok ? "old" : "missed", r = rows[k] ||= {k, n: 0, items: []}, t = quizTitle(x);
    r.n++;
    if (!r.items.includes(t)) r.items.push(t);
    if (mk) { const [y, m, d] = mk.d.split("-").map(Number), w = Math.floor(Math.round((studyMidnight(day) - new Date(y, m - 1, d)) / DAY_MS) / 7);
      r.weeks = r.weeks === undefined ? w : Math.min(r.weeks, w); }
  }
  return ["missed", "old", "new"].map(k => rows[k]).filter(Boolean);
}

// ---- The 20:00 reminder's question ------------------------------------------------------
// A question as a lock screen shows it: iPhone gives a reminder four lines, of
// about 44 letters here. All of it when that fits, each part on its own line;
// else how it starts, part (a) and how many more there are, for GI Hub to show
// on a tap. Null when even that is too long to read there.
const QUIZ_LINE = 44, QUIZ_LINES = 4, QUIZ_QUICK = 14;
function quizLockText(q) {
  const {stem, parts} = studyqParts(q), more = parts.length - 1, plus = `+ ${more} more part${more === 1 ? "" : "s"}`;
  const a = parts.length ? "(a) " + parts[0].t.replace(/[\s,;]+(and|or)?$/, "") : "";
  // A start that its parts finish ("Name (a) the test") keeps part (a) on its line.
  const ways = parts.length ? [[stem, ...parts.map(x => `(${x.k}) ${x.t}`)], /[.?!:]$/.test(stem) ? [stem, a, plus] : [`${stem} ${a}`.trim(), plus], [`${stem} ${a} (${plus})`]] : [[stem]];
  const fits = w => w.reduce((n, s) => n + Math.ceil(s.length / QUIZ_LINE), 0) <= QUIZ_LINES, w = ways.find(fits);
  return w ? w.filter(Boolean).join("\n").trim() : null;
}
// What the reminder can ask, the best first, two weeks of them: on pages
// already read, those missed or not answered yet before those got right, the
// latest pages first, none that Anki asks now. d: the last day it was read or answered; it can be asked
// from the day after, so a list written tonight is right tomorrow too. t: its
// words on the lock screen; q: all of it, for the moment after a tap. The phone
// picks one when the reminder comes (noteQuick in notify.js). No answers go with
// them, so none can show there.
function quizQuick(s) {
  const marks = studyQMarks(s), days = Object.keys(s.log || {}).sort(), out = [];
  for (const x of StudyQ.list) {
    if (quizInAnki(x, marks)) continue;
    const on = days.find(d => s.log[d] > x.i), t = on && x.i < studyCursorNow(s.log) ? quizLockText(x.q) : null, mk = marks[x.id];
    if (t) out.push({x, t, on, ok: !!mk && mk.ok, lost: mk ? quizLost(x, mk) : 0, d: mk && mk.d > on ? mk.d : on});
  }
  return out.sort((a, b) => a.ok - b.ok || (a.on < b.on ? 1 : a.on > b.on ? -1 : 0) || b.lost - a.lost || a.x.i - b.x.i).slice(0, QUIZ_QUICK)
    .map(({x, t, d}) => ({id: x.id, item: x.item, page: x.page, ...(x.marks ? {marks: x.marks} : {}), q: x.q, t, d}));
}

// ---- What you got, and what was saved --------------------------------------------------
// Marks won and asked over the answered ones, and those that lost any, most first.
function quizScore(qs, s) {
  const marks = studyQMarks(s), done = qs.filter(x => marks[x.id]);
  return {n: done.length, right: done.filter(x => marks[x.id].ok).length,
    got: done.reduce((a, x) => a + studyGot(marks[x.id], x), 0), of: done.reduce((a, x) => a + (x.marks || 1), 0),
    missed: done.filter(x => !marks[x.id].ok).sort((a, b) => quizLost(b, marks[b.id]) - quizLost(a, marks[a.id]) || a.i - b.i)};
}
// Read back from the phone's storage: whether the bookmark is really in it, and
// which of these questions' marks aren't (lost).
function quizSaved(ids) {
  const s = Store.state.study, same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(KEY)).study; } catch (e) {}
  if (!kept) return {pages: false, lost: ids};
  return {pages: same(kept.log, s.log),
    lost: ids.filter(id => !same((kept.qa || {})[id], s.qa[id]) || !same((kept.qr || {})[id], (s.qr || {})[id]))};
}

// ---- The night in steps ------------------------------------------------------------------
// Read, then the quiz when these pages have one, then Anki; cur is the first
// not done (list.length once all are). A night off has none until something is
// read anyway; then its quiz is on those pages. Null: no steps.
function quizSteps({t, s, today}) {
  const own = t.kind === "read", extra = !own && !["skip", "before"].includes(t.kind) && t.now > t.from;
  if (!own && !extra) return null;
  const night = {day: today, from: t.from, to: own ? t.to : t.now, short: own && t.short};
  const list = [{k: "read", done: !own || t.done}];
  if (StudyQ.status === "locked" || StudyQ.status === "bad") list.push({k: "quiz", qs: [], left: 0, locked: true, done: false});
  else {
    const qs = quizTonight(night, s), left = qs.filter(x => !quizAnswered(x, s, today, night.from)).length;
    if (qs.length) list.push({k: "quiz", qs, left, done: !left});
  }
  const a = s.anki && s.anki.d === fmtDate(today) ? s.anki : null;
  list.push({k: "anki", open: !!a, done: !!a && a.done});
  const cur = list.findIndex(x => !x.done);
  return {list, cur: cur < 0 ? list.length : cur, night};
}
