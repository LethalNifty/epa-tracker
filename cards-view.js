// ============================================================================
// GI Hub: Study > Cards, the screens (what's behind them is in cards.js)
// The list of piles, a pile full screen (one card at a time: tap for the
// answer, swipe or tap to decide, hold to approve), a card back from the
// reviewers with both versions, and the edit sheet. Full app only.
// ============================================================================
let cardsUp = null;        // the pile on the screen: {id, kind, cards, crops, i, shown, end, hist, y}
let cardsForm = null;      // the edit sheet on top of it: {id, c, h, how, text, raw, extra, rawx, ask, err}
let cardsOpening = null, cardsMoving = false;
const cdN = (n, one = "card") => `${n} ${one}${n === 1 ? "" : "s"}`;
const cdSay = s => esc(cardWords(s));
const cdNow = () => cardsUp && cardsUp.cards[cardsUp.i];

// ---- Study > Cards --------------------------------------------------------------------------
function cdAgo(t) {
  const m = Math.floor((callNow() - t) / 60000);
  return m < 2 ? "just now" : m < 60 ? `${m} minutes ago` : m < 1440 ? cdN(Math.floor(m / 60), "hour") + " ago" : "on " + dayLabel(fmtDate(new Date(t)));
}
// The PC writes its own wall clock ("2026-12-23T07:05:00"), so it's shown as it stands.
function cdWhen(at) {
  const d = String(at).slice(0, 10), t = getToday(), day = n => fmtDate(new Date(t.getFullYear(), t.getMonth(), t.getDate() - n));
  return `${d === day(0) ? "today" : d === day(1) ? "yesterday" : dayLabel(d)} at ${String(at).slice(11, 16)}`;
}
function cardsHomeHTML() {
  const k = cardsLoad(), l = k.list, sec = (name, body) => `<section class="sec"><div class="sec-head"><h2>${name}</h2></div>${body}</section>`;
  const row = (act, id, mark, name, lines) => `<button class="card cdrow" data-action="${act}" ${id}><span class="cdpile" aria-hidden="true"><b>${mark}</b></span>` +
    `<span class="cdmain"><b>${name}</b>${lines}</span>${ic("chev", "chev")}</button>`;
  let back = "", piles = "";
  for (const p of l.piles) {
    const here = k.have[p.id], left = here ? cardsLeft(p.id) : [], n = left.length;
    if (here && !n) continue;
    if (here && p.kind === "back") {
      for (const r of here.rows) if (left.includes(r.id))
        back += row("cardsback", `data-id="${p.id}" data-c="${esc(r.id)}"`, ic("undo"), esc(r.t), `<span class="cdcut">${cdSay(r.w)}</span>`);
      continue;
    }
    const these = n === 1 ? "this one" : "these", done = here ? left.filter(c => cardsDec(p.id)[c]).length : 0;
    const say = !here ? `<span>Not on this phone yet. It comes down with the next good signal.</span>` :
      `<span class="cdok${p.kind === "stuck" ? " bad" : ""}">${p.kind === "stuck" ? "" : ic("check")}${done ? `${done} decided, not approved yet` : p.kind === "stuck" ? "Anki wouldn't take " + these :
        p.kind === "second" ? `A second look at ${n === 1 ? "a card" : "cards"} you already have` : "Both reviewers have checked " + these}</span>`;
    piles += row("cardsopen", `data-id="${p.id}"`, here ? n : p.n, esc(p.label), `<span>${cdN(here ? n : p.n)}${p.sub ? ", " + esc(p.sub) : ""}</span>${say}`);
  }
  if (!piles && !back) piles = `<p class="card cdempty">Nothing to check. New cards come here once both reviewers have been through them.</p>`;
  return `<div class="cdhome">${back ? sec("Back from the reviewers", back) : ""}${piles ? sec("To check", piles) : ""}${cardsWayHTML(l, sec)}` +
    (l.got ? `<p class="bfoot">${cdFoot(k, l)}</p>` : "") + `</div>`;
}
// How fresh this is. Only what the sender said a moment ago says anything about the PC.
function cdFoot(k, l) {
  if (alertsGone) return "Reminders stopped reaching this phone, so cards can't come or go. Turn them on again in Settings.";
  if (callNow() - k.seen > 15 * 60000) return `Last updated ${cdAgo(k.seen)}. It updates by itself when there's a signal.`;
  return `Your PC last checked in ${cdAgo(l.got)}.` + (k.seen - l.got > 3 * 3600000 ? " It may be off or asleep. Cards go in once it's on, with Anki open." : "");
}
function cardsWayHTML(l, sec) {
  const w = cardsWay(), d = l.done, li = (icon, name, sub, cls = "") => `<li${cls}>${ic(icon)}<span><b>${name}</b><span>${sub}</span></span></li>`;
  const held = `Waiting ${alertsGone ? "until this phone is connected again" : "for a signal"}. Nothing is lost.`;
  let h = l.problems.map(p => li("alert", cdSay(p), "Nothing else was held up.", ` class="bad"`)).join("");
  if (w.anki) h += li("clock", `${cdN(w.anki)} for Anki`, w.held ? held : "They go in the next time Anki is open on your PC.");
  if (w.edits) h += li("search", `${cdN(w.edits, "edit")} with the reviewers`, w.held ? held : "You hear back only if they'd change something.");
  if (w.asks) h += li("search", `${cdN(w.asks, "rewrite")} with the reviewers`, w.held ? held : "They come back here for your OK.");
  if (w.quiz) h += li("study", `${cdN(w.quiz, "missed question")} to become ${w.quiz === 1 ? "a card" : "cards"}`, w.held ? held : `${w.quiz === 1 ? "It comes" : "They come"} here for your OK, most often by the next evening.`);
  const n = f => (d && +d[f]) || 0, all = n("added") + n("changed") + n("paused");
  if (all && d.at) h += li("check", `${cdN(all)} went into Anki`, [["added", "added"], ["changed", "changed"], ["paused", "suspended"]]
    .filter(([f]) => n(f)).map(([f, word]) => `${n(f)} ${word}`).join(", ") + `, ${cdWhen(d.at)}.`);
  return h ? sec("On their way", `<ul class="card cdway">${h}</ul>`) : "";
}

