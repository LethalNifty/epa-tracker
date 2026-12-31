"use strict";
// Pearls send themselves: each one goes to the PC by way of the sender, as an
// approval of a pile no batch can have, and the PC's list says how far it has
// come. The sender is its real code (cards-rig.js). Full app only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {state, ROOT} = require("./harness");
const {sender, card, pile, phone} = require("./cards-rig");

const PEARLS = "p0000000001", LIB = JSON.parse(fs.readFileSync(path.join(ROOT, "guides.json"), "utf8"));
const P = (id, d, t, extra = {}) => ({id, d, t, who: "", topic: "", sent: null, ts: d + "T15:00:00.000Z", ...extra});
const NONE = {got: {}, in: [], on: [], no: []};

const later = p => p.setNow("2026-12-23T11:00");

// A phone whose PC takes pearls (pearls: null, one with older card tools).
async function pearly(list = [], pearls = NONE, piles = []) {
  const c = await sender(), pc = pearls && {...pearls, got: {...pearls.got}};
  await c.send(piles, pc ? {pearls: pc} : {});
  const p = phone(c, {state: state({}, {pearls: list})});
  p.run(`guidesAccept(${JSON.stringify(LIB)})`);
  let min = 0;
  const on = () => { min += 3; p.setNow(`2026-12-23T10:${String(min).padStart(2, "0")}`); };
  p.told = async () => (await c.oks()).filter(o => o.pile === PEARLS);
  p.words = async () => (await p.told()).flatMap(o => Object.values(o.cards)).map(x => x.d === "gone" ? "gone" : x.text);
  p.field = (f, v) => p.run(`pearlField({dataset: {pearl: ${JSON.stringify(f)}}, value: ${JSON.stringify(v)}})`);
  p.say = (t, more = {}) => {
    on(); p.click("pearlnew");
    for (const [f, v] of Object.entries({t, ...more})) p.field(f, v);
    p.click("pearlsave");
    return p.saved().pearls.at(-1).id;
  };
  p.edit = (id, t) => { on(); p.click("pearledit", {id}); p.field("t", t); p.click("pearlsave"); };
  // Its Undo has gone, or GI Hub was put away.
  p.gone = async () => { p.run("cardsLetGo()"); await p.flushed(); };
  p.look = async () => { on(); await p.pick(); await p.flushed(); };
  p.page = () => { p.run(`go({page: "pearls", from: "study"})`); return p.text(); };
  // The PC's next sync: takes what waits and says what it has.
  p.sync = async () => {
    const oks = await p.told();
    for (const o of oks.sort((a, b) => Object.values(a.cards)[0].t - Object.values(b.cards)[0].t)) {
      for (const [i, x] of Object.entries(o.cards)) if (x.d === "gone") delete pc.got[i]; else pc.got[i] = x.h;
      await c.pc("DELETE", "/cards/ok/" + o.id);
    }
    await c.send(piles, {pearls: pc, taken: oks.map(o => o.id)});
    await p.look();
  };
  await p.look();
  return {c, p, pc};
}

test("a pearl goes to the PC by itself once its Undo is gone: words, topic and day, never who said it", async () => {
  const {p} = await pearly(), id = p.say("  Ceftriaxone for every variceal bleed ", {who: "Alfa", topic: "variceal-bleeding", d: "2026-12-22"});
  await p.look();
  assert.deepEqual(await p.told(), [], "not while Undo shows, even if GI Hub looks for cards then");
  await p.gone();
  const [o, ...rest] = await p.told();
  assert.equal(rest.length, 0);
  assert.match(o.id, /^k[a-z0-9]{10}$/);
  const {t, h, ...x} = o.cards[id];
  assert.deepEqual(Object.keys(o.cards), [id]);
  assert.deepEqual(x, {d: "pearl", on: "2026-12-22", topic: p.val(`pearlTopicName("variceal-bleeding")`), text: "Ceftriaxone for every variceal bleed"});
  assert.ok(t > 1.7e12 && h.length > 3);
  assert.doesNotMatch(JSON.stringify(o), /Alfa/);
  assert.equal(p.saved().pearls[0].sent, "2026-12-23");
  // On its way: not again, however often GI Hub is opened.
  await p.look(); await p.look(); await p.gone();
  assert.equal((await p.told()).length, 1);
});

