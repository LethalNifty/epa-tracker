"use strict";
// GI Hub study: the Mayo Board Review reading plan (pass 1, Blocks 4 to 12),
// with a few Yamada pages where Mayo is thin, and the math that turns it into
// tonight's pages. Pure: no DOM and no Store.
// Loaded after coach.js (dates and blocks) and before notify.js; the views
// are in study-view.js.
//
// Progress is a bookmark: the plan is one run of pages in reading order, and
// the saved log maps each day to how far through that run you were at the
// end of it. Page numbers are the printed ones (Mayo's PDF page is printed +
// 15; each Yamada item carries its own offset). Only table-of-contents facts
// live here, never a book's text.

const STUDY_START = new Date(2026, 8, 30);   // the first reading night, a Wednesday
const STUDY_END = new Date(2027, 5, 2);      // the first plan's finish: the last day of Block 12
const STUDY_NIGHTS = [0, 1, 2, 3, 5, 6];     // every night but Thursday (soccer)
const STUDY_PER = 3;                         // pages a night, unless you pick another
const STUDY_PERS = [2, 3, 4, 5];             // the pages a night you can pick
const STUDY_CALL_GUESS = 5 / 24;             // call nights in a block's 24 non-Thursday nights, when none are known
const STUDY_SNAP = 1;                        // finish on a chapter when one ends this close
const STUDY_EVENING = 20;                    // 20:00: the reminder, and the call-night test
const STUDY_PDF = 15;                        // Mayo: PDF page = printed page + 15