// ---- Opening and closing a pile ---------------------------------------------------------------
function cardsOpen(id, c) {
  const here = cardsLoad().have[id];
  if (!here) return (cardsOpening = Promise.resolve());
  cardsOpening = cardsFiles.get(id + "." + here.v).catch(() => null).then(f => {
    if (route.page !== "study" || anySheet()) return;
    const p = f && f.bytes ? cardsRead(f.bytes) : null, left = new Set(cardsLeft(id)), cards = p ? p.cards.filter(x => left.has(x.id)) : [];
    if (!cards.length) {
      // The file is gone (iOS clears storage when it runs short): it comes down again.
      if (!p) { delete cardsLoad().have[id]; cardsSave(); cardsPick(true); showToast("Fetching those cards again. Give it a moment."); }
      route.keepScroll = true; render(); return;
    }
    const dec = cardsDec(id), at = x => cards.findIndex(y => y.id === x), i = c ? at(c) : cards.findIndex(x => !dec[x.id]);
    cardsUp = {id, kind: p.kind, cards, crops: p.crops, i: Math.max(0, i), shown: false, end: !c && i < 0, y: 0, fresh: true,
      // Undo goes back through what was decided before the app was closed too.
      hist: Object.keys(dec).map(x => ({c: x, i: at(x)})).filter(x => x.i >= 0)};
    route.keepScroll = true; render();
  });
  return cardsOpening;
}
function cardsClose() {
  const was = cardsUp;
  cardsUp = null; cardsForm = null; cardsMoving = false;
  if (was && cardsNext) { const fn = cardsNext; cardsNext = null; fn(); cardsRun(cardsTidy); }
}