test("Undo takes a pearl back before it goes, and one put away too soon is told to the PC as deleted", async () => {
  const {p} = await pearly();
  p.say("A slip"); p.click("undo"); await p.gone(); await p.look();
  assert.deepEqual(await p.told(), []);
  p.say("Gone already"); await p.gone(); p.click("undo"); await p.flushed();
  assert.deepEqual((await p.words()).sort(), ["Gone already", "gone"]);
  assert.deepEqual(p.saved().pearls, []);
});

test("with no signal a pearl waits on the phone, says so, and goes by itself later", async () => {
  const {c, p} = await pearly();
  c.block = /POST/;
  p.say("Biopsy the bulb"); await p.gone();
  assert.equal(p.saved().pearls[0].sent, null);
  assert.match(p.page(), /Biopsy the bulb/); assert.match(p.text(), /On its way/);
  assert.doesNotMatch(p.text(), /To send|Send 1 pearl/);
  c.block = null;
  await p.look();
  assert.deepEqual(await p.words(), ["Biopsy the bulb"]);
});

test("a pearl says how far it has come: on its way, for Sunday, a card to check, in Anki", async () => {
  const {p, pc} = await pearly(), id = p.say("Biopsy the bulb");
  const where = () => (/<span class="prl-st[^"]*">([^<]*)<\/span>/.exec((p.page(), p.html())) || ["", ""])[1];
  assert.equal(where(), "On its way");
  await p.gone(); assert.equal(where(), "On its way");
  await p.sync(); assert.equal(where(), "For Sunday");
  assert.match(p.text(), /1 pearl · 1 for Sunday/);
  assert.deepEqual(p.val("cardsLoad().sent"), [], "nothing left behind once the PC has it");
  pc.got = {}; pc.on = [id];
  await p.sync(); assert.equal(where(), "Card to check");
  pc.on = []; pc.in = [id];
  await p.sync(); assert.equal(where(), "In Anki");
  pc.in = []; pc.no = [id];   // you cut its card
  await p.sync(); assert.equal(where(), "");
  assert.deepEqual(await p.told(), []);
});

test("changed before its card is written, a pearl goes again with the new words", async () => {
  const {p} = await pearly(), id = p.say("Albumin day 1");
  await p.gone();
  p.edit(id, "Albumin day 1 and 3"); await p.flushed();
  assert.deepEqual((await p.words()).sort(), ["Albumin day 1", "Albumin day 1 and 3"]);
  const ts = (await p.told()).map(o => o.cards[id]).sort((a, b) => a.t - b.t);
  assert.equal(ts[1].text, "Albumin day 1 and 3", "the later one is the newer words");
  await p.sync();
  assert.match(p.page(), /For Sunday/);
  // A new date or topic is a change too; who said it isn't.
  p.click("pearledit", {id}); p.field("who", "Bravo"); p.click("pearlsave"); await p.look();
  assert.deepEqual(await p.told(), []);
  p.click("pearledit", {id}); p.field("d", "2026-12-20"); p.click("pearlsave"); await p.look();
  assert.equal((await p.told())[0].cards[id].on, "2026-12-20");
});

