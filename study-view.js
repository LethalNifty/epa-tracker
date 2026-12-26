"use strict";
// GI Hub study: the Study tab, the Tonight card on Week, and the study sheets.
// The Study tab reads under fluorescein: what you have read glows the same
// yellow-green as the highlighter you read with, and each page of the book is
// drawn as a pit, so the book fills in like a stained mucosal surface.
// Loaded after study.js and before app.js; the views use app.js helpers (esc,
// ic, Store, showToast, render) when they run, never while this file loads.

let studySheet = null, studySheetFresh = false, studyStain = null, studyIntroDone = false;
const STUDY_WHY = {thu: "Thursday: soccer night.", weekend: "The weekend.", call: "You're on call tonight.", shift: "You're on shift tonight.", away: "You're away tonight.",
  pause: "Reading is paused.", skip: "Skipped tonight.", before: "The plan starts Wednesday."};
let studyRevealed = new Set();
let studyQuizOpen = null;   // "from-to" of a quiz started before the pages were marked read

const studyDay = d => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
// Tonight is a reading night and its pages aren't read yet (Week leads with them in the evening).
function studyDueTonight() {
  const {t} = studyState();
  return t.kind === "read" && !t.done;
}
function studyState() {
  const today = getToday(), s = Store.state.study, str = studyStretchList();
  return {today, s, str, t: studyTonight(today, s, str)};
}
// "Ch 3" and a title for run indices [from, to). A range across two
// chapters is named for the one it spends most pages in; the other is a note
// ("Starts with the last page of Mayo Ch 7").
function studyWhat(from, to) {
  const pc = studyPieces(from, to), items = pc.map(x => x.item).filter((v, i, a) => a.indexOf(v) === i);
  const main = pc.slice().sort((a, b) => (b.z - b.a) - (a.z - a.a))[0];
  const side = pc.filter(x => x !== main).map(x => {
    const pages = x.a === x.z ? (x.z === x.item.p[1] ? "the last page" : x.z === x.item.p[0] ? "the first page" : "p. " + x.a) : "pp. " + x.a + "–" + x.z;
    // Before the main reading: "Starts with", then "Then" for any more; after it, "Ends with".
    const k = pc.indexOf(x), lead = k > pc.indexOf(main) ? "Ends with " : k === 0 ? "Starts with " : "Then ";
    return lead + pages + " of " + studyItemName(x.item);
  });
  // Two readings from one Yamada chapter carry the same label: say it once.
  const lbls = items.map(studyShort).filter((v, i, a) => a.indexOf(v) === i);
  return {lbl: lbls.join(" → "), title: main ? main.item.title : "", note: side.join(". "), items};
}
const studyPages = n => n + (n === 1 ? " page" : " pages");
// The pages of one item as pits. lit: read; tn: tonight's; pale: the rest.
function studyPitsHTML(it, cur, tn, opts = {}) {
  const a = studyItemStart(it);
  let h = "";
  for (let k = 0; k < it.n; k++) {
    const i = a + k, lit = i < cur, isTn = tn && i >= tn.from && i < tn.to;
    const stain = studyStain && i >= studyStain.from && i < studyStain.to;
    h += `<i class="pit${lit ? " lit" : ""}${isTn && !lit ? " tn" : ""}${stain ? " stain" : ""}"` +
      ` style="--k:${stain ? i - studyStain.from : k}"></i>`;
  }
  return `<div class="pitrow${opts.cls ? " " + opts.cls : ""}"><span class="pr-l mono">${studyItemLabel(it)}</span>` +
    `<div class="pits-in">${h}</div><span class="pr-r mono">${it.p[0]}–${it.p[1]}</span></div>`;
}