// The book's seven sections, with their question counts and tract glyphs.
const STUDY_SECTIONS = [
  {n: 1, name: "Esophagus", glyph: "esoph", q: 14},
  {n: 2, name: "Stomach", glyph: "stomach", q: 16},
  {n: 3, name: "Small Bowel and Nutrition", glyph: "duod", q: 8},
  {n: 4, name: "Miscellaneous", glyph: "scope", q: 20},
  {n: 5, name: "Colon", glyph: "colon", q: 32},
  {n: 6, name: "Liver", glyph: "liver", q: 61},
  {n: 7, name: "Pancreas and Biliary", glyph: "panc", q: 16},
];
const STUDY_ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII"];
// Chapter: [title, first printed page, last printed page]. Trailing blank
// pages are left out.
const STUDY_CH = {
  1: ["Gastroesophageal Reflux Disease", 3, 21],
  2: ["Barrett Esophagus and Esophageal Cancer", 23, 33],
  3: ["Esophageal Motility", 35, 44],
  4: ["Peptic Ulcer Disease", 51, 56],
  5: ["Gastritis and Gastropathy", 57, 64],
  6: ["Gastric Neoplasms and Neuroendocrine Tumors", 65, 81],
  7: ["Gastrointestinal Motility Disorders", 83, 95],
  8: ["Malabsorption, Small-Bowel Disease and Bacterial Overgrowth", 105, 117],
  9: ["Nutritional Disorders: Vitamins and Minerals", 119, 122],
  10: ["Nonvariceal Gastrointestinal Bleeding", 127, 132],
  11: ["Vascular Disorders of the GI Tract", 133, 141],
  12: ["GI Manifestations of Systemic Disease", 143, 157],
  13: ["Complications After Roux-en-Y Surgery", 159, 165],
  14: ["Endoscopy for the Board Examination", 167, 174],
  15: ["IBD: Clinical Aspects", 185, 190],
  16: ["IBD: Therapy", 191, 198],
  17: ["IBD: Extraintestinal Manifestations and Colorectal Cancer", 199, 205],
  18: ["Intestinal Infections", 207, 220],
  19: ["Colorectal Neoplasms", 221, 230],
  20: ["Irritable Bowel Syndrome", 231, 236],
  21: ["Constipation and Fecal Incontinence", 237, 249],
  22: ["GI Disease and Pregnancy", 251, 267],
  23: ["Abnormal Liver Tests and Acute Liver Failure", 279, 285],
  24: ["Viral Hepatitis", 287, 296],
  25: ["Liver Mass Lesions", 297, 313],
  26: ["Alcohol-Related Liver Disease", 315, 323],
  27: ["Vascular Diseases of the Liver", 325, 330],
  28: ["Portal Hypertension–Related Bleeding", 331, 334],
  29: ["Ascites, Hepatorenal Syndrome and Encephalopathy", 335, 343],
  30: ["Metabolic Liver Diseases", 345, 355],
  31: ["Cholestatic Liver Disease", 357, 362],
  32: ["Drug-Induced Liver Injury", 363, 373],
  33: ["Autoimmune Hepatitis", 375, 380],
  34: ["Nonalcoholic Fatty Liver Disease", 381, 389],
  35: ["Liver Disease in Pregnancy", 391, 399],
  36: ["Liver Transplantation", 401, 405],
  37: ["Acute Pancreatitis", 427, 435],
  38: ["Chronic Pancreatitis", 437, 442],
  39: ["Pancreatic Neoplasms", 443, 453],
  40: ["Gallstones", 455, 466],
};
// Each section's questions and answers: [first, last].
const STUDY_QA = {1: [45, 48], 2: [97, 101], 3: [123, 124], 4: [175, 181], 5: [269, 276], 6: [407, 423], 7: [467, 470]};
// Supplementary reading from Yamada's Textbook of Gastroenterology (7th ed.),
// for nutrition: 10 to 15% of the Royal College written exam, and four pages
// of Mayo. [title, first printed page, last, Yamada chapter, PDF page offset,
// Mayo section it sits with]. The offset differs from chapter to chapter.
const STUDY_SUPP = {
  1: ["Nutrition Support (Yamada)", 463, 474, 23, 77, 3],
  2: ["Short Bowel Syndrome (Yamada)", 1170, 1181, 59, 76, 3],
  3: ["PEG: Selection and Preparation (Yamada)", 2462, 2463, 123, 69, 3],
  4: ["PEG: Complications (Yamada)", 2471, 2473, 123, 69, 3],
};
// Reading order, block by block. Blocks 1 to 3 went by before the plan
// started; their chapters were moved to blocks whose rotation suits them.
// A question set always follows every chapter it covers. The nutrition
// supplement is read on the Motility/Nutrition block; IBS and constipation
// made room for it and are read with the other colon chapters in Block 7.
const STUDY_PLAN = {
  4: ["c3", "y1", "y2", "y3", "y4", "c7"],
  5: ["c8", "c9", "q3", "c15", "c16", "c17", "c18"],
  6: ["c37", "c38", "c39", "c40", "q7", "c25"],
  7: ["c19", "c20", "c21", "c22", "q5"],
  8: ["c14", "c1", "c2", "c10", "q1"],
  9: ["c4", "c5", "c6", "q2", "c31", "c33"],
  10: ["c23", "c24", "c26", "c28", "c29", "c30"],
  11: ["c11", "c12", "c13", "q4", "c32"],
  12: ["c27", "c34", "c35", "c36", "q6"],
};
const studySecOf = ch => ch <= 3 ? 1 : ch <= 7 ? 2 : ch <= 9 ? 3 : ch <= 14 ? 4 : ch <= 22 ? 5 : ch <= 36 ? 6 : 7;
const STUDY_ITEMS = [];
for (const b of Object.keys(STUDY_PLAN).map(Number).sort((x, y) => x - y))
  for (const id of STUDY_PLAN[b]) {
    const k = +id.slice(1);
    if (id[0] === "c") {
      const [title, a, z] = STUDY_CH[k];
      STUDY_ITEMS.push({id, block: b, sec: studySecOf(k), ch: k, title, p: [a, z], n: z - a + 1});
    } else if (id[0] === "y") {
      const [title, a, z, y, pdf, sec] = STUDY_SUPP[k];
      STUDY_ITEMS.push({id, block: b, sec, ch: null, y, book: "Yamada", pdf, title, p: [a, z], n: z - a + 1});
    } else {
      const [a, z] = STUDY_QA[k], s = STUDY_SECTIONS[k - 1];
      STUDY_ITEMS.push({id, block: b, sec: k, ch: null, title: s.name + " questions", p: [a, z], n: z - a + 1, q: s.q});
    }
  }
