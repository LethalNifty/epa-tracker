// ============================================================================
// GI Hub: new Anki cards, checked on the phone (Study > Cards)
// The PC sends every batch both reviewers have checked, as a pile, by way of
// the reminder sender (tools/agenda/cards.mjs). Here you keep, edit or cut and
// hold to approve; the PC takes that, adds the cards to Anki, and shows what
// you changed to the reviewers first (phone.py, in the card tools' own repo).
// Everything works with no signal: piles are kept on this phone, and an
// approval waits here until it's through. Screens in cards-view.js. Full app only.
// ============================================================================

// ---- What's kept on this phone ---------------------------------------------------
// list: the PC's last word (its piles, what's on its way, what went in).
// have: each pile that's here, {v, h: {card: the fingerprint of its words}, rows}.
// dec:  decisions not approved yet, {pile: {at, c: {card: {d, h, ...}}}}.
// sent: approvals the PC hasn't confirmed, {id, pile, v, at, t, kind, cards, ok, tried}, and missed questions and pearls going to it.
// form: what's typed in the edit sheet, so iOS closing the app loses no words.
// seen: when the sender last answered this phone, so a missing signal here never reads as the PC being off.
const CARDS_KEY = "gi-cards-v1", CARDS_EVERY = 120000, CARDS_KEEP = 30 * 86400000;
let cardsKept = null, cardsWork = null, cardsLast = 0, cardsNext = null, cardsGoing = null;
const cardsHeld = new Set();   // approvals whose Undo still shows: not sent yet
const pearlsHeld = new Set();  // and pearls just caught
const cardsFiles = fileStore("gi-cards");
function cardsLoad() {
  if (cardsKept) return cardsKept;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CARDS_KEY) || "null"); } catch (e) {}
  cardsKept = {list: null, have: {}, dec: {}, sent: [], form: null, seen: 0, ...(s && typeof s === "object" && !Array.isArray(s) ? s : {})};
  return cardsKept;
}
function cardsSave() { try { localStorage.setItem(CARDS_KEY, JSON.stringify(cardsLoad())); } catch (e) {} }
const cardsShown = () => alertsOn() && !!cardsLoad().list;
const cardsDec = id => (cardsLoad().dec[id] || {c: {}}).c;
const cardsPile = id => ((cardsLoad().list || {}).piles || []).find(p => p.id === id) || null;

// The cards of a pile still to approve: not the ones in an approval on its way.
function cardsLeft(id) {
  const k = cardsLoad(), here = k.have[id], gone = new Set();
  if (!here) return [];
  for (const s of k.sent) if (s.pile === id) for (const c of Object.keys(s.cards)) if (s.cards[c].h === here.h[c]) gone.add(c);
  return Object.keys(here.h).filter(c => !gone.has(c));
}
const cardsCount = () => ((cardsLoad().list || {}).piles || []).reduce((n, p) => n + (cardsLoad().have[p.id] ? cardsLeft(p.id).length : p.n), 0);
// What's past you and not in Anki yet: the PC's count, and approvals it hasn't taken.
function cardsWay() {
  const k = cardsLoad(), l = k.list || {}, taken = new Set(l.taken || []), w = {anki: 0, edits: 0, asks: 0, quiz: 0, held: 0};
  for (const f of ["anki", "edits", "asks", "quiz"]) w[f] = Math.max(0, Math.round(+(l.way || {})[f]) || 0);
  for (const s of k.sent) {
    if (taken.has(s.id) || s.pile === CARDS_PEARLS) continue;
    for (const d of Object.values(s.cards)) {
      if (s.pile === CARDS_MISSED) w.quiz++;
      else if (d.d === "edit") w.edits++;
      else if (d.d === "ask") w.asks++;
      else if (s.kind === "second" ? d.d === "cut" : d.d !== "cut") w.anki++;
    }
    if (!s.ok && (s.tried || alertsGone)) w.held++;
  }
  return w;
}