// ---- Tonight: the hero ---------------------------------------------------------------
// A reading night leads with the stop you're on (the first reading not yet
// read): its book and chapter, title, pages, PDF pages, and a pit for each of
// tonight's pages there (filled once read, an outline for the one you're on).
// A night across readings lists every stop below, those read ticked, so the
// order through the books is plain.
function studyStopsHTML(t) {
  const stops = studyStops(t.from, t.to, t.now), k = Math.max(0, stops.findIndex(x => !x.done)), x = stops[k];
  const one = x.a === x.z, pp = one ? String(x.a) : x.a + "–" + x.z;
  let pits = "";
  for (let i = x.from; i < x.to; i++) pits += `<i class="pit${i < t.now ? " lit" : i === Math.max(t.now, x.from) ? " cur" : ""}"></i>`;
  let h = `<div class="sm-ch mono">${stops.length > 1 ? `Stop ${k + 1} of ${stops.length} · ` : ""}${studyShort(x.item)}</div>` +
    `<div class="sm-title">${esc(studyTitle(x.item))}</div>` +
    `<div class="sm-pp${pp.length > 9 ? " long" : ""}"><span class="mono">${one ? "p." : "pp."}</span><b>${pp}</b></div>` +
    `<div class="sm-sub">${studyPages(x.n)} · ${studyPdfNote(x.from, x.to)}` +
    (t.now > x.from ? ` · <span class="flu">read to p. ${studyAt(t.now - 1).page}</span>` : "") + `</div>` +
    `<div class="pits-in sm-tonight">${pits}</div>`;
  if (stops.length > 1) h += `<ol class="sm-stops"><li class="st-h mono"><span>Tonight</span><span>${studyPages(t.n)}</span></li>` +
    stops.map((s, j) => `<li class="${s.done ? "done" : j === k ? "cur" : "todo"}"><span class="st-m">${s.done ? ic("check") : ""}</span>` +
      `<span class="st-l">${studyShort(s.item)}</span><span class="st-t">${esc(studyTitle(s.item))}</span>` +
      `<span class="st-p mono">${s.a === s.z ? s.a : s.a + "–" + s.z}</span></li>`).join("") + `</ol>`;
  return h;
}
const studyDoneLabel = t => { const last = studyAt(t.to - 1); return `Done · through ${studyBook(last.item)} p. ${last.page}`; };
function studyHeroHTML(st) {
  const {today, s, str, t} = st, S = studySeq(), blk = blockFor(today);
  const top = t.kind === "before" ? `Starts ${studyDay(STUDY_START)}` : (t.kind === "read" ? "Tonight · " : "") + studyDay(today);
  const wk = blk ? `Blk ${blk.num} · Wk ${blk.week}` : "";
  let body = "", strip = null, tn = null;
  const range = (from, to) => { const pp = studyPP(from, to);
    return `<div class="sm-pp${pp.length > 7 ? " long" : ""}"><span class="mono">pp.</span><b>${pp}</b></div>`; };
  if (t.kind === "complete") {
    body = `<div class="sm-done">${ic("check")}</div><div class="sm-title">Mayo, pass 1: read</div>` +
      `<div class="sm-sub">All ${S.total} pages. Questions next: DDSEP round 1.</div>`;
  } else if (t.kind === "read" && !t.done) {
    body = studyStopsHTML(t);
  } else if (t.kind === "read" && t.done) {
    const last = studyAt(Math.max(0, t.now - 1));
    body = `<div class="sm-done">${ic("check")}</div><div class="sm-title">Done for tonight</div>` +
      `<div class="sm-sub">Read through p. ${last.page}, ${studyShort(last.item)}.</div>` +
      (t.next ? `<div class="sm-next mono">Next · ${studyDay(t.next.day)} · pp. ${studyPP(t.next.from, t.next.to)}</div>` : "");
    strip = studyWhat(t.from, t.to).items;
  } else {
    const why = t.kind === "pause" ? studyPauseWhy(s, today) : STUDY_WHY[t.kind] || "";
    if (t.kind === "skip") body = `<div class="sm-ch mono">${ic("moon", "sm")}Not tonight</div><div class="sm-title">Skipped tonight.</div>` +
      `<div class="sm-sub">Tonight's pages and questions move to the next reading night.</div>` +
      (t.next ? `<div class="sm-next mono">Next reading night · ${studyDay(t.next.day)} · pp. ${studyPP(t.next.from, t.next.to)}</div>` : "");
    else
    body = t.kind === "before"
      ? `<div class="sm-ch mono">First night · ${studyDay(STUDY_START)}</div><div class="sm-title">${esc(studyWhat(t.keep.from, t.keep.to).title)}</div>` +
        range(t.keep.from, t.keep.to) + `<div class="sm-sub">${studyPages(t.keep.to - t.keep.from)} · ${studyPdfNote(t.keep.from, t.keep.to)}</div>`
      : `<div class="sm-ch mono">${ic("moon", "sm")}Night off</div><div class="sm-title">${esc(why)}</div>` +
        (t.keep ? `<div class="sm-sub">Reading anyway? Next up:</div>` + range(t.keep.from, t.keep.to) : "") +
        (t.next ? `<div class="sm-next mono">Next reading night · ${studyDay(t.next.day)}</div>` : "");
    if (t.keep) { strip = studyWhat(t.keep.from, t.keep.to).items; tn = t.keep; }
  }
  const intro = !studyIntroDone ? " intro" : "";
  // A row of pages for every reading the night touches (one night can cross four).
  const strips = strip ? `<div class="sm-strips${intro}">` + strip.map(it => studyPitsHTML(it, t.now, tn)).join("") + `</div>` : "";
  // The book so far, and the finish date at your pages a night.
  const fin = t.kind === "complete" ? null : studyFinish(today, s, str);
  const foot = t.kind === "complete" ? `<span>${S.total} of ${S.total}</span><span class="ok">Done</span>` :
    `<span>${t.now} of ${S.total} pages</span>` + (fin ? `<span class="ok">Finish ${MONTHS[fin.date.getMonth()]} ${fin.date.getDate()}</span>` : "");
  return `<section class="monitor studymon${t.done || t.kind === "complete" ? " is-done" : ""}" aria-label="Tonight's reading">` +
    `<div class="monitor-in"><div class="ov mono"><span>${top}</span><span>${wk}</span></div>` +
    `<div class="sm-body">${body}</div>${strips}<div class="ov mono sm-foot">${foot}</div></div></section>` + studyActionsHTML(t);
}
function studyPauseWhy(s, today) {
  const k = fmtDate(today), p = s.pauses.find(x => x.a <= k && k <= x.b);
  if (!p) return "Reading is paused.";
  const [y, m, d] = p.b.split("-").map(Number), end = new Date(y, m - 1, d + 1);
  return `Paused until ${studyDay(end)}.`;
}
function studyActionsHTML(t) {
  if (t.kind === "complete") return "";
  const stop = `<button class="btn" data-action="studystop">${ic("more")}Stopped somewhere else</button>`;
  if (t.kind === "read" && !t.done)
    return `<div class="sm-acts"><button class="btn flu" data-action="studydone">${ic("check")}${studyDoneLabel(t)}</button>${stop}` +
      `<button class="textbtn sm-skip" data-action="studyskip">${ic("moon", "sm")}Not tonight</button></div>`;
  if (t.kind === "skip")
    return `<div class="sm-acts"><button class="btn fluline" data-action="studyunskip">${ic("undo")}Read tonight after all</button></div>`;
  if (t.kind === "read" && t.done)
    return `<div class="sm-acts"><button class="btn" data-action="studystop">${ic("plus")}I read more</button></div>`;
  if (t.keep)
    return `<div class="sm-acts"><button class="btn fluline" data-action="studyread" data-to="${t.keep.to}">${ic("check")}I read pp. ${studyPP(t.keep.from, t.keep.to)}</button>${stop}</div>`;
  return `<div class="sm-acts">${stop}</div>`;
}

// While there are pages to read: how to highlight, so a mark means "I didn't
// know this" and the cards made from the highlights stay few.
function studyTipHTML(t) {
  if (t.kind === "complete" || (t.kind === "read" && t.done)) return "";
  return `<p class="goal hltip">Highlight only what you didn't know: the number, the drug, the term. ` +
    `For a whole table or figure, highlight its title. Aim for 3 to 6 marks a page.</p>`;
}