test("once its card is written, changing or deleting a pearl changes only the phone", async () => {
  const {p} = await pearly([P("pa", "2026-12-20", "One"), P("pb", "2026-12-20", "Two"), P("pc", "2026-12-20", "Three")], {got: {}, in: ["pa"], on: ["pb"], no: ["pc"]});
  for (const id of ["pa", "pb", "pc"]) p.edit(id, "Changed " + id);
  await p.look();
  p.click("pearledit", {id: "pa"});
  assert.match(p.text(), /Its card is in Anki\. Changes here don't change it\./);
  assert.doesNotMatch(p.text(), /Send again/);
  p.click("pearldelete"); await p.gone(); await p.look();
  assert.deepEqual(await p.told(), []);
  p.edit("pc", "Mr. Smith had it"); await p.look();   // its card was cut: nothing goes either way
  assert.doesNotMatch(p.text(), /It stays here/);
  assert.deepEqual(await p.told(), []);
});

test("changed while it's being sent, a pearl isn't marked sent, and its new words follow", async () => {
  const {p} = await pearly(), id = p.say("Old words");
  p.run(`var went = [], real = alertsAsk;
    alertsAsk = async (m, u, body) => { if (m === "POST") { went.push(body.cards["${id}"].text); if (went.length === 1) Store.updatePearl("${id}", {t: "New words"}); } return real(m, u, body); };`);
  await p.gone();
  assert.deepEqual([p.val("went"), p.saved().pearls[0].sent], [["Old words"], null]);
  await p.look();
  assert.deepEqual([p.val("went"), p.saved().pearls[0].sent], [["Old words", "New words"], "2026-12-23"]);
});

test("a long list goes a hundred at a time", async () => {
  const {p} = await pearly(Array.from({length: 130}, (_, i) => P("p" + String(i).padStart(3, "0"), "2026-11-" + String(1 + i % 28).padStart(2, "0"), "Pearl " + i)));
  await p.look();
  assert.deepEqual((await p.told()).map(o => Object.keys(o.cards).length).sort((a, b) => a - b), [30, 100]);
});

test("deleted before its card is written, the PC drops it; Undo keeps it", async () => {
  const {p} = await pearly(), id = p.say("Three litres of water");
  await p.gone(); await p.sync();
  p.click("pearledit", {id}); p.click("pearldelete"); await p.look();
  assert.deepEqual(await p.told(), [], "not while Undo shows");
  p.click("undo"); await p.gone(); await p.look();
  assert.deepEqual(await p.told(), []);
  assert.match(p.page(), /For Sunday/);
  p.click("pearledit", {id}); p.click("pearldelete"); await p.gone();
  const [o] = await p.told();
  assert.equal(o.cards[id].d, "gone"); assert.ok(o.cards[id].t > 1.7e12);
  // Undone after that: it goes again.
  p.click("undo"); await p.look();
  assert.deepEqual((await p.words()).sort(), ["Three litres of water", "gone"]);
});

test("a pearl deleted before it ever left never leaves", async () => {
  const {c, p} = await pearly();
  p.run("alertsGone = true");
  const id = p.say("Not for anyone"); await p.gone();
  p.click("pearledit", {id}); p.click("pearldelete"); await p.gone();
  p.run("alertsGone = false");
  await p.look();
  assert.deepEqual(await p.told(), []);
  assert.doesNotMatch(JSON.stringify([...c.env.AGENDA.m.values()].map(String)), /Not for anyone/);
});

test("one that may hold a patient detail stays on the phone until you fix it or say it's fine", async () => {
  const {p} = await pearly(), a = p.say("Mr. Smith had SBP"), b = p.say("Phone 204 555 0199 for the lab"), c = p.say("Biopsy the bulb");
  await p.gone();
  assert.deepEqual(await p.words(), ["Biopsy the bulb"]);
  assert.match(p.page(), /2 pearls may hold a patient detail, so they stay on this phone\./);
  assert.match(p.text(), /Check/);
  p.run(`studyTab = "t"; go({page: "study"})`);
  assert.match(p.text(), /Pearls 2 to check/);
  // Fixed: it goes.
  p.edit(a, "SBP needs albumin"); await p.flushed();
  assert.deepEqual((await p.words()).sort(), ["Biopsy the bulb", "SBP needs albumin"]);
  // Said to be fine: it goes, as it is.
  p.click("pearledit", {id: b}); p.click("pearlfine"); await p.look();
  assert.equal((await p.words()).length, 3);
  assert.doesNotMatch(p.page(), /patient detail/);
  assert.deepEqual(p.val("pearlsClean(Store.state.pearls).filter(x => x.fine).map(x => x.id)"), [b], "kept when GI Hub is opened again");
  // Said for those words only.
  p.edit(b, "Phone 204 555 0123 for the lab"); await p.look();
  assert.doesNotMatch(JSON.stringify(await p.told()), /0123/);
  assert.match(p.page(), /1 pearl may hold a patient detail, so it stays on this phone\./);
  assert.ok(p.saved().pearls.some(x => x.id === c));
});

test("one already on the PC that you change into a possible patient detail is withdrawn there, and goes again once fixed", async () => {
  const {p, pc} = await pearly(), id = p.say("SBP needs albumin");
  await p.gone(); await p.sync();
  assert.deepEqual(Object.keys(pc.got), [id]);
  later(p); p.click("pearledit", {id}); p.field("t", "Mr. Smith had SBP");
  assert.match(p.val("pearlWarnHTML()"), /This may hold a patient detail\. Keep only the teaching point\. Until then it stays on this phone\./);
  p.click("pearlsave"); await p.flushed();
  assert.match(p.text(), /Pearl updated\. It stays here: it may hold a patient detail/);
  assert.deepEqual((await p.told()).map(o => o.cards[id].d), ["gone"]);
  assert.match(p.page(), /1 pearl may hold a patient detail/);
  await p.sync();
  assert.deepEqual(pc.got, {});
  assert.deepEqual(await p.told(), []);
  p.edit(id, "SBP needs albumin day 1 and 3"); await p.flushed();
  assert.deepEqual(await p.words(), ["SBP needs albumin day 1 and 3"]);
});

test("one deleted while the phone is in the middle of sending others never goes", async () => {
  const {p} = await pearly();
  p.run("alertsGone = true");
  const a = p.say("First"); await p.gone(); const b = p.say("Second"); await p.gone();
  p.run(`alertsGone = false; cardsQueue(CARDS_PEARLS, "pearls", "pearls", {${a}: {d: "pearl", text: "First", h: pearlMark(Store.state.pearls[0]), t: 1}});
    cardsQueue(CARDS_PEARLS, "pearls", "pearls", {${b}: {d: "pearl", text: "Second", h: pearlMark(Store.state.pearls[1]), t: 1}});
    var went = [], real = alertsAsk;
    alertsAsk = async (m, u, body) => { went.push(Object.keys(body.cards)); if (went.length === 1) { cardsPearlGone("${b}"); Store.removePearl("${b}"); } return {status: 200, data: {}}; };`);
  await p.run("cardsFlush()"); await p.flushed();
  assert.deepEqual(p.val("went"), [[a]]);
});

test("a list that comes while you're in the middle of cards sends what it doesn't know once you're done", async () => {
  const {c, p} = await pearly([], null, [pile("p000000000a", [card(1), card(2)])]);
  p.say("Biopsy the bulb"); await p.gone();
  p.see(); p.click("cardsopen", {id: "p000000000a"}); await p.run("cardsOpening");
  assert.ok(p.val("!!cardsUp"));
  await c.send([pile("p000000000a", [card(1), card(2)])], {pearls: NONE});
  p.setNow("2026-12-23T11:30"); await p.pick();
  assert.deepEqual(await p.told(), []);
  p.click("cardsclose"); await p.flushed();
  assert.deepEqual(await p.words(), ["Biopsy the bulb"]);
});

test("Undo on a pearl told to Tell GI Hub takes it back from the PC too, until its card is written", async () => {
  const told = (p, id, t) => p.run(`tellRow(tellApply({id: "${id}", kind: "pearl", d: "2026-12-22", t: "${t}", line: "Pearl: ${t}", said: "2026-12-23T14:00:00Z"}, callNow())); tellSave()`);
  const {p, pc} = await pearly();
  told(p, "a00000000b1", "Biopsy the bulb"); await p.look();
  assert.deepEqual(await p.words(), ["Biopsy the bulb"]);
  p.click("telundo", {id: "a00000000b1"}); await p.flushed();
  assert.match(p.text(), /Undone/);
  assert.deepEqual([p.saved().pearls, (await p.words()).sort()], [[], ["Biopsy the bulb", "gone"]]);
  told(p, "a00000000b2", "Albumin day 1 and 3"); await p.look(); await p.sync();
  pc.got = {}; pc.on = ["p00000000b2"]; await p.sync();
  p.click("telundo", {id: "a00000000b2"}); await p.flushed();
  assert.match(p.text(), /Its card is written, so it stays in Pearls/);
  assert.equal(p.saved().pearls.length, 1);
});

test("saving one that stays says so at once", async () => {
  const {p} = await pearly();
  p.say("Mrs. Jones had PSC");
  assert.match(p.text(), /Pearl saved\. It stays here: it may hold a patient detail/);
});

test("pearls from before go too, and any that were sent as a file and never got there", async () => {
  const {p} = await pearly([P("pa", "2026-12-01", "Sent as a file", {sent: "2026-12-02"}), P("pb", "2026-12-02", "In a batch", {sent: "2026-12-02"}), P("pc", "2026-12-10", "Never sent")],
    {got: {}, in: [], on: ["pb"], no: []});
  const [o, ...rest] = await p.told();
  assert.deepEqual([Object.keys(o.cards), rest.length], [["pa", "pc"], 0], "with the first list, not the next time GI Hub is opened");
});

test("a PC that doesn't ask for pearls is never sent any, and Send is there as before", async () => {
  const {c, p} = await pearly([P("pa", "2026-12-20", "One")], null);
  p.say("Two"); await p.gone(); await p.look();
  assert.ok(!c.calls.includes("POST /cards/ok"));
  assert.match(p.page(), /Send 2 pearls/); assert.match(p.text(), /To send/);
});

test("cut off from the sender, Send comes back", async () => {
  const {p} = await pearly([P("pa", "2026-12-20", "One")]);
  assert.doesNotMatch(p.page(), /Send 1 pearl/);
  p.run("alertsGone = true");
  assert.match((p.say("Two"), p.page()), /Send 1 pearl/);
});

test("the page and Study's row say what happens to pearls, with nothing to send", async () => {
  const {p} = await pearly([P("pa", "2026-12-20", "One")]);
  assert.match(p.page(), /Pearls go to your PC by themselves\. Sunday night they become cards, for you to check in Study, Cards\./);
  assert.doesNotMatch(p.html(), /data-action="pearlssend"/);
  assert.deepEqual(p.val("remindBrief(callNow()).pearls"), {unsent: 0, next: 1, kept: 0});
  p.run(`Store.updatePearl("pa", {sent: null}); studyTab = "t"; go({page: "study"})`);
  assert.match(p.text(), /Pearls 1 /); assert.doesNotMatch(p.text(), /to send|to check/);
});

test("pearls on their way are never counted as cards, and a refusal leaves card decisions alone", async () => {
  const {c, p} = await pearly([P("pa", "2026-12-20", "One")], NONE, [pile("p000000000a", [card(1), card(2)])]);
  assert.deepEqual(p.val("cardsWay()"), {anki: 0, edits: 0, asks: 0, quiz: 0, held: 0});
  p.see();
  assert.doesNotMatch(p.text(), /On their way/);
  await p.sync();
  p.run(`alertsAsk = async () => ({status: 413, data: null})`);
  p.say("Two"); await p.gone();
  assert.deepEqual(p.val("cardsLoad().dec"), {});
  assert.ok(c);
});

test("Sunday says how many become cards tonight, and what was kept back", async () => {
  const say = (p, at = "2026-12-27T17:00") => { p.setNow(at); return p.val(`noticeFor({kind: "pearls", t: callNow()}, remindBrief(callNow()), callNow())`); };
  const three = [P("pa", "2026-12-20", "One"), P("pb", "2026-12-21", "Two"), P("pc", "2026-12-22", "Three")];
  const {p} = await pearly(three, {got: {}, in: ["pc"], on: [], no: []});
  assert.equal(say(p).title, "2 pearls become cards tonight");
  assert.equal(say(p).body, "Caught another this week? Add it in GI Hub before 20:00.");
  const {p: q} = await pearly([P("pa", "2026-12-20", "Mr. Smith had SBP"), P("pb", "2026-12-21", "Two")]);
  assert.equal(say(q).title, "1 pearl becomes a card tonight");
  assert.equal(say(q).body, "1 stayed on this phone: it may hold a patient detail.");
  const {p: r} = await pearly([P("pa", "2026-12-20", "Mr. Smith had SBP")]);
  assert.deepEqual([say(r).title, say(r).body], ["1 pearl to check", "It may hold a patient detail, so it stayed on this phone."]);
  const {p: s} = await pearly();
  assert.deepEqual([say(s).title, say(s).body], ["Any pearls this week?", "Catch them in GI Hub while you still remember."]);
});