// ---- Deciding ----------------------------------------------------------------------------
function cardsDecide(id, c, d) {
  const k = cardsLoad();
  k.dec[id] = k.dec[id] || {at: 0, c: {}};
  k.dec[id].at = callNow();
  if (d) k.dec[id].c[c] = d; else delete k.dec[id].c[c];
  cardsSave();
}
function cardsNewId() {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789", b = crypto.getRandomValues(new Uint8Array(10));
  return "k" + [...b].map(x => abc[x % 36]).join("");
}
function cardsQueue(pile, v, kind, cards) {
  const d = new Date(callNow()), two = n => String(n).padStart(2, "0");
  const s = {id: cardsNewId(), pile, v, at: `${fmtDate(d)}T${two(d.getHours())}:${two(d.getMinutes())}:00`, t: callNow(), kind, cards, ok: false, tried: false};
  cardsLoad().sent.push(s);
  return s;
}
// An approval: these cards, decided this way. It's on its way from now on.
// hold: Undo shows first, so it waits for cardsLetGo.
function cardsSend(id, cards, hold) {
  const k = cardsLoad(), p = cardsPile(id), s = cardsQueue(id, k.have[id].v, p ? p.kind : "", cards);
  if (k.dec[id]) for (const c of Object.keys(cards)) delete k.dec[id].c[c];
  if (hold) cardsHeld.add(s.id);
  cardsSave();
  if (!hold) cardsFlush();
  return s;
}
// Undo, or an approval the sender couldn't read: the cards are yours again.
// Not once it has gone, or is going: false, and it stands.
function cardsTakeBack(id, keep) {
  const k = cardsLoad(), s = k.sent.find(x => x.id === id);
  if (!s || s.ok || (cardsGoing === id && !keep)) return false;
  k.sent = k.sent.filter(x => x !== s); cardsHeld.delete(id);
  if (keep) k.dec[s.pile] = {at: callNow(), c: {...s.cards, ...cardsDec(s.pile)}};
  cardsSave();
  return true;
}
// ---- Missed quiz questions ---------------------------------------------------------------------
// A question that lost marks becomes a card. Its name goes to the PC as an
// approval of a pile no batch can have, so the sender carries it like any other.
// The PC looks for a card that asks it already, or has one written (missed.py),
// and its list says which questions have one: in Anki (in), being made or here
// to check (on), or none to come, such as one you cut (no).
const CARDS_MISSED = "p0000000000";
function cardsQuiz(id) {
  const k = cardsLoad(), q = alertsOn() && k.list && k.list.quiz;
  if (!q) return "";
  return q.in.includes(id) ? "in" : q.no.includes(id) ? "no" : q.on.includes(id) || k.sent.some(s => s.pile === CARDS_MISSED && s.cards[id]) ? "on" : "";
}
// Those the PC hasn't heard of, old ones too. Card tools from before this don't ask for them.
function cardsTell() {
  const k = cardsLoad(), marks = studyQMarks(Store.state.study);
  if (!alertsOn() || !k.list || !k.list.quiz) return;
  const ids = Object.keys(marks).filter(id => !marks[id].ok && !cardsQuiz(id)).slice(0, 200);
  if (ids.length) cardsQueue(CARDS_MISSED, "missed", "missed", Object.fromEntries(ids.map(id => [id, {d: "missed", on: marks[id].d}])));
}