// ---- Questions: a quiz after you read, and the bank ----------------------------------------
// One question: its text and marks; Show answer; then Got it or Missed.
function studyQiHTML(x, n, s) {
  const mk = s.qa && s.qa[x.id], open = studyRevealed.has(x.id) || !!mk;
  const marks = x.marks ? `<span class="qi-m mono">${x.marks} mark${x.marks === 1 ? "" : "s"}</span>` : "";
  let h = `<li class="qi${mk ? (mk.ok ? " ok" : " miss") : ""}"><div class="qi-q"><span class="qi-n mono">${n}</span>` +
    `<p>${esc(x.q)}</p></div><div class="qi-meta">${marks}<span class="qi-p mono">p. ${x.page}</span></div>`;
  if (!open) return h + `<button class="textbtn qi-show" data-action="studyreveal" data-id="${esc(x.id)}">Show answer</button></li>`;
  h += `<ul class="qi-a">${x.a.map(a => `<li>${esc(a)}</li>`).join("")}</ul>`;
  // Worth several marks: the marks you'd have won, in half marks, as the exam marks it.
  if (x.marks > 1) {
    const got = mk ? studyGot(mk, x) : null;
    const n = g => `<button class="pillbtn qm qm-n${got === g ? " on" : ""}${g === x.marks ? " got" : g === 0 ? " missed" : " qm-part"}" data-action="studymark" ` +
      `data-id="${esc(x.id)}" data-got="${g}" aria-label="${g} of ${x.marks} marks" aria-pressed="${got === g}">${g}</button>`;
    return h + `<div class="qi-mark marks"><div class="qm-head mono"><span>Marks</span><span>of ${x.marks}</span></div>` +
      `<div class="qm-row">${studyMarkSteps(x.marks).map(n).join("")}</div></div></li>`;
  }
  const b = (ok, label, icn) => `<button class="pillbtn qm${mk && mk.ok === ok ? " on" : ""}${ok ? " got" : " missed"}" data-action="studymark" data-id="${esc(x.id)}" data-ok="${ok ? 1 : 0}">${ic(icn)}${label}</button>`;
  return h + `<div class="qi-mark">${b(true, "Got it", "check")}${b(false, "Missed", "x")}</div></li>`;
}
// The marks a question can win: none to all of them, in half marks.
function studyMarkSteps(of) {
  const out = [];
  for (let k = 0; k / 2 < of; k++) out.push(k / 2);
  return out.concat(of);
}
// Marks won on a question: as marked (a whole or half number), or all or none
// from Got it and Missed.
const studyGot = (mk, x) => typeof mk.got === "number" && mk.got >= 0 && Number.isInteger(mk.got * 2) ? mk.got :
  mk.ok ? ((x && x.marks) || 1) : 0;
// Marks won out of marks asked, by section of the book, for the questions
// answered so far; the exam's pass mark sits near 70%.
const STUDY_MARK_LINE = 70;
function studyMarksBySection(bank, qa) {
  const by = new Map();
  for (const {item, qs} of bank) for (const x of qs) {
    const mk = qa[x.id];
    if (!mk || !item) continue;
    const b = by.get(item.sec) || {sec: item.sec, got: 0, of: 0, n: 0};
    b.got += studyGot(mk, x); b.of += x.marks || 1; b.n++;
    by.set(item.sec, b);
  }
  return [...by.values()].sort((a, b) => a.sec - b.sec);
}
function studyMarksHTML(rows) {
  if (!rows.length) return "";
  const all = rows.reduce((a, r) => ({got: a.got + r.got, of: a.of + r.of, n: a.n + r.n}), {got: 0, of: 0, n: 0});
  const row = (name, r) => { const p = Math.round(r.got / r.of * 100);
    return `<div class="mk-row${p < STUDY_MARK_LINE ? " low" : ""}"><span>${esc(name)}</span><span class="mono"><b>${p}%</b> · ${r.got} of ${r.of} marks</span>` +
      `<span class="mk-bar" aria-hidden="true"><i style="width:${Math.min(100, p)}%"></i><b style="left:${STUDY_MARK_LINE}%"></b></span></div>`; };
  return `<div class="card list marklist"><div class="mk-head mono"><span>Marks by section</span><span>Line at ${STUDY_MARK_LINE}%</span></div>` +
    (rows.length > 1 ? row("All sections", all) : "") +
    rows.map(r => row((STUDY_SECTIONS[r.sec - 1] || {name: "Section " + r.sec}).name, r)).join("") + `</div>`;
}
// The range tonight's questions come from, and what to call them.
function studyQRange(t) {
  if (t.kind === "complete") return null;
  if (t.kind === "read") return {from: t.from, to: t.to, done: t.done, head: t.done ? "Tonight's quiz" : "After you read"};
  const r = t.keep || t.next;
  if (!r) return null;
  return {from: r.from, to: r.to, done: false, head: t.kind === "before" ? "First night's quiz" : "If you read tonight"};
}
function studyQCardHTML(st) {
  const {s, t} = st, r = studyQRange(t);
  if (!r || StudyQ.status === "none" || StudyQ.status === "idle") return "";
  if (StudyQ.status !== "ready") {
    return `<section class="card qcard lock"><div class="qc-head"><span class="mono">${esc(r.head)}</span>${ic("lock", "sm")}</div>` +
      `<p class="qc-note">Tonight's questions are locked. Type the study password once; this phone remembers it.</p>` +
      `<div class="qc-pw"><input id="studyqpw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Study password" aria-label="Study password">` +
      `<button class="btn flu" data-action="studyunlock">Unlock</button></div>` +
      (StudyQ.err ? `<div class="err" role="alert">${esc(StudyQ.err)}</div>` : "") + `</section>`;
  }
  const qs = studyqFor(r.from, r.to);
  if (!qs.length) return "";
  const marks = qs.reduce((a, x) => a + (x.marks || 0), 0), key = r.from + "-" + r.to, qa = s.qa || {};
  const head = `<section class="card qcard"><div class="qc-head"><span class="mono">${esc(r.head)}</span>` +
    `<span class="mono">${qs.length} question${qs.length === 1 ? "" : "s"}${marks ? " · " + marks + " marks" : ""}</span></div>`;
  // The questions stay out of sight until the pages are read: Done opens the
  // quiz, or Start the quiz does; one already answered keeps it open.
  const open = r.done || studyQuizOpen === key || qs.some(x => qa[x.id] || studyRevealed.has(x.id));
  if (!open) return head + `<p class="qc-note">Read pp. ${studyPP(r.from, r.to)} first, then answer each question from memory before you show its answer.</p>` +
    `<button class="btn fluline qc-start" data-action="studyquiz" data-key="${key}">${ic("target")}Start the quiz</button></section>`;
  return head + `<ol class="qc-list">${qs.map((x, k) => studyQiHTML(x, k + 1, s)).join("")}</ol></section>`;
}
function studyBankHTML(st) {
  const {s, t} = st;
  if (StudyQ.status !== "ready") return "";
  const bank = studyqBank(t.now);
  if (!bank.length) return "";
  const qa = s.qa || {}, all = bank.flatMap(b => b.qs);
  const done = all.filter(x => qa[x.id]).length, miss = all.filter(x => qa[x.id] && !qa[x.id].ok).length;
  const rows = bank.map(({item, qs}) => {
    const m = qs.filter(x => qa[x.id] && !qa[x.id].ok).length;
    return `<button class="bankrow" data-action="studybank" data-id="${item.id}"><span class="chl mono">${studyItemLabel(item)}</span>` +
      `<span class="bk-t">${esc(item.title)}</span><span class="mono bk-n">${qs.length}${m ? ` · <b>${m} missed</b>` : ""}</span>${ic("chev", "chev")}</button>`;
  }).join("");
  return `<section class="sec"><div class="sec-head"><h2>Question bank</h2><span class="mono"><b>${done}</b>/${all.length} answered · ${miss} missed</span></div>` +
    `<div class="card list banklist">${rows}</div>` + studyMarksHTML(studyMarksBySection(bank, qa)) +
    `<p class="goal">Every question on pages you've read, for practice now and in Year 2.</p></section>`;
}

