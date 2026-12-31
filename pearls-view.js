"use strict";
// Pearls on screen: the catch sheet (from the +), the Pearls page off Study,
// Study's Pearls card, a topic's pearls in Guides, and Send. Reads pearls.js,
// the store (app.js) and the guideline library (guides.js).

let pearlSheet = null, pearlSheetFresh = false, pearlsQ = "", pearlsError = null;
const pearlList = () => Store.state.pearls;
const pearlCount = n => `${n} pearl${n === 1 ? "" : "s"}`;
// Pearls go to the PC by themselves once its card tools ask for them.
// Until then, or with reminders off, Send makes a file to save to Drive.
const pearlsAuto = () => !FELLOWS && cardsPearlsOn();
const PEARL_AT = {in: "In Anki", on: "Card to check", got: "For Sunday", no: "", way: "On its way", "": "On its way"};
const pearlCarded = at => ["in", "on", "no"].includes(at);   // its card is written: what's here no longer changes it
const pearlsKeptBack = () => pearlList().filter(p => !cardsPearl(p) && pearlKept(p));
const pearlsNext = () => pearlList().filter(p => ["got", "way"].includes(cardsPearl(p)) || (!cardsPearl(p) && !pearlKept(p)));

// ---- The catch sheet ------------------------------------------------------------------------------
function pearlOpen(id) {
  const p = id && pearlList().find(x => x.id === id);
  pearlSheet = p ? {mode: "edit", id: p.id, t: p.t, who: p.who, topic: p.topic, d: p.d, sent: p.sent}
    : {mode: "new", t: "", who: "", topic: "", d: fmtDate(getToday()), sent: null};
  Object.assign(pearlSheet, {more: false, tq: "", err: null, at: p && pearlsAuto() ? cardsPearl(p) : ""});
  if (!p) draftsInto("pearl", pearlSheet);
  pearlSheetFresh = true;
}
// The chosen topic, then the topics the words point to (or, once Other topic
// is open, the ones the search finds). Tapping the chosen one clears it.
function pearlTopicsHTML() {
  const s = pearlSheet;
  if (!s) return "";
  const topics = Guides.data ? Guides.data.topics : [];
  const chip = (id, on) => `<button class="pick ghost${on ? " on" : ""}" data-action="pearltopic" data-id="${esc(id)}">${esc(pearlTopicName(id))}</button>`;
  const found = s.more && s.tq.trim() ? guidesSearch(topics, s.tq).slice(0, 6) : pearlTopicGuess(s.t, topics);
  return (s.topic ? chip(s.topic, true) : "") + found.filter(t => t.id !== s.topic).map(t => chip(t.id, false)).join("") +
    (!s.more && topics.length ? `<button class="pick ghost more" data-action="pearltopicmore">${ic("search", "sm")}Other topic</button>` : "");
}
// Names already used for pearls, newest first, then the Endo staff by
// surname, as the observation sheet asks for them; each person once.
function pearlWhoNames() {
  const out = [], seen = new Set();
  const add = n => { const k = (n || "").toLowerCase(); if (k && !seen.has(k)) { seen.add(k); out.push(n); } };
  for (const p of pearlsNewest(pearlList())) add(scopeBare(p.who));
  for (const st of Store.state.scopes.staff) if (!st.hidden) add(scopeSurname(st));
  return out;
}
function pearlWhoHTML() {
  const s = pearlSheet;
  if (!s) return "";
  const typed = s.who.trim().toLowerCase();
  return pearlWhoNames().filter(n => !typed || (n.toLowerCase().includes(typed) && n.toLowerCase() !== typed)).slice(0, 4)
    .map(n => `<button class="pick ghost" data-action="pearlwho" data-name="${esc(n)}">${esc(n)}</button>`).join("");
}
function pearlWarnHTML() {
  const s = pearlSheet;
  return s && pearlFlagged(s.t)
    ? `${ic("alert", "sm")}<span>This may hold a patient detail. Keep only the teaching point.` +
      (pearlsAuto() && !pearlCarded(s.at) ? ` Until then it stays on this phone.<button class="textbtn" data-action="pearlfine">It's fine, send it</button>` : "") + `</span>` : "";
}
function pearlSheetHTML() {
  const s = pearlSheet, fresh = pearlSheetFresh ? " fresh" : "", edit = s.mode === "edit", today = getToday();
  const title = edit ? "Edit pearl" : "Catch a pearl";
  const iso = fmtDate(today), yest = fmtDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
  const dchip = (d, label) => `<button class="pick ghost${s.d === d ? " on" : ""}" data-action="pearldate" data-date="${d}">${label}</button>`;
  const topics = Guides.data || s.topic
    ? `<div class="lbl mono">Topic</div>` + (s.more ? `<div class="qwrap slim">${ic("search")}<input id="pearltq" type="search" value="${esc(s.tq)}" ` +
        `data-pearl="tq" placeholder="Search topics" autocomplete="off" autocapitalize="off" aria-label="Search topics"></div>` : "") +
      `<div class="pickrow" id="pearltopics">${pearlTopicsHTML()}</div>` : "";
  return `<div class="scrim${fresh}" data-action="pearlclose"></div>` +
    `<div class="sheet pearlsheet${fresh}" role="dialog" aria-modal="true" aria-label="${title}">` +
    (plusOn ? plusHeadHTML("pearlclose") : `<div class="grab"></div><div class="shead"><b>${title}</b><button class="iconbtn" data-action="pearlclose" aria-label="Close">${ic("x")}</button></div>`) +
    (s.restored ? draftStripHTML("pearl", s.restored) : "") + `<p class="ssub">Teaching point only. No patient details.</p>` +
    `<section class="monitor capmon prlmon" aria-label="Say the pearl"><div class="monitor-in">` +
    `<div class="ov mono"><span id="pearlday">${pearlDay(s.d)}</span><span>Pearl</span></div>` +
    `<textarea id="pearlbox" class="capbox" rows="3" data-pearl="t" placeholder="What did they teach?" autocapitalize="sentences" ` +
    `aria-label="Say or type the pearl">${esc(s.t)}</textarea>` +
    `<div class="cap-f"><span class="cap-hint">${ic("mic", "sm")}<span>Tap the mic on your keyboard and say it.</span></span></div>` +
    `<div class="prl-warn" id="pearlwarn" role="status">${pearlWarnHTML()}</div></div></section>` + topics +
    `<label class="lbl mono">Who said it<input type="text" value="${esc(s.who)}" data-pearl="who" placeholder="Optional. Stays on this phone." ` +
    `autocomplete="off" autocapitalize="words"></label><div class="pickrow sugg" id="pearlwho">${pearlWhoHTML()}</div>` +
    `<label class="lbl mono">Date<input type="date" value="${esc(s.d)}" data-pearl="d"></label>` +
    `<div class="datechips">${dchip(iso, "Today")}${dchip(yest, "Yesterday")}</div>` +
    (edit && pearlsAuto() ? pearlAtHTML(s) : edit && s.sent ? `<p class="prl-sentnote">${ic("check", "sm")}<span>Sent ${pearlDay(s.sent)}</span>` +
      `<button class="textbtn" data-action="pearlunsend">Send again</button></p>` : "") +
    (edit && !pearlsAuto() && !s.sent && s.again ? `<p class="prl-sentnote">${ic("share", "sm")}<span>Goes out with the next send</span></p>` : "") +
    (s.err ? `<div class="err" role="alert">${esc(s.err)}</div>` : "") +
    `<div class="sactions">${edit ? `<button class="btn danger" data-action="pearldelete">Delete</button>` : ""}` +
    `<button class="btn primary" data-action="pearlsave">${edit ? "Save" : "Save pearl"}</button></div></div>`;
}
// What becomes of this pearl, or became of it.
function pearlAtHTML(s) {
  const say = {in: "Its card is in Anki. Changes here don't change it.", on: "Its card is written, for you to check in Study, Cards. Changes here don't change it.",
    no: "You cut its card, so it gets no other.", got: "It becomes a card Sunday night.", way: "It becomes a card Sunday night."}[s.at];
  return say ? `<p class="prl-sentnote">${ic(s.at === "in" ? "check" : "pearl", "sm")}<span>${say}</span></p>` : "";
}
function pearlSave() {
  const s = pearlSheet, t = s.t.trim(), was = s.mode === "edit" && pearlList().find(p => p.id === s.id);
  if (!t) { s.err = "Say or type the pearl first."; return; }
  const fields = {t: t.slice(0, PEARL_MAX), who: s.who.trim().slice(0, PEARL_WHO_MAX), topic: s.topic,
    d: PEARL_ISO.test(s.d) ? s.d : fmtDate(getToday()),
    fine: (pearlFlagged(t) && (s.fine || (was && was.fine && was.t === t))) || undefined};   // said of these words, not the next ones
  const auto = pearlsAuto(), stays = auto && !pearlCarded(s.at) && pearlKept(fields) ? ". It stays here: it may hold a patient detail." : "";
  if (s.mode === "new") {
    const id = Store.addPearl(fields);
    if (auto) { pearlsHeld.add(id); setTimeout(() => cardsLetGo(id), 5200); }
    showToast("Pearl saved" + stays, () => { const gone = !FELLOWS && cardsPearlGone(id); Store.removePearl(id); if (gone) cardsLetGo(gone); });
  } else {
    Store.updatePearl(s.id, {...fields, sent: s.sent});
    showToast("Pearl updated" + stays);
    // Kept here from now on: no card from the words the PC had, either.
    const gone = stays && cardsPearlGone(s.id);
    if (gone) cardsLetGo(gone); else if (auto) cardsFlush();
  }
  draftsLetGo("pearl", s);
  pearlSheet = null;
}
// Keeps the sheet in step with typing without a redraw (which would drop the
// keyboard): only the topic chips, the warning and the name suggestions change.
function pearlField(t) {
  const put = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
  if (t.id === "pearlsq") { pearlsQ = t.value; put("pearlslist", pearlsListHTML()); return true; }
  const f = t.dataset && t.dataset.pearl;
  if (!f || !pearlSheet) return false;
  pearlSheet[f] = t.value;
  if (f === "t" || f === "tq") put("pearltopics", pearlTopicsHTML());
  if (f === "t") put("pearlwarn", pearlWarnHTML());
  if (f === "who") put("pearlwho", pearlWhoHTML());
  if (f === "d" && PEARL_ISO.test(t.value)) put("pearlday", pearlDay(t.value));
  return true;
}
// The change event fires as a field loses focus, often to a chip being
// tapped: redrawing the chips then would swap that chip out mid-tap and lose
// the tap. So it only keeps the value.
function pearlFieldChange(t) {
  const f = t.dataset && t.dataset.pearl;
  if (!f || !pearlSheet) return false;
  pearlSheet[f] = t.value;
  if (f === "d" && PEARL_ISO.test(t.value)) { const el = document.getElementById("pearlday"); if (el) el.innerHTML = pearlDay(t.value); }
  return true;
}