// ---- The pile -------------------------------------------------------------------------------------
function cardsUpHTML() {
  const u = cardsUp, body = u.kind === "back" ? cdBackHTML() : u.end ? cdEndHTML() : cdPileHTML();
  return `<div class="cdup${u.fresh ? " fresh" : ""}" role="dialog" aria-modal="true" aria-label="Check cards">${body}</div>` + (cardsForm ? cdFormHTML() : "");
}
const cdBar = (left, mid, right) => `<div class="cdbar">${left}<span class="cdpos">${mid}</span>${right}</div>`;
const cdUndo = () => `<button class="iconbtn" data-action="cardsundo" aria-label="Undo"${cardsUp.hist.length ? "" : " disabled"}>${ic("undo")}</button>`;
function cdPicsHTML(c) {
  return (c.crops || []).map(n => cardsUp.crops[n]).filter(x => x && /^[A-Za-z0-9+/=]+$/.test(x.b))
    .map(x => `<img class="cdpic" alt="The page the card came from" src="data:image/jpeg;base64,${x.b}">`).join("");
}
// How the PC marks a card that a Study question asks about: "GI Hub quiz c7-08."
const CD_QUIZ = /\s*GI Hub quiz ([a-z]+\d+-\d+)\.?/g;
function cdPileHTML() {
  const u = cardsUp, c = cdNow(), quiz = [...(c.flag || "").matchAll(CD_QUIZ)].map(m => m[1]), flag = (c.flag || "").replace(CD_QUIZ, "").trim(), n = u.cards.length, dec = cardsDec(u.id), k = cardBlanks(c.text), more = n - u.i;
  const marks = studyQMarks(Store.state.study), missed = id => !!marks[id] && !marks[id].ok;
  // The question itself, once the answer shows.
  const asked = quiz.map(quizById).filter(Boolean).map(x => `<div class="cdnow"><small>The question${missed(x.id) ? " you missed" : ""}</small><p>${esc(x.q)}</p></div>`).join("");
  const second = u.kind === "second", fix = !!c.was, tag = (t, cls = "") => `<span class="cdtag${cls}">${t}</span>`;
  const tags = (fix ? tag("Fix to a card you have", " fix") : second ? tag("In Anki already") : "") + (c.low ? tag("Lower yield") : "") + (k > 1 ? tag(`Makes ${k} cards`) : "") + (quiz.length ? tag(quiz.some(missed) ? "You missed this" : "On your quiz") : "");
  const no = fix ? "Leave it" : second ? "Suspend" : "Cut", yes = fix ? "Use the fix" : u.kind === "stuck" ? "Try again" : "Keep";
  const old = fix ? `<div class="cdnow"><small>In Anki now</small><p>${cardFace(c.was.text, true)}</p>${c.was.extra ? `<p>${cardClean(c.was.extra)}</p>` : ""}` +
    (flag ? `<small>Why change it</small><p>${cdSay(flag)}</p>` : "") + `</div>` : flag ? `<div class="cdnow"><small>Note</small><p>${cdSay(flag)}</p></div>` : "";
  const rev = c.rev ? `<details class="cdrev"><summary>${ic("check")}The reviewers reworded this${ic("chev", "chev")}</summary>${c.rev.why ? `<small>Why</small><p>${cdSay(c.rev.why)}</p>` : ""}` +
    `<small>Before</small>${c.rev.text ? `<p>${cardFace(c.rev.text, true)}</p>` : ""}${c.rev.extra ? `<p>${cardClean(c.rev.extra)}</p>` : ""}</details>` : "";
  return cdBar(`<button class="cdtext" data-action="cardsstop">Done for now</button>`, `${u.i + 1} of ${n}`, cdUndo()) +
    `<div class="cdprog${n > 30 ? " many" : ""}" aria-hidden="true">${u.cards.map((x, j) => `<i class="${(dec[x.id] || {d: ""}).d}${j === u.i ? " now" : ""}"></i>`).join("")}</div>` +
    `<div class="cdscroll"><div class="cdstack${more > 2 ? " deep" : more > 1 ? " two" : ""}"><article class="cdcard${u.shown ? " shown" : ""}${u.step ? " step" : ""}">` +
    `<span class="cdstamp keep" aria-hidden="true">${yes}</span><span class="cdstamp cut" aria-hidden="true">${no}</span>` +
    (tags ? `<div class="cdtags">${tags}</div>` : "") + (c.why ? `<p class="cdstuck">${cdSay(c.why)}</p>` : "") +
    `<button class="cdface" data-action="cardsflip" aria-expanded="${u.shown}"><span class="cdq">${cardFace(c.text, u.shown)}</span>` +
    (u.shown ? "" : `<span class="cdtip">Tap to see the answer${u.i || u.hist.length ? "" : `<br>Swipe right to ${yes.toLowerCase()}, left to ${no.toLowerCase()}`}</span>`) + `</button>` +
    (u.shown ? `<div class="cdback">${c.extra ? `<p>${cardClean(c.extra)}</p>` : ""}${cdPicsHTML(c)}${c.src ? `<p class="cdsrc">${cdSay(c.src)}</p>` : ""}${asked}${old}${rev}</div>` : "") +
    `</article></div></div>` +
    `<div class="cdacts"><button class="cdb cut" data-action="cardscut">${no}</button><button class="cdb" data-action="cardsedit">Edit</button>` +
    `<button class="cdb keep" data-action="cardskeep">${yes}</button></div>`;
}
// The end, or Done for now: what happens to each, then hold to approve.
function cdEndHTML() {
  const u = cardsUp, dec = cardsDec(u.id), n = {keep: 0, use: 0, edit: 0, cut: 0, leave: 0, rest: 0}, all = u.cards.length;
  for (const c of u.cards) {
    const d = (dec[c.id] || {}).d;
    n[!d ? "rest" : d === "keep" ? (c.was ? "use" : "keep") : d === "cut" ? (c.was ? "leave" : "cut") : "edit"]++;
  }
  const line = (k, cls, name, sub) => n[k] ? `<li class="${cls}"><b>${n[k]}</b><span><strong>${name}</strong><span>${sub}</span></span></li>` : "";
  const second = u.kind === "second", anki = "Into Anki the next time it's open on your PC.";
  return cdBar(`<button class="cdtext" data-action="cardsclose">Close</button>`, "", cdUndo()) +
    `<div class="cdscroll"><div class="cdend"><h2>${n.rest ? `${all - n.rest} decided, ${n.rest} to go` : `That's all ${all}`}</h2><ul>` +
    line("keep", "keep", u.kind === "stuck" ? "To try again" : "Kept", second ? "Stays in Anki as it is." : anki) +
    line("use", "keep", "Fixes used", "Your card changes the next time Anki is open on your PC.") +
    line("edit", "edit", "Edited", "To the reviewers on your PC first, then to Anki.") +
    line("cut", "cut", second ? "Suspended" : "Cut", second ? "Stays in Anki but stops coming up." : "Never goes in.") +
    line("leave", "cut", "Left alone", "Your card stays as it was.") +
    line("rest", "rest", "Not looked at", "Still here next time.") + `</ul></div></div>` +
    `<div class="cdfoot">${n.rest < all ? `<button class="cdhold"><span>Hold to approve</span><i aria-hidden="true">Hold to approve</i></button>` : ""}` +
    (n.rest ? `<button class="cdtext" data-action="cardsmore">Keep going</button>` : "") + `</div>`;
}
// Back from the reviewers: theirs beside yours, and you pick.
function cdBackHTML() {
  const c = cdNow(), ask = c.ask !== undefined, both = x => `<p class="cdq">${cardFace(x.text, true)}</p>${x.extra ? `<p class="cdextra">${cardClean(x.extra)}</p>` : ""}`;
  return cdBar(`<button class="cdtext" data-action="cardsclose">Close</button>`, ask ? "Your rewrite" : "The reviewers' reply", `<button class="cdtext" data-action="cardsedit">Edit</button>`) +
    `<div class="cdscroll"><div class="cdret"><small>${ask ? "The card before" : "Your version"}</small><div class="cdmine">${both(c)}</div>` +
    `<small>${ask ? "Their rewrite" : "They suggest"}</small><div class="cdcard">${both(c.theirs || c)}</div>` +
    (ask ? `<small>You asked</small><p>${cdSay(c.ask)}</p>` : "") + (c.why ? `<small>Why</small><p>${cdSay(c.why)}</p>` : "") +
    cdPicsHTML(c) + (c.src ? `<p class="cdsrc">${cdSay(c.src)}</p>` : "") + `</div></div>` +
    `<div class="cdacts pair"><button class="cdb" data-action="cardsmine">${ask ? "Keep the old one" : "Keep mine"}</button>` +
    `<button class="cdb keep" data-action="cardstheirs">Use theirs</button></div>`;
}