const STUDY_BY_ID = {};
for (const it of STUDY_ITEMS) STUDY_BY_ID[it.id] = it;

// ---- The run of pages --------------------------------------------------------------
let studySeqMemo = null;
// start[j]: the run index of item j's first page; blockEnd[b]: pages due by
// the end of block b (cumulative); total: every page in the plan.
function studySeq() {
  if (studySeqMemo) return studySeqMemo;
  const start = [], ends = [], bStart = {}, bEnd = {};
  let k = 0;
  for (const it of STUDY_ITEMS) {
    if (!(it.block in bStart)) bStart[it.block] = k;
    start.push(k); k += it.n; ends.push(k); bEnd[it.block] = k;
  }
  return (studySeqMemo = {start, ends, blockStart: bStart, blockEnd: bEnd, total: k});
}
// Pages that should be read by the end of block b.
function studyDue(b) {
  const S = studySeq();
  if (b < 4) return 0;
  if (b > 12) return S.total;
  return S.blockEnd[b];
}
// The item holding run index i (0-based), and that page's printed number.
function studyAt(i) {
  const S = studySeq();
  let j = 0;
  while (j < STUDY_ITEMS.length - 1 && S.ends[j] <= i) j++;
  const it = STUDY_ITEMS[j];
  return {item: it, j, page: it.p[0] + Math.min(i, S.ends[j] - 1) - S.start[j]};
}
// The run index of one of an item's printed pages, or -1 if it isn't one.
// A page number alone isn't enough: two books can share it.
function studyIndexOf(it, page) {
  if (!it || page < it.p[0] || page > it.p[1]) return -1;
  return studySeq().start[STUDY_ITEMS.indexOf(it)] + page - it.p[0];
}
const studyItemEnd = it => { const S = studySeq(); return S.ends[STUDY_ITEMS.indexOf(it)]; };
const studyItemStart = it => { const S = studySeq(); return S.start[STUDY_ITEMS.indexOf(it)]; };
// Printed pages for run indices [from, to), in pieces where the run jumps
// between chapters: [{item, a, z}].
function studyPieces(from, to) {
  const out = [];
  for (let i = from; i < to; i++) {
    const at = studyAt(i), last = out[out.length - 1];
    if (last && last.item === at.item) last.z = at.page;
    else out.push({item: at.item, a: at.page, z: at.page});
  }
  return out;
}
// "35–38", one range where a chapter follows on; "43–44, 463–464" where the
// pages jump or the book changes.
function studyPP(from, to) {
  const runs = [];
  for (const {item, a, z} of studyPieces(from, to)) {
    const last = runs[runs.length - 1], book = studyBook(item);
    if (last && last.book === book && a === last.z + 1) last.z = z;
    else runs.push({book, a, z});
  }
  return runs.map(x => x.a === x.z ? String(x.a) : x.a + "–" + x.z).join(", ");
}
const studyPdfOf = it => it.pdf === undefined ? STUDY_PDF : it.pdf;
const studyPdfPiece = x => { const k = studyPdfOf(x.item); return x.a === x.z ? String(x.a + k) : (x.a + k) + "–" + (x.z + k); };
const studyPdfPP = (from, to) => studyPieces(from, to).map(studyPdfPiece).join(", ");
// "Mayo PDF 50–53", or "Mayo PDF 59, Yamada PDF 540–542": which file, and where in it.
const studyBook = it => it.book || "Mayo";
const studyPdfNote = (from, to) => studyPieces(from, to).map(x => studyBook(x.item) + " PDF " + studyPdfPiece(x)).join(", ");
const studyItemLabel = it => it.ch ? "Ch " + it.ch : it.y ? "Y " + it.y : "Q " + STUDY_ROMAN[it.sec];
// The same with its book, for sentences: "Mayo Ch 7", "Yamada Ch 123", "Mayo Q III".
const studyItemName = it => studyBook(it) + " " + (it.y ? "Ch " + it.y : studyItemLabel(it));
// Short, beside a title: "Mayo 7", "Yamada 123", "Mayo Q III".
const studyShort = it => studyBook(it) + " " + (it.y || it.ch || "Q " + STUDY_ROMAN[it.sec]);
// A title where the book is already named beside it: no "(Yamada)".
const studyTitle = it => it.title.replace(/ \(Yamada\)$/, "");
// Pages of the run [from, to) with their p. or pp.: "p. 427", "pp. 427–429".
const studyPps = (from, to) => (to - from === 1 ? "p. " : "pp. ") + studyPP(from, to);
// Tonight's stops: each reading the run [from, to) touches, with its own run
// indices and whether it is read (done) by the bookmark now.
function studyStops(from, to, now) {
  return studyPieces(from, to).map(x => {
    const a = studyIndexOf(x.item, x.a), z = studyIndexOf(x.item, x.z) + 1;
    return {...x, from: a, to: z, n: z - a, done: now >= z};
  });
}