// ---- The Pearls page --------------------------------------------------------------------------------
function pearlRowHTML(p, opts = {}) {
  const tp = opts.noTopic ? "" : pearlTopicName(p.topic), at = pearlsAuto() ? cardsPearl(p) : null;
  const st = at === null ? (p.sent ? ["Sent"] : ["To send", 1]) : !at && pearlKept(p) ? ["Check", 1] : [PEARL_AT[at]];
  return `<button class="prl" data-action="pearledit" data-id="${esc(p.id)}">` +
    `<span class="prl-top mono"><span>${pearlDay(p.d)}</span>${tp ? `<span class="prl-tp">${esc(tp)}</span>` : ""}` +
    (st[0] && `<span class="prl-st${st[1] ? " new" : ""}">${st[0]}</span>`) + `</span>` +
    `<span class="prl-t">${esc(p.t)}</span>` + (p.who ? `<span class="prl-who">${ic("user", "sm")}${esc(p.who)}</span>` : "") + `</button>`;
}
function pearlsListHTML() {
  const all = pearlList();
  if (!all.length) return `<div class="empty">No pearls yet. When staff teach something worth keeping, tap + and Catch a pearl.</div>`;
  const list = pearlsSearch(all, pearlsQ);
  return list.length ? list.map(p => pearlRowHTML(p)).join("") : `<div class="empty">No pearl matches. Try another word.</div>`;
}
function viewPearls() {
  const all = pearlList(), un = pearlsUnsent(all).length, auto = pearlsAuto(), next = auto ? pearlsNext().length : 0, kept = auto ? pearlsKeptBack().length : 0;
  const back = {study: "Study", guides: "Guides", week: "This week", endo: "Endo"}[route.from] || "Study";
  let h = `<header class="ph"><button class="back" data-action="back">${ic("back")}${back}</button>` +
    `<p class="eyebrow mono">Taught on the wards</p><h1 class="title">Pearls</h1>` +
    (all.length ? `<div class="ph-meta mono"><b>${all.length}</b> pearl${all.length === 1 ? "" : "s"}` +
      (auto ? next ? ` · <b>${next}</b> for Sunday` : "" : ` · <b>${un}</b> to send`) + `</div>` : "") + `</header>`;
  h += `<section class="card pad prl-send">` + (auto
    ? `<p class="prl-how">Pearls go to your PC by themselves. Sunday night they become cards, for you to check in Study, Cards.</p>` +
      (kept ? `<div class="prl-warn">${ic("alert", "sm")}<span>${pearlCount(kept)} may hold a patient detail, so ${kept === 1 ? "it stays" : "they stay"} on this phone. ` +
        `Open ${kept === 1 ? "it" : "one"} to fix it, or to send it as it is.</span></div>` : "")
    : un
    ? `<button class="btn primary" data-action="pearlssend">${ic("share")}Send ${pearlCount(un)}</button>` +
      `<p class="prl-how">Save the file to Drive › Fellowship › GI Anki › pearls. Sunday night they become cards, waiting for you in the GI Studio.</p>`
    : `<p class="prl-how">${all.length ? "All sent. New pearls wait here until you send them." : "Nothing to send yet."}</p>`) +
    (pearlsError ? `<div class="err" role="alert">${esc(pearlsError)}</div>` : "") +
    `<button class="btn" data-action="pearlnew">${ic("plus")}Catch a pearl</button></section>`;
  if (all.length) h += `<div class="qwrap">${ic("search")}<input id="pearlsq" type="search" placeholder="Search pearls" aria-label="Search pearls" ` +
    `autocomplete="off" autocapitalize="off" value="${esc(pearlsQ)}"></div>`;
  return h + `<div class="prl-list" id="pearlslist">${pearlsListHTML()}</div>`;
}