// ---- The edit sheet --------------------------------------------------------------------------------
const CD_WHYS = ["Reads badly", "Not clear what it's asking", "Doesn't match the page"];
function cdFormHTML() {
  const f = cardsForm, fresh = f.fresh ? " fresh" : "", seg = (k, label) => `<button class="${f.how === k ? "on" : ""}" data-action="cardshow" data-k="${k}">${label}</button>`;
  const box = (k, rows, ph) => `<textarea id="cd-${k}" rows="${rows}" data-cdf="${k}" maxlength="${k === "ask" ? 600 : 3000}" autocapitalize="sentences"${ph ? ` placeholder="${ph}"` : ""}>${esc(f[k])}</textarea>`;
  const body = f.how === "fix" ? `<label class="cdlbl" for="cd-text">Front</label>${box("text", Math.min(8, Math.max(5, Math.ceil(f.text.length / 36))))}` +
      `<div class="cdtools"><button data-action="cardsblank">Make a blank</button><button data-action="cardsbold">Bold</button><span>${f.raw ? "{{c1::answer::hint}}" : "[answer: hint]"} is a blank</span></div>` +
      `<label class="cdlbl" for="cd-extra">Back</label>${box("extra", 3)}` :
    `<div class="cdchips">${CD_WHYS.map(w => `<button class="${f.ask.includes(w) ? "on" : ""}" data-action="cardschip" data-k="${esc(w)}">${w}</button>`).join("")}</div>` +
      `<label class="cdlbl" for="cd-ask">What's wrong with it</label>${box("ask", 4, "Type it or say it")}`;
  const note = f.err || (f.how === "fix" ? (f.raw || f.rawx ? "This card has formatting the simple view can't show, so this is how Anki writes it. " : "") + "The reviewers check your edit before it goes to Anki." :
    "The reviewers rewrite it and send it back here for your OK.");
  return `<div class="scrim${fresh}" data-action="cardsshut"></div><div class="sheet cdsheet${fresh}" role="dialog" aria-modal="true" aria-label="Edit this card"><div class="grab"></div>` +
    `<div class="shead"><b>Edit this card</b><button class="iconbtn" data-action="cardsshut" aria-label="Close">${ic("x")}</button></div>` +
    `<div class="segtabs" role="group" aria-label="How to change it">${seg("fix", "Fix it myself")}${seg("ask", "Ask for a rewrite")}</div>${body}` +
    `<p class="cdnote${f.err ? " err" : ""}">${esc(note)}</p><div class="sactions"><button class="btn flu" data-action="cardssave">Save</button></div></div>`;
}
function cdFormFor(c, d) {
  const text = cardEditText(d && d.text !== undefined ? d.text : c.text), extra = cardEditText(d && d.extra !== undefined ? d.extra : c.extra || "", true);
  return {id: cardsUp.id, c: c.id, h: c.h, how: d && d.d === "ask" ? "ask" : "fix", text: text.text, raw: text.raw, extra: extra.text, rawx: extra.raw, ask: (d && d.why) || ""};
}
// Typing goes into the form and the phone's storage, never through a redraw.
function cardsField(t) {
  const k = t && t.dataset && t.dataset.cdf;
  if (!k) return false;
  if (cardsForm) { cardsForm[k] = t.value; cdFormKeep(); }
  return true;
}
function cdFormKeep() { const {fresh, err, ...f} = cardsForm; cardsLoad().form = f; cardsSave(); }
function cdFormSay(msg) {
  cardsForm.err = msg;
  const el = LIVE_DOC && document.querySelector(".cdnote");
  if (el) { el.textContent = msg; el.classList.add("err"); }
}
// Wraps the words picked out in the front, without a redraw, so the keyboard stays up.
function cdWrap(blank) {
  const t = LIVE_DOC && document.getElementById("cd-text"), f = cardsForm;
  if (!t || !f) return;
  const a = t.selectionStart, b = t.selectionEnd, w = t.value.slice(a, b), n = Math.max(0, ...[...t.value.matchAll(CARD_CZ)].map(m => +m[1])) + 1;
  if (a === b || !w.trim()) { cdFormSay(`Pick out the words first, then tap ${blank ? "Make a blank" : "Bold"}.`); return; }
  const [l, r] = f.raw ? (blank ? [`{{c${n}::`, "}}"] : ["<b>", "</b>"]) : blank ? ["[", "]"] : ["*", "*"];
  // The space a double tap often picks up stays outside.
  t.setRangeText(w.match(/^\s*/)[0] + l + w.trim() + r + w.match(/\s*$/)[0], a, b, "end");
  f.text = t.value; cdFormKeep(); t.focus();
}
function cdFormSave() {
  const f = cardsForm, c = cdNow(), off = msg => { f.err = msg; };
  let d;
  if (f.how === "ask") {
    if (!f.ask.trim()) return off("Say what's wrong first, or pick one above.");
    d = {d: "ask", h: c.h, why: f.ask.trim()};
  } else {
    const text = cardEditBack(f.text, c.text, f.raw), extra = cardEditBack(f.extra, c.extra || "", f.rawx, true);
    if (!cardBlanks(text)) return off("Add at least one blank, so there's something to answer.");
    if (text.length > 4000 || extra.length > 4000) return off("That's too long for one card.");
    if (text !== cardClean(c.text) || extra !== cardClean(c.extra)) d = {d: "edit", h: c.h, text, extra};
  }
  cardsForm = null; cardsLoad().form = null; cardsSave();
  if (!d) return;
  if (cardsUp.kind === "back") { cdAnswer(d, d.d === "ask" ? "To the reviewers for a rewrite." : "To the reviewers first, then to Anki."); return; }
  cdDecide(d);
  return false;
}