// ---- A finished question set asks for its score ----------------------------------------
function studyScoreAskHTML(s) {
  const it = studyNeedsScore(s);
  if (!it) return "";
  return `<section class="card scoreask">${ic("target")}<div><b>${esc(it.title)} done</b>` +
    `<span>How many did you get right? It marks weak sections for Year 2.</span></div>` +
    `<button class="pillbtn flu" data-action="studyscore" data-id="${it.id}">Score</button></section>`;
}

// ---- Nights: the block in Monday-to-Sunday weeks ----------------------------------------
// Rows run Monday to Sunday like any calendar, each named for its Monday. A
// block runs Thursday to Wednesday, so the days either side of it are faint
// (out), with a line inside the block's first and last day where it turns over.
function studyNightsHTML(st) {
  const {today, s, str, t} = st, b = Math.max(4, t.block);
  const nights = studyNights(b, today, s, str);
  const heads = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<span>${d}</span>`).join("");
  let rows = "";
  for (let w = 0; w < nights.length / 7; w++) {
    const week = nights.slice(w * 7, w * 7 + 7), mon = week[0].date;
    rows += `<div class="ng-row${week.some(x => x.state === "today") ? " cur" : ""}"><span class="ng-wk mono">${MONTHS[mon.getMonth()]} ${mon.getDate()}</span>`;
    for (let k = 0; k < 7; k++) {
      const x = week[k], cls = `ng k-${x.kind} s-${x.state}${x.state === "today" && x.kind === "read" && t.done ? " tdone" : ""}` +
        (x.out ? " out" : (k > 0 && week[k - 1].out ? " edge-a" : "") + (k < 6 && week[k + 1].out ? " edge-z" : ""));
      let mark = "";
      if (x.state === "done" || (x.state === "today" && x.kind === "read" && t.done)) mark = ic("check");
      else if (x.kind === "read" && x.pages) mark = `<b>${x.pages}</b>`;
      else if (["call", "shift", "away"].includes(x.kind)) mark = `<span class="ng-call"></span>`;
      else if (x.state === "extra") mark = `<span class="ng-dot"></span>`;
      rows += `<div class="${cls}" title="${studyDay(x.date)}"><span class="ng-d">${x.date.getDate()}</span>${mark}</div>`;
    }
    rows += `</div>`;
  }
  // Shift and Away have a key only when the block has one.
  const key = (k, label) => nights.some(x => x.kind === k) ? `<span><i class="lg ${k}"></i>${label}</span>` : "";
  const legend = `<div class="ng-legend mono"><span><i class="lg read"></i>Pages planned</span><span><i class="lg done"></i>Read</span>` +
    `<span><i class="lg call"></i>Call</span>${key("shift", "Shift")}${key("away", "Away")}<span><i class="lg pause"></i>Paused</span></div>`;
  return `<section class="sec"><div class="sec-head"><h2>Nights</h2><span class="mono">${b <= 13 ? `Block ${b} · ` : ""}${blockDates(b)}</span></div>` +
    `<div class="card nights"><div class="ng-days mono"><span></span>${heads}</div>${rows}${legend}</div></section>`;
}

// ---- Up next: the chapters ahead, in book order ---------------------------------------------
// The chapter you're in and the seven after it, each with the night its next
// unread page comes up, as the Nights grid plans them.
function studyNextHTML(st) {
  const {today, s, str, t} = st, now = t.now, S = studySeq();
  const j0 = STUDY_ITEMS.findIndex((it, j) => S.ends[j] > now);
  if (j0 < 0) return "";
  const ahead = studyAhead(today, s, str), key = fmtDate(today);
  const nightOf = i => {
    const n = ahead.find(x => x.from <= i && i < x.to);
    return !n ? "" : fmtDate(n.day) === key ? "Tonight" : studyDay(n.day);
  };
  const rows = STUDY_ITEMS.slice(j0, j0 + 8).map((it, k) => {
    const a = studyItemStart(it), read = Math.max(0, Math.min(now - a, it.n));
    return `<button class="chrow${k === 0 ? " now" : ""}" data-action="studystop" data-id="${it.id}">` +
      `<span class="chk"></span><span class="chl mono">${studyItemLabel(it)}</span>` +
      `<span class="cht"><span class="chn">${esc(it.title)}</span><span class="chbar"><i style="width:${pct(read, it.n)}%"></i></span></span>` +
      `<span class="chp mono">${nightOf(Math.max(a, now))}</span></button>`;
  }).join("");
  return `<section class="sec"><div class="sec-head"><h2>Up next</h2><span class="mono">${studyPer(s)} a night</span></div>` +
    `<div class="card list chlist">${rows}</div><p class="goal">In book order. Tap a chapter to set where you stopped.</p></section>`;
}

// ---- The book: every page as a pit, by section ----------------------------------------------
function studyBookHTML(st) {
  const {today, s, str, t} = st, now = t.now, S = studySeq(), tn = t.kind === "read" && !t.done ? t : null, f = studyFinish(today, s, str);
  let h = "";
  for (const sec of STUDY_SECTIONS) {
    const items = STUDY_ITEMS.filter(it => it.sec === sec.n).sort((x, y) => x.p[0] - y.p[0]);
    let pits = "", read = 0, tot = 0, lit = 0;
    for (const it of items) {
      const a = studyItemStart(it);
      pits += `<span class="bk-ch">`;
      for (let k = 0; k < it.n; k++) {
        const i = a + k, on = i < now, isTn = tn && i >= tn.from && i < tn.to;
        pits += `<i class="${on ? "lit" : isTn ? "tn" : ""}"${on ? ` style="--i:${lit++}"` : ""}></i>`;
        if (on) read++;
      }
      pits += `</span>`;
      tot += it.n;
    }
    const chs = items.map(it => {
      const a = studyItemStart(it), r = Math.max(0, Math.min(now - a, it.n));
      return `<li><span class="mono">${studyItemLabel(it)}</span><span class="bl-t">${esc(it.title)}</span>` +
        `<span class="mono bl-b">${studyMonth(it, now, f && f.nights)}</span><span class="mono bl-n${r >= it.n ? " ok" : ""}">${r}/${it.n}</span></li>`;
    }).join("");
    h += `<details class="bsec${read >= tot ? " full" : read ? " some" : ""}"><summary><span class="bs-h">${ic(sec.glyph)}<span class="bs-n">${esc(sec.name)}</span>` +
      `<span class="mono bs-c"><b>${read}</b>/${tot}</span>${ic("chev", "chev")}</span><span class="bk-pits${studyIntroDone ? "" : " intro"}">${pits}</span></summary>` +
      `<ul class="bl">${chs}</ul></details>`;
  }
  return `<section class="sec"><div class="sec-head"><h2>The book</h2><span class="mono"><b>${now}</b>/${S.total} pages</span></div>` +
    `<div class="card book">${h}</div></section>`;
}

// ---- Finish line: the date at your pages a night -----------------------------------------------
// When the book is read at your pages a night, the pages and reading nights
// left, a 2 to 5 switch with each one's date, and the lanes: the first plan
// (pass 1 by Jun 2) against your pace.
function studyFinishHTML(st) {
  const {today, s, str, t} = st, S = studySeq(), per = studyPer(s), md = d => MONTHS[d.getMonth()] + " " + d.getDate();
  const head = `<div class="sec-head"><h2>Finish line</h2><span class="mono">Pass 1</span></div>`;
  if (t.kind === "complete") return `<section class="sec">${head}<div class="card finish studyfin"><div class="fin-val ok">Done</div></div></section>`;
  const F = {};
  for (const n of STUDY_PERS) F[n] = studyFinish(today, s, str, n);
  const f = F[per];
  if (!f) return "";
  const end = studyAddDays(new Date(Math.max(f.date, STUDY_END)), 24), span = (end - STUDY_START) / DAY_MS;
  const at = d => Math.max(0, Math.min(100, (studyMidnight(d) - STUDY_START) / DAY_MS / span * 100));
  const now = at(today), goal = at(STUDY_END), fin = at(f.date), left = S.total - t.now, k = f.nights.length;
  const btn = n => `<button class="${n === per ? "on" : ""}" data-action="studyper" data-n="${n}" aria-pressed="${n === per}">` +
    `<b>${n}</b><span class="pd mono">${F[n] ? md(F[n].date) : ""}</span></button>`;
  const hz = studyCallHorizon(str);
  const allow = hz.end ? `Past your call schedule (to ${md(hz.end)}), it allows for ${hz.lost} call night${hz.lost === 1 ? "" : "s"} a block. `
    : `With no call schedule yet, it allows for about 5 call nights a block. `;
  return `<section class="sec">${head}<div class="card finish studyfin"><div class="fin-grid">` +
    `<div><div class="fin-lbl mono">Done by</div><div class="fin-val ok">${md(f.date)}, ${f.date.getFullYear()}</div>` +
    `<div class="fin-note">${DAYS[f.date.getDay()]} · at ${per} a night</div></div>` +
    `<div><div class="fin-lbl mono">Pages left</div><div class="fin-val">${left}</div><div class="fin-note">${k} reading night${k === 1 ? "" : "s"}</div></div></div>` +
    `<div class="fin-lbl mono perlbl">Pages a night</div>` +
    `<div class="segtabs four perctl" role="group" aria-label="Pages a night">${STUDY_PERS.map(btn).join("")}</div>` +
    `<div class="lanes" aria-hidden="true"><div class="lane-lbl mono"><span>Plan</span><span>Pace</span></div>` +
    `<div class="lane-area"><div class="lane-bar"><i class="plan" style="width:${goal}%"></i></div>` +
    `<div class="lane-bar"><i class="pace ok" style="width:${fin}%"></i></div>` +
    `<span class="goal-line" style="left:${goal}%"></span><span class="today-line" style="left:${now}%"></span>` +
    `<div class="axis mono"><span>Sep 30</span>${now > 26 && now < goal - 16 ? `<span class="t" style="left:${now}%">Today</span>` : ""}` +
    `<span style="left:${goal}%">Jun 2</span></div></div></div>` +
    `<p class="rnote">Thursdays, call nights, night shifts, days away and pauses are off. ${allow}A missed night moves this date; it never adds pages to tonight.</p></div></section>`;
}

// ---- Questions by section -----------------------------------------------------------------------
function studyQuestionsHTML(st) {
  const {today, s, str, t} = st, done = studyDoneIds(s), f = studyFinish(today, s, str);
  const monthOf = it => { const m = studyMonth(it, t.now, f && f.nights); return m ? " · " + m : ""; };
  const rows = STUDY_SECTIONS.map(sec => {
    const id = "q" + sec.n, it = STUDY_BY_ID[id], sc = s.q[id];
    let right;
    if (sc && !sc.skip) {
      const p = pct(sc.r, sc.of), cls = p >= 80 ? "ok" : p >= 65 ? "" : "warn";
      right = `<span class="qbar"><i class="${cls}" style="width:${p}%"></i></span><span class="mono qs ${cls}">${sc.r}/${sc.of}</span>`;
    } else if (done.includes(id)) right = `<button class="pillbtn flu" data-action="studyscore" data-id="${id}">Score</button>`;
    else right = `<span class="mono qdue">${sec.q}${monthOf(it)}</span>`;
    return `<div class="qrow">${ic(sec.glyph)}<span class="qn">${esc(sec.name)}</span>${right}</div>`;
  }).join("");
  return `<section class="sec"><div class="sec-head"><h2>Questions</h2><span class="mono">End of each section</span></div>` +
    `<div class="card qlist">${rows}</div></section>`;
}

// ---- Pause -----------------------------------------------------------------------------------------
function studyPauseHTML(st) {
  const {today, s, str} = st, k = fmtDate(today);
  const md = iso => { const [y, m, d] = iso.split("-").map(Number); return `${DAYS[new Date(y, m - 1, d).getDay()]} ${d} ${MONTHS[m - 1]}`; };
  const list = s.pauses.map((p, i) => ({p, i})).filter(x => x.p.b >= k && !x.p.skip);
  const rows = list.map(({p, i}) => {
    const [y1, m1, d1] = p.a.split("-").map(Number), [y2, m2, d2] = p.b.split("-").map(Number);
    const n = studyCountNights(new Date(y1, m1 - 1, d1), new Date(y2, m2 - 1, d2), str, []);
    return `<div class="prow">${ic("pause")}<span><b>${md(p.a)}${p.a === p.b ? "" : " – " + md(p.b)}</b>` +
      `<span class="mono">${n} reading night${n === 1 ? "" : "s"} moved on${p.a <= k ? " · now" : ""}</span></span>` +
      `<button class="textbtn" data-action="studyunpause" data-i="${i}">Remove</button></div>`;
  }).join("");
  return `<section class="sec"><div class="sec-head"><h2>Pause</h2><span class="mono">Vacation, conferences</span></div>` +
    `<div class="card pad pausecard">${rows}<button class="btn" data-action="studypause">${ic("pause")}Pause reading</button>` +
    `<p class="rnote">Paused nights move the finish date. Nothing piles up.</p></div></section>`;
}

// ---- The tab --------------------------------------------------------------------------------------------
// Two views under one switch, like EPAs' Checklist | Year plan: Tonight is what
// to read now (pages, questions, pearls, this week's nights); Plan is the block,
// the whole book, the finish, question scores and pausing. The full
// app has a third, Cards, once there are any to check.
let studyTab = "t";
function studySwitchHTML() {
  const cards = !FELLOWS && cardsShown(), n = cards ? cardsCount() : 0;
  if (studyTab === "c" && !cards) studyTab = "t";
  const b = (k, label) => `<button class="${studyTab === k ? "on" : ""}" data-action="studytab" data-tab="${k}"${studyTab === k ? ` aria-current="page"` : ""}>${label}</button>`;
  return `<div class="segtabs${cards ? " three" : ""}" role="group" aria-label="Study views">${b("t", "Tonight")}${b("p", "Plan")}` +
    (cards ? b("c", "Cards" + (n ? `<span class="cdn">${n}</span>` : "")) : "") + `</div>`;
}
function viewStudy() {
  const st = studyState(), {today, t} = st, blk = blockFor(today), going = t.kind !== "complete";
  let h = `<header class="ph"><p class="eyebrow mono">Mayo Board Review · Pass 1</p><h1 class="title">Study</h1>` +
    (blk ? `<div class="ph-meta mono">Block ${blk.num} · ${esc(blk.name)}</div>` : "") + `</header>` +
    studySwitchHTML() + warningsHTML(today);
  if (!FELLOWS && studyTab === "c" && cardsShown()) return h + cardsHomeHTML();
  if (studyTab === "p") {
    if (going) h += studyNextHTML(st);
    h += studyBookHTML(st) + studyFinishHTML(st) + studyQuestionsHTML(st) + studyBankHTML(st);
    return going ? h + studyPauseHTML(st) : h;
  }
  h += studyHeroHTML(st) + (t.kind === "read" ? guidesStudyHTML(studyAt(t.from).item) : "") +
    studyTipHTML(t) + studyQCardHTML(st) + studyScoreAskHTML(st.s) + pearlsStudyHTML();
  if (going) h += studyNightsHTML(st);
  return h + `<p class="bfoot">Printed page numbers. Edge's page box counts PDF pages: in Mayo, printed + 15. ` +
    `Yamada's PDF page numbers are shown with each night's pages. ` +
    `Reading nights are every night but Thursday; call nights, night shifts and days away are skipped. Reading extra on any night moves the finish date up.</p>`;
}