// ---- Days and nights ---------------------------------------------------------------
const studyMidnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const studyAddDays = (d, k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
const studyEveningMs = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), STUDY_EVENING).getTime();
// What can take a reading night: call, the late shifts in Agenda, each marked
// work: true, and the days you're away, each marked away: true.
function studyStretchList() { return callStretches(CallStore.list()).concat(agLateShifts(), agAwayNights()); }
const studyIsCall = st => !st.work && !st.away;
// On call at 20:00 that day.
function studyCallNight(day, stretches) {
  const t = studyEveningMs(day);
  return (stretches || []).some(st => studyIsCall(st) && st.s <= t && t < st.e);
}
// On a work shift at 20:00 that runs three hours more; an evening meeting
// leaves time to read.
function studyShiftNight(day, stretches) {
  const t = studyEveningMs(day);
  return (stretches || []).some(st => st.work && st.s <= t && t + 3 * HOUR_MS <= st.e);
}
// Away at 20:00 that day.
function studyAwayNight(day, stretches) {
  const t = studyEveningMs(day);
  return (stretches || []).some(st => st.away && st.s <= t && t < st.e);
}
// The pause covering a day, or null. A one-night "Not tonight" is a pause
// with skip set.
function studyPaused(day, pauses) {
  const k = fmtDate(day);
  return (pauses || []).find(p => p.a <= k && k <= p.b) || null;
}
// What kind of night a day is: "read", or why it isn't.
function studyNightKind(day, stretches, pauses) {
  const k = fmtDate(day);
  if (k < fmtDate(STUDY_START)) return "before";
  const p = studyPaused(day, pauses);
  if (p) return p.skip ? "skip" : "pause";
  if (studyCallNight(day, stretches)) return "call";
  if (studyShiftNight(day, stretches)) return "shift";
  if (studyAwayNight(day, stretches)) return "away";
  const wd = day.getDay();
  if (wd === 4) return "thu";
  if (!STUDY_NIGHTS.includes(wd)) return "weekend";
  return "read";
}
// Reading nights from `from` through `to`, both days included.
function studyCountNights(from, to, stretches, pauses) {
  let n = 0;
  for (let d = studyMidnight(from); d <= to; d = studyAddDays(d, 1))
    if (studyNightKind(d, stretches, pauses) === "read") n++;
  return n;
}
// The block a day falls in: 4 before the plan starts, then every 28 days
// from Block 1's first day, on past Year 1 (14 starts 1 Jul 2027).
function studyBlockOf(day) {
  if (fmtDate(day) < fmtDate(STUDY_START)) return 4;
  return Math.max(4, Math.floor(dayIndex(day) / 28) + 1);
}