// ---- Deciding ----------------------------------------------------------------------------------------
function cdDecide(d) {
  const u = cardsUp, c = cdNow();
  cardsDecide(u.id, c.id, d);
  u.hist = u.hist.filter(x => x.c !== c.id); u.hist.push({c: c.id, i: u.i});
  // The card leaves the way it was decided, then the next one comes up.
  const next = () => {
    if (cardsUp !== u) return;
    cardsMoving = false;
    const dec = cardsDec(u.id), open = j => !dec[u.cards[j].id], js = u.cards.map((x, j) => j).filter(open), j = js.find(x => x > u.i);
    Object.assign(u, {shown: false, y: 0, step: true, end: !js.length, i: js.length ? (j === undefined ? js[0] : j) : u.i});
    route.keepScroll = true; render();
  };
  const el = LIVE_DOC && document.querySelector(".cdup .cdcard"), side = d.d === "cut" ? -1 : d.d === "keep" ? 1 : 0;
  if (!el || !el.animate || liveCalm()) { next(); return; }
  cardsMoving = true;
  el.animate([{transform: el.style.transform || "none", opacity: 1}, {transform: side ? `translateX(${side * 115}%) rotate(${side * 7}deg)` : "translateY(-46px) scale(.97)", opacity: 0}],
    {duration: 200, easing: "cubic-bezier(.4,0,.8,.5)", fill: "forwards"});
  setTimeout(next, 190);
}
function cdUndoLast() {
  const u = cardsUp, x = u.hist.pop();
  if (!x) return;
  const d = cardsDec(u.id)[x.c];
  Object.assign(u, {i: x.i, end: false, shown: false, y: 0, step: true});
  // An edit undone keeps its words for the next time Edit is opened on that card.
  if (d && (d.d === "edit" || d.d === "ask")) cardsLoad().form = cdFormFor(u.cards[x.i], d);
  cardsDecide(u.id, x.c, null);
}
function cardsApproved() {
  const u = cardsUp, dec = u ? cardsDec(u.id) : {}, cards = {};
  for (const c of u ? u.cards : []) if (dec[c.id]) cards[c.id] = dec[c.id];
  const ds = Object.values(cards).map(d => d.d);
  if (!ds.length) return;
  const back = ds.filter(d => d === "edit" || d === "ask").length, into = u.kind === "second" ? 0 : ds.filter(d => d === "keep").length;
  cardsSend(u.id, cards);
  cardsClose();
  showToast("Approved." + (into ? ` ${cdN(into)} for Anki.` : "") + (back ? ` ${cdN(back, "edit")} to the reviewers first.` : ""));
  route.keepScroll = true; render();
}
// A card back from the reviewers is answered at once; Undo holds it back while it shows.
function cdAnswer(d, msg) {
  const s = cardsSend(cardsUp.id, {[cdNow().id]: d}, true);
  cardsClose();
  showToast(msg, () => { if (!cardsTakeBack(s.id)) showToast("That's already on its way."); });
  setTimeout(() => cardsLetGo(s.id), 5200);
}