// ---- Week: the Tonight card -------------------------------------------------------------------------------
function studyCardHTML() {
  const {t} = studyState();
  let lbl, main, sub, cls = "";
  if (t.kind === "complete") { lbl = "Study"; main = "Mayo pass 1 read"; sub = "Questions next"; cls = " done"; }
  else if (t.kind === "read" && !t.done) {
    const stops = studyStops(t.from, t.to, t.now), k = Math.max(0, stops.findIndex(x => !x.done)), x = stops[k];
    const nq = studyqFor(t.from, t.to).length;
    // Tonight's pages from the stop you're on; the line under them names it.
    lbl = "Tonight"; main = (t.to - x.from === 1 ? "p. " : "pp. ") + studyPP(x.from, t.to);
    sub = (nq ? `${nq} question${nq === 1 ? "" : "s"} after · ` : "") + (stops.length > 1 ? `Stop ${k + 1} of ${stops.length} · ` : "") + studyShort(x.item) + " · " + studyTitle(x.item);
  } else if (t.kind === "read" && t.done) {
    lbl = "Tonight"; main = "Reading done"; cls = " done";
    sub = t.next ? `Next ${studyDay(t.next.day)} · pp. ${studyPP(t.next.from, t.next.to)}` : "Nothing more tonight";
  } else {
    lbl = t.kind === "before" ? "Study starts" : "Tonight";
    main = t.kind === "before" ? studyDay(STUDY_START) : t.kind === "skip" ? "Skipped tonight" : "Night off";
    const n = t.keep || t.next;
    sub = n ? `${t.kind === "before" ? "First" : "Next"}: pp. ${studyPP(n.from, n.to)} · ${studyWhat(n.from, n.to).lbl}` : "";
    cls = " off";
  }
  return `<section class="sec"><div class="sec-head"><h2>Study</h2><span class="mono">Mayo Board Review</span></div>` +
    `<button class="card studycard${cls}" data-action="studyopen"><span class="sc-glow" aria-hidden="true">` +
    `${ic(cls === " done" ? "check" : cls === " off" ? "moon" : "study")}</span><span class="sc-main"><span class="mono">${lbl}</span>` +
    `<b>${esc(main)}</b><span class="sc-sub">${esc(sub)}</span></span>${ic("chev", "chev")}</button></section>`;
}