// ---- The bookmark ------------------------------------------------------------------
const studyBlank = () => ({log: {}, q: {}, pauses: []});
// The fields saved only once they're used, as they should be; anything else in
// them is dropped. short: nights picked short (true) or full (false); qr: the
// marks of questions asked again on later days, oldest first (the first mark
// stays in qa); five: the quick questions started that day; anki: that day's
// Anki step, opened or ticked; stop: the day the reading was stopped partway.
function studyExtras(sd) {
  const out = {}, obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {}, isDay = d => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d);
  const keep = (k, from, good) => {
    const o = {};
    for (const id in obj(from)) { const x = good(from[id], id); if (x !== undefined) o[id] = x; }
    if (Object.keys(o).length) out[k] = o;
  };
  const s = obj(sd);
  keep("short", s.short, (x, d) => isDay(d) && typeof x === "boolean" ? x : undefined);
  keep("qr", s.qr, x => {
    const a = (Array.isArray(x) ? x : []).filter(m => m && typeof m.ok === "boolean" && isDay(m.d));
    return a.length ? a : undefined;
  });
  if (isDay(obj(s.five).d) && Array.isArray(s.five.ids) && s.five.ids.length) out.five = {d: s.five.d, ids: s.five.ids.filter(x => typeof x === "string")};
  if (isDay(obj(s.anki).d)) out.anki = {d: s.anki.d, done: !!s.anki.done};
  if (isDay(s.stop)) out.stop = s.stop;
  return out;
}
// Each question's newest mark: from the last time it was asked again, else the
// first. It's the one that says whether a question is missed.
function studyQMarks(st) {
  const s = st || studyBlank(), out = {...s.qa};
  for (const id in s.qr || {}) if (s.qr[id].length) out[id] = s.qr[id][s.qr[id].length - 1];
  return out;
}
// How far through the run you were at the end of the last day before `day`.
function studyCursorBefore(log, day) {
  const k = fmtDate(day);
  let best = null, c = 0;
  for (const d in log || {}) if (d < k && (best === null || d > best)) { best = d; c = log[d]; }
  return c;
}
function studyCursorNow(log) {
  let best = null, c = 0;
  for (const d in log || {}) if (best === null || d > best) { best = d; c = log[d]; }
  return c;
}

// ---- Tonight -----------------------------------------------------------------------
// End a range on a chapter boundary when one is within STUDY_SNAP pages, so
// a chapter isn't left with a page dangling or started with a single page.
function studySnap(from, n) {
  const S = studySeq(), end = Math.min(from + n, S.total);
  let best = end, gap = STUDY_SNAP + 1;
  for (const e of S.ends) {
    if (e <= from) continue;
    const g = Math.abs(e - end);
    if (g < gap || (g === gap && e > best)) { best = e; gap = g; }
  }
  return {from, to: gap <= STUDY_SNAP ? best : end};
}
// Pages a night: the one you picked (2 to 5), else 3.
const studyPer = st => st && STUDY_PERS.includes(st.per) ? st.per : STUDY_PER;
// A night's pages from `cursor`: `per` of them, ending on a chapter when one
// ends a page away. Null once the book is read. A night missed never adds
// pages to the next: it moves the finish date instead.
function studyShare(cursor, per) {
  const S = studySeq();
  if (cursor >= S.total) return null;
  return studySnap(cursor, Math.min(per, S.total - cursor));
}
// A short night: one page (and one question, quiz.js), counted like any other.
// Picked for a day (st.short: {day: true or false}), or, with nothing picked,
// offered first once STUDY_SHORT_AFTER reading nights in a row went by with
// nothing read. Nights off are passed over: they neither count nor start the
// count again. A night marked "Not tonight" counts.
const STUDY_SHORT_AFTER = 3;
function studyMissed(day, st, stretches) {
  const s = st || studyBlank();
  let n = 0;
  for (let k = 1; k <= 120 && n < STUDY_SHORT_AFTER; k++) {
    const d = studyAddDays(day, -k), key = fmtDate(d), kind = studyNightKind(d, stretches, s.pauses);
    if (kind === "before") break;
    if (s.log && key in s.log && s.log[key] > studyCursorBefore(s.log, d)) break;
    if (kind === "read" || kind === "skip") n++;
  }
  return n;
}
function studyIsShort(day, st, stretches) {
  const s = st || studyBlank(), pick = s.short && s.short[fmtDate(day)];
  if (studyNightKind(day, stretches, s.pauses) !== "read") return false;
  return typeof pick === "boolean" ? pick : studyMissed(day, s, stretches) >= STUDY_SHORT_AFTER;
}
// A night's pages, short or full. A short night is a page, wherever a chapter ends.
const studyNightShare = (cursor, per, short) => !short ? studyShare(cursor, per) :
  cursor >= studySeq().total ? null : {from: cursor, to: cursor + 1};