// ---- Taps -----------------------------------------------------------------------------------------------
function cardsDispatch(act, d) {
  if (act === "cardsopen") { cardsOpen(d.id); return false; }
  if (act === "cardsback") { cardsOpen(d.id, d.c); return false; }
  const u = cardsUp;
  if (!u || cardsMoving) return false;
  const s = LIVE_DOC && document.querySelector(".cdscroll");
  if (s) u.y = s.scrollTop;
  if (act === "cardsflip") { u.shown = !u.shown; if (!u.shown) u.y = 0; }
  else if (act === "cardskeep" || act === "cardscut") { cdDecide({d: act.slice(5), h: cdNow().h}); return false; }
  else if (act === "cardsundo") cdUndoLast();
  else if (act === "cardsstop") { if (u.cards.some(c => cardsDec(u.id)[c.id])) { u.end = true; u.y = 0; } else cardsClose(); }
  else if (act === "cardsmore") { const dec = cardsDec(u.id); Object.assign(u, {end: false, shown: false, y: 0, i: Math.max(0, u.cards.findIndex(c => !dec[c.id]))}); }
  else if (act === "cardsclose") cardsClose();
  else if (act === "cardsedit") {
    const c = cdNow(), f = cardsLoad().form;
    cardsForm = {...(f && f.id === u.id && f.c === c.id && f.h === c.h ? f : cdFormFor(c)), err: "", fresh: true};
  }
  else if (act === "cardsshut") { cardsForm = null; cardsLoad().form = null; cardsSave(); }
  else if (act === "cardshow") { cardsForm.how = d.k; cardsForm.err = ""; cdFormKeep(); }
  else if (act === "cardschip") {
    const a = cardsForm.ask.trim();
    cardsForm.ask = a.includes(d.k) ? a.replace(d.k, "").replace(/^[.\s]+/, "").replace(/\.\s*\./, ".").trim() : (a ? a.replace(/\.?$/, ". ") : "") + d.k;
    cardsForm.err = ""; cdFormKeep();
  }
  else if (act === "cardsblank" || act === "cardsbold") { cdWrap(act === "cardsblank"); return false; }
  else if (act === "cardssave") return cdFormSave();
  else if (act === "cardsmine") cdAnswer({d: "mine", h: cdNow().h}, cdNow().ask !== undefined ? "Keeping the old one." : "Keeping yours. It's on its way to Anki.");
  else if (act === "cardstheirs") cdAnswer({d: "theirs", h: cdNow().h}, "Using theirs. It's on its way to Anki.");
}
function cardsAfterRender() {
  if (!cardsUp) return;
  cardsUp.fresh = false; cardsUp.step = false;
  if (cardsForm) cardsForm.fresh = false;
  const s = LIVE_DOC && cardsUp.y && document.querySelector(".cdscroll");
  if (s) s.scrollTop = cardsUp.y;
}