// ---- Sheets -------------------------------------------------------------------------------------------------
function studyOpenStop(id) {
  const now = studyCursorNow(Store.state.study.log), S = studySeq();
  const it = id ? STUDY_BY_ID[id] : studyAt(Math.min(now, S.total - 1)).item;
  studySheet = {kind: "stop", id: it.id, sel: now};
  studySheetFresh = true;
}
function studyOpenScore(id) {
  const it = STUDY_BY_ID[id], sc = Store.state.study.q[id];
  studySheet = {kind: "score", id, r: sc && !sc.skip ? sc.r : Math.round(it.q * .75), of: sc && !sc.skip ? sc.of : it.q};
  studySheetFresh = true;
}
function studyOpenPause() {
  const today = getToday(), k = fmtDate(today);
  studySheet = {kind: "pause", a: k, b: fmtDate(studyAddDays(today, 6))};
  studySheetFresh = true;
}
function studySheetHTML() {
  const sh = studySheet, fresh = studySheetFresh ? " fresh" : "";
  const head = (t, sub) => `<div class="scrim${fresh}" data-action="studyclose"></div><div class="sheet studysheet${fresh}" role="dialog" aria-modal="true" aria-label="${esc(t)}">` +
    `<div class="grab"></div><div class="shead"><b>${esc(t)}</b><button class="iconbtn" data-action="studyclose" aria-label="Close">${ic("x")}</button></div>` +
    (sub ? `<p class="ssub">${esc(sub)}</p>` : "");
  if (sh.kind === "stop") {
    const it = STUDY_BY_ID[sh.id], j = STUDY_ITEMS.indexOf(it), a = studyItemStart(it), now = studyCursorNow(Store.state.study.log);
    const cj = STUDY_ITEMS.indexOf(studyAt(Math.min(now, studySeq().total - 1)).item);
    const lo = Math.max(0, Math.min(j, cj) - 1), hi = Math.min(STUDY_ITEMS.length - 1, Math.max(j, cj) + 3);
    const chips = STUDY_ITEMS.slice(lo, hi + 1).map(x => {
      const done = studyItemEnd(x) <= now;
      return `<button class="pick${x === it ? " on" : ""}${done ? " read" : ""}" data-action="studyitem" data-id="${x.id}">${studyItemLabel(x)}</button>`;
    }).join("");
    let grid = "";
    for (let k = 0; k < it.n; k++) {
      const i = a + k, on = i < sh.sel;
      grid += `<button class="pg${on ? " on" : ""}${i + 1 === sh.sel ? " last" : ""}" data-action="studypick" data-i="${i + 1}">${it.p[0] + k}</button>`;
    }
    const at = sh.sel > 0 ? studyAt(sh.sel - 1) : null;
    const summary = at ? `Through p. ${at.page} · ${studyItemLabel(at.item)}` : "Nothing read yet";
    return head("Where did you stop?", "Tap the last page you read.") +
      `<div class="pickrow chips">${chips}</div><div class="pg-title"><span class="mono">${studyItemLabel(it)}</span>${esc(it.title)}</div>` +
      `<div class="pggrid">${grid}</div>` +
      `<div class="pg-sum"><span class="mono">${summary}</span>${sh.sel !== a ? `<button class="textbtn" data-action="studypick" data-i="${a}">Start of ${studyItemLabel(it)}</button>` : ""}</div>` +
      `<div class="sactions"><button class="btn flu" data-action="studysave">Save</button></div></div>`;
  }
  if (sh.kind === "bank") {
    const it = STUDY_BY_ID[sh.id], qa = Store.state.study.qa || {};
    const bank = studyqBank(studyCursorNow(Store.state.study.log)).find(b => b.item.id === sh.id);
    const qs = (bank ? bank.qs : []).filter(x => sh.filter !== "missed" || (qa[x.id] && !qa[x.id].ok));
    const chip = (f, label) => `<button class="pick ghost${sh.filter === f ? " on" : ""}" data-action="studybankfilter" data-f="${f}">${label}</button>`;
    return head(`${studyItemLabel(it)} · ${it.title}`, "") + `<div class="datechips">${chip("all", "All")}${chip("missed", "Missed")}</div>` +
      (qs.length ? `<ol class="qc-list sheetq">${qs.map((x, k) => studyQiHTML(x, k + 1, Store.state.study)).join("")}</ol>` :
        `<p class="ssub">Nothing missed here.</p>`) + `</div>`;
  }
  if (sh.kind === "score") {
    const it = STUDY_BY_ID[sh.id], p = pct(sh.r, sh.of);
    const step = (f, label, val) => `<div class="stepper"><span class="mono">${label}</span><div class="st-in">` +
      `<button class="iconbtn" data-action="studystep" data-f="${f}" data-k="-1" aria-label="Fewer">${ic("minus")}</button>` +
      `<b>${val}</b><button class="iconbtn" data-action="studystep" data-f="${f}" data-k="1" aria-label="More">${ic("plus")}</button></div></div>`;
    return head(it.title, `${it.q} questions at the end of the section.`) +
      `<div class="steps">${step("r", "Right", sh.r)}${step("of", "Out of", sh.of)}</div>` +
      `<div class="scorebig"><b>${Math.round(p)}%</b><span class="mono">${p >= 80 ? "Strong" : p >= 65 ? "Solid" : "One to revisit"}</span></div>` +
      `<div class="sactions"><button class="btn" data-action="studyskipq" data-id="${sh.id}">Skip</button>` +
      `<button class="btn flu" data-action="studysave">Save score</button></div></div>`;
  }
  const today = getToday(), k = fmtDate(today), d = n => fmtDate(studyAddDays(today, n));
  const wed = d((3 - today.getDay() + 7) % 7);
  const chip = (a, b, label) => `<button class="pick ghost${sh.a === a && sh.b === b ? " on" : ""}" data-action="studypausechip" data-a="${a}" data-b="${b}">${label}</button>`;
  return head("Pause reading", "No pages on those nights. The finish date moves back; your other nights stay the same.") +
    `<div class="datechips">${chip(k, k, "Tonight")}${chip(k, wed, "To Wednesday")}${chip(k, d(6), "7 days")}${chip(k, d(13), "2 weeks")}</div>` +
    `<label class="lbl mono">From<input type="date" value="${esc(sh.a)}" data-studyfield="a"></label>` +
    `<label class="lbl mono">To<input type="date" value="${esc(sh.b)}" data-studyfield="b"></label>` +
    `<div class="sactions"><button class="btn flu" data-action="studysave">Pause</button></div></div>`;
}
// Keeps the pause dates in step with typing without re-rendering.
function studyField(t) {
  const f = t.dataset && t.dataset.studyfield;
  if (!f || !studySheet) return false;
  studySheet[f] = t.value;
  return true;
}

