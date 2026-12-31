"use strict";
// Cards in Study: new Anki cards from the PC, decided on the phone, approvals
// back. The sender is its real code (tools/agenda) with storage in memory; the
// PC is a few lines here. Full app only. Made-up cards.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {load, state, ROOT} = require("./harness");

const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const TOK = "p".repeat(43), PC = "c".repeat(43), SENDER = "https://gi-hub-agenda.lethalnifty.workers.dev";
const A = "p000000000a", B = "p000000000b", C = "p000000000c";

function kv() {
  const m = new Map([["auth", sha(TOK)], ["cards:pc", sha(PC)]]);
  return {m,
    async get(k, type) {
      if (!m.has(k)) return null;
      const v = m.get(k);
      if (type === "arrayBuffer") return typeof v === "string" ? new TextEncoder().encode(v).buffer : v.slice(0);
      return typeof v === "string" ? v : new TextDecoder().decode(v);
    },
    async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({prefix = ""} = {}) { return {keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({name}))}; }};
}
// The sender as the phone and the PC see it. c.block: what doesn't get through.
async function sender() {
  const {handle} = await mod("worker.mjs"), c = {env: {AGENDA: kv()}, calls: [], block: null, now: "2026-12-23T09:15"};
  c.fetch = async (url, init = {}) => {
    const what = (init.method || "GET") + " " + new URL(url).pathname;
    c.calls.push(what);
    if (c.block && c.block.test(what)) throw new TypeError("Load failed");
    return handle(new Request(url, init), c.env, Date.now());
  };
  c.pc = async (method, p, body) => {
    const r = await handle(new Request(SENDER + p, {method, headers: {Authorization: "Bearer " + PC}, body: body && JSON.stringify(body)}), c.env, +new Date(c.now));
    return r.status === 204 ? null : r.json();
  };
  // What the PC's sync does: the piles, then the list.
  c.send = async (piles, more = {}) => {
    for (const p of piles) await c.pc("PUT", "/cards/pile/" + p.id, p);
    const r = await c.pc("PUT", "/cards", {v: 1, at: "2026-12-23T09:15:00", way: {anki: 0, edits: 0, asks: 0}, done: null, problems: [], taken: [],
      piles: piles.map(({id, v, label, sub, kind, cards}) => ({id, v, label, sub, kind, n: cards.length})), ...more});
    assert.deepEqual(r, {ok: true});
  };
  c.oks = async () => (await c.pc("GET", "/cards/ok")).oks;
  return c;
}
const card = (i, x = {}) => ({id: "k00" + i, h: "h" + i, text: `<b>Topic ${i}</b> has {{c1::fact ${i}::which?}}.`, extra: `Why ${i}.`, src: "Test Book, p. " + i, crops: [], ...x});
const pile = (id = A, cards = [card(1), card(2), card(3)], x = {}) => ({id, v: "v1", label: "Mayo Ch 1", sub: "p. 1 to 2", kind: "new", cards, crops: {}, ...x});
function phone(c, opts = {}) {
  const store = opts.store || new Map([["gi-alerts-v1", JSON.stringify({tok: TOK, key: "k"})]]);
  const p = load({store, fetch: c.fetch, today: "2026-12-23", ...opts});
  p.setNow("2026-12-23T10:00");
  p.pick = () => p.run("cardsPick(true)");
  p.flushed = () => p.run("cardsWork");
  p.dec = id => p.val(`cardsDec(${JSON.stringify(id)})`);
  p.left = id => p.val(`cardsLeft(${JSON.stringify(id)})`);
  p.text = () => p.html().replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  p.open = id => p.run(`cardsOpen(${JSON.stringify(id)})`);
  p.see = () => p.run(`studyTab = "c"; go({page: "study"})`);
  p.up = () => p.val("cardsUp && {id: cardsUp.id, i: cardsUp.i, end: cardsUp.end, shown: cardsUp.shown}");
  return p;
}
async function ready(piles = [pile()], more) {
  const c = await sender();
  await c.send(piles, more);
  const p = phone(c);
  await p.pick();
  p.see();
  return {c, p};
}

// ---- Writing a card on the phone -----------------------------------------------------------
test("a card reads simply in the edit box and saves back exactly as it was", async () => {
  const p = phone(await sender());
  const f = (fn, ...a) => p.val(`${fn}(${a.map(x => JSON.stringify(x)).join(",")})`);
  const t = "<b>Topic</b> is {{c1::a::which?}} with <i>H. pylori</i>.<br>Ratio {{c2::1:1::ratio?}}, pH &lt; 4 &amp; \"low\"";
  assert.equal(f("cardToPlain", t), "*Topic* is [a: which?] with _H. pylori_.\nRatio [1:1: ratio?], pH < 4 & \"low\"");
  assert.equal(f("cardFromPlain", f("cardToPlain", t), t), t);
  for (const x of [t, "{{c1::a}} and {{c1::b}} then {{c2::c}}", "A [1] footnote {{c1::x}}", "2 * 3 * 4 is {{c1::24}}", "{{c1::Note: x}}", "CO<sub>2</sub> {{c1::up}}",
    "a_b_c {{c1::x}}", "{{c1::x::is it: a or b?}}", "R&D {{c1::x}}", "&micro;g {{c3::x}}", "{{c1::<b>x</b>::y}}", "<strong>S</strong> {{c1::x}}", "* {{c1::x}}"]) {
    const e = f("cardEditText", x);
    assert.equal(f("cardEditBack", e.text, x, e.raw), f("cardClean", x), x);
  }
  assert.equal(f("cardEditText", "CO<sub>2</sub> {{c1::up}}").raw, true);
  assert.equal(f("cardEditText", t).raw, false);
});