// ---- Pearls that send themselves -----------------------------------------------------------------
// A pearl goes the same way: its words, topic and day, never who said it. The PC
// keeps it for Sunday's cards (pearls.py), and its list says how far each has
// come: there, with our mark for its words (got), its card written and being
// checked (on), in Anki (in), or cut (no).
const CARDS_PEARLS = "p0000000001";
const cardsOwn = s => s.pile === CARDS_MISSED || s.pile === CARDS_PEARLS;   // word for the PC, not decisions on cards
const cardsPearlsOn = () => alertsOn() && !alertsGone && !!(cardsLoad().list || {}).pearls;
// in, on, no or got, as the PC says; "way" once it's going there; "" when these words haven't gone.
function cardsPearl(p) {
  const k = cardsLoad(), l = (k.list || {}).pearls, h = pearlMark(p);
  if (!l) return "";
  const done = ["in", "on", "no"].find(f => l[f].includes(p.id));
  if (done) return done;
  const s = k.sent.filter(x => x.pile === CARDS_PEARLS && x.cards[p.id]).pop();   // the last word about it
  if (s) return s.cards[p.id].h === h ? "way" : "";
  return l.got[p.id] === h ? "got" : "";
}
// Those the PC hasn't heard of, or has in older words: old ones too, and any sent as a file that never got there.
function cardsPearlsTell() {
  if (!cardsPearlsOn()) return;
  const ps = Store.state.pearls.filter(p => !pearlsHeld.has(p.id) && !cardsPearl(p) && !pearlKept(p)).sort(pearlsByDate).slice(0, 100);
  if (ps.length) cardsQueue(CARDS_PEARLS, "pearls", "pearls", Object.fromEntries(ps.map(p =>
    [p.id, {d: "pearl", on: p.d, topic: pearlTopicName(p.topic), text: p.t, t: callNow(), h: pearlMark(p)}])));
}
// Deleted here, or kept here now, before its card was written. Words that haven't
// left never do; if they may have, the PC is told to drop it, once Undo is gone
// (cardsLetGo). Gives back that message's id, or null.
function cardsPearlGone(id) {
  const k = cardsLoad(), l = (k.list || {}).pearls;
  let told = !!l && l.got[id] !== undefined;
  for (const s of k.sent.filter(x => x.pile === CARDS_PEARLS && x.cards[id])) {
    told = told || s.ok || s.tried || cardsGoing === s.id;
    if (!s.ok && cardsGoing !== s.id) delete s.cards[id];
  }
  k.sent = k.sent.filter(s => Object.keys(s.cards).length);
  const s = told ? cardsQueue(CARDS_PEARLS, "pearls", "pearls", {[id]: {d: "gone", t: callNow()}}) : null;
  if (s) cardsHeld.add(s.id);
  cardsSave();
  return s && s.id;
}
// The sender has them: marked sent, unless you've changed the words since.
function cardsPearlsSent(cards) {
  const ids = Store.state.pearls.filter(p => cards[p.id] && cards[p.id].h === pearlMark(p)).map(p => p.id);
  if (ids.length) Store.markPearlsSent(ids, fmtDate(getToday()));
}
function cardsLetGo(id) { if (id) { cardsHeld.delete(id); pearlsHeld.delete(id); } else { cardsHeld.clear(); pearlsHeld.clear(); } return cardsFlush(); }

// ---- To and from the sender ------------------------------------------------------------------
// One thing at a time, in a line of its own: a pile is megabytes, and on a slow
// connection it must never hold up the reminders.
function cardsRun(fn) {
  cardsWork = (cardsWork || Promise.resolve()).then(fn).catch(() => {});
  return cardsWork;
}
function cardsFlush() {
  cardsTell(); cardsPearlsTell();
  const waits = () => cardsLoad().sent.filter(s => !s.ok && !cardsHeld.has(s.id));
  if (!alertsOn() || alertsGone || !waits().length) return Promise.resolve();
  return cardsRun(async () => {
    for (const s of waits()) {
      if (!cardsLoad().sent.includes(s)) continue;   // taken back while the one before it went
      cardsGoing = s.id;
      const r = await alertsAsk("POST", "/cards/ok", {id: s.id, pile: s.pile, v: s.v, at: s.at, cards: s.cards});
      cardsGoing = null;
      if (r.status === 200) { s.ok = true; if (s.pile === CARDS_PEARLS) cardsPearlsSent(s.cards); }
      else if ((r.status === 400 || r.status === 413) && !cardsOwn(s)) { cardsTakeBack(s.id, true); showToast("That didn't go through. Your decisions are still here."); }
      else { s.tried = true; if (r.status === 401) alertsGone = true; }
      cardsSave();
      if (!r.status || r.status === 401 || r.status >= 500) break;
    }
    quietRedraw();
  });
}
const cardsStr = x => typeof x === "string";
function cardsListOf(x) {
  if (!x || typeof x !== "object" || !Array.isArray(x.piles)) return null;
  const strs = v => (Array.isArray(v) ? v.filter(cardsStr) : []), q = x.quiz, w = x.pearls;
  return {got: +x.got || 0, way: x.way || {}, done: x.done || null, problems: strs(x.problems), taken: strs(x.taken),
    quiz: q && typeof q === "object" ? {in: strs(q.in), on: strs(q.on), no: strs(q.no)} : null,
    pearls: w && typeof w === "object" ? {got: {...w.got}, in: strs(w.in), on: strs(w.on), no: strs(w.no)} : null,
    piles: x.piles.filter(p => p && /^p[0-9a-f]{10}$/.test(p.id) && cardsStr(p.v) && p.n > 0)
      .map(p => ({id: p.id, v: p.v, label: String(p.label || "Cards"), sub: String(p.sub || ""), kind: String(p.kind || "new"), n: p.n}))};
}
// A pile's bytes as the phone uses them; nothing when it isn't one.
function cardsRead(bytes) {
  try {
    const p = JSON.parse(new TextDecoder().decode(bytes));
    const cs = p.cards.filter(c => c && cardsStr(c.id) && cardsStr(c.h) && cardsStr(c.text));
    return cardsStr(p.v) && cs.length ? {...p, cards: cs, crops: p.crops || {}} : null;
  } catch (e) { return null; }
}
const cardsGist = p => ({v: p.v, h: Object.fromEntries(p.cards.map(c => [c.id, c.h])),
  rows: p.kind === "back" ? p.cards.map(c => ({id: c.id, t: cardTopic(c.text), w: c.ask ? "The rewrite you asked for" : String(c.why || "")})) : []});

