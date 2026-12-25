"use strict";
// The + box, Tell: what you type is answered in the box's place, in the words
// and with the buttons the double tap has. The sender here is its real code.
// Placeholder names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load} = require("./harness");
const {ev, settle, tellPhone, kept, week, cardOf} = require("./tell-rig");

// The two models' reading of the next thing said, and how often they were asked.
function hears(c, ...items) {
  c.env.AI = {asked: 0, async run() { this.asked++; return {response: JSON.stringify({items})}; }};
}
const text = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const box = h => { h.click("scopeopen"); h.click("plusto", {to: "t"}); };
const type = (h, words) => h.fire("input", {dataset: {tel: "text"}, value: words});
async function send(h, words) { type(h, words); h.click("telsay"); await settle(h); return answer(h); }
async function tap(h, pick) { h.click("telans", {pick}); await settle(h); return answer(h); }
// What's shown in the box's place: its lines and its buttons, or null.
function answer(h) {
  const html = h.html(), i = html.indexOf('<div class="tellans"');
  if (i < 0) return null;
  const all = html.slice(i, html.indexOf("</div></div>", i));
  return {lines: [...all.slice(0, all.indexOf("</div>")).matchAll(/<(?:b|p)[^>]*>([^<]*)</g)].map(m => text(m[1])),
    pick: [...all.matchAll(/data-action="telans" data-pick="([^"]*)"/g)].map(m => text(m[1]))};
}
const typing = h => /<textarea id="tellbox"/.test(h.html());
const posts = c => c.sent.filter(x => x.what === "POST /inbox").map(x => x.body);
const items = h => h.val("agState().items").map(x => [x.t, x.d, x.s]);
const toast = h => text((/id="toast"[^]*?<span>([^<]*)<\/span>/.exec(h.html()) || [])[1] || "");
async function phone(have) {
  const {c, h} = await tellPhone(have);
  h.click("setclose"); h.setNow("2026-11-09T14:05");
  return {c, h};
}
const DENTIST = {kind: "event", title: "Dentist", day: "Friday", time: "9:30"};

test("what you type is answered in the box's place, saved already, and Good closes it", async () => {
  const {c, h} = await phone();
  hears(c, DENTIST);
  box(h);
  assert.match(h.html(), /What you'd say to the shortcut\. No patient names or numbers\./);
  assert.match(h.html(), /data-action="telsay">Send<\/button>/);
  assert.deepEqual(await send(h, " Dentist Friday at 9:30 "), {lines: ["Event added", "Dentist", "Fri 13 Nov, 09:30", "Alerts Thu 19:00 and Fri 09:00"], pick: ["Good", "Say a change", "Undo"]});
  assert.deepEqual(posts(c), [{text: "Dentist Friday at 9:30", at: "2026-11-09T14:05:00-05:00", show: 1}]);
  assert.equal(typing(h), false);
  assert.match(h.html(), /<div class="tellans" role="status">/);
  assert.match(h.html(), /<button class="btn primary" data-action="telans" data-pick="Good">Good</);
  // It's in Agenda before anything is tapped, and Good has nothing more to send.
  assert.deepEqual(items(h), [["Dentist", "2026-11-13", "09:30"]]);
  h.click("telans", {pick: "Good"}); await settle(h);
  assert.deepEqual([h.val("plusOn"), h.val("anySheet()"), posts(c).length], [null, false, 1]);
  assert.match(cardOf(week(h)), /Just added<[^]*>Dentist<[^]*>Fix<[^]*>Right</);
});

test("Say a change goes back to typing, says what it's about, and changes that very thing", async () => {
  const {c, h} = await phone();
  hears(c, DENTIST);
  box(h); await send(h, "Dentist Friday at 9:30");
  const id = h.val("tellSheet.ans.id");
  let focused = 0;
  h.els.tellbox = {focus: () => { focused++; }};
  h.click("telans", {pick: "Say a change"});
  assert.deepEqual([typing(h), focused, answer(h)], [true, 1, null]);
  assert.match(h.html(), /<p class="ssub tellre">Dentist, Fri 13 Nov, 09:30<\/p>/);
  assert.match(h.html(), /placeholder="No, 9:45"/);
  // Tapped by mistake: Back is the answer again.
  h.click("telback");
  assert.deepEqual([typing(h), answer(h).pick], [false, ["Good", "Say a change", "Undo"]]);
  h.click("telans", {pick: "Say a change"});
  hears(c, {kind: "fix", time: "9:45"});
  assert.deepEqual((await send(h, "no, 9:45")).lines, ["Event changed", "Dentist", "Fri 13 Nov, 09:45 (was 09:30)", "Alerts Thu 19:00 and Fri 09:15"]);
  assert.deepEqual(posts(c).at(-1), {text: "no, 9:45", at: "2026-11-09T14:05:00-05:00", re: id, pick: "Say a change", show: 1});
  assert.deepEqual(items(h), [["Dentist", "2026-11-13", "09:45"]]);
});

test("Undo and Put it back are one tap each, and Agenda follows", async () => {
  const {c, h} = await phone();
  hears(c, DENTIST);
  box(h); await send(h, "Dentist Friday at 9:30");
  const id = h.val("tellSheet.ans.id");
  assert.deepEqual(await tap(h, "Undo"), {lines: ["Taken out", "Dentist, Fri 13 Nov, 09:30"], pick: ["Good", "Put it back"]});
  assert.deepEqual(posts(c).at(-1), {re: id, pick: "Undo", show: 1});
  assert.deepEqual(items(h), []);
  assert.equal((await tap(h, "Put it back")).lines[0], "Back in");
  assert.deepEqual(items(h), [["Dentist", "2026-11-13", "09:30"]]);
  assert.equal(c.env.AI.asked, 2, "a tap never asks the AI");
});

test("a question shows its choices, and what you type next answers it", async () => {
  const {c, h} = await phone();
  hears(c, {kind: "event", title: "", time: "7 AM"});
  box(h);
  assert.deepEqual(await send(h, "7 AM"), {lines: ["What is 7 AM for?", 'Only "7 AM" came through.'], pick: ["Say the rest", "Keep it as a note", "Bin it"]});
  assert.match(h.html(), /<button class="btn primary" data-action="telans" data-pick="Say the rest">/);
  h.click("telans", {pick: "Say the rest"});
  assert.match(h.html(), /<p class="ssub tellre">What is 7 AM for\?<\/p>/);
  hears(c, {kind: "event", title: "Flight", day: "Friday", time: "7 AM"});
  assert.deepEqual((await send(h, "Flight on Friday")).lines.slice(0, 3), ["Event added", "Flight", "Fri 13 Nov, 07:00"]);
  assert.deepEqual([items(h), h.val("agState().notes.length")], [[["Flight", "2026-11-13", "07:00"]], 0], "the words kept as a note meanwhile are gone");
});

test("which one: each is a button, and none stands out", async () => {
  const {c, h} = await phone([ev("a1", "Dentist", "2026-11-13", "09:00", "10:00"), ev("a2", "Dentist cleaning", "2026-11-20", "09:00", "10:00")]);
  await h.run("alertsSync()"); await settle(h);
  hears(c, {kind: "move", title: "dentist", time: "11"});
  box(h);
  const a = await send(h, "Move the dentist to 11");
  assert.deepEqual(a, {lines: ["Which dentist?", "To move to 11:00."], pick: ["Dentist, Fri 13 Nov, 09:00 to 10:00", "Dentist cleaning, Fri 20 Nov, 09:00 to 10:00", "None of these"]});
  assert.doesNotMatch(h.html(), /btn primary" data-action="telans"/);
  assert.equal((await tap(h, a.pick[1])).lines[0], "Event changed");
  assert.deepEqual(items(h), [["Dentist", "2026-11-13", "09:00"], ["Dentist cleaning", "2026-11-20", "11:00"]]);
});

test("what's left for Claude says so; a sender with no answers says what it says today", async () => {
  const {c, h} = await phone();
  hears(c, {kind: "pearl", title: "Lactulose"});
  box(h);
  assert.deepEqual(await send(h, "Pearl: lactulose until two soft stools a day"), {lines: ["Left for Claude", "It's a pearl. Claude files it in a few minutes."], pick: ["Good", "Bin it"]});
  h.click("telclose");
  // No AI there: kept for Claude, the box closes and says it's sent.
  delete c.env.AI;
  box(h);
  assert.equal(await send(h, "Renew the parking pass Monday"), null);
  assert.deepEqual([h.val("plusOn"), toast(h)], [null, "Sent to Claude. It files it in a few minutes."]);
  // Nothing typed: nothing goes.
  box(h);
  await send(h, "   ");
  assert.deepEqual([posts(c).length, /Type or say something first\./.test(h.html())], [2, true]);
});

test("with no signal the words wait with what they answer, and a tap keeps the answer to try again", async () => {
  const {c, h} = await phone();
  hears(c, DENTIST);
  box(h); await send(h, "Dentist Friday at 9:30");
  const id = h.val("tellSheet.ans.id");
  c.block = /^POST \/inbox$/;
  const a = await tap(h, "Undo");
  assert.deepEqual(a.pick, ["Good", "Say a change", "Undo"]);
  assert.match(h.html(), /<div class="err" role="alert">Couldn(?:'|&#39;)t reach GI Hub(?:'|&#39;)s sender\. Try again when you have signal\.<\/div>/);
  h.click("telans", {pick: "Say a change"});
  assert.doesNotMatch(h.html(), /class="err"/);
  await send(h, "no, 9:45");
  assert.deepEqual([h.val("plusOn"), toast(h)], [null, "No signal. It goes by itself once you have signal."]);
  assert.deepEqual(kept(h).out, [{text: "no, 9:45", at: "2026-11-09T14:05:00-05:00", re: id, pick: "Say a change"}]);
  box(h);
  assert.match(h.html(), /One thing waiting for signal\./);
  h.click("telclose");
  // Signal again: it goes as it was said, the answer comes as a notification, and Agenda has the change.
  c.block = null;
  hears(c, {kind: "fix", time: "9:45"});
  const pushes = c.pushed.length;
  h.setNow("2026-11-09T15:30");
  await h.run("tellPick(true)"); await settle(h);
  assert.deepEqual(posts(c).at(-1), {text: "no, 9:45", at: "2026-11-09T14:05:00-05:00", re: id, pick: "Say a change"});
  assert.equal(c.pushed.length, pushes + 1);
  assert.deepEqual([items(h), kept(h).out, toast(h)], [[["Dentist", "2026-11-13", "09:45"]], [], "Sent what you said earlier"]);
});

test("closed before the answer came, it says it in a line; an error keeps the words", async () => {
  const {c, h} = await phone();
  hears(c, DENTIST);
  box(h); type(h, "Dentist Friday at 9:30"); h.click("telsay");
  assert.match(h.html(), /data-action="telsay" disabled>Sending…</);
  h.click("telclose");
  await settle(h);
  assert.deepEqual([h.val("plusOn"), answer(h), toast(h)], [null, null, "Event added: Dentist"]);
  assert.deepEqual(items(h), [["Dentist", "2026-11-13", "09:30"]]);
  // A question, closed the same way.
  hears(c, {kind: "event", title: "", time: "7 AM"});
  h.setNow("2026-11-09T14:20");
  box(h); type(h, "7 AM"); h.click("telsay"); h.click("telclose"); await settle(h);
  assert.equal(toast(h), 'What is 7 AM for? Only "7 AM" came through.');
  // The sender won't take it: the words stay in the box.
  const full = Array.from({length: 50}, (_, i) => ({id: "i" + String(i).padStart(10, "0"), text: "x", said: "2026-11-09T14:00:00-05:00", off: -300, got: 0}));
  await c.env.TELL.storage.put("inbox", full);
  box(h); await send(h, "Soccer Thursday at 8 PM");
  assert.match(h.html(), /Not sent\. GI Hub(?:'|&#39;)s sender answered with error 429/);
  assert.match(h.html(), />Soccer Thursday at 8 PM<\/textarea>/);
});

test("a correction being typed when iOS closes the app comes back with what it's about", async () => {
  const {c, h} = await phone();
  hears(c, DENTIST);
  box(h); await send(h, "Dentist Friday at 9:30");
  const id = h.val("tellSheet.ans.id");
  h.click("telans", {pick: "Say a change"}); type(h, "no, 9:45");
  const h2 = load({today: "2026-11-09", store: h.store, fetch: c.fetch});
  h2.setNow("2026-11-09T14:08");
  assert.match(h2.html(), />no, 9:45<\/textarea>/);
  assert.match(h2.html(), /<p class="ssub tellre">Dentist, Fri 13 Nov, 09:30<\/p>/);
  hears(c, {kind: "fix", time: "9:45"});
  h2.click("telsay"); await settle(h2);
  assert.equal(posts(c).at(-1).re, id);
  assert.equal(answer(h2).lines[0], "Event changed");
  assert.equal(h2.val("drafts.tell"), undefined, "sent: nothing left to bring back");
});