// ---- Fingers: swipe right to keep, left to cut; hold to approve ----------------------------------------
// The app keeps one set of listeners on #app, since every redraw replaces what's in it.
const CD_FAR = 90, CD_HOLD = 850;
let cdDrag = null, cdDragged = false, cdHeld = null;
function cdDown(ev) {
  const t = ev.target;
  cdDragged = false;
  if (!cardsUp || cardsMoving || !t || !t.closest) return;
  const b = t.closest(".cdhold"), c = t.closest(".cdstack .cdcard");
  if (b) {
    if (cdHeld) return;   // a second finger never starts a hold of its own
    for (const x of b.children) x.textContent = "Keep holding";
    b.classList.add("on");
    // Drawn again under the finger, the button can't tell when it's let go: that isn't a hold.
    cdHeld = {b, t: setTimeout(() => { cdHeld = null; if (b.isConnected) cardsApproved(); }, CD_HOLD)};
  } else if (c && !cardsForm && !t.closest("details") && !cdDrag) cdDrag = {c, id: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, on: false};
}
function cdMove(ev) {
  if (cdHeld) {
    const r = cdHeld.b.getBoundingClientRect();
    if (ev.clientX < r.left - 12 || ev.clientX > r.right + 12 || ev.clientY < r.top - 24 || ev.clientY > r.bottom + 24) cdLetGo();
    return;
  }
  const g = cdDrag;
  if (!g || ev.pointerId !== g.id) return;
  const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
  if (!g.on) {
    if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { cdDrag = null; return; }
    if (Math.abs(dx) < 12) return;
    g.on = cdDragged = true;
    try { g.c.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  g.dx = dx;
  g.c.style.transform = `translateX(${dx}px) rotate(${dx * .025}deg)`;
  g.c.style.setProperty("--k", Math.max(0, Math.min(1, dx / CD_FAR)).toFixed(2));
  g.c.style.setProperty("--x", Math.max(0, Math.min(1, -dx / CD_FAR)).toFixed(2));
}
function cdLetGo() {
  if (!cdHeld) return;
  clearTimeout(cdHeld.t);
  for (const x of cdHeld.b.children) x.textContent = "Hold to approve";
  cdHeld.b.classList.remove("on"); cdHeld = null;
}
function cdUp(ev) {
  cdLetGo();
  const g = cdDrag;
  if (!g || ev.pointerId !== g.id) return;
  cdDrag = null;
  if (!g.on) return;
  setTimeout(() => { cdDragged = false; }, 80);
  if (ev.type === "pointerup" && Math.abs(g.dx) > CD_FAR && cardsUp && !cardsUp.end) { dispatch(g.dx > 0 ? "cardskeep" : "cardscut", {}); return; }
  const from = g.c.style.transform;
  g.c.style.transform = ""; g.c.style.removeProperty("--k"); g.c.style.removeProperty("--x");
  if (g.c.animate && !liveCalm()) g.c.animate([{transform: from}, {transform: "none"}], {duration: 240, easing: "cubic-bezier(.34,1.4,.64,1)"});
}
{
  const app = document.getElementById("app");
  for (const [type, fn] of [["pointerdown", cdDown], ["pointermove", cdMove], ["pointerup", cdUp], ["pointercancel", cdUp]]) app.addEventListener(type, fn);
  // The tap at the end of a swipe isn't a tap on the card.
  app.addEventListener("click", ev => { if (cdDragged) { cdDragged = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
  // Tapping Make a blank or Bold leaves the words picked out; holding the button never brings up the menu.
  app.addEventListener("mousedown", ev => { if (ev.target.closest && ev.target.closest(".cdtools button")) ev.preventDefault(); });
  app.addEventListener("contextmenu", ev => { if (ev.target.closest && ev.target.closest(".cdhold")) ev.preventDefault(); });
}