// Tonight's pages, from the bookmark as the day began (c0). Stopped partway
// ("Stopped somewhere else" on fewer pages), they end where the reading did.
function studyTonightShare(day, s, stretches, per, c0, now) {
  const short = studyIsShort(day, s, stretches), sh = studyNightShare(c0, per, short);
  return {from: c0, to: s.stop === fmtDate(day) && now > c0 && now < sh.to ? now : sh.to, short};
}
// The first reading night after `day`, within the next 60 days, or null.
function studyNextNight(day, stretches, pauses) {
  for (let k = 1; k <= 60; k++) {
    const d = studyAddDays(day, k);
    if (studyNightKind(d, stretches, pauses) === "read") return d;
  }
  return null;
}
// Everything the Study tab and the Week card say about tonight.
// kind: "read" | "before" | "pause" | "skip" | "call" | "shift" | "away" | "thu" | "complete"
function studyTonight(day, st, stretches) {
  const S = studySeq(), s = st || studyBlank(), pauses = s.pauses, per = studyPer(s);
  const now = studyCursorNow(s.log), c0 = Math.min(studyCursorBefore(s.log, day), now);
  const kind = studyNightKind(day, stretches, pauses);
  const out = {kind, day: studyMidnight(day), block: studyBlockOf(day), now, total: S.total,
    from: c0, to: c0, n: 0, short: false, done: false, partial: false, keep: null, next: null};
  if (now >= S.total) { out.kind = "complete"; out.done = true; return out; }
  if (kind === "read") {
    const sh = studyTonightShare(day, s, stretches, per, c0, now);
    Object.assign(out, sh, {n: sh.to - sh.from});
    out.done = now >= sh.to;
    out.partial = now > sh.from && now < sh.to;
  }
  // The next reading night, as if tonight goes to plan (on a night off nothing
  // is read, so the next may be offered short).
  const after = kind === "before" ? studyAddDays(STUDY_START, -1) : day;
  const nd = studyNextNight(after, stretches, pauses);
  if (nd) {
    const sh = studyNightShare(Math.max(now, kind === "read" ? out.to : now), per, kind !== "read" && studyIsShort(nd, s, stretches));
    if (sh) out.next = {day: nd, from: sh.from, to: sh.to};
  }
  // Off nights offer the next pages to read anyway.
  if (kind !== "read") out.keep = out.next ? {from: out.next.from, to: out.next.to} : studyShare(now, per);
  return out;
}

