"use strict";
// GI Hub quiz screens (full app only): tonight in steps on the Study tab, the
// quiz one question at a time, the finish screen that says what was saved, the
// five quick questions on a night off, and the one a 20:00 reminder asked.
// quiz.js decides what is asked.
// Loaded after study-view.js; uses its helpers and app.js's when it runs.

// The quiz or the finish, full screen: kind "night", "five" or "one" (a
// reminder's), the questions (ids), where it is (at; fin: the finish), those
// marked since it opened, and the study data from before Done, for its Undo.
let quizUp = null, quizTurned = 0;
let quizWant = null;   // a reminder's question tapped, with nothing to show until they're unlocked
// Anki's link was tapped (when), and GI Hub is still on screen a while after.
let quizAnkiAt = 0, quizAnkiStuck = false;
const quizFolds = new Set();   // rows opened under the steps
const QUIZ_WORDS = ["No", "One", "Two", "Three", "Four", "Five"];
const QUIZ_OFF = {call: "On call", shift: "On shift", away: "Away", pause: "Paused", skip: "Skipped"};
const quizMd = d => MONTHS[d.getMonth()] + " " + d.getDate();
const quizById = id => StudyQ.list.find(x => x.id === id);
const quizCount = n => `${n} question${n === 1 ? "" : "s"}`;
// What was won, in marks as the exam counts them (or right answers, for
// questions that carry none).
const quizGotText = (sc, qs) => qs.some(x => x.marks) ? `${sc.got} of ${sc.of} mark${sc.of === 1 ? "" : "s"}` : `${sc.right} of ${sc.n} right`;
// A question in a line or two. With parts, how it starts (all of it when the
// parts finish that sentence). Else the ask itself: its last sentence, with the
// one before when it's too short to stand alone.
function quizAsk(q) {
  const p = studyqParts(q);
  if (p.parts.length) return /[.?!]$/.test(p.stem) ? p.stem : String(q);
  const s = String(q).trim().split(/(?<=[.?!])\s+(?=[A-Z(])/);
  return s.length > 1 && s[s.length - 1].length < 20 ? s.slice(-2).join(" ") : s[s.length - 1];
}
const quizNextHTML = (t, lead = "Next") => t.next ? `${lead}: <b>${studyDay(t.next.day)}, ${studyPps(t.next.from, t.next.to)}</b>` : "";

// ---- Tonight in steps --------------------------------------------------------------
// Each step done is a line that says what it was, and opens it to change it. The
// one you're on is open, and the one big button does it.
function quizNightHTML(st, n) {
  const {t, s, today} = st, {list, cur} = n, S = studySeq(), step = list[cur], quiz = list.find(x => x.k === "quiz"), reading = step && step.k === "read";
  const to = reading ? t.to : Math.max(n.night.to, t.now), pages = studyPps(t.from, to);
  const fin = t.kind === "complete" ? null : studyFinish(today, s, st.str), note = reading && t.short ? quizShortNote(st) : "";
  const row = (x, i, b, em, act) => x.done
    ? `<li class="qzst done"><button data-action="${act}"><i>${ic("check")}</i><span><b>${b}</b><em>${em}</em></span>${ic("chev", "chev")}</button></li>`
    : `<li class="qzst ${i === cur ? "cur" : "todo"}"><i>${i + 1}</i><span><b>${b}</b><em>${em}</em></span></li>`;
  const items = list.map((x, i) => {
    if (x.k === "read") return i === cur
      ? `<li class="qzst cur"><i>1</i><div><b>Read</b>${studyStopHTML(t)}</div>${studyStopListHTML(t)}</li>`
      : row(x, i, "Read", `${pages}, ${esc(studyWhat(t.from, to).title.replace(/ \(Yamada\)$/, ""))}`, "studystop");
    if (x.k === "quiz") {
      if (x.locked) return `<li class="qzst ${i === cur ? "cur" : "todo"}"><i>${i + 1}</i><span><b>Quiz</b></span>${quizLockHTML()}</li>`;
      const k = x.qs.length, em = x.done ? quizGotText(quizScore(x.qs, s), x.qs) : x.left < k ? `${k - x.left} of ${k} answered` :
        quizCount(k) + (x.qs[0].i < t.from ? " from before" : n.night.to - n.night.from === 1 ? " on that page" : " on those pages");
      return row(x, i, "Quiz", em, "quizall");
    }
    return row(x, i, "Anki", x.done ? "Reviews done" : x.open ? "Tick it off when you're done" : "Your reviews, in the Anki app", "quizankidone");
  }).join("");
  let go = "", more = "";
  if (!step) more = `<button class="textbtn" data-action="studystop">I read more</button><button class="textbtn" data-action="quizfin">What was saved</button>`;
  else if (step.k === "read") {
    go = `<button class="btn flu qzgo" data-action="studydone"><span>Done${!quiz ? "" : quiz.qs.length === 1 ? ", then the question" : ", then the quiz"}` +
      `<small>Saves through ${studyThrough(t.to)}</small></span></button>`;
    more = `<button class="textbtn" data-action="studystop">Stopped somewhere else</button><button class="textbtn" data-action="studyskip">Not tonight</button>`;
  } else if (step.k === "quiz") go = step.locked ? "" :
    `<button class="btn flu qzgo" data-action="quizstart">${step.left < step.qs.length ? "Carry on with the quiz" : step.qs.length === 1 ? "Answer the question" : "Start the quiz"}</button>`;
  else {
    go = quizAnkiHTML(step, "btn flu qzgo");
    more = step.open ? `<a class="textbtn" href="anki://" data-action="quizanki">Open Anki again</a>` : `<button class="textbtn" data-action="quizankidone">Already done</button>`;
  }
  return `<section class="monitor studymon qzmon${step ? "" : " is-done"}" aria-label="Tonight, step by step"><div class="monitor-in">` +
    `<div class="ov mono"><span>Tonight · ${studyDay(today)}</span><span>${step ? `Step ${cur + 1} of ${list.length}` : "Done"}</span></div>` +
    (reading ? quizSwitchHTML(st) : "") + (note ? `<p class="qznote">${note}</p>` : "") +
    `<ol class="qzsteps">${items}</ol>${go}${step && step.k === "anki" ? quizStuckHTML() : ""}` +
    (!step && t.next ? `<p class="qznx">${quizNextHTML(t)}</p>` : "") + (more ? `<div class="qzmore">${more}</div>` : "") +
    `<div class="ov mono sm-foot"><span>${t.now} of ${S.total} pages</span>${fin && !note ? `<span class="ok">Finish ${quizMd(fin.date)}</span>` : ""}</div></div></section>`;
}
// Full night or Short night, while there are pages to read.
function quizSwitchHTML({t, s, today}) {
  const full = studyShare(t.from, studyPer(s)), n = full.to - full.from;
  if (n < 2) return "";
  const one = quizTonight({day: today, from: t.from, to: t.from + 1, short: true}, s).length ? "1 page, 1 question" : "1 page";
  const b = (act, on, label, sub) => `<button${on ? ` class="on"` : ""} data-action="${act}" aria-pressed="${on}">${label}<small>${sub}</small></button>`;
  return `<div class="qzswitch" role="group" aria-label="How much tonight">${b("quizfull", !t.short, "Full night", studyPages(n))}${b("quizshort", t.short, "Short night", one)}</div>`;
}
// A short night's one line: it counts, and what it does to the finish date.
function quizShortNote({t, s, str, today}) {
  const k = fmtDate(today), fin = on => studyFinish(today, {...s, short: {...s.short, [k]: on}}, str), a = fin(false), b = fin(true);
  const picked = !!s.short && k in s.short, same = !a || !b || fmtDate(a.date) === fmtDate(b.date);
  const stay = b ? `our finish stays ${quizMd(b.date)}.` : "", move = same ? "" : `moves your finish from ${quizMd(a.date)} to ${quizMd(b.date)}.`;
  return picked ? "A short night counts like any other. " + (same ? stay && "Y" + stay : "It " + move)
    : "A short one to get going again. It counts like any other night" + (same ? stay ? ", and y" + stay : "." : " and " + move);
}
// The questions file is locked: the password, typed once.
function quizLockHTML() {
  return `<div class="qzlock"><p>Tonight's questions are locked. Type the study password once; this phone remembers it.</p>` +
    `<div class="qc-pw"><input id="studyqpw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Study password" aria-label="Study password">` +
    `<button class="btn flu" data-action="studyunlock">Unlock</button></div>` + (StudyQ.err ? `<div class="err" role="alert">${esc(StudyQ.err)}</div>` : "") + `</div>`;
}
// The Anki step's button: a plain link to the app, then your own tick.
const quizAnkiHTML = (step, cls) => step.open ? `<button class="${cls}" data-action="quizankidone">${ic("check")}Done with Anki</button>` :
  `<a class="${cls}" href="anki://" data-action="quizanki">Open Anki</a>`;
const quizStuckHTML = () => quizAnkiStuck ? `<p class="qznote">If Anki didn't open, open it from your Home Screen, then tick it off here.</p>` : "";

// ---- The week, and what folds away under the steps ------------------------------------------
// A tick for every night read, short or full, and a word for the nights off. A
// reading night with nothing read is an empty square, nothing more.
function quizWeekHTML(st) {
  const {today, s, str, t} = st, all = studyNights(Math.max(4, t.block), today, s, str), i = all.findIndex(x => x.state === "today");
  if (i < 0) return "";
  const wk = all.slice(i - i % 7, i - i % 7 + 7), got = x => x.state === "done" || x.state === "extra" || (x.state === "today" && (t.kind === "read" ? t.done : x.moved));
  const off = {call: "Call", shift: "Shift", away: "Away", thu: "Off", weekend: "Off", pause: "Off", skip: "Off"}, n = wk.filter(got).length;
  const cells = wk.map(x => `<div class="qzd${got(x) ? " read" : ""}${x.state === "today" ? " today" : ""}"><span>${DAYS[x.date.getDay()][0]}</span>` +
    (got(x) ? ic("check") : off[x.kind] ? `<small>${off[x.kind]}</small>` : "") + `</div>`).join("");
  return `<section class="sec qzwk"><div class="sec-head"><h2>This week</h2>${n ? `<span class="mono">${n} night${n === 1 ? "" : "s"} read</span>` : ""}</div>` +
    `<div class="card qzweek">${cells}</div></section>`;
}
function quizRowsHTML(st, item) {
  const ts = guidesStudyTopics(item), pearls = pearlList(), auto = pearlsAuto(), left = auto ? pearlsKeptBack().length : pearlsUnsent(pearls).length;
  const row = (icon, act, k, label, em) => `<button class="qzrow" data-action="${act}"${k ? ` data-k="${k}" aria-expanded="${quizFolds.has(k)}"` : ""}>${ic(icon)}<span>${label}</span>` +
    `<em>${em}</em>${ic("chev", "chev" + (k && quizFolds.has(k) ? " down" : ""))}</button>`;
  return `<div class="card list qzrows">` +
    (ts.length ? row("guides", "quizfold", "guides", "Guidelines for this reading", ts.length) + (quizFolds.has("guides") ? guidesStudyHTML(ts) : "") : "") +
    row("pearl", "pearlsopen", "", "Pearls", left ? `${left} to ${auto ? "check" : "send"}` : pearls.length || "Tap +, then Catch a pearl") +
    (st.t.kind === "complete" ? "" : row("moon", "quizfold", "nights", "Nights this block", "")) + `</div>` + (quizFolds.has("nights") && st.t.kind !== "complete" ? studyNightsHTML(st) : "");
}

// ---- A night off: five quick questions ---------------------------------------------------------
// "" when there's nothing to ask, and the page stays as it was.
function quizOffHTML(st) {
  const {t, s, today} = st, f = StudyQ.status === "ready" && t.kind !== "before" ? quizFive(today, s) : {qs: []}, n = f.qs.length;
  if (!n) return "";
  const word = QUIZ_WORDS[n], over = !f.left;
  const label = {missed: r => r.n === 1 ? "You missed this one" : "You missed these", new: () => "Not asked yet",
    old: r => r.weeks > 1 ? `Not asked for ${r.weeks} weeks` : r.weeks === 1 ? "Not asked for a week" : "Right last time"};
  const mix = f.started ? "" : `<ul class="qzmix">` + quizMix(f.qs, s, today).map(r => `<li class="${r.k}"><i>${r.n}</i><span><b>${label[r.k](r)}</b><em>${esc(r.items.join(", "))}</em></span></li>`).join("") + `</ul>`;
  const why = t.kind === "complete" ? "" : t.kind === "skip" ? `Skipped tonight.${t.next ? ` The pages move to <b>${studyDay(t.next.day)}</b>.` : ""}` :
    `${esc(t.kind === "pause" ? studyPauseWhy(s, today) : STUDY_WHY[t.kind] || "")} ${quizNextHTML(t, "Next pages")}`;
  const more = t.kind === "complete" ? "" : t.kind === "skip" ? `<button class="textbtn" data-action="studyunskip">Read tonight after all</button>` :
    (t.keep ? `<button class="textbtn" data-action="studyread" data-to="${t.keep.to}">I read ${studyPps(t.keep.from, t.keep.to)}</button>` : "") +
    `<button class="textbtn" data-action="studystop">Stopped somewhere else</button>`;
  return `<section class="monitor studymon qzmon" aria-label="Quick questions"><div class="monitor-in">` +
    `<div class="ov mono"><span>Tonight · ${studyDay(today)}</span><span>${QUIZ_OFF[t.kind] || (t.kind === "complete" ? "" : "Night off")}</span></div>` +
    `<h2 class="qzbig">${over ? `${word} done` : `${word} quick question${n === 1 ? "" : "s"}`}</h2>` +
    `<p class="qzsub">${over ? quizGotText(quizScore(f.qs, s), f.qs) : f.started ? `${f.done} of ${n} answered.` : "A few minutes, from pages you've already read. No book needed."}</p>${mix}` +
    (over ? `<div class="qzmore"><button class="textbtn" data-action="quizall">See the questions</button>${quizPick(today, s).length ? `<button class="textbtn" data-action="quizmore">More questions</button>` : ""}</div>`
      : `<button class="btn flu qzgo" data-action="quizfive">${f.started ? "Carry on" : "Start"}</button>`) +
    `</div></section>` + (why ? `<p class="qzwhy">${ic("moon")}<span>${why}</span></p>` : "") + (more ? `<div class="qzmore out">${more}</div>` : "");
}

// ---- Full screen: one question ---------------------------------------------------------------------
const quizFit = (n, steps) => "s" + (steps.findIndex(max => n <= max) + 1 || steps.length + 1);
function quizUpHTML() {
  const u = quizUp, el = LIVE_DOC && document.querySelector(".qzscroll");
  if (el && !u.fresh && !u.turn) u.y = el.scrollTop;   // drawn again in place: it stays where it was scrolled to
  return u.fin ? quizFinHTML(u) : quizAskHTML(u);
}
const quizShell = (u, label, bar, body, foot) => `<section class="qzup${u.fresh ? " fresh" : ""}${u.fin ? " fin" : ""}" role="dialog" aria-modal="true" aria-label="${esc(label)}">` +
  `<div class="qzbar"><button class="iconbtn" data-action="quizclose" aria-label="Close">${ic("x")}</button>${bar}` +
  (u.marked.length || (u.fin && u.before) ? `<button class="iconbtn" data-action="quizundo" aria-label="Undo">${ic("undo")}</button>` : `<span class="qzgap"></span>`) + `</div>` +
  `<div class="qzscroll"><div class="qzin${u.turn ? " turn" : ""}">${body}</div></div><div class="qzfoot">${foot}</div></section>`;
function quizAskHTML(u) {
  const x = u.held || quizById(u.ids[u.at]), one = u.kind === "one", label = one ? "Quick question" : "Quiz", n = u.ids.length, it = STUDY_BY_ID[x.item], of = x.marks || 1, m = of > 1;
  // Long ones get smaller type. The answer coming up steps it down once more,
  // unless there's plenty of room for both.
  const len = x.q.length, alen = u.held ? 0 : x.a.join("").length, qs = +quizFit(len, [90, 160, 260])[1] + (u.shown && len + alen > 240 ? 1 : 0);
  const bar = one ? `<span class="qzof qzgrow">${label}</span>` : `<span class="qztrack"><i style="width:${Math.round((u.at + (u.shown ? .5 : 0)) / n * 100)}%"></i></span><span class="qzof">${u.at + 1} of ${n}</span>`;
  let body = u.before && !u.marked.length && !u.shown ? `<p class="qzsaved">${ic("check")}<span>Saved through ${studyThrough(studyCursorNow(Store.state.study.log))}</span>` +
    `<button class="textbtn" data-action="quizunread">Undo</button></p>` : "";
  body += `<p class="qztag mono">${esc(studyTitle(it))}</p><div class="qzq s${qs}">${studyqHTML(x.q, "h2")}</div>` +
    `<p class="qzmeta">${x.marks ? `${x.marks} mark${x.marks === 1 ? "" : "s"}` : ""}</p>`;
  if (!u.shown || u.held) return quizShell(u, label, bar, body, `<button class="btn flu" data-action="quizshow"${u.shown ? " disabled" : ""}>${u.shown ? "Opening the answer…" : "Show answer"}</button>`);
  body += `<ul class="qza ${quizFit(alen, [160, 420])}">${studyqPoints(x).map(a => `<li>${ic("check")}<span>${esc(a)}</span></li>`).join("")}</ul><p class="qzmeta">${studyBook(it)} p. ${x.page}</p>`;
  const b = (ok, cls, icon, label) => `<button class="${cls}" data-action="quizmark" data-id="${esc(x.id)}" data-ok="${ok}">${ic(icon)}${label}</button>`;
  const part = !m ? "" : `<div class="qzparts"><p><span>Or part marks</span><span>of ${of}</span></p><div>` + studyMarkSteps(of).slice(1, -1).map(g =>
    `<button class="qzpart" data-action="quizmark" data-id="${esc(x.id)}" data-got="${g}" aria-label="${g} of ${of} marks">${g}</button>`).join("") + `</div></div>`;
  return quizShell(u, label, bar, body, `${part}<div class="qztwo">${b(0, "no", "x", "Missed")}${b(1, "yes", "check", "Got it")}</div>`);
}

// What a missed question's card is doing. Nothing for one got right, one whose
// card you cut, or when no PC makes any.
function quizCardSay(x, s) {
  const mk = studyQMarks(s)[x.id], k = mk && !mk.ok ? cardsQuiz(x.id) : "no", asks = alertsOn() && !alertsGone && !!(cardsLoad().list || {}).quiz;
  return k === "in" ? "In Anki" : k === "on" || (!k && asks) ? "Card on its way" : "";
}

// ---- Full screen: the finish -------------------------------------------------------------------------
// What the phone kept (read back from its storage), what's worth another look,
// and what's next. It stays until it's closed.
function quizFinHTML(u) {
  const st = studyState(), {t, s, today, str} = st, five = u.kind !== "night", qs = u.ids.map(quizById).filter(Boolean), sc = quizScore(qs, s);
  const kept = quizSaved(u.ids), good = kept.pages && !kept.lost.length, left = qs.length - sc.n, step = five ? null : (quizSteps(st) || {list: []}).list.find(x => x.k === "anki");
  const li = (bad, b, em, act) => { const body = `${ic(bad ? "alert" : "check")}<span><b>${b}</b><em>${em}</em></span>`;
    return `<li${bad ? ` class="bad"` : ""}>${act && !bad ? `<button data-action="${act}">${body}${ic("chev", "chev")}</button>` : body}</li>`; };
  let rows = "";
  if (!five) {
    const at = t.now ? `through ${studyThrough(t.now)}` : "";
    rows += kept.pages ? li(false, "Pages saved", at ? "Read " + at : "Nothing read yet", "studystop") : li(true, "Pages not saved", `Read ${at}, but only on this screen`);
  }
  if (!qs.length) rows += `<li class="none">${ic("minus")}<span><b>Quiz</b><em>No questions on these pages</em></span></li>`;
  else if (kept.lost.length) rows += li(true, `${five ? "Answers" : "Quiz"} not saved`, `${kept.lost.length} of ${quizCount(qs.length).replace("question", "answer")} ${kept.lost.length === 1 && qs.length === 1 ? "is" : "are"} only on this screen`);
  else rows += li(false, `${five ? "Answers" : "Quiz"} saved`, left ? `${sc.n} of ${qs.length} answered` : quizGotText(sc, qs), "quizall");
  if (!five) rows += quizFinishRow(st, li) + (step && step.done ? li(false, "Anki", "Reviews done") : "");
  const again = sc.missed.slice(0, 3), look = !again.length ? "" : `<button class="card qzagain" data-action="quizall"><b>Worth another look</b>` +
    again.map(x => { const say = quizCardSay(x, s);
      return `<span><i>${studyBook(STUDY_BY_ID[x.item])}<br>p. ${x.page}</i> <span><span>${esc(quizAsk(x.q))}</span>${say && `<em>${say}</em>`}</span></span>`; }).join("") + `</button>`;
  const close = cls => `<button class="btn${cls}" data-action="quizclose">Close</button>`, anki = step && !step.done;
  const foot = !good ? `<button class="btn flu" data-action="quizretry">Try again</button>${close("")}` :
    (anki ? quizAnkiHTML(step, "btn flu") + quizStuckHTML() + close("") : close(" flu")) + (t.next ? `<p class="qznx">${quizNextHTML(t, five ? "Next pages" : "Next")}</p>` : "");
  const title = !good ? "Not all of it saved" : five ? `${QUIZ_WORDS[qs.length] || qs.length} done` : "Tonight's done";
  return quizShell(u, title, `<span class="qzgrow"></span>`, `<div class="qztick${good ? "" : " bad"}">${ic(good ? "check" : "alert")}</div><h2 class="qzh">${title}</h2>` +
    `<ul class="card qzrcpt">${rows}</ul>${look}`, foot);
}
// The finish date, against what it was before tonight (as a full night).
function quizFinishRow({t, s, str, today}, li) {
  if (t.kind === "complete") return li(false, "Mayo, pass 1: read", `All ${studySeq().total} pages`);
  const k = fmtDate(today), log = {...s.log};
  delete log[k];
  const f = studyFinish(today, s, str), was = studyFinish(today, {...s, log, stop: undefined, short: {...s.short, [k]: false}}, str);
  if (!f) return "";
  const n = was ? Math.round((studyMidnight(was.date) - studyMidnight(f.date)) / DAY_MS) : 0;
  return li(false, "Finish date", was && !n ? `Still ${quizMd(f.date)}` : quizMd(f.date) + (n > 0 ? `, ${n} day${n === 1 ? "" : "s"} sooner` : ""));
}

// ---- Taps ---------------------------------------------------------------------------------------------------
// The first question still to answer; with none left, the finish.
function quizSeek() {
  const u = quizUp, k = u.ids.findIndex(id => !quizAnswered(quizById(id), Store.state.study, u.day, u.from));
  Object.assign(u, {at: k < 0 ? u.ids.length : k, fin: k < 0, shown: false, turn: true, y: 0});
  quizTurned = Date.now();
}
function quizOpen(kind, ids, from, before) {
  quizUp = {kind, ids, from, before: before || null, day: getToday(), marked: [], fresh: true, y: 0};
  quizSeek(); quizUp.turn = false;
}
// Tonight's quiz, at the first question without a mark. False when it's locked.
function quizOpenNight(before) {
  const n = quizSteps(studyState()), q = n && n.list.find(x => x.k === "quiz");
  if (!n || (q && q.locked)) return false;
  quizOpen("night", q ? q.qs.map(x => x.id) : [], n.night.from, before);
  return true;
}
// Pages read (Done, or "I read" on a night off): saved, then straight on to the
// quiz, or to the finish when these pages have no questions.
function quizRead(c) {
  const before = Store.studySnapshot();
  studyMove(c);
  if (!quizOpenNight(before)) showToast(`Saved through ${studyThrough(c)}`, () => Store.restoreStudy(before));
}
// ---- The question a reminder asked ----
// Tapped, it opens over Study by itself: one question, then tonight's pages. A
// GI Hub that was closed is still unlocking the questions, so it shows as the
// reminder had it (held), and the answer comes once they're open.
const quizOne = (id, held) => ({kind: "one", ids: [id], at: 0, from: Infinity, before: null, day: getToday(), marked: [], fresh: true, y: 0, held: held || null});
const quizIsUp = id => !!quizUp && quizUp.kind === "one" && quizUp.ids[0] === id;
async function quizTapped(id) {
  const b = StudyQ.status === "idle" ? await remindRead("__gi-brief.json") : null, held = ((b && b.study && b.study.quick) || []).find(x => x.id === id);
  if (quizIsUp(id)) return;
  if (StudyQ.status === "idle" && !held) { quizWant = id; return; }
  if (StudyQ.status !== "idle" && !quizById(id)) showToast("That question couldn't be opened");
  else quizUp = quizOne(id, StudyQ.status === "idle" ? held : null);
  route.keepScroll = true; render();
}
// The questions are unlocked, or can't be: one waiting for them gets its answer, or gives way to Study.
function quizReady() {
  const id = quizUp && quizUp.held ? quizUp.ids[0] : quizWant;
  quizWant = null;
  // None so far: the note can land just after GI Hub opened, so it looks once more.
  if (!id) { quizTapCheck(); return; }
  if (!quizIsUp(id) || !quizById(id)) { quizUp = null; quizTapped(id); return; }
  quizUp.held = null; quizTurned = Date.now(); route.keepScroll = true; render();
}
// GI Hub opened, or came back: a tapped question it was told of only by the note,
// unless it has been answered since.
async function quizTapCheck() {
  const id = await remindTap(), mk = id && studyQMarks(Store.state.study)[id];
  if (!id || quizIsUp(id) || (mk && mk.d >= fmtDate(getToday()))) return;
  if (route.page !== "study" || anySheet()) appOpenFromLink("study");
  await quizTapped(id);
}
// Marked: what was saved, in a line, and Study is there with tonight's pages. Undo
// brings the question back, its answer up. If the phone didn't keep the mark, the
// finish says so.
function quizOneDone(x, before) {
  if (quizSaved([x.id]).lost.length) { quizSeek(); return; }
  const mk = studyQMarks(Store.state.study)[x.id], got = studyGot(mk, x);
  quizClose();
  showToast("Saved: " + (mk.ok ? "got it" : got ? `${got} of ${x.marks} marks` : "missed"),
    () => { Store.restoreStudy(before); quizUp = Object.assign(quizOne(x.id), {shown: true}); });
}
// Closed: Study again, from the top, where the next step is. What was missed goes
// to the PC for a card; a reminder's one waits, since its Undo shows now.
function quizClose() {
  if (quizUp && route.page === "study") route.restoreY = 0;
  if (quizUp && quizUp.kind !== "one") cardsFlush();
  quizUp = null;
}
function quizDispatch(act, d) {
  const u = quizUp, today = getToday(), s = Store.state.study;
  // The same finger still tapping as the answer or the next question comes up
  // marks nothing.
  if (LIVE_DOC && (act === "quizshow" || act === "quizmark") && Date.now() - quizTurned < 350) return false;
  if (act === "quizfull" || act === "quizshort") Store.setShort(act === "quizshort");
  else if (act === "quizfold") quizFolds.has(d.k) ? quizFolds.delete(d.k) : quizFolds.add(d.k);
  else if (act === "quizstart" || act === "quizfin") quizOpenNight();
  else if (act === "quizfive" || act === "quizmore") {
    const f = act === "quizmore" ? {qs: quizPick(today, s)} : quizFive(today, s), ids = f.qs.map(x => x.id);
    if (!ids.length) return true;
    if (!f.started) Store.setFive(ids);
    quizOpen("five", ids, Infinity);
  }
  else if (act === "quizclose") quizClose();
  else if (act === "quizall") {
    const n = quizSteps(studyState()), q = n && n.list.find(x => x.k === "quiz"), night = u ? u.kind === "night" : !!q;
    studySheet = {kind: "quizall", ids: u ? u.ids : q ? q.qs.map(x => x.id) : quizFive(today, s).qs.map(x => x.id), title: night ? "Tonight's quiz" : "The quick questions"};
    studySheetFresh = true;
  }
  else if (act === "quizanki") {
    // The link itself opens Anki. GI Hub notes the tap, and draws once it's over.
    Store.setAnki(false); quizAnkiStuck = false; quizAnkiAt = Date.now();
    if (LIVE_DOC) { setTimeout(quizRedraw, 350); setTimeout(() => { if (quizAnkiAt > 0) { quizAnkiAt = 0; quizAnkiStuck = true; quizRedraw(); } }, 2500); }
    return false;
  }
  else if (act === "quizankidone") {
    const done = s.anki && s.anki.d === fmtDate(today) && s.anki.done;
    Store.setAnki(done ? null : true); quizAnkiStuck = false; quizAnkiAt = 0;
  }
  else if (!u) return false;
  else if (act === "quizshow") { u.shown = true; quizTurned = Date.now(); }
  else if (act === "quizmark") {
    const x = quizById(u.ids[u.at]);
    if (!x || u.fin || d.id !== x.id) return false;
    const before = u.kind === "one" ? Store.studySnapshot() : null, of = x.marks || 1, got = d.got !== undefined ? Math.max(0, Math.min(of, Math.round((parseFloat(d.got) || 0) * 2) / 2)) : d.ok === "1" ? of : 0;
    if (of > 1) Store.setQMark(x.id, got === of, got); else Store.setQMark(x.id, got === of);
    u.marked.push(x.id);
    if (before) quizOneDone(x, before); else quizSeek();
  }
  else if (act === "quizundo" && u.marked.length) {
    const id = u.marked.pop();
    Store.setQMark(id, null);
    quizSeek();
    Object.assign(u, {at: u.ids.indexOf(id), fin: false, shown: true});
  }
  else if (act === "quizunread" || act === "quizundo") {
    if (u.before) Store.restoreStudy(u.before);
    quizClose();
  }
  else if (act === "quizretry") { Store.persistFailed = false; Store.save(); }
  else return false;
  return true;
}
// A redraw of the quiz's own, sheets up or not; it waits while something is typed.
function quizRedraw() { if (!typingNow()) { route.keepScroll = true; render(); } }
// Anki opened: GI Hub went out of sight, so nothing is stuck. Back again, the
// step waits for its tick.
function quizLeft(hidden) {
  if (hidden && (quizAnkiAt || quizAnkiStuck)) { quizAnkiAt = -1; quizAnkiStuck = false; }
  else if (!hidden && quizAnkiAt < 0) { quizAnkiAt = 0; quizRedraw(); }
}
function quizAfterRender() {
  const u = quizUp;
  if (!u) return;
  const box = LIVE_DOC && document.querySelector(".qzscroll");
  if (box && box.scrollTo) {
    const a = u.shown && !u.seen && box.querySelector(".qza");
    // An answer that starts or ends out of sight comes up as far as it can.
    if (a && a.offsetTop + a.offsetHeight > box.clientHeight) box.scrollTo({top: Math.min(a.offsetTop - 14, a.offsetTop + a.offsetHeight + 40 - box.clientHeight), behavior: "smooth"});
    else if (u.y) box.scrollTop = u.y;
  }
  u.seen = u.shown && !u.held; u.fresh = false; u.turn = false;
}