// ---- Actions -----------------------------------------------------------------------------------------------
function studySet(c, msg) {
  const before = Store.studySnapshot(), now = studyCursorNow(before.log), today = getToday();
  Store.setStudyCursor(c, today);
  if (c > now) studyStain = {from: now, to: c};
  const at = c > 0 ? studyAt(c - 1) : null;
  showToast(msg || (at ? `Through p. ${at.page} · ${studyItemLabel(at.item)}` : "Bookmark cleared"), () => Store.restoreStudy(before));
}
function studyDispatch(act, d) {
  if (act === "studyopen") { studyTab = "t"; go({page: "study"}); return false; }
  if (act === "studytab") { studyTab = d.tab; if (!FELLOWS && d.tab === "c") cardsLook(); route.keepScroll = false; enterNext = true; return true; }
  const {t} = studyState();
  if (act === "studydone") studySet(Math.max(t.now, t.to), studyDoneLabel(t));
  else if (act === "studyread") studySet(Math.max(t.now, +d.to));
  else if (act === "studystop") studyOpenStop(d.id);
  else if (act === "studyitem") { studySheet.id = d.id; }
  else if (act === "studypick") { studySheet.sel = +d.i; }
  else if (act === "studyscore") studyOpenScore(d.id);
  else if (act === "studystep") {
    const f = d.f, k = +d.k;
    studySheet[f] = Math.max(0, Math.min(99, studySheet[f] + k));
    if (studySheet.r > studySheet.of) { if (f === "r") studySheet.of = studySheet.r; else studySheet.r = studySheet.of; }
  }
  else if (act === "studyskipq") { Store.state.study.q[d.id] = {skip: true, d: fmtDate(getToday())}; Store.save(); studySheet = null; showToast("Score skipped"); }
  else if (act === "studypause") studyOpenPause();
  else if (act === "studypausechip") { studySheet.a = d.a; studySheet.b = d.b; }
  else if (act === "studyunpause") {
    const before = Store.studySnapshot();
    Store.removePause(+d.i); showToast("Pause removed", () => Store.restoreStudy(before));
  }
  else if (act === "studyper") Store.setStudyPer(+d.n);
  else if (act === "studyclose") studySheet = null;
  else if (act === "studyskip") {
    const before = Store.studySnapshot(), k = fmtDate(getToday());
    Store.addPause(k, k, true); showToast("Skipped tonight. The pages move to the next night.", () => Store.restoreStudy(before));
  }
  else if (act === "studyunskip") {
    const k = fmtDate(getToday()), i = Store.state.study.pauses.findIndex(p => p.skip && p.a <= k && k <= p.b);
    if (i >= 0) Store.removePause(i);
  }
  else if (act === "studyquiz") studyQuizOpen = d.key;
  else if (act === "studyreveal") studyRevealed.add(d.id);
  else if (act === "studymark") {
    const cur = (Store.state.study.qa || {})[d.id];
    if (d.got !== undefined) {
      // A mark count: tapping the one already there clears it.
      const x = StudyQ.list.find(q => q.id === d.id), of = (x && x.marks) || 1,
        got = Math.max(0, Math.min(of, Math.round((parseFloat(d.got) || 0) * 2) / 2));
      if (cur && studyGot(cur, x) === got) Store.setQMark(d.id, null);
      else Store.setQMark(d.id, got === of, got);
    } else {
      const ok = d.ok === "1";
      Store.setQMark(d.id, cur && cur.ok === ok ? null : ok);
    }
  }
  else if (act === "studybank") { studySheet = {kind: "bank", id: d.id, filter: "all"}; studySheetFresh = true; }
  else if (act === "studybankfilter") { studySheet.filter = d.f; }
  else if (act === "studyunlock") {
    const el = typeof document !== "undefined" && document.getElementById && document.getElementById("studyqpw");
    studyqUnlock(el ? el.value : d.pw).then(() => { route.keepScroll = true; render(); });
    return false;
  }
  else if (act === "studysave") {
    const sh = studySheet;
    if (sh.kind === "stop") { studySheet = null; studySet(sh.sel); }
    else if (sh.kind === "score") { Store.setStudyScore(sh.id, sh.r, sh.of); studySheet = null; showToast(`Score saved · ${sh.r}/${sh.of}`); }
    else if (sh.kind === "pause") {
      if (!sh.a || !sh.b) return false;
      const before = Store.studySnapshot();
      Store.addPause(sh.a, sh.b); studySheet = null; showToast("Reading paused", () => Store.restoreStudy(before));
    }
  }
  else return false;
  return true;
}
// After a render: the pits' first light, and tonight's pages staining in.
function studyAfterRender() {
  if (route.page === "study") studyIntroDone = true;
  studySheetFresh = false;
  if (studyStain) setTimeout(() => { studyStain = null; }, 50);
}