// ---- The nights ahead and the finish date -------------------------------------------
// The reading nights from `day` on, each with its pages, as if each goes to
// plan: tonight first unless its pages are read, then every reading night
// (Thursdays, call nights, days away and pauses off) until the book is read.
// opts: per (pages a night; the saved one by default), until (the last day
// to walk), thin (allow for call past the schedule GI Hub has, for the
// finish date: see studyCallHorizon).
function studyAhead(day, st, stretches, opts = {}) {
  const S = studySeq(), s = st || studyBlank(), per = opts.per || studyPer(s), out = [];
  const now = studyCursorNow(s.log), today = studyMidnight(day);
  if (now >= S.total) return out;
  let c = now;
  if (studyNightKind(today, stretches, s.pauses) === "read") {
    const c0 = Math.min(studyCursorBefore(s.log, today), now), to = studyTonightShare(today, s, stretches, per, c0, now).to;
    if (now < to) { out.push({day: today, from: c0, to}); c = to; }
  }
  const hz = opts.thin ? studyCallHorizon(stretches) : null, until = opts.until ? fmtDate(opts.until) : null;
  let credit = 0;
  for (let k = 1; c < S.total && k <= 1500; k++) {
    const d = studyAddDays(today, k);
    if (until && fmtDate(d) > until) break;
    if (studyNightKind(d, stretches, s.pauses) !== "read") continue;
    // Past the call schedule, a night counts as 1 - rate of one: about 5 in
    // 24 are lost to call nights nobody has scheduled yet.
    if (hz && (!hz.end || d > hz.end)) { credit += 1 - hz.rate; if (credit < 1 - 1e-9) continue; credit -= 1; }
    const sh = studyNightShare(c, per, !out.length && studyIsShort(d, s, stretches));
    out.push({day: d, from: sh.from, to: sh.to});
    c = sh.to;
  }
  return out;
}
// The call schedule GI Hub has runs to the end of the block of the last shift
// it knows. Past that, the finish date allows for call nights at the share of
// non-Thursday nights they took in every block it knows call for, together (one
// heavy or light block would move it by weeks), or STUDY_CALL_GUESS with none
// known. lost: how many a block that is.
function studyCallHorizon(stretches) {
  const list = (stretches || []).filter(studyIsCall), known = [...new Set(list.map(x => Math.floor(dayIndex(new Date(x.s)) / 28) + 1))];
  if (!known.length) return {end: null, lost: null, rate: STUDY_CALL_GUESS};
  let nights = 0, lost = 0;
  for (const b of known) for (let d = blockStart(b); d <= blockEnd(b); d = studyAddDays(d, 1)) {
    if (d.getDay() === 4) continue;
    nights++;
    if (studyCallNight(d, list)) lost++;
  }
  return {end: blockEnd(Math.max(...known)), lost: lost / known.length, rate: lost / nights};
}
// The finish: the last reading night at `per` pages a night (the saved one
// by default), with the nights it takes. Null once the book is read.
function studyFinish(day, st, stretches, per) {
  const s = st || studyBlank();
  if (studyCursorNow(s.log) >= studySeq().total) return null;
  const nights = studyAhead(day, s, stretches, {per, thin: true});
  return nights.length ? {date: nights[nights.length - 1].day, nights} : null;
}

// How far through the run the end of a day is: as read for a day gone by, as
// planned for today and those to come.
function studyReach(d, day, st, stretches) {
  const s = st || studyBlank();
  if (fmtDate(d) < fmtDate(day)) return studyCursorBefore(s.log, studyAddDays(d, 1));
  const n = studyAhead(day, s, stretches, {until: d});
  return n.length ? n[n.length - 1].to : studyCursorNow(s.log);
}
// What block b's nights read: from your bookmark as it began to where its last
// planned night gets to.
function studyBlockItems(b, day, st, stretches) {
  const reach = d => studyReach(d, day, st, stretches);
  return studyPieces(reach(studyAddDays(blockStart(b), -1)), reach(blockEnd(b))).map(x => x.item);
}
// The month a reading comes up: the night (of studyFinish's) that gets to its
// next unread page. "" once it's read.
function studyMonth(it, now, nights) {
  const i = Math.max(studyItemStart(it), now), n = i < studyItemEnd(it) && (nights || []).find(x => x.from <= i && i < x.to);
  return n ? MONTHS[n.day.getMonth()] : "";
}