// ---- A topic's pearls in Guides ------------------------------------------------------
function pearlsTopicHTML(t) {
  const list = pearlsNewest(pearlList().filter(p => p.topic === t.id));
  return list.length ? `<div class="gt-sub mono">Your pearls</div><div class="prl-list in">${list.map(p => pearlRowHTML(p, {noTopic: true})).join("")}</div>` : "";
}

// ---- Send -------------------------------------------------------------------------------------------
// The unsent pearls go to the share sheet as a text file (Save to Files puts
// it in Drive for the cards night), or download where there's no share sheet.
// Only a finished hand-over marks them sent; Undo puts them back.
async function pearlsSend() {
  const list = pearlsUnsent(pearlList());
  if (!list.length) return;
  pearlsError = null;
  const risky = list.filter(p => pearlFlagged(p.t)).length;
  if (risky && !confirm(`${risky === 1 ? "One pearl" : risky + " pearls"} may hold a patient detail (a long number, an ID, or a name after Mr or Mrs). Send anyway?`)) return;
  const now = getToday(), text = pearlsSendText(list, now), name = pearlFileName(now), ids = list.map(p => p.id);
  let done = false;
  const file = typeof File === "function" && navigator.canShare ? new File([text], name, {type: "text/plain"}) : null;
  if (file && navigator.canShare({files: [file]})) {
    try { await navigator.share({files: [file], title: "GI Hub pearls"}); done = true; }
    catch (e) { if (!e || e.name !== "AbortError") pearlsError = "Couldn't share the pearls. Try again."; }
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], {type: "text/plain"}));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    done = true;
  }
  if (done) {
    Store.markPearlsSent(ids, fmtDate(now));
    showToast(`Sent ${pearlCount(ids.length)}`, () => Store.markPearlsSent(ids, null));
  }
  route.keepScroll = true; render();
}