test("a blank keeps its number, because its history in Anki hangs on it", async () => {
  const p = phone(await sender()), f = (s, was) => p.val(`cardFromPlain(${JSON.stringify(s)}, ${JSON.stringify(was)})`);
  const was = "{{c1::sodium::ion?}} and {{c2::glucose}} and {{c3::water}}";
  assert.equal(f("[Na: ion?] and [glucose] and [water]", was), "{{c1::Na::ion?}} and {{c2::glucose}} and {{c3::water}}");
  assert.equal(f("sodium and [glucose] and [water]", was), "sodium and {{c2::glucose}} and {{c3::water}}");
  assert.equal(f("[water] then [glucose]", was), "{{c3::water}} then {{c2::glucose}}");
  assert.equal(f("[sodium], [glucose], [water], [salt]", was), "{{c1::sodium}}, {{c2::glucose}}, {{c3::water}}, {{c4::salt}}");
  assert.equal(f("[new]", ""), "{{c1::new}}");
});

test("nothing in a card can run on the phone", async () => {
  const evil = `<img src=x onerror=alert(1)><script>bad()</script><b onclick="x()">T</b> {{c1::<a href="javascript:x">y</a>::h<svg/onload=x>}} <b>open`;
  const {p} = await ready([pile(A, [card(1, {text: evil, extra: evil, src: evil, flag: evil})])]);
  await p.open(A);
  p.click("cardsflip");
  assert.doesNotMatch(p.html(), /<img src=x|<script|onclick=|onerror=(?!alert\(1\)&gt;)|javascript:x"|<svg\/onload/);
  assert.equal(p.val(`cardClean("a <b>b")`), "a <b>b</b>");
  assert.equal(p.val(`cardClean("5 < 6 & 7 > 2 &lt; <3")`), "5 &lt; 6 &amp; 7 &gt; 2 &lt; &lt;3");
});

// ---- Piles in, decisions kept, approvals out ---------------------------------------------------
test("a pile comes down once and again only when the PC changed it", async () => {
  const {c, p} = await ready();
  const got = () => c.calls.filter(x => x.startsWith("GET /cards/pile/")).length;
  assert.equal(got(), 1);
  assert.deepEqual(p.left(A), ["k001", "k002", "k003"]);
  await p.pick();
  assert.equal(got(), 1);
  await c.send([pile(A, [card(1), card(2)], {v: "v2"})]);
  await p.pick();
  assert.equal(got(), 2);
  assert.deepEqual(p.left(A), ["k001", "k002"]);
});

test("an older copy still on its way out isn't taken for the new one", async () => {
  const {c, p} = await ready();
  await c.pc("PUT", "/cards", {v: 1, at: "x", way: {}, piles: [{id: A, v: "v2", label: "L", sub: "", kind: "new", n: 3}], taken: []});
  await p.pick();
  assert.deepEqual(p.left(A), ["k001", "k002", "k003"], "the copy it has still works");
  await c.pc("PUT", "/cards/pile/" + A, pile(A, [card(1)], {v: "v2"}));
  await p.pick();
  assert.deepEqual(p.left(A), ["k001"]);
});

test("decisions last through closing the app, and only for the words they were made on", async () => {
  const {c, p} = await ready();
  await p.open(A);
  p.click("cardskeep"); p.click("cardscut");
  const q = phone(c, {store: p.store});
  assert.deepEqual(q.dec(A), {k001: {d: "keep", h: "h1"}, k002: {d: "cut", h: "h2"}});
  await c.send([pile(A, [card(1), card(2, {h: "new"}), card(3)], {v: "v2"})]);
  await q.pick();
  assert.deepEqual(q.dec(A), {k001: {d: "keep", h: "h1"}});
  // A pile gone from the list for a moment (the PC still starting up) keeps its decisions.
  await c.send([]);
  await q.pick();
  await c.send([pile(A, [card(1), card(2), card(3)], {v: "v3"})]);
  await q.pick();
  assert.deepEqual(q.dec(A), {k001: {d: "keep", h: "h1"}});
});

test("approved with no signal, it goes once when there is one", async () => {
  const {c, p} = await ready();
  await p.open(A);
  p.click("cardskeep"); p.click("cardscut");
  c.block = /POST/;
  p.run("cardsUp.end = true; cardsApproved()");
  await p.flushed();
  assert.deepEqual(await c.oks(), []);
  assert.deepEqual(p.left(A), ["k003"], "decided cards leave the pile straight away");
  assert.match(p.text(), /1 card for Anki Waiting for a signal/);
  c.block = null;
  const q = phone(c, {store: p.store});
  await q.pick(); await q.flushed();
  await q.pick(); await q.flushed();
  const oks = await c.oks();
  assert.equal(oks.length, 1);
  assert.match(oks[0].id, /^k[a-z0-9]{10}$/);
  assert.deepEqual([oks[0].pile, oks[0].v, oks[0].cards], [A, "v1", {k001: {d: "keep", h: "h1"}, k002: {d: "cut", h: "h2"}}]);
  assert.equal(c.calls.filter(x => x === "POST /cards/ok").length, 2, "one that failed, one that went");
});

test("cards the PC skipped come back undecided, the rest don't", async () => {
  const {c, p} = await ready();
  await p.open(A);
  p.click("cardskeep"); p.click("cardskeep"); p.click("cardskeep");
  p.run("cardsApproved()"); await p.flushed();
  assert.deepEqual(p.left(A), []);
  const [ok] = await c.oks();
  // Taken, but the new pile hasn't reached the phone: nothing flashes back.
  await c.pc("PUT", "/cards", {v: 1, at: "x", way: {anki: 2}, piles: [{id: A, v: "v2", label: "L", sub: "", kind: "new", n: 1}], taken: [ok.id]});
  await p.pick();
  assert.deepEqual(p.left(A), []);
  await c.send([pile(A, [card(2, {h: "changed"})], {v: "v2"})], {taken: [ok.id], way: {anki: 2, edits: 0, asks: 0}});
  await p.pick();
  assert.deepEqual(p.left(A), ["k002"]);
  assert.deepEqual(p.dec(A), {});
  assert.deepEqual(p.val("cardsWay()"), {anki: 2, edits: 0, asks: 0, quiz: 0, held: 0}, "not counted twice");
});

test("a pile you're in the middle of isn't swapped under you", async () => {
  const {c, p} = await ready();
  const again = pile(A, [card(3)], {v: "v2"});
  await c.send([again]);
  const work = p.pick();
  await p.open(A);
  await work;
  assert.deepEqual(p.left(A), ["k001", "k002", "k003"]);
  p.click("cardskeep");
  p.click("cardsclose");
  assert.deepEqual(p.left(A), ["k003"], "the new one is there once you're out");
});

test("an approval the sender can't read gives your decisions back", async () => {
  const {c, p} = await ready();
  await p.open(A);
  p.click("cardskeep");
  const real = c.fetch;
  p.ctx.fetch = async (u, i = {}) => (i.method === "POST" ? new Response("{}", {status: 400}) : real(u, i));
  p.run("cardsApproved()"); await p.flushed();
  assert.deepEqual(p.dec(A), {k001: {d: "keep", h: "h1"}});
  assert.deepEqual(p.left(A), ["k001", "k002", "k003"]);
});

// ---- The screens ----------------------------------------------------------------------------------------
test("Cards is in the switch once the PC has sent a list, with how many wait", async () => {
  const c = await sender(), p = phone(c);
  p.run(`go({page: "study"})`);
  assert.doesNotMatch(p.html(), /data-tab="c"/);
  await p.pick(); p.run("render()");
  assert.doesNotMatch(p.html(), /data-tab="c"/);
  await c.send([pile(), pile(B, [card(4)], {kind: "second", label: "Mayo Ch 7", sub: "p. 83 to 95"})]);
  await p.pick(); p.run("render()");
  assert.match(p.html(), /data-tab="c"[^>]*>Cards<span class="cdn">4<\/span>/);
  p.click("studytab", {tab: "c"});
  const t = p.text();
  assert.match(t, /To check 3 Mayo Ch 1 3 cards, p\. 1 to 2 Both reviewers have checked these/);
  assert.match(t, /1 Mayo Ch 7 1 card, p\. 83 to 95 A second look at a card you already have/);
  assert.doesNotMatch(t, /Tonight's|On their way/);
});

test("nothing to check says so", async () => {
  const {p} = await ready([]);
  assert.match(p.text(), /Nothing to check/);
  assert.match(p.html(), /data-tab="c"[^>]*>Cards</);
});

test("the answer isn't on the screen until you ask for it", async () => {
  const {p} = await ready([pile(A, [card(1, {crops: ["p1"], low: true, flag: "From the quiz."})], {crops: {p1: {p: 1, b: "QUJD", w: 600, h: 300}}})]);
  await p.open(A);
  assert.doesNotMatch(p.html(), /fact 1|Why 1|QUJD/);
  assert.match(p.html(), /<span class="cz">which\?<\/span>/);
  assert.match(p.text(), /Done for now 1 of 1/); assert.match(p.text(), /Lower yield/);
  p.click("cardsflip");
  assert.match(p.html(), /<span class="cz on">fact 1<\/span>/);
  assert.match(p.html(), /src="data:image\/jpeg;base64,QUJD"/);
  assert.match(p.text(), /Why 1\. Test Book, p\. 1/); assert.match(p.text(), /From the quiz\./);
});

test("a card the Study questions ask about says so in words", async () => {
  const {p} = await ready([pile(A, [card(1, {flag: "GI Hub quiz c7-08."}), card(2, {flag: "Withdrawn drug. GI Hub quiz c7-12."})])]);
  await p.open(A);
  assert.match(p.text(), /On your quiz/);
  p.click("cardsflip");
  assert.doesNotMatch(p.text(), /c7-08|Note/);
  p.click("cardskeep"); p.click("cardsflip");
  assert.match(p.text(), /On your quiz .*Note Withdrawn drug\. /);
  assert.doesNotMatch(p.text(), /c7-12/);
});

test("keep, cut, undo, and the end says what happens to each", async () => {
  const {p} = await ready();
  await p.open(A);
  p.click("cardskeep");
  assert.match(p.text(), /2 of 3/);
  p.click("cardscut"); p.click("cardsundo");
  assert.match(p.text(), /2 of 3/); assert.deepEqual(Object.keys(p.dec(A)), ["k001"]);
  p.click("cardscut"); p.click("cardsstop");
  const t = p.text();
  assert.match(t, /2 decided, 1 to go/);
  assert.match(t, /1 Kept Into Anki the next time it's open on your PC/); assert.match(t, /1 Cut Never goes in/); assert.match(t, /1 Not looked at Still here next time/);
  assert.match(p.html(), /class="cdhold"/);
  p.click("cardsmore");
  assert.match(p.text(), /3 of 3/);
  p.click("cardskeep");
  assert.match(p.text(), /That's all 3/);
});

test("each kind of pile says the right thing", async () => {
  const fix = card(1, {was: {text: "<b>Old</b> {{c1::front}}", extra: "Old line."}, flag: "The blank gave it away."});
  const {p} = await ready([pile(A, [fix, card(2)], {label: "Card fixes, Dec 9", sub: ""}), pile(B, [card(1), card(2), card(3)], {kind: "second"}),
    pile(C, [card(1, {why: "Anki already has a card with these words."})], {kind: "stuck"})]);
  await p.open(A);
  assert.match(p.text(), /Fix to a card you have/); assert.match(p.text(), /Leave it Edit Use the fix/);
  p.click("cardsflip");
  assert.match(p.text(), /In Anki now Old front Old line\. Why change it The blank gave it away\./);
  p.click("cardskeep");
  assert.match(p.text(), /Cut Edit Keep/);
  p.click("cardsclose");
  await p.open(B);
  assert.match(p.text(), /Suspend Edit Keep/);
  p.click("cardskeep"); p.click("cardscut"); p.click("cardsstop");
  assert.match(p.text(), /1 Kept Stays in Anki as it is/); assert.match(p.text(), /1 Suspended Stays in Anki but stops coming up/);
  p.click("cardsclose");
  assert.match(p.text(), /Anki wouldn't take this one/);
  await p.open(C);
  assert.match(p.text(), /Anki already has a card with these words\./); assert.match(p.text(), /Cut Edit Try again/);
});

test("fixing a card yourself, and asking for a rewrite", async () => {
  const {c, p} = await ready();
  await p.open(A);
  p.click("cardsedit");
  assert.match(p.html(), /<textarea[^>]*data-cdf="text"[^>]*>\*Topic 1\* has \[fact 1: which\?\]\.<\/textarea>/);
  const type = (f, v) => p.fire("input", {dataset: {cdf: f}, value: v});
  type("text", "*Topic 1* has no blank");
  p.click("cardssave");
  assert.match(p.text(), /Add at least one blank/); assert.deepEqual(p.dec(A), {});
  // Half typed when iOS closes the app: the words are still there.
  const q = phone(c, {store: p.store});
  q.see(); await q.open(A); await q.flushed(); await q.open(A); q.click("cardsedit");
  assert.match(q.html(), /\*Topic 1\* has no blank<\/textarea>/);
  type("text", "*Topic 1* has [a better fact: which?]."); type("extra", "Because < 4.");
  p.click("cardssave");
  assert.deepEqual(p.dec(A), {k001: {d: "edit", h: "h1", text: "<b>Topic 1</b> has {{c1::a better fact::which?}}.", extra: "Because &lt; 4."}});
  assert.match(p.text(), /2 of 3/);
  p.click("cardsedit"); p.click("cardssave");
  assert.equal(Object.keys(p.dec(A)).length, 1, "saved with nothing changed: no edit");
  p.click("cardsedit"); p.click("cardshow", {k: "ask"}); p.click("cardssave");
  assert.match(p.text(), /Say what's wrong first/);
  p.click("cardschip", {k: "Reads badly"}); p.click("cardssave");
  assert.deepEqual(p.dec(A).k002, {d: "ask", h: "h2", why: "Reads badly"});
  p.click("cardsstop");
  assert.match(p.text(), /2 Edited To the reviewers on your PC first/);
  p.run("cardsApproved()"); await p.flushed();
  assert.match(p.text(), /Approved\. 2 edits to the reviewers first\./);
  assert.match(p.text(), /1 edit with the reviewers/); assert.match(p.text(), /1 rewrite with the reviewers/);
  assert.deepEqual((await c.oks())[0].cards.k002, {d: "ask", h: "h2", why: "Reads badly"});
});

test("a card back from the reviewers: theirs beside yours, and you pick", async () => {
  const back = pile(B, [card(1, {why: "The page says 100, not 200.", theirs: {text: "<b>Topic 1</b> is {{c1::100}}.", extra: "New back."}}),
    card(2, {ask: "Reads badly", why: "Shorter.", theirs: {text: "<b>Topic 2</b> rewritten {{c1::x}}.", extra: "Why 2."}})], {kind: "back"});
  const {c, p} = await ready([back]);
  assert.match(p.text(), /Back from the reviewers Topic 1 The page says 100, not 200\. Topic 2 The rewrite you asked for/);
  assert.match(p.html(), /Cards<span class="cdn">2<\/span>/);
  await p.run(`dispatch("cardsback", {id: "${B}", c: "k001"})`); await p.run("cardsOpening");
  assert.match(p.text(), /Your version Topic 1 has fact 1 \. Why 1\. They suggest Topic 1 is 100 \. New back\. Why The page says 100, not 200\./);
  assert.match(p.text(), /Keep mine Use theirs/);
  p.click("cardstheirs");
  assert.deepEqual(p.left(B), ["k002"]);
  assert.match(p.text(), /Using theirs/);
  await p.flushed();
  assert.deepEqual(await c.oks(), [], "not sent while Undo shows");
  p.run("toast.undo()"); p.run("render()");
  assert.deepEqual(p.left(B), ["k001", "k002"]);
  await p.run(`dispatch("cardsback", {id: "${B}", c: "k002"})`); await p.run("cardsOpening");
  assert.match(p.text(), /The card before .* Their rewrite .* You asked Reads badly/); assert.match(p.text(), /Keep the old one Use theirs/);
  p.click("cardsmine");
  p.run("cardsLetGo()"); await p.flushed();
  assert.deepEqual((await c.oks()).map(o => o.cards), [{k002: {d: "mine", h: "h2"}}]);
});

test("an answer goes at once when the app is put away: Undo is moot by then", async () => {
  const {c, p} = await ready([pile(B, [card(1, {why: "W", theirs: {text: "{{c1::T}}", extra: ""}})], {kind: "back"})]);
  await p.run(`dispatch("cardsback", {id: "${B}", c: "k001"})`); await p.run("cardsOpening");
  p.click("cardstheirs");
  assert.match(require("node:fs").readFileSync(path.join(ROOT, "app.js"), "utf8"), /=== "hidden"\) \{ hiddenAt = Date\.now\(\); if \(!FELLOWS\) cardsLetGo\(\); return; \}/);
  p.run("cardsLetGo()"); await p.flushed();
  assert.equal((await c.oks()).length, 1);
});

test("Undo after the answer has gone says so, and the answer stands", async () => {
  for (const settled of [true, false]) {
    const {c, p} = await ready([pile(B, [card(1, {why: "W", theirs: {text: "{{c1::T}}", extra: ""}})], {kind: "back"})]);
    await p.run(`dispatch("cardsback", {id: "${B}", c: "k001"})`); await p.run("cardsOpening");
    p.click("cardstheirs");
    p.run("cardsLetGo()");
    if (settled) await p.flushed(); else await new Promise(r => setImmediate(r));   // or still on its way out
    p.click("undo");
    assert.match(p.text(), /That's already on its way\./, settled ? "gone" : "going");
    await p.flushed();
    assert.equal((await c.oks()).length, 1);
    assert.deepEqual(p.left(B), []);
  }
});

// A finger on the hold button, as the browser reports it; there: is it still on the screen?
const finger = (p, id, type, there = true) => {
  const b = p.ctx.__hold = p.ctx.__hold || {children: [{}, {}], classList: {add() {}, remove() {}}};
  b.isConnected = there;
  p.fire(type, {closest: s => (s === ".cdhold" ? b : null)});
};
test("only one full hold approves: not two quick taps, and not a button that has gone", async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const {p} = await ready();
  await p.open(A);
  for (let i = 0; i < 3; i++) p.click("cardskeep");
  assert.equal(p.up().end, true);
  finger(p, 1, "pointerdown"); finger(p, 2, "pointerdown"); finger(p, 1, "pointerup"); finger(p, 2, "pointerup");
  await wait(950);
  assert.equal(p.val("cardsLoad().sent.length"), 0, "two fingers, both up at once");
  finger(p, 1, "pointerdown"); finger(p, 1, "pointerdown", false);
  await wait(950);
  assert.equal(p.val("cardsLoad().sent.length"), 0, "the screen was drawn again under the finger");
  finger(p, 1, "pointerdown");
  await wait(950);
  assert.equal(p.val("cardsLoad().sent.length"), 1, "a full hold");
});

test("with no signal the page blames the signal, not the PC", async () => {
  const {c, p} = await ready();
  p.setNow("2026-12-23T15:00"); c.block = /./;
  await p.pick(); p.run("render()");
  assert.match(p.text(), /Last updated 5 hours ago\. It updates by itself when there's a signal\./);
  assert.doesNotMatch(p.text(), /Your PC|off or asleep/);
});

test("connected to another phone: it says so and how to fix it, and nothing is lost", async () => {
  const {c, p} = await ready();
  await p.open(A); p.click("cardskeep");
  p.click("cardsstop");
  c.env.AGENDA.m.set("auth", sha("another phone"));
  p.run("cardsApproved()"); await p.flushed(); await p.pick(); p.run("render()");
  assert.match(p.text(), /1 card for Anki Waiting until this phone is connected again\. Nothing is lost\./);
  assert.match(p.text(), /Reminders stopped reaching this phone, so cards can't come or go\. Turn them on again in Settings\./);
  assert.doesNotMatch(p.text(), /Your PC last|Last updated/);
});

test("with the sender turned off, Study is back to Tonight and Plan", async () => {
  const {p} = await ready();
  p.run("alertsKept.tok = null; render()");
  assert.doesNotMatch(p.html(), /data-tab="c"/);
  assert.match(p.html(), /class="on" data-action="studytab" data-tab="t"/);
});

test("neither is right: edit it once more", async () => {
  const {c, p} = await ready([pile(B, [card(1, {why: "W", theirs: {text: "{{c1::T}}", extra: ""}})], {kind: "back"})]);
  await p.run(`dispatch("cardsback", {id: "${B}", c: "k001"})`); await p.run("cardsOpening");
  p.click("cardsedit");
  p.fire("input", {dataset: {cdf: "text"}, value: "Third [try]"});
  p.click("cardssave");
  assert.equal(p.val("cardsUp"), null);
  assert.match(p.text(), /To the reviewers/);
  p.run("cardsLetGo()"); await p.flushed();
  assert.deepEqual((await c.oks())[0].cards, {k001: {d: "edit", h: "h1", text: "Third {{c1::try}}", extra: "Why 1."}});
});

test("what's on its way, what went in, what went wrong, and when the PC last looked", async () => {
  const {p} = await ready([], {way: {anki: 5, edits: 1, asks: 2}, done: {added: 12, changed: 1, paused: 0, at: "2026-12-23T07:05:00"}, problems: ["This card didn't go into Anki: X."]});
  const t = p.text();
  assert.match(t, /On their way This card didn't go into Anki: X\. Nothing else was held up\. 5 cards for Anki They go in the next time Anki is open on your PC/);
  assert.match(t, /1 edit with the reviewers/); assert.match(t, /2 rewrites with the reviewers/);
  assert.match(t, /13 cards went into Anki 12 added, 1 changed, today at 07:05\./);
  assert.match(t, /Your PC last checked in 45 minutes ago\. Week/);
  p.setNow("2026-12-23T15:00"); await p.pick(); p.run("render()");
  assert.match(p.text(), /Your PC last checked in 5 hours ago\. It may be off or asleep\./);
});

test("a pile not on the phone yet can't be opened, and says why", async () => {
  const c = await sender(), p = phone(c);
  await c.send([pile()]);
  c.block = /cards\/pile/;
  await p.pick(); p.see();
  assert.match(p.text(), /Not on this phone yet/);
  await p.open(A);
  assert.equal(p.val("cardsUp"), null);
  c.block = null;
  await p.pick(); p.run("render()");
  assert.match(p.text(), /Both reviewers have checked these/);
});

test("a pile the phone lost is fetched again", async () => {
  const {c, p} = await ready();
  await p.run("cardsFiles.keys().then(ks => Promise.all(ks.map(k => cardsFiles.del(k))))");
  await p.open(A);
  assert.equal(p.val("cardsUp"), null);
  await p.pick();
  await p.open(A);
  assert.deepEqual(p.up(), {id: A, i: 0, end: false, shown: false});
  assert.equal(c.calls.filter(x => x.startsWith("GET /cards/pile/")).length, 2);
});

test("nothing redraws over an open pile, and a tapped reminder closes it", async () => {
  const {p} = await ready();
  await p.open(A);
  assert.equal(p.run("quietRedraw()"), false);
  p.click("cardsedit");
  assert.equal(p.run("sheetsUp()"), 2);
  p.run(`appOpenFromLink("call")`);
  assert.equal(p.val("[cardsUp, cardsForm]").join(), ",");
});

test("the fellows' edition has none of it", () => {
  const p = load({edition: "fellows", store: new Map([["gi-alerts-v1", JSON.stringify({tok: TOK, key: "k"})], ["gi-cards-v1", JSON.stringify({list: {piles: []}})]])});
  p.run(`studyTab = "c"; go({page: "study"})`);
  assert.doesNotMatch(p.html(), /data-tab="c"|Nothing to check/);
});

// ---- Missed quiz questions -------------------------------------------------------------------
// The phone tells the PC which questions were missed; the PC says which have a
// card in Anki (in), one being made (on), or one that was cut (no).
const MISSED = "p0000000000";
const Q = (id, item, page) => ({id, item, page, q: `About p. ${page}?`, a: ["One", "Two"], marks: 2});
const QS = [Q("c3-01", "c3", 35), Q("c3-02", "c3", 36), Q("c3-03", "c3", 38), Q("c3-04", "c3", 41), Q("y23-01", "y1", 463), Q("y23-02", "y1", 464)];
const no = (d, got = 0) => ({ok: false, d, got}), yes = d => ({ok: true, d, got: 2});
// Six questions, all on pages read by 20 December; quiz: what the PC last said.
async function quizzed(qa, quiz = {in: [], on: [], no: []}, more = {}, piles = []) {
  const c = await sender();
  await c.send(piles, {...(quiz ? {quiz} : {}), ...more});
  const p = phone(c, {state: state({}, {study: {log: {"2026-12-20": 14}, q: {}, pauses: [], qa}})});
  p.run(`StudyQ.status = "ready"; StudyQ.list = studyqAccept({q: ${JSON.stringify(QS)}})`);
  p.told = async () => (await c.oks()).filter(o => o.pile === MISSED);
  return {c, p};
}
const picks = (p, n = 5) => p.val(`quizPick(getToday(), Store.state.study, ${n}).map(x => x.id)`);

test("every missed question the PC hasn't heard of goes to it, part marks too, one got right never", async () => {
  const {c, p} = await quizzed({"c3-01": no("2026-12-20"), "c3-02": no("2026-12-19", 1.5), "c3-03": yes("2026-12-20")});
  await p.pick(); await p.pick();
  const [o, ...rest] = await p.told();
  assert.equal(rest.length, 0);
  assert.match(o.id, /^k[a-z0-9]{10}$/);
  assert.deepEqual(o.cards, {"c3-01": {d: "missed", on: "2026-12-20"}, "c3-02": {d: "missed", on: "2026-12-19"}});
  // On its way: not sent again, however often GI Hub is opened.
  await p.pick(); await p.pick();
  assert.equal((await p.told()).length, 1);
  assert.equal(p.val(`cardsQuiz("c3-01")`), "on");
  assert.equal(p.val(`cardsQuiz("c3-03")`), "");
});

test("a question with a card in Anki, one being made, or one whose card was cut isn't sent", async () => {
  const d = "2026-12-20", {p} = await quizzed({"c3-01": no(d), "c3-02": no(d), "c3-03": no(d), "c3-04": no(d)}, {in: ["c3-01"], on: ["c3-02"], no: ["c3-03"]});
  await p.pick(); await p.pick();
  assert.deepEqual((await p.told()).map(o => Object.keys(o.cards)), [["c3-04"]]);
  assert.deepEqual(["c3-01", "c3-02", "c3-03", "c3-04"].map(i => p.val(`cardsQuiz("${i}")`)), ["in", "on", "no", "on"]);
});

test("a PC that doesn't ask for missed questions is never sent any, and nothing else changes", async () => {
  const {c, p} = await quizzed({"c3-01": no("2026-12-20")}, null);
  await p.pick(); await p.pick();
  assert.ok(!c.calls.includes("POST /cards/ok"));
  assert.equal(p.val(`cardsQuiz("c3-01")`), "");
  assert.ok(picks(p).includes("c3-01"));
});

test("closing the quiz tells the PC at once, so the card isn't a day later", async () => {
  const {c, p} = await quizzed({});
  await p.pick(); p.see();
  p.run(`Store.setFive(["c3-01", "c3-02"]); quizOpen("five", ["c3-01", "c3-02"], Infinity); render()`);
  p.run(`quizTurned = 0`); p.click("quizshow"); p.run(`quizTurned = 0`); p.click("quizmark", {id: "c3-01", ok: "0"});
  p.run(`quizTurned = 0`); p.click("quizshow"); p.run(`quizTurned = 0`); p.click("quizmark", {id: "c3-02", ok: "1"});
  await p.flushed();
  assert.equal((await p.told()).length, 0, "not while the finish still has its Undo");
  p.click("quizclose"); await p.flushed();
  assert.deepEqual((await p.told()).map(o => Object.keys(o.cards)), [["c3-01"]]);
});

test("a reminder's question marked missed waits out its Undo", async () => {
  const {p} = await quizzed({});
  await p.pick(); p.see();
  p.run(`quizUp = Object.assign(quizOne("c3-01"), {shown: true}); quizTurned = 0; render()`);
  p.click("quizmark", {id: "c3-01", ok: "0"}); await p.flushed();
  assert.equal(p.run("quizUp"), null);
  assert.equal((await p.told()).length, 0);
  p.click("undo"); await p.pick();
  assert.equal((await p.told()).length, 0, "undone: never missed");
  p.run(`quizTurned = 0`); p.click("quizmark", {id: "c3-01", ok: "0"}); await p.pick();
  assert.equal((await p.told()).length, 1);
});

test("with no signal the missed questions wait, and Cards says so", async () => {
  const {c, p} = await quizzed({"c3-01": no("2026-12-20"), "c3-02": no("2026-12-20")});
  await p.pick();
  c.block = /POST/;
  await p.pick(); p.see();
  assert.match(p.text(), /On their way 2 missed questions to become cards Waiting for a signal\. Nothing is lost\./);
  assert.doesNotMatch(p.text(), /for Anki/);
  c.block = null;
  await p.pick(); p.see();
  assert.equal((await p.told()).length, 1);
  assert.match(p.text(), /2 missed questions to become cards New cards come here for your OK, most often by the next evening\./);
});

test("once the PC has them, Cards counts the ones still to be written", async () => {
  const {c, p} = await quizzed({"c3-01": no("2026-12-20")});
  await p.pick(); await p.pick();
  const [o] = await p.told();
  await c.pc("DELETE", "/cards/ok/" + o.id);
  await c.send([], {quiz: {in: [], on: ["c3-01"], no: []}, way: {anki: 0, edits: 0, asks: 0, quiz: 1}, taken: [o.id]});
  await p.pick(); p.see();
  assert.deepEqual(p.val("cardsLoad().sent"), []);
  assert.match(p.text(), /On their way 1 missed question to become a card New cards come here for your OK, most often by the next evening\./);
  await p.pick();
  assert.equal((await p.told()).length, 0);
});

test("a missed question stops coming back once its card is in Anki, and only then", async () => {
  const d = "2026-12-15", qa = {"c3-01": no(d), "c3-02": no(d), "c3-03": no(d), "c3-04": yes(d), "y23-01": yes(d)};
  const {c, p} = await quizzed(qa, {in: ["c3-01", "c3-04"], on: ["c3-02"], no: ["c3-03"]});
  assert.ok(picks(p).includes("c3-01"), "before the PC has said anything");
  await p.pick();
  // Being made, or cut: still asked. Got right: its usual turn, card or not.
  assert.deepEqual(picks(p, 9).sort(), ["c3-02", "c3-03", "c3-04", "y23-01", "y23-02"]);
  assert.deepEqual(p.val("quizQuick(Store.state.study).map(x => x.id)").sort(), ["c3-02", "c3-03", "c3-04", "y23-01", "y23-02"]);
  // The one on a short night comes from the same list.
  assert.notEqual(p.val(`quizTonight({day: getToday(), from: 20, to: 21, short: true}, Store.state.study)[0].id`), "c3-01");
  await c.send([], {quiz: {in: ["c3-01", "c3-02", "c3-04"], on: [], no: ["c3-03"]}});
  await p.pick();
  assert.ok(!picks(p, 9).includes("c3-02"));
});

test("the finish says which missed questions have a card, and which get one", async () => {
  const d = "2026-12-23", {p} = await quizzed({"c3-01": no(d), "c3-02": no(d), "c3-03": no(d)}, {in: ["c3-01"], on: [], no: ["c3-03"]});
  await p.pick(); p.see();
  p.run(`Store.setFive(["c3-01", "c3-02", "c3-03"]); quizOpen("five", ["c3-01", "c3-02", "c3-03"], Infinity); render()`);
  assert.match(p.html(), /<span><span>About p\. 35\?<\/span><em>In Anki<\/em><\/span>/, "right under its question, however short");
  assert.match(p.text(), /Worth another look Mayo p\. 35 About p\. 35\? In Anki Mayo p\. 36 About p\. 36\? Card on its way Mayo p\. 38 About p\. 38\? /);
  p.run(`studySheet = {kind: "quizall", ids: ["c3-01", "c3-02", "c3-03"], title: "The quick questions"}; quizUp = null; render()`);
  assert.match(p.text(), /2 marks Mayo p\. 35 In Anki /);
  assert.match(p.text(), /2 marks Mayo p\. 36 Card on its way /);
  assert.match(p.text(), /2 marks Mayo p\. 38 One /);
});

test("a card for a missed question shows the question on its back", async () => {
  const cards = [card(1, {flag: "GI Hub quiz c3-01."}), card(2, {flag: "AGA differs. GI Hub quiz y23-02."}), card(3, {flag: "GI Hub quiz q7-01."})];
  const {p} = await quizzed({"c3-01": no("2026-12-20")}, {in: [], on: ["c3-01"], no: []}, {}, [pile(A, cards, {label: "Missed questions, Dec 31", sub: ""})]);
  await p.pick(); p.see(); await p.open(A);
  assert.match(p.text(), /You missed this/);
  assert.doesNotMatch(p.text(), /About p\. 35|GI Hub quiz/, "the question could give the answer away");
  p.click("cardsflip");
  assert.match(p.text(), /The question you missed About p\. 35\? /);
  p.run(`StudyQ.list.find(x => x.id === "c3-01").q = "Reflux. (a) First drug? (b) For how long?"; render()`);
  assert.match(p.html(), /<small>The question you missed<\/small><p>Reflux\.<\/p><ol class="qpt"><li><b>\(a\)<\/b><span>First drug\?<\/span><\/li>/, "in its parts, as in the quiz");
  p.click("cardskeep");
  assert.match(p.text(), /On your quiz/);
  p.click("cardsflip");
  assert.match(p.text(), /The question About p\. 464\? Note AGA differs\. /);
  p.click("cardskeep"); p.click("cardsflip");
  assert.match(p.text(), /On your quiz/);
  assert.doesNotMatch(p.text(), /GI Hub quiz|The question/);
});

test("cards saved before this open as they were", async () => {
  const c = await sender();
  await c.send([pile()]);
  const store = new Map([["gi-alerts-v1", JSON.stringify({tok: TOK, key: "k"})]]);
  const p = phone(c, {store});
  await p.pick();
  const kept = JSON.parse(store.get("gi-cards-v1"));
  delete kept.list.quiz;
  store.set("gi-cards-v1", JSON.stringify(kept));
  const again = phone(c, {store});
  assert.equal(again.val(`cardsQuiz("c3-01")`), "");
  again.see();
  assert.match(again.text(), /Mayo Ch 1 3 cards, p\. 1 to 2/);
});