// The block in Monday-to-Sunday weeks: from the Monday before its first day
// (a Thursday) to the Sunday after its last (a Wednesday), 35 days. The days
// either side belong to the blocks around it (out); those after it show the
// next block's first pages. state: "done" (read on a reading night),
// "extra" (read on an off night), "today", "future" or "past" (a night not
// read is just past: it moved the finish date, nothing more); pages: the
// plan for tonight and nights to come, as if each goes to plan, and run:
// those pages' run indices [from, to), for naming them.
function studyNights(b, day, st, stretches) {
  const s = st || studyBlank(), log = s.log || {}, today = fmtDate(day);
  const t = studyTonight(day, s, stretches);
  const a = blockStart(b), z = blockEnd(b);
  const first = studyAddDays(a, -((a.getDay() + 6) % 7)), last = studyAddDays(z, (7 - z.getDay()) % 7);
  const plan = {};
  for (const n of studyAhead(day, s, stretches, {until: last})) plan[fmtDate(n.day)] = n;
  const out = [];
  for (let d = first; d <= last; d = studyAddDays(d, 1)) {
    const key = fmtDate(d), kind = studyNightKind(d, stretches, s.pauses);
    const moved = key in log && log[key] > studyCursorBefore(log, d);
    let state, pages = 0, run = null;
    if (key < today) state = moved ? (kind === "read" ? "done" : "extra") : "past";
    else if (key === today) { state = "today"; pages = t.kind === "read" ? t.n : 0; if (pages) run = [t.from, t.to]; }
    else {
      state = "future";
      const p = plan[key];
      if (p) { pages = p.to - p.from; run = [p.from, p.to]; }
    }
    out.push({date: d, key, kind, state, pages, run, moved, out: d < a || d > z});
  }
  return out;
}
// Items read to their last page.
function studyDoneIds(st) {
  const now = studyCursorNow((st || studyBlank()).log), S = studySeq();
  return STUDY_ITEMS.filter((it, j) => S.ends[j] <= now).map(it => it.id);
}
// The first question set read to the end with no score yet, or null.
function studyNeedsScore(st) {
  const s = st || studyBlank(), done = studyDoneIds(s);
  return STUDY_ITEMS.find(it => it.q && done.includes(it.id) && !(s.q && s.q[it.id])) || null;
}
// The Monday-to-Sunday week from `mon`: pages read, and pages planned: your
// pages a night times its reading nights (one on a short night), no more than
// the book had left.
function studyWeekRead(mon, st, stretches) {
  const s = st || studyBlank(), sun = studyAddDays(mon, 6), before = studyCursorBefore(s.log, mon);
  const read = Math.max(0, studyCursorBefore(s.log, studyAddDays(sun, 1)) - before);
  let plan = 0;
  for (let d = studyMidnight(mon); d <= sun; d = studyAddDays(d, 1))
    if (studyNightKind(d, stretches, s.pauses) === "read") plan += s.short && s.short[fmtDate(d)] === true ? 1 : studyPer(s);
  const planned = Math.max(0, Math.min(plan, studySeq().total - before));
  return {start: mon.getTime(), read, planned};
}
// Last week and this week, for the brief: the Monday notification takes the
// one that just ended, whichever day the app last wrote it.
function studyReadWeeks(day, st, stretches) {
  const d = studyMidnight(day), mon = studyAddDays(d, -((d.getDay() + 6) % 7));
  return [studyWeekRead(studyAddDays(mon, -7), st, stretches), studyWeekRead(mon, st, stretches)];
}
// For the reminder brief: tonight and the next 13 days, written out, so the
// phone can word a notification without the app open.
function studyBriefNights(day, st, stretches) {
  const s = st || studyBlank(), now = studyCursorNow(s.log), per = studyPer(s), out = [];
  for (let k = 0; k < 14; k++) {
    const d = studyAddDays(studyMidnight(day), k);
    const t = k === 0 ? studyTonight(d, s, stretches) : null;
    let kind = t ? t.kind : studyNightKind(d, stretches, s.pauses), from = now, to = now, done = false, short = !!t && t.short;
    if (t) { from = t.from; to = t.to; done = t.done; }
    else if (kind === "read") {
      // Until tonight's pages are read, later nights offer the same pages, and
      // a short night first once enough of them have gone by.
      short = studyIsShort(d, s, stretches);
      const sh = studyNightShare(now, per, short);
      if (sh) { from = sh.from; to = sh.to; } else kind = "complete";
    }
    if (now >= studySeq().total) kind = "complete";
    const e = {d: d.getTime(), kind, done, from, to};
    if (short) e.short = true;
    if (to > from) {
      const pc = studyPieces(from, to);
      e.pp = studyPP(from, to); e.n = to - from;
      // Named only when the whole night is in one other book.
      if (pc.every(x => x.item.book && x.item.book === pc[0].item.book)) e.book = pc[0].item.book;
      const names = pc.map(x => studyShort(x.item)).filter((v, i, a) => a.indexOf(v) === i);
      e.what = (names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0]) +
        (pc.length === 1 ? " · " + studyTitle(pc[0].item) : "");
    }
    out.push(e);
  }
  return out;
}