// The PC's list, and any pile it changed. Asked for when the app opens or comes
// back, at most every two minutes, and when you look at Cards.
function cardsPick(force) {
  if (!alertsOn() || alertsGone) return Promise.resolve();
  cardsFlush();
  const now = callNow();
  if (!force && now - cardsLast < CARDS_EVERY) return Promise.resolve();
  cardsLast = now;
  return cardsRun(async () => {
    const r = await alertsAsk("GET", "/cards");
    if (r.status === 401) { alertsGone = true; return; }
    const list = r.status === 200 && r.data ? cardsListOf(r.data.list) : null;
    if (!list) return;
    cardsLoad().seen = callNow(); cardsSave();
    const got = {};
    for (const p of list.piles) {
      const here = cardsLoad().have[p.id];
      if (here && here.v === p.v) continue;
      const f = await alertsBytes("/cards/pile/" + p.id, undefined, 240000), pile = f.status === 200 ? cardsRead(f.bytes) : null;
      // The sender's storage can hand out the older copy for a minute: that one waits for the next look.
      if (!pile || pile.v !== p.v) continue;
      try { await cardsFiles.put(p.id + "." + p.v, {type: "application/json", bytes: f.bytes}); } catch (e) { continue; }
      got[p.id] = cardsGist(pile);
    }
    // Never under a pile you're in the middle of: it waits until you close it.
    // What it doesn't know of goes at once, not the next time GI Hub is opened.
    const take = () => { cardsApply(list, got); cardsFlush(); };
    if (cardsUp) { cardsNext = take; return; }
    take();
    quietRedraw();
    await cardsTidy();
  });
}
const cardsLook = () => cardsPick(callNow() - cardsLast > 15000);
function cardsApply(list, got) {
  const k = cardsLoad(), on = new Map(list.piles.map(p => [p.id, p.v])), now = callNow();
  Object.assign(k.have, got);
  for (const id of Object.keys(k.have)) if (!on.has(id)) delete k.have[id];
  for (const id of Object.keys(k.dec)) {
    const h = k.have[id] && k.have[id].h, c = k.dec[id].c;
    // A decision holds only for the words it was made on.
    if (h) for (const x of Object.keys(c)) if (h[x] !== c[x].h) delete c[x];
    // A pile can be off the list for a moment (the PC starting up): its decisions wait a month.
    if (!Object.keys(c).length || (!on.has(id) && now - k.dec[id].at > CARDS_KEEP)) delete k.dec[id];
  }
  // An approval the PC has taken goes once the pile is here as the PC left it, so nothing flashes back.
  const taken = new Set(list.taken);
  k.sent = k.sent.filter(s => !(taken.has(s.id) && (!on.has(s.pile) || (k.have[s.pile] || {}).v === on.get(s.pile))) && !(s.ok && now - s.t > CARDS_KEEP));
  k.list = list;
  cardsSave();
}
// Files no pile on the list needs any more.
async function cardsTidy() {
  const need = new Set(Object.entries(cardsLoad().have).map(([id, h]) => id + "." + h.v));
  for (const f of await cardsFiles.keys()) if (!need.has(f) && !cardsUp && !cardsNext) await cardsFiles.del(f);
}