// ---- Taps and after a redraw ---------------------------------------------------------------------------
// Returns false when it redraws by itself.
function pearlDispatch(act, d) {
  const s = pearlSheet;
  if (act === "pearlnew") { scopeSheet = null; scopePick = null; pearlOpen(null); }
  else if (act === "pearledit") pearlOpen(d.id);
  else if (act === "pearlclose") { draftsLetGo("pearl", pearlSheet); pearlSheet = null; }
  else if (act === "pearlsave" && s) pearlSave();
  else if (act === "pearldelete" && s) {
    // Before its card is written, the PC drops it too, once Undo is gone.
    const before = Store.pearlsSnapshot(), gone = !FELLOWS && cardsPearlGone(s.id);
    Store.removePearl(s.id); pearlSheet = null;
    showToast("Pearl deleted", () => { Store.restorePearls(before); if (!FELLOWS) { if (gone) cardsTakeBack(gone); cardsFlush(); } });
    if (gone) setTimeout(() => cardsLetGo(gone), 5200); }
  else if (act === "pearlfine" && s) { s.fine = true; pearlSave(); }
  else if (act === "pearltopic" && s) { s.topic = s.topic === d.id ? "" : d.id; s.more = false; s.tq = ""; }
  else if (act === "pearltopicmore" && s) { s.more = true; s.focusTq = true; }
  else if (act === "pearlwho" && s) s.who = d.name;
  else if (act === "pearldate" && s) s.d = d.date;
  else if (act === "pearlunsend" && s) { s.sent = null; s.again = true; }
  else if (act === "pearlsopen") { go({page: "pearls", from: route.page === "pearls" ? route.from : route.page}); return false; }
  else if (act === "pearlssend") { pearlsSend(); return false; }
  return true;
}
function pearlsAfterRender() {
  const s = pearlSheet, byId = id => document.getElementById && document.getElementById(id);
  // A new pearl opens with the keyboard up, one tap from the mic.
  if (s && (pearlSheetFresh || s.focusBox) && s.mode === "new") { s.focusBox = false; const box = byId("pearlbox"); if (box && box.focus) try { box.focus({preventScroll: true}); } catch (e) {} }
  if (s && s.focusTq) { s.focusTq = false; const q = byId("pearltq"); if (q && q.focus) try { q.focus({preventScroll: true}); } catch (e) {} }
  pearlSheetFresh = false;
  if (s) scopeGrow(byId("pearlbox"));
}