// ---- A card's words -------------------------------------------------------------------------------
// Text and back are Anki's own markup: a few tags, and {{c1::answer::hint}}.
// cardClean keeps those tags, without attributes, and makes the rest plain
// text, so nothing in a card can run here.
const CARD_CZ = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;
const CARD_TAGS = new Set(["b", "i", "u", "em", "strong", "sup", "sub", "s", "small"]);
const cardEsc = s => s.replace(/&(?!#?\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function cardClean(html) {
  const s = String(html == null ? "" : html), open = [];
  let out = "", at = 0;
  for (const m of s.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>/g)) {
    out += cardEsc(s.slice(at, m.index)); at = m.index + m[0].length;
    const tag = m[2].toLowerCase();
    if (tag === "br") out += "<br>";
    else if (CARD_TAGS.has(tag)) {
      if (!m[1]) { out += `<${tag}>`; open.push(tag); }
      else if (open.includes(tag)) { let t; do { t = open.pop(); out += `</${t}>`; } while (t !== tag); }
    }
  }
  out += cardEsc(s.slice(at));
  while (open.length) out += `</${open.pop()}>`;
  return out;
}
// The front as you'd see it in Anki: blanks as their hints, or filled in.
const cardFace = (text, shown) => cardClean(text).replace(CARD_CZ, (m, n, a, h) => shown ? `<span class="cz on">${a}</span>` : `<span class="cz">${h || "blank"}</span>`);
const cardWords = html => cardClean(html).replace(CARD_CZ, "$2").replace(/<br>/g, " ").replace(/<[^>]+>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// What a card is about: the words in bold, or its first few.
function cardTopic(text) {
  const b = /<b>([\s\S]*?)<\/b>/.exec(text), w = cardWords(b ? b[1] : text);
  return w.length > 60 ? w.slice(0, 57).trimEnd() + "..." : w;
}
const cardBlanks = text => new Set([...String(text).matchAll(CARD_CZ)].map(m => m[1])).size;

// The edit box writes a card simply: *bold*, _italic_, and [answer: hint] for a
// blank. A card it can't write that way and get back word for word (a real
// bracket, a small 2, a colon in the answer) shows Anki's own markup instead.
const cardToPlain = t => String(t).replace(CARD_CZ, (m, n, a, h) => `[${a}${h ? ": " + h : ""}]`)
  .replace(/<b>([\s\S]*?)<\/b>/g, "*$1*").replace(/<i>([\s\S]*?)<\/i>/g, "_$1_").replace(/<br>/g, "\n")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");
// line: a back, where brackets are only brackets.
function cardFromPlain(s, was, line) {
  let t = cardEsc(String(s).trim()).replace(/\*(\S(?:[^*\n]*\S)?)\*/g, "<b>$1</b>")
    .replace(/(^|[^\w])_(\S(?:[^_\n]*\S)?)_(?!\w)/g, "$1<i>$2</i>").replace(/\r?\n/g, "<br>");
  if (line) return t;
  const found = [];
  t = t.replace(/\[([^\[\]]+)\]/g, (m, body) => {
    const i = body.lastIndexOf(": "), a = (i > 0 ? body.slice(0, i) : body).trim();
    found.push(a);
    return `{{c\u0001${found.length - 1}\u0001::${a}${i > 0 && body.slice(i + 2).trim() ? "::" + body.slice(i + 2).trim() : ""}}}`;
  });
  const ns = cardNumbers(found, was);
  return t.replace(/\u0001(\d+)\u0001/g, (m, i) => ns[i]);
}
// Each blank keeps the number it had, because its history in Anki hangs on it:
// by its answer first, then in order; a new blank gets the next number.
function cardNumbers(answers, was) {
  const old = [...String(was || "").matchAll(CARD_CZ)].map(m => ({n: +m[1], a: cardClean(m[2].trim()), used: false}));
  let top = Math.max(0, ...old.map(o => o.n));
  const ns = answers.map(a => { const o = old.find(x => !x.used && x.a === a); if (!o) return 0; o.used = true; return o.n; });
  const free = old.filter(o => !o.used);
  return ns.map(n => n || (free.length ? free.shift().n : ++top));
}
function cardEditText(t, line) {
  const plain = cardToPlain(t);
  return cardFromPlain(plain, t, line) === cardClean(t) ? {text: plain, raw: false} : {text: String(t), raw: true};
}
const cardEditBack = (s, was, raw, line) => (raw ? cardClean(String(s).trim()) : cardFromPlain(s, was, line));
