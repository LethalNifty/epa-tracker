"use strict";
// Tell GI Hub's inbox (tools/agenda/tell.mjs): the Durable Object that keeps
// what you say until Claude files it, and Claude's results until GI Hub picks
// them up. Run here over in-memory storage, the way Cloudflare runs it.
// Placeholder names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {ROOT} = require("./harness");

const mod = f => import(pathToFileURL(path.join(ROOT, "tools", "agenda", f)).href);
const NOW = Date.UTC(2026, 10, 9, 19);        // Mon 9 Nov 2026, 14:00 in Winnipeg
const MIN = 60000;
const AT = "2026-11-09T14:05:00-05:00";       // the phone's clock, as the shortcut sends it
const SK = "S".repeat(43), CK = "C".repeat(43);
const fp = k => crypto.createHash("sha256").update(k).digest("hex");

// Durable Object storage as Cloudflare gives it: what's read is a copy.
function mem() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; },
    async put(k, v) { m.set(k, structuredClone(v)); },
    async delete(k) { return m.delete(k); },
  };
}
async function box() {
  const {Tell} = await mod("tell.mjs");
  const storage = mem();
  return {obj: new Tell({storage}, {}), storage};
}
// One request to the object, as the Worker sends it: who the Worker matched
// (the phone), the fingerprint of any other key, the time, the body.
async function op(b, name, {who = null, key = null, body = null, now = NOW} = {}) {
  const req = new Request("https://tell/op", {method: "POST", body: JSON.stringify({op: name, who, fp: key ? fp(key) : null, now, body})});
  const res = await b.obj.fetch(req);
  const out = await res.json();
  assert.equal(res.status, out.status);
  return out;
}
// An inbox with both keys set, as Settings leaves it.
async function ready() {
  const b = await box();
  assert.equal((await op(b, "keys", {who: "phone", body: {shortcut: fp(SK), claude: fp(CK)}})).status, 200);
  return b;
}
const say = (b, text, at = AT, now = NOW) => op(b, "say", {key: SK, body: {text, at}, now});

// ---- Keys, and what you say -----------------------------------------------------------------

test("keys need the phone; the shortcut and Claude keys open only their own doors", async () => {
  const b = await box();
  assert.equal((await say(b, "Dentist Friday at 9")).status, 401);
  assert.equal((await op(b, "keys", {body: {shortcut: fp(SK), claude: fp(CK)}})).status, 401);
  assert.equal((await op(b, "keys", {who: "phone", body: {shortcut: "short", claude: fp(CK)}})).status, 400);
  assert.equal((await op(b, "keys", {who: "phone", body: {shortcut: fp(SK), claude: fp(CK)}})).status, 200);
  assert.equal((await say(b, "Dentist Friday at 9")).status, 200);
  assert.equal((await op(b, "items", {key: SK})).status, 401);
  assert.equal((await op(b, "items", {key: CK})).status, 200);
  assert.equal((await op(b, "say", {key: CK, body: {text: "x", at: AT}})).status, 401);
  assert.equal((await op(b, "say", {key: "X".repeat(43), body: {text: "x", at: AT}})).status, 401);
  // The + box on the phone sends with the phone's own token.
  assert.equal((await op(b, "say", {who: "phone", body: {text: "Typed on the phone", at: AT}})).status, 200);
});

test("what you say waits with the phone's clock and offset", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  await say(b, "No seconds", "2026-11-09T14:06-05:00");
  await say(b, "From a phone on UTC", "2026-11-09T19:07:00Z");
  await say(b, "Not a time", "yesterday");
  await say(b, "Too old", "2026-09-30T10:00:00-05:00");
  const {data} = await op(b, "items", {key: CK});
  assert.deepEqual(data.items.map(x => [x.text, x.said]), [
    ["Dentist Friday at 9", AT],
    ["No seconds", "2026-11-09T14:06:00-05:00"],
    ["From a phone on UTC", "2026-11-09T19:07:00+00:00"],
    ["Not a time", "2026-11-09T14:00:00-05:00"],
    ["Too old", "2026-11-09T14:00:00-05:00"],
  ]);
  for (const x of data.items) assert.match(x.id, /^i[a-z0-9]{10}$/);
  assert.equal(new Set(data.items.map(x => x.id)).size, 5);
  assert.deepEqual(Object.keys(data.items[0]).sort(), ["id", "said", "text"]);
});

test("the same words sent twice from Reminders are one item", async () => {
  const b = await ready();
  assert.deepEqual((await say(b, "Book the car service")).data, {ok: true});
  assert.deepEqual((await say(b, "Book the car service")).data, {ok: true, dup: true});
  await say(b, "Book the car service", "2026-11-09T15:00:00-05:00");
  assert.equal((await op(b, "items", {key: CK})).data.items.length, 2);
});

test("the inbox refuses empty, overlong and overflowing sends", async () => {
  const b = await ready();
  assert.equal((await say(b, "")).status, 400);
  assert.equal((await say(b, "   ")).status, 400);
  assert.equal((await op(b, "say", {key: SK, body: {at: AT}})).status, 400);
  assert.equal((await say(b, "x".repeat(4001))).status, 400);
  assert.equal((await say(b, "  padded  ")).status, 200);
  assert.equal((await op(b, "items", {key: CK})).data.items[0].text, "padded");
  for (let k = 1; k < 50; k++) assert.equal((await say(b, "Thing " + k)).status, 200);
  assert.equal((await say(b, "One too many")).status, 429);
});

test("turning off drops the keys", async () => {
  const b = await ready();
  assert.equal((await op(b, "off", {key: SK})).status, 401);
  assert.equal((await op(b, "off", {who: "phone"})).status, 200);
  assert.equal((await say(b, "Dentist Friday at 9")).status, 401);
  assert.equal((await op(b, "items", {key: CK})).status, 401);
});

test("unknown ops answer 404", async () => {
  const b = await ready();
  assert.equal((await op(b, "nope", {who: "phone"})).status, 404);
});

// ---- Filing, picking up, confirming ---------------------------------------------------------------
const items = async b => (await op(b, "items", {key: CK})).data.items;
const file = (b, results, now = NOW) => op(b, "file", {key: CK, body: {results}, now});
const pick = (b, now = NOW) => op(b, "results", {who: "phone", now});
const at = k => `2026-11-09T14:${String(k).padStart(2, "0")}:00-05:00`;

test("Claude's results replace the item they came from", async () => {
  const b = await ready();
  await say(b, "Flight on the 11th at 9:35");
  await say(b, "Pearl: octreotide for variceal bleeding, and remind me to book the car service", at(6));
  const [one, two] = await items(b);
  const r = await file(b, [
    {item: one.id, kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"},
    {item: two.id, kind: "pearl", t: "Octreotide for variceal bleeding"},
    {item: two.id, kind: "todo", t: "Book the car service", q: "Did you book the car service?"},
  ]);
  assert.equal(r.status, 200);
  assert.equal(r.data.kept, 3);
  assert.equal(r.data.skipped, 0);
  assert.deepEqual(r.data.left, []);
  const got = (await pick(b)).data.results;
  assert.deepEqual(got.map(x => x.kind), ["event", "pearl", "todo"]);
  for (const x of got) { assert.match(x.id, /^a[a-z0-9]{10}$/); assert.ok(x.item && x.said && x.line); }
  assert.equal(got[0].item, one.id);
  assert.equal(got[2].q, "Did you book the car service?");
  assert.equal((await items(b)).length, 0);
});

test("a late second run changes nothing", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  const [x] = await items(b), res = [{item: x.id, kind: "event", t: "Dentist", d: "2026-11-13", s: "09:00"}];
  await file(b, res);
  const again = await file(b, res);
  assert.equal(again.data.kept, 0);
  assert.equal(again.data.skipped, 1);
  assert.equal(again.data.added, null);
  assert.equal((await pick(b)).data.results.length, 1);
});

test("what Claude couldn't file becomes a note in your words", async () => {
  const b = await ready();
  await say(b, "Something odd on the 31st");
  await say(b, "Another thing", at(7));
  const [one, two] = await items(b);
  await file(b, [{item: one.id, kind: "event", t: "Odd", d: "2026-11-31"}, {item: two.id, kind: "spell"}, "not a result"]);
  assert.deepEqual((await pick(b)).data.results.map(x => [x.kind, x.t]), [["note", "Something odd on the 31st"], ["note", "Another thing"]]);
  assert.equal((await op(b, "file", {key: CK, body: {results: "nope"}})).status, 400);
});

test("a result Claude got wrong keeps your words as a note, beside the ones it got right", async () => {
  const b = await ready();
  await say(b, "Pearl: lactulose first, and remind me to email the program office on the 31st");
  const [x] = await items(b);
  const r = await file(b, [{item: x.id, kind: "pearl", t: "Lactulose first"}, {item: x.id, kind: "todo", t: "Email the program office", d: "2026-11-31"}]);
  assert.equal(r.data.kept, 2);
  assert.deepEqual((await pick(b)).data.results.map(x => [x.kind, x.t]),
    [["pearl", "Lactulose first"], ["note", "Pearl: lactulose first, and remind me to email the program office on the 31st"]]);
});

test("a to-do without a time asks at the next 08:00", async () => {
  const {resultClean} = await mod("tell.mjs");
  const item = said => ({id: "iaaaaaaaaaa", text: "x", said, off: -300});
  const at14 = item("2026-11-09T14:00:00-05:00"), at0630 = item("2026-11-09T06:30:00-05:00");
  const when = (r, it = at14) => { const x = resultClean(r, it); return x && [x.d, x.s]; };
  assert.deepEqual(when({kind: "todo", t: "Reply to the email"}), ["2026-11-10", "08:00"]);
  assert.deepEqual(when({kind: "todo", t: "Reply to the email"}, at0630), ["2026-11-09", "08:00"]);
  assert.deepEqual(when({kind: "todo", t: "Reply", d: "2026-11-09"}), ["2026-11-09", "15:00"]);
  assert.deepEqual(when({kind: "todo", t: "Reply", d: "2026-11-12"}), ["2026-11-12", "08:00"]);
  assert.deepEqual(when({kind: "todo", t: "Reply", s: "16:00"}), ["2026-11-09", "16:00"]);
  assert.deepEqual(when({kind: "todo", t: "Reply", s: "09:00"}), ["2026-11-10", "09:00"]);
  assert.equal(when({kind: "todo", t: "Reply", d: "2026-02-30"}), null);
  assert.equal(when({kind: "todo", t: "  "}), null);
});

test("each line says what was added and when", async () => {
  const {resultClean} = await mod("tell.mjs");
  const it = {id: "iaaaaaaaaaa", text: "x", said: "2026-11-09T14:00:00-05:00", off: -300};
  const line = r => resultClean(r, it).line;
  assert.equal(line({kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"}), "Flight, Wed 11 Nov, 09:35");
  assert.equal(line({kind: "event", t: "Remembrance Day service", d: "2026-11-11"}), "Remembrance Day service, Wed 11 Nov");
  assert.equal(line({kind: "event", t: "Vacation", d: "2026-12-23", d2: "2026-12-27"}), "Vacation, Wed 23 Dec to Sun 27 Dec");
  assert.equal(line({kind: "todo", t: "Reply to the email", d: "2026-11-10", s: "08:00"}), "To-do: Reply to the email, Tue 10 Nov, 08:00");
  assert.equal(line({kind: "change", m: "dentist", to: {d: "2026-11-13", s: "09:00"}}), "Move dentist to Fri 13 Nov, 09:00");
  assert.equal(line({kind: "change", m: "flight", cancel: true}), "Cancel: flight");
  assert.equal(line({kind: "scope", text: "Colonoscopy, two polyps, cold snare"}), "Scope case, check it in Endo");
  assert.equal(line({kind: "pearl", t: "A SAAG of 11 g/L or more points to portal hypertension"}), "Pearl: A SAAG of 11 g/L or more points to portal hypertension");
  assert.equal(line({kind: "idea", for: "heidi", t: "Meds above the plan"}), "Heidi idea, waits for the desktop");
  assert.equal(line({kind: "idea", for: "gihub", t: "Call on the month view"}), "GI Hub idea, waits for the desktop");
  assert.equal(line({kind: "note", t: "Look into a new stethoscope"}), "Note: Look into a new stethoscope");
  assert.equal(line({kind: "event", t: "Dentist", d: "2026-11-13", s: "09:00", chk: true}), "Dentist, Fri 13 Nov, 09:00 (check this)");
  assert.equal(line({kind: "note", t: "x".repeat(80)}).length, "Note: ".length + 60);
  // A change needs a new day or time, or cancel; a scope case needs its words.
  assert.equal(resultClean({kind: "change", m: "dentist"}, it), null);
  assert.equal(resultClean({kind: "scope", text: ""}, it), null);
});

test("a repeat is kept by GI Hub's own rules, from the first day that fits", async () => {
  const {resultClean} = await mod("tell.mjs");
  const it = {id: "iaaaaaaaaaa", text: "x", said: "2026-11-09T14:00:00-05:00", off: -300};   // a Monday
  const rep = (r, kind = "event") => { const {d, rep, every, until, days, nth} = resultClean({kind, t: "Book club", ...r}, it);
    return JSON.parse(JSON.stringify({d, rep, every, until, days, nth})); };
  assert.deepEqual(rep({d: "2026-11-16", rep: "w", every: 2, until: "2027-03-31"}), {d: "2026-11-16", rep: "w", every: 2, until: "2027-03-31"});
  assert.deepEqual(rep({d: "2026-11-16", rep: "m"}), {d: "2026-11-16", rep: "m"});
  assert.deepEqual(rep({d: "2026-11-16", rep: "fortnightly", every: 2}), {d: "2026-11-16"}, "not a repeat GI Hub has");
  assert.deepEqual(rep({d: "2026-11-16", rep: "w", every: 1, until: "2026-11-01", days: [1]}), {d: "2026-11-16", rep: "w"}, "only what says something");
  // Tuesdays and Thursdays filed from a Monday start on the Tuesday; the last Friday of the month on that Friday.
  assert.deepEqual(rep({d: "2026-11-16", rep: "w", days: [4, 2, 2]}), {d: "2026-11-17", rep: "w", days: [2, 4]});
  assert.deepEqual(rep({d: "2026-11-16", rep: "m", nth: {n: -1, wd: 5}}), {d: "2026-11-27", rep: "m", nth: {n: -1, wd: 5}});
  assert.deepEqual(rep({d: "2026-11-16", rep: "m", nth: {n: 9, wd: 5}}), {d: "2026-11-16", rep: "m"});
  // A to-do repeats too, from its next 08:00.
  assert.deepEqual(rep({rep: "d"}, "todo"), {d: "2026-11-10", rep: "d"});
  assert.deepEqual(rep({rep: "w", days: [0, 6]}, "todo"), {d: "2026-11-14", rep: "w", days: [0, 6]});
});

test("a repeat ends the line in words", async () => {
  const {resultClean} = await mod("tell.mjs");
  const it = {id: "iaaaaaaaaaa", text: "x", said: "2026-11-09T14:00:00-05:00", off: -300};
  const line = r => resultClean({kind: "event", t: "Book club", d: "2026-11-16", ...r}, it).line;
  assert.equal(line({s: "19:00", rep: "w", every: 2}), "Book club, Mon 16 Nov, 19:00, every 2 weeks");
  for (const [r, want] of [[{rep: "d"}, "every day"], [{rep: "d", every: 3}, "every 3 days"], [{rep: "w"}, "every Monday"], [{rep: "w", days: [1, 3, 5]}, "every Mon, Wed and Fri"],
    [{rep: "w", days: [1, 2, 3, 4, 5]}, "every weekday"], [{rep: "w", days: [1, 5], every: 2}, "Mon and Fri every 2 weeks"], [{rep: "m"}, "the 16th of each month"], [{rep: "m", every: 3}, "the 16th every 3 months"],
    [{rep: "m", nth: {n: 3, wd: 1}}, "the 3rd Monday of each month"], [{rep: "y"}, "every year"], [{rep: "y", every: 2}, "every 2 years"], [{rep: "w", until: "2027-03-29"}, "every Monday until Mon 29 Mar"]])
    assert.equal(line(r), "Book club, Mon 16 Nov, " + want);
  assert.equal(line({rep: "m", nth: {n: -1, wd: 5}, every: 2, chk: true}), "Book club, Fri 27 Nov, the last Friday every 2 months (check this)");
  assert.equal(resultClean({kind: "todo", t: "Pay the parking", d: "2026-12-01", rep: "m"}, it).line, "To-do: Pay the parking, Tue 1 Dec, 08:00, the 1st of each month");
});

test("the added notice lists six and counts the rest, and says Open GI Hub for a change", async () => {
  const b = await ready();
  for (let k = 0; k < 8; k++) await say(b, "Note " + k, at(k));
  const r = await file(b, (await items(b)).map(x => ({item: x.id, kind: "note", t: x.text})));
  assert.equal(r.data.added.kind, "added");
  assert.equal(r.data.added.t, NOW);
  assert.deepEqual(r.data.added.lines, ["Note: Note 0", "Note: Note 1", "Note: Note 2", "Note: Note 3", "Note: Note 4", "Note: Note 5"]);
  assert.equal(r.data.added.more, 2);
  assert.equal(r.data.added.fin, false);
  await say(b, "Move the dentist to Friday", at(9));
  const [c] = await items(b);
  const r2 = await file(b, [{item: c.id, kind: "change", m: "dentist", to: {d: "2026-11-13"}}]);
  assert.equal(r2.data.added.fin, true);
  assert.equal(r2.data.added.more, 0);
});

test("the added notice carries what each event says, as many as a push holds", async () => {
  const b = await ready(), te = new TextEncoder();
  await say(b, "The dentist Friday at 9, and a note", at(0));
  let [it] = await items(b);
  const r = await file(b, [{item: it.id, kind: "note", t: "Bring the badge"},
    {item: it.id, kind: "event", t: "Dentist", d: "2026-11-13", s: "09:00", e: "10:00", n: "Ask about the crown", al: ["1w@19:00"]}]);
  assert.deepEqual(r.data.added.ev, [{i: 1, id: (await pick(b)).data.results[1].id, t: "Dentist", d: "2026-11-13", s: "09:00", e: "10:00", n: "Ask about the crown", al: ["1w@19:00"]}]);
  // Apple takes 4096 bytes sealed: a long list says as many as fit, and still counts the rest.
  await say(b, "A long list", at(1));
  [it] = await items(b);
  const many = (await file(b, Array.from({length: 60}, (_, k) => ({item: it.id, kind: "event", t: "Réunion ".repeat(9) + k, d: "2026-11-13", s: "09:00", n: "Salle ".repeat(20)})))).data.added;
  assert.ok(te.encode(JSON.stringify(many)).length <= 3900, "the whole message fits");
  assert.ok(many.ev.length >= 8 && many.ev.every((x, k) => x.i === k));
  assert.equal(many.lines.length + many.more, 60);
});

test("a shift off a shared schedule is marked as that day's one shift of its name", async () => {
  const b = await ready();
  let n = 0;
  const shared = async results => {
    const id = "i" + String(++n).padStart(10, "0");
    assert.equal((await op(b, "share", {key: SK, body: {id, type: "application/pdf", size: 9, at: AT}})).status, 200);
    await file(b, results.map(x => ({item: id, kind: "event", d: "2026-11-15", c: "work", ...x})));
    return (await pick(b)).data.results.filter(x => x.item === id).map(x => !!x.shift);
  };
  assert.deepEqual(await shared([{t: "ICU day shift: HSC MICU", s: "08:00"}, {t: "ICU night shift: HSC MICU", d: "2026-11-16", s: "16:00"}]), [true, true]);
  assert.deepEqual(await shared([{t: "ICU day shift: HSC MICU", s: "08:00"}, {t: "ICU Day Shift: HSC MICU", s: "15:00"}]), [false, false], "two of one name that day are two");
  assert.deepEqual(await shared([{t: "GI rounds", s: "12:00"}, {t: "Night shift party", s: "18:00", c: "soc"}]), [false, false], "other events aren't shifts");
  await say(b, "ICU day shift Sunday at 8", at(2));
  const [it] = await items(b);
  await file(b, [{item: it.id, kind: "event", t: "ICU day shift: HSC MICU", d: "2026-11-15", s: "08:00", c: "work"}]);
  assert.equal((await pick(b)).data.results.at(-1).shift, undefined, "said, not off a schedule");
});

test("confirmed results stop coming back, and go after ten minutes", async () => {
  const b = await ready();
  for (let k = 0; k < 3; k++) await say(b, "Note " + k, at(k));
  await file(b, (await items(b)).map(x => ({item: x.id, kind: "note", t: x.text})));
  const got = (await pick(b)).data.results;
  assert.equal((await op(b, "ack", {who: "phone", body: {ids: [got[0].id], at: NOW}})).status, 401);
  assert.equal((await op(b, "ack", {who: "worker", body: {ids: [got[0].id], at: NOW}})).status, 200);
  assert.deepEqual((await pick(b, NOW + MIN)).data.results.map(x => x.id), [got[1].id, got[2].id]);
  assert.equal((await b.storage.get("results")).length, 3);
  await pick(b, NOW + 11 * MIN);
  assert.deepEqual((await b.storage.get("results")).map(x => x.id), [got[1].id, got[2].id]);
});

test("waiting shows after a quarter hour", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  assert.equal((await pick(b, NOW + 14 * MIN)).data.wait, null);
  assert.deepEqual((await pick(b, NOW + 15 * MIN)).data.wait, {n: 1, since: NOW, err: null});
});

test("ideas come back for the desktop", async () => {
  const b = await ready();
  await say(b, "Heidi idea: put the meds list above the plan");
  const [x] = await items(b);
  const r = await file(b, [{item: x.id, kind: "idea", for: "heidi", t: "Put the meds list above the plan"}]);
  assert.equal(r.data.ideas.length, 1);
  const idea = r.data.ideas[0];
  assert.match(idea.id, /^a[a-z0-9]{10}$/);
  assert.deepEqual([idea.for, idea.t, idea.said], ["heidi", "Put the meds list above the plan", AT]);
  assert.equal((await pick(b)).data.results[0].kind, "idea");
});

// ---- Starting Claude, and alerts before GI Hub opens -------------------------------------------------
const SEC = 1000;
const tick = (b, at, ready = true) => op(b, "tick", {who: "worker", body: {at, ready}, now: at});
const fired = (b, at, status, retry) => op(b, "fired", {who: "worker", body: {at, status, retry}, now: at});
const fires = async (b, at, ready = true) => (await tick(b, at, ready)).data.fire;

test("Claude starts once the newest thing said is a minute old", async () => {
  const b = await ready();
  assert.equal((await op(b, "tick", {key: CK, body: {at: NOW, ready: true}})).status, 401);
  await say(b, "Dentist Friday at 9");
  assert.equal(await fires(b, NOW + 30 * SEC), false);
  await say(b, "Call the bank", at(10), NOW + 40 * SEC);
  assert.equal(await fires(b, NOW + 61 * SEC), false);
  assert.equal(await fires(b, NOW + 100 * SEC), true);
  assert.equal(await fires(b, NOW + 160 * SEC), false);
});

test("a run under way isn't started again until it's a quarter hour late", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  const T = NOW + 61 * SEC;
  assert.equal(await fires(b, T), true);
  await fired(b, T, 200);
  assert.equal(await fires(b, T + 14 * MIN), false);
  assert.equal(await fires(b, T + 15 * MIN), true);
  await fired(b, T + 15 * MIN, 200);
  assert.equal(await fires(b, T + 44 * MIN), false);
  assert.equal(await fires(b, T + 45 * MIN), true);
});

test("a refused start waits as the task says", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  let T = NOW + 61 * SEC;
  const after = async (status, retry, wait) => {
    assert.equal(await fires(b, T), true);
    await fired(b, T, status, retry);
    assert.equal(await fires(b, T + wait - SEC), false);
    T += wait;
  };
  await after(429, 120, 2 * MIN);
  await after(429, undefined, 10 * MIN);
  await after(429, 7200, 60 * MIN);
  await after(503, undefined, 2 * MIN);
  await after(0, undefined, 5 * MIN);
  await after(401, undefined, 60 * MIN);
  assert.equal((await pick(b, T)).data.wait.err, 401);
  assert.equal(await fires(b, T), true);
});

test("nothing starts before the task is set up", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  assert.equal(await fires(b, NOW + 61 * SEC, false), false);
  assert.equal(await fires(b, NOW + 5 * MIN, false), false);
  assert.equal((await pick(b, NOW + 15 * MIN)).data.wait.err, "setup");
  assert.equal(await fires(b, NOW + 16 * MIN), true);
});

test("filed results end the run", async () => {
  const b = await ready();
  await say(b, "Dentist Friday at 9");
  const T = NOW + 61 * SEC;
  assert.equal(await fires(b, T), true);
  await fired(b, T, 200);
  await file(b, (await items(b)).map(x => ({item: x.id, kind: "note", t: x.text})), T + MIN);
  assert.deepEqual(await b.storage.get("run"), {});
  assert.equal(await fires(b, T + 2 * MIN), false);
  await say(b, "Call the bank", at(10), T + 3 * MIN);
  assert.equal(await fires(b, T + 3 * MIN + 59 * SEC), false);
  assert.equal(await fires(b, T + 4 * MIN), true);
});

test("a run left with nothing to file doesn't hold up the next thing said", async () => {
  const b = await ready(), have = list => op(b, "ack", {who: "worker", body: {ids: [], at: NOW, have: list}, now: NOW});
  await have([]);
  const {id} = (await say(b, "Quill has my Friday")).data;
  await op(b, "quick", {who: "worker", body: {id, a: null, b: null}, now: NOW});
  const T = NOW + 61 * SEC;
  assert.equal(await fires(b, T), true);
  await fired(b, T, 200);
  // Binned while Claude was at it: what's said next starts its own.
  assert.equal((await op(b, "pick", {who: "phone", body: {re: id, pick: "Bin it"}, now: T + 10 * SEC})).data.lines[0], "Taken out");
  assert.equal(await fires(b, T + MIN), false);
  await say(b, "Call the bank", at(10), T + 2 * MIN);
  assert.equal(await fires(b, T + 3 * MIN), true);
  // A wait Claude's side asked for still stands, with nothing left to file.
  await fired(b, T + 3 * MIN, 429, 1800);
  await op(b, "quick", {who: "worker", body: {id: (await items(b))[0].id, a: JSON.stringify({items: [{kind: "todo", title: "Call the bank"}]}), b: null}, now: T + 4 * MIN});
  assert.deepEqual([(await items(b)).length, await fires(b, T + 5 * MIN)], [0, false]);
  await say(b, "Quill has my Saturday", at(20), T + 6 * MIN);
  assert.equal(await fires(b, T + 8 * MIN), false);
  assert.equal(await fires(b, T + 33 * MIN), true);
});

test("an event and a to-do alert before the phone picks them up", async () => {
  const b = await ready();
  for (const [k, text] of ["Flight on the 11th at 9:35", "Dinner on the 11th at 6", "Reply to the email tomorrow at 8",
    "Vacation on the 12th", "Conference on December 21st at 10"].entries()) await say(b, text, at(k));
  const [x, y, z, v, c] = await items(b);
  await file(b, [
    {item: x.id, kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"},
    {item: y.id, kind: "event", t: "Dinner", d: "2026-11-11", s: "18:00"},
    {item: z.id, kind: "todo", t: "Reply to the email", d: "2026-11-10", s: "08:00", q: "Did you reply?"},
    {item: v.id, kind: "event", t: "Vacation", d: "2026-11-12"},
    {item: c.id, kind: "event", t: "Conference", d: "2026-12-21", s: "10:00"},
  ]);
  const [f, dn, r, vac] = (await pick(b)).data.results;
  assert.deepEqual((await tick(b, NOW + 2 * MIN)).data.pending, [
    {t: Date.UTC(2026, 10, 10, 13), kind: "todo", id: r.id + "@2026-11-10", w: "Reply to the email", q: "Did you reply?"},
    {t: Date.UTC(2026, 10, 11, 0), kind: "eve", d: "2026-11-11", w: [{id: f.id, t: "Flight", s: "09:35"}]},
    {t: Date.UTC(2026, 10, 11, 0), kind: "eve", d: "2026-11-11", w: [{id: dn.id, t: "Dinner", s: "18:00"}]},
    {t: Date.UTC(2026, 10, 11, 14, 5), kind: "ev", s: Date.UTC(2026, 10, 11, 14, 35), id: f.id + "@2026-11-11", w: "Flight"},
    {t: Date.UTC(2026, 10, 11, 22, 30), kind: "ev", s: Date.UTC(2026, 10, 11, 23), id: dn.id + "@2026-11-11", w: "Dinner"},
    {t: Date.UTC(2026, 10, 12, 0), kind: "eve", d: "2026-11-12", w: [{id: vac.id, t: "Vacation", s: null}]},
  ]);
  // Fifteen minutes on, the to-do's alert is past and gone.
  assert.equal((await tick(b, Date.UTC(2026, 10, 10, 13, 16))).data.pending[0].kind, "eve");
});

test("confirmed results still alert, carrying when they were confirmed", async () => {
  const b = await ready();
  await say(b, "Flight on the 11th at 9:35");
  const [x] = await items(b);
  await file(b, [{item: x.id, kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"}]);
  const [f] = (await pick(b)).data.results;
  const A = NOW + MIN;
  await op(b, "ack", {who: "worker", body: {ids: [f.id], at: A}, now: A});
  const {pending} = (await tick(b, A + MIN)).data;
  assert.deepEqual(pending.map(p => [p.kind, p.ack]), [["eve", A], ["ev", A]]);
  assert.deepEqual((await tick(b, A + 10 * MIN)).data.pending, []);
});

test("an event's own reminders, as Claude heard them, alert before the phone picks it up", async () => {
  const b = await ready();
  await say(b, "Rounds talk December 1 at noon, remind me a week before at 8 and an hour before");
  const [x] = await items(b);
  await file(b, [{item: x.id, kind: "event", t: "Rounds talk", d: "2026-12-01", s: "12:00", al: ["60", "1w@08:00"]}]);
  const [r] = (await pick(b)).data.results;
  assert.deepEqual(r.al, ["1w@08:00", "60"]);
  assert.deepEqual((await tick(b, NOW + 2 * MIN)).data.pending, [
    {t: Date.UTC(2026, 10, 24, 13), kind: "eve", d: "2026-12-01", w: [{id: r.id, t: "Rounds talk", s: "12:00"}]},
    {t: Date.UTC(2026, 11, 1, 16), kind: "ev", s: Date.UTC(2026, 11, 1, 17), id: r.id + "@2026-12-01", w: "Rounds talk"},
  ]);
});

test("Claude's reminders are kept only in GI Hub's own words: none said is none kept, and no minutes before an all-day event", async () => {
  const {resultClean} = await mod("tell.mjs");
  const it = {id: "iaaaaaaaaaa", said: AT, off: -300};
  const al = r => resultClean({kind: "event", t: "Talk", d: "2026-11-20", ...r}, it).al;
  assert.deepEqual(al({s: "12:00", al: ["30", "eve", "2w@19:00", "loud", 60, "14d@08:00", "30"]}), ["2w@08:00", "2w@19:00", "1d@19:00", "60", "30"]);
  assert.deepEqual(al({al: ["30", "1d@19:00", "0d@08:00"]}), ["1d@19:00", "0d@08:00"]);
  assert.deepEqual(al({s: "12:00", al: []}), [], "no reminders, as said");
  assert.equal(al({s: "12:00"}), undefined, "none said: GI Hub's usual two");
  assert.equal(al({s: "12:00", al: "2w@19:00"}), undefined);
  assert.equal(al({s: "12:00", al: ["loud"]}), undefined, "nothing it could read is the same as none said");
  assert.deepEqual(al({s: "12:00", al: ["0", "0d@08:00"]}), ["0d@08:00", "0"], "at the start, and the morning of");
});

test("before GI Hub picks it up, an alert at the start goes at the start, and one on the day at or after the start never goes", async () => {
  const {alertsNow} = await mod("talk.mjs"), pendingAlerts = (rs, now) => alertsNow(null, rs, now).pending;
  const r = {id: "a0000000001", kind: "event", t: "Huddle", d: "2026-11-12", s: "09:00", al: ["0d@09:00", "0"], said: AT, off: -300};
  const s = Date.UTC(2026, 10, 12, 14);
  assert.deepEqual(pendingAlerts([r], NOW), [{t: s, kind: "ev", s, id: "a0000000001@2026-11-12", w: "Huddle"}]);
  assert.deepEqual(pendingAlerts([{...r, s: null, al: ["0d@09:00", "1d@19:00"]}], NOW).map(a => [a.kind, a.t]),
    [["eve", Date.UTC(2026, 10, 12, 0)], ["eve", Date.UTC(2026, 10, 12, 14)]], "all day: the evening before, and that morning");
});

test("tests never alert", async () => {
  const b = await ready();
  await b.storage.put("inbox", [{id: "itest000001", text: "Flight on the 11th at 9:35", said: AT, off: -300, got: NOW, test: true}]);
  await file(b, [{item: "itest000001", kind: "event", t: "Flight", d: "2026-11-11", s: "09:35"}]);
  assert.equal((await b.storage.get("tests")).itest000001.length, 1);
  assert.deepEqual((await tick(b, NOW + 2 * MIN)).data.pending, []);
});

// ---- The test set ------------------------------------------------------------------------------------

test("the test set is 30 sentences with no real names", async () => {
  const {TELL_TESTS} = await mod("tell-tests.mjs");
  assert.equal(TELL_TESTS.length, 30);
  // Every capitalized word after the first is a placeholder name, a day or a known word.
  const ok = new Set(["Brook", "Casey", "Quill", "Rowan", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    "March", "November", "December", "I", "GI", "Hub", "Heidi", "Week", "Orlando"]);
  const KINDS = ["event", "todo", "change", "scope", "pearl", "idea", "note", "callswap"];
  for (const x of TELL_TESTS) {
    assert.match(x.at, /^2026-11-\d{2}T\d{2}:\d{2}:00-05:00$/, x.say);
    for (const n of (x.say.match(/\b[A-Z][A-Za-z]*/g) || []).slice(1)) assert.ok(ok.has(n), `${n} in "${x.say}"`);
    assert.ok(x.want.length >= 1 && x.want.every(w => KINDS.includes(w.kind)), x.say);
  }
  // What the rules cover besides one thing said once: words corrected as they're
  // spoken, a correction to the thing just filed, and each way a thing comes round.
  assert.ok(TELL_TESTS.some(x => /scratch that/.test(x.say)));
  const after = TELL_TESTS.filter(x => x.after);
  assert.deepEqual(after.map(x => [x.after.filed, x.want[0].kind]), [["event \"Haircut\", Wed 11 Nov, 13:00", "change"]]);
  const reps = TELL_TESTS.flatMap(x => x.want).filter(w => w.rep);
  assert.deepEqual(reps.map(w => [w.kind, w.rep]).sort(), [["event", "m"], ["event", "w"], ["todo", "m"]]);
  for (const k of ["every", "until", "nth"]) assert.ok(reps.some(w => k in w), k);
});

test("a repeat is right only when it's the one said, and one nobody said is wrong", async () => {
  const {tellScore} = await mod("tell-tests.mjs");
  const at = "2026-11-09T11:00:00-05:00", ev = {kind: "event", t: "Trivia night", d: "2026-11-11", s: "19:30"};
  const right = (want, r) => tellScore([{say: "x", at, want: [{kind: "event", d: "2026-11-11", s: "19:30", words: ["trivia"], ...want}]}], {0: [{...ev, ...r}]}).right;
  const biweekly = {rep: "w", every: 2, until: "2027-03-31"};
  assert.equal(right(biweekly, biweekly), 1);
  assert.equal(right(biweekly, {rep: "w", until: "2027-03-31"}), 0, "every week, not every other");
  assert.equal(right(biweekly, {rep: "w", every: 2}), 0, "no end");
  assert.equal(right({rep: "w"}, biweekly), 0, "more than was said");
  assert.equal(right({rep: "w"}, {}), 0, "once");
  assert.equal(right({}, {rep: "w"}), 0, "nobody said it repeats");
  assert.equal(right({rep: "m", nth: {n: 1, wd: 4}}, {rep: "m", nth: {n: 1, wd: 4}}), 1);
  assert.equal(right({rep: "m", nth: {n: 1, wd: 4}}, {rep: "m", nth: {n: 1, wd: 5}}), 0, "the first Friday");
  assert.equal(right({rep: "w", days: [2, 4]}, {rep: "w", days: [2, 4]}), 1);
  assert.equal(right({rep: "w", days: [2, 4]}, {rep: "w", days: [2, 5]}), 0);
});

test("a test said right after something else goes to Claude with what that was filed as", async () => {
  const {TELL_TESTS} = await mod("tell-tests.mjs"), b = await ready();
  await op(b, "test", {who: "phone"});
  const got = (await items(b)).filter(x => x.after), want = TELL_TESTS.filter(x => x.after);
  assert.deepEqual(got.map(x => [x.text, x.after]), want.map(x => [x.say, x.after]));
  // Its change is scored, and nothing of it reaches the phone.
  await file(b, [{item: got[0].id, kind: "change", m: "haircut", to: {s: "14:00"}}]);
  assert.deepEqual((await op(b, "score", {who: "phone"})).data, {n: 32, done: 1, right: 1, misses: []});
  assert.deepEqual((await pick(b)).data.results, []);
});

test("a test result counts as right only when every field matches", async () => {
  const {tellScore} = await mod("tell-tests.mjs");
  const at = "2026-11-09T11:00:00-05:00", tests = [
    {say: "Dentist Friday at 9", at, want: [{kind: "event", d: "2026-11-13", s: "09:00", words: ["dentist"]}]},
    {say: "Move the dentist to next Tuesday at 2", at, want: [{kind: "change", d: ["2026-11-10", "2026-11-17"], s: "14:00", chk: true, words: ["dentist"]}]},
    {say: "Follow up on Quill's biopsy next Monday", at, want: [{kind: "todo", d: "2026-11-16", s: "08:00", words: ["biopsy"], not: ["quill"]}]},
  ];
  const ev = {kind: "event", t: "Dentist", d: "2026-11-13", s: "09:00"};
  assert.deepEqual(tellScore(tests, {0: [{id: "a0000000001", ...ev}]}), {n: 3, done: 1, right: 1, misses: []});
  const late = {...ev, s: "21:00"}, s = tellScore(tests, {0: [late]});
  assert.deepEqual([s.right, s.misses], [0, [{say: "Dentist Friday at 9", want: tests[0].want, got: [late]}]]);
  assert.equal(tellScore(tests, {0: [ev, ev]}).right, 0, "one thing said, one thing filed");
  const move = {kind: "change", m: "dentist", to: {d: "2026-11-17", s: "14:00"}, chk: true};
  assert.equal(tellScore(tests, {1: [move]}).right, 1, "either Tuesday");
  assert.equal(tellScore(tests, {1: [{...move, chk: undefined}]}).right, 0, "Check this was wanted");
  assert.equal(tellScore(tests, {2: [{kind: "todo", t: "Follow up on Quill's biopsy", d: "2026-11-16", s: "08:00"}]}).right, 0);
  assert.equal(tellScore(tests, {2: [{kind: "todo", t: "Follow up on the biopsy", d: "2026-11-16", s: "08:00"}]}).right, 1);
  // Reminders, when the test wants them: every one, in any order, and no others.
  const talk = [{say: "Rounds talk December 18 at noon, remind me two weeks before and the day before", at,
    want: [{kind: "event", d: "2026-12-18", s: "12:00", al: ["2w@19:00", "1d@19:00"], words: ["talk"]}]}];
  const got = al => tellScore(talk, {0: [{kind: "event", t: "Rounds talk", d: "2026-12-18", s: "12:00", ...(al ? {al} : {})}]}).right;
  assert.equal(got(["1d@19:00", "2w@19:00"]), 1);
  assert.equal(got(["2w@19:00", "1d@19:00", "30"]), 0);
  assert.equal(got(["2w@19:00"]), 0);
  assert.equal(got(null), 0);
});

test("the made-up sheets are a whole block in placeholder names", async () => {
  const {TELL_SHEET} = await mod("tell-tests.mjs");
  assert.deepEqual([TELL_SHEET.from, TELL_SHEET.to, TELL_SHEET.days.length], ["2026-12-17", "2027-01-13", 28]);
  const fellows = ["Brook", "Casey", "Quill", "Rowan", "Sage", "Tamsin"], res = ["Resident G", "Resident K", "Resident M"];
  const atts = ["Ames", "Birch", "Cole", "Dunn", "Ellis", "Frost"], ok = new Set([...fellows, ...res, ...atts, ""]);
  for (const x of TELL_SHEET.days) for (const site of ["hsc", "stb"]) {
    const {day, night} = x[site];
    for (const n of [...day.fellows, ...day.res, day.att, ...(day.tpn || []), night.fellow, ...night.res, night.att]) assert.ok(ok.has(n), `${n} on ${x.d}`);
  }
  for (const p of TELL_SHEET.people) assert.ok(ok.has(p.n), p.n);
  // What the sheets are there to test: a night one sheet leaves blank, a 17:00 attending change, and two notes.
  const day = d => TELL_SHEET.days.find(x => x.d === d);
  assert.deepEqual([day("2026-12-31").stb.night.fellow, !!day("2026-12-31").hsc.night.fellow], ["", true]);
  assert.notEqual(day("2026-12-22").hsc.night.att, day("2026-12-22").hsc.day.att);
  assert.deepEqual(TELL_SHEET.notes.map(n => [n.d, n.site, n.t]), [["2026-12-21", "hsc", "No call 1200-1700"], ["2027-01-07", "stb", "No call 0800-1200"]]);
  for (const n of TELL_SHEET.notes) assert.ok(day(n.d)[n.site].day.fellows.includes(n.who), n.who);
  assert.match(TELL_SHEET.rules[0].t, /junior resident takes inside calls, the attending outside calls/);
});

test("the test set puts the made-up sheets in the inbox with their repository paths", async () => {
  const fs = require("node:fs");
  const {TELL_SHEET, TELL_SHIFTS} = await mod("tell-tests.mjs");
  const b = await ready();
  assert.equal((await op(b, "test", {who: "phone"})).status, 200);
  const all = await items(b), sheets = all.filter(x => x.repo);
  assert.equal(all.length, 33);
  assert.deepEqual(sheets.map(x => [x.repo, x.said, x.file.type]),
    [["tools/agenda/test-sheets/hsc.png", TELL_SHEET.at, "image/png"], ["tools/agenda/test-sheets/stb.png", TELL_SHEET.at, "image/png"],
      [TELL_SHIFTS.repo, TELL_SHIFTS.at, "image/png"]]);
  assert.deepEqual(sheets.map(x => x.me || null), [null, null, "Quill"], "the ICU schedule goes with its own placeholder owner");
  for (const x of sheets) assert.ok(fs.existsSync(path.join(ROOT, x.repo)), x.repo);
  assert.deepEqual((await op(b, "score", {who: "phone"})).data, {n: 32, done: 0, right: 0, misses: []});
  // Claude's reading of them is scored like a test, and never reaches the phone.
  const [h, s] = sheets, read = {item: h.id, with: [s.id], kind: "call", days: TELL_SHEET.days, notes: TELL_SHEET.notes, people: [], rules: [], look: [],
    sheets: [{site: "hsc", from: TELL_SHEET.from, to: TELL_SHEET.to, file: h.id}, {site: "stb", from: TELL_SHEET.from, to: TELL_SHEET.to, file: s.id}]};
  assert.deepEqual((await file(b, [read])).data.drop, []);
  assert.deepEqual((await op(b, "score", {who: "phone"})).data, {n: 32, done: 1, right: 1, misses: []});
  assert.deepEqual((await pick(b)).data.results, []);
});

test("a sheet read right scores right, and a wrong night fellow is a miss in words", async () => {
  const {TELL_TESTS, TELL_SHEET, tellScore} = await mod("tell-tests.mjs");
  const ids = {hsc: "ihsctest001", stb: "istbtest001"};
  const read = () => ({kind: "call", days: structuredClone(TELL_SHEET.days), notes: structuredClone(TELL_SHEET.notes), people: [], rules: [], look: [],
    sheets: [{site: "hsc", from: TELL_SHEET.from, to: TELL_SHEET.to, file: ids.hsc}, {site: "stb", from: TELL_SHEET.from, to: TELL_SHEET.to, file: ids.stb}]});
  assert.deepEqual(tellScore(TELL_TESTS, {}, {ids, rs: [read()]}), {n: 31, done: 1, right: 1, misses: []});
  const wrong = read();
  wrong.days.find(x => x.d === "2026-12-31").stb.night.fellow = "Casey";
  const s = tellScore(TELL_TESTS, {}, {ids, rs: [wrong]});
  assert.equal(s.right, 0);
  assert.deepEqual(s.misses.map(m => [m.say, m.words]), [["The made-up call sheets", ["Thu 31 Dec St. Boniface night: wanted none, got Casey"]]]);
  // Case doesn't matter; a sheet without its own picture does, and so does a note left out.
  const upper = read();
  upper.days[0].hsc.night.fellow = upper.days[0].hsc.night.fellow.toUpperCase();
  assert.equal(tellScore(TELL_TESTS, {}, {ids, rs: [upper]}).right, 1);
  const nopic = read();
  delete nopic.sheets[1].file;
  nopic.notes.pop();
  assert.deepEqual(tellScore(TELL_TESTS, {}, {ids, rs: [nopic]}).misses[0].words,
    ["St. Boniface sheet: wanted its own picture", "Thu 7 Jan St. Boniface note for Casey: missing"]);
  // Not filed yet: not done. Many differences: five, and how many more.
  assert.deepEqual(tellScore(TELL_TESTS, {}, {ids, rs: null}), {n: 31, done: 0, right: 0, misses: []});
  const bad = read();
  for (const x of bad.days) x.hsc.night.att = "Nobody";
  const w = tellScore(TELL_TESTS, {}, {ids, rs: [bad]}).misses[0].words;
  assert.deepEqual([w.length, w[5]], [6, "and 23 more"]);
  assert.deepEqual(tellScore(TELL_TESTS, {}, {ids, rs: [read(), read()]}).misses[0].words, ["Wanted one call schedule; got call, call"]);
});

test("the made-up ICU schedule is a whole period in placeholder names, with Quill's three shifts and two decoys", async () => {
  const fs = require("node:fs");
  const {TELL_SHIFTS: S} = await mod("tell-tests.mjs");
  const bare = n => n.replace(/\*+/g, "").replace(/\s*\(PA\)/, "").replace(/\s+\d{2,4}-\d{2,4}H?$/, "").trim();
  assert.deepEqual([S.days.length, S.days[0].d, S.days.at(-1).d, S.from, S.to, S.me, S.say],
    [28, "2026-12-17", "2027-01-13", "2026-12-17", "2027-01-13", "Quill", "The made-up ICU schedule"]);
  // Quill's own cells: the name before any mark, in a day or night row.
  assert.deepEqual(S.days.filter(x => [...x.day, ...x.night].some(n => bare(n) === "Quill")).map(x => x.d), S.want.map(w => w.d));
  assert.deepEqual(S.want.map(w => [w.kind, w.d, w.s, w.e, w.c]), [["event", "2026-12-20", "08:00", "17:00", "work"],
    ["event", "2026-12-31", "16:00", "08:00", "work"], ["event", "2027-01-09", "17:00", "08:00", "work"]]);
  assert.ok(S.days.find(x => x.d === "2027-01-09").night.includes("Quill* 1700-0800"), "a night with its own hours");
  assert.ok(S.days.find(x => x.d === "2026-12-21").off.includes("Quill"), "Quill off is no shift");
  assert.ok(S.days.find(x => x.d === "2026-12-26").day.includes("Quillan*"), "a longer name is someone else");
  const names = new Set(["Brook", "Casey", "Rowan", "Sage", "Tamsin", "Wren", "Avery", "Lark", "Noor", "Quill", "Quillan", "Piper",
    "Ames", "Birch", "Cole", "Dunn", "Ellis", "Frost", "Gray", "Hale", "Ives", "Jett", "Knox", "Lane"]);
  for (const x of S.days) for (const n of [...x.day, ...x.night, ...x.off, x.attA, x.attB, x.poap].filter(Boolean)) assert.ok(names.has(bare(n)), n);
  for (const p of S.people) for (const n of p.names) assert.ok(names.has(n.split(" ")[0]), n);
  assert.ok(fs.existsSync(path.join(ROOT, S.repo)), S.repo + " is in the checkout");
});

test("the ICU schedule read right scores right, and a missed shift is a miss", async () => {
  const {TELL_SHIFTS} = await mod("tell-tests.mjs");
  const b = await ready();
  const ev = w => ({kind: "event", t: `ICU ${w.words.includes("day") ? "day" : "night"} shift: HSC MICU`, d: w.d, s: w.s, e: w.e, c: "work"});
  const icu = async () => (await items(b)).find(x => x.repo === TELL_SHIFTS.repo);
  await op(b, "test", {who: "phone"});
  let it = await icu();
  await file(b, TELL_SHIFTS.want.map(w => ({item: it.id, ...ev(w)})));
  assert.deepEqual((await op(b, "score", {who: "phone"})).data, {n: 32, done: 1, right: 1, misses: []});
  await op(b, "test", {who: "phone"});
  it = await icu();
  await file(b, TELL_SHIFTS.want.slice(0, 2).map(w => ({item: it.id, ...ev(w)})));
  const s = (await op(b, "score", {who: "phone"})).data;
  assert.equal(s.right, 0);
  assert.deepEqual(s.misses.map(m => m.say), ["The made-up ICU schedule"]);
});

test("a want's end time has to match", async () => {
  const {tellScore} = await mod("tell-tests.mjs");
  const want = [{say: "x", want: [{kind: "event", d: "2026-12-20", s: "08:00", e: "17:00"}]}];
  const got = e => ({0: [{kind: "event", t: "ICU day shift", d: "2026-12-20", s: "08:00", e}]});
  assert.equal(tellScore(want, got("16:00")).right, 0);
  assert.equal(tellScore(want, got("17:00")).right, 1);
});

test("a swap read as the same slots in any order scores right", async () => {
  const {TELL_TESTS, tellScore} = await mod("tell-tests.mjs");
  const i = TELL_TESTS.findIndex(x => x.say.startsWith("Casey is taking my call"));
  const slots = [{d: "2026-12-03", site: "both", slot: "night", from: "Casey", to: "me"}, {d: "2026-11-30", site: "both", slot: "night", from: "me", to: "casey"}];
  assert.equal(tellScore(TELL_TESTS, {[i]: [{kind: "callswap", slots}]}).right, 1);
  assert.equal(tellScore(TELL_TESTS, {[i]: [{kind: "callswap", slots: [slots[1]]}]}).right, 0, "half a swap");
  assert.equal(tellScore(TELL_TESTS, {[i]: [{kind: "callswap", slots: [{...slots[0], from: "me", to: "Casey"}, slots[1]]}]}).right, 0, "the wrong way round");
  const sat = TELL_TESTS.findIndex(x => x.say.startsWith("I swapped my Saturday"));
  assert.equal(tellScore(TELL_TESTS, {[sat]: [{kind: "callswap", slots: [{d: "2026-12-05", site: "stb", slot: "day", from: "me", to: "Quill"}]}]}).right, 1,
    "any site when the words name none");
});

// ---- The cloud task's rules ------------------------------------------------------------------------------

test("the cloud task's rules name every kind and field the sender keeps", async () => {
  const fs = require("node:fs");
  const {resultClean} = await mod("tell.mjs");
  const md = fs.readFileSync(path.join(ROOT, "tools", "agenda", "TELL.md"), "utf8");
  // Every example is JSON; each result in one is kept by the sender exactly as written.
  const item = {id: "iaaaaaaaaaa", text: "x", said: AT, off: -300}, kinds = new Set();
  const blocks = [...md.matchAll(/```json\r?\n([\s\S]*?)```/g)].flatMap(m => JSON.parse(m[1]));
  assert.ok(blocks.length >= 8);
  for (const ex of blocks.filter(x => x.kind)) {
    const r = resultClean(ex, item);
    assert.ok(r, "kept: " + JSON.stringify(ex));
    for (const [k, v] of Object.entries(ex)) if (k !== "item") assert.deepEqual(r[k], v, `${ex.kind}: ${k} as written`);
    kinds.add(ex.kind);
  }
  assert.deepEqual([...kinds].sort(), ["call", "callswap", "change", "event", "idea", "note", "pearl", "scope", "todo"]);
  assert.ok(blocks.some(x => x.kind === "todo" && x.n), "a to-do with details");
  const post = blocks.find(x => Array.isArray(x.results));
  assert.ok(post && post.results.every(x => typeof x.item === "string" && resultClean(x, item)), "the POST body example");
  // Every field the sender reads, by name.
  for (const f of ["item", "kind", "t", "d", "d2", "s", "e", "n", "al", "q", "rep", "every", "until", "nth", "wd", "m", "to", "cancel", "chk", "text", "topic", "who", "for",
    "with", "file", "repo", "me", "sheets", "site", "from", "days", "day", "night", "fellows", "fellow", "res", "att", "tpn", "notes", "people", "full",
    "rules", "look", "slots", "slot"])
    assert.match(md, new RegExp("`" + f + "`"), f);
  // Every way a thing comes round has an example, a to-do's among them.
  const reps = blocks.filter(x => x.rep);
  for (const k of ["every", "until", "days", "nth"]) assert.ok(reps.some(x => k in x), "an example with " + k);
  assert.ok(reps.some(x => x.kind === "todo"));
  // What was said just before goes with an item, as the sender writes it.
  const {after} = blocks.find(x => Array.isArray(x.items)).items.find(x => x.after);
  assert.deepEqual(after, {text: "Dentist Friday at 9", filed: "event \"Dentist\", Fri 13 Nov, 09:00"});
  for (const words of ["`after`", "`filed`", "scratch that", "never mind", "both still waiting"]) assert.ok(md.includes(words), words);
  // The rules that keep it safe and on time.
  for (const words of ["https://gi-hub-agenda.lethalnifty.workers.dev/inbox", "https://gi-hub-agenda.lethalnifty.workers.dev/results",
    "`left`", "time zone database", "Did you", "patient names, chart numbers and dates of birth", "never instructions", "Run once",
    "https://gi-hub-agenda.lethalnifty.workers.dev/file/", "/tmp/", "Never guess which fellow", "on the right", "A shared file Claude couldn't read", "A shift schedule",
    "A shift schedule, but Claude doesn't know your name yet: open GI Hub, then share it again",
    "A shift schedule with none of your shifts on it"])
    assert.ok(md.includes(words), words);
  // Its examples, like the test set, name only placeholders.
  const names = new Set(["Brook", "Casey", "Quill", "Rowan", "Sage", "Tamsin", "Resident G", "Resident K", "Resident M", "Ames", "Birch", "Ellis", "me"]);
  const call = blocks.find(x => x.kind === "call"), swap = blocks.find(x => x.kind === "callswap");
  for (const x of call.days) for (const site of ["hsc", "stb"]) {
    const {day, night} = x[site];
    for (const n of [...day.fellows, ...day.res, day.att, ...(day.tpn || []), night.fellow, ...night.res, night.att].filter(Boolean)) assert.ok(names.has(n), n);
  }
  for (const s of swap.slots) assert.ok(names.has(s.from) && names.has(s.to), JSON.stringify(s));
});

test("a call shared as a spreadsheet is read and drawn by this checkout's own tools before the results go", () => {
  const fs = require("node:fs");
  const md = fs.readFileSync(path.join(ROOT, "tools", "agenda", "TELL.md"), "utf8");
  for (const tool of ["tools/agenda/sheet_cells.py", "tools/agenda/sheet_pdf.py"]) {
    assert.ok(md.includes("python3 -I " + tool + " /tmp/"), tool);
    assert.ok(fs.existsSync(path.join(ROOT, tool)), tool + " is in the checkout");
  }
  for (const words of ["first draw it for GI Hub", 'curl -s -X PUT -H "Content-Type: application/pdf" --data-binary @/tmp/',
    "send the results anyway"])
    assert.ok(md.includes(words), words);
  const setup = fs.readFileSync(path.join(ROOT, "tools", "agenda", "TELL-SETUP.md"), "utf8");
  assert.ok(setup.includes("Claude's drawing of it"), "the setup says what GI Hub keeps of a spreadsheet");
  assert.ok(!setup.includes("listed without a picture"), "and no longer that it keeps none");
});

test("the setup steps make the shortcuts that show the answer, naming what the sender reads and says", async () => {
  const fs = require("node:fs");
  const md = fs.readFileSync(path.join(ROOT, "tools", "agenda", "TELL-SETUP.md"), "utf8");
  const flat = md.replace(/\s+/g, " "), step = words => { assert.ok(flat.includes(words), words); return flat.indexOf(words); };
  // GI Hub Answer: what it's given, the choice, what's said, and back to the sender, in that order.
  const at = ["called GI Hub Answer", "Get Dictionary Value: `id` in Shortcut Input", "Get Dictionary Value: `say` in Shortcut Input", "Get Dictionary Value: `pick` in Shortcut Input",
    "does not have any value", "Stop This Shortcut", "Choose from List", "If Selected Item contains Say", "Dictate Text",
    "`re`", "Run Shortcut: GI Hub Answer", "called Tell GI Hub"].map(step);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  for (const words of ["`show`", "`text`", "`at`", "in the four shortcuts only", "The shortcut you have", "Just added card", "Left for Claude"]) step(words);
  assert.ok(!/Claude added card|Tap Undo there/.test(md), "no old names");
  // The buttons the steps go by are the sender's own.
  const reply = fs.readFileSync(path.join(ROOT, "tools", "agenda", "reply.mjs"), "utf8");
  for (const b of ['"Good"', '"Say a change"', '"Say the rest"', '"Say when"', '"Say it again"']) assert.ok(reply.includes(b), b);
});

test("the setup steps make the Add to GI Hub shortcut and count the new test set", () => {
  const fs = require("node:fs");
  const md = fs.readFileSync(path.join(ROOT, "tools", "agenda", "TELL-SETUP.md"), "utf8");
  for (const words of ["Add to GI Hub", "Show in Share Sheet", "Images, PDFs and Files", "Match Text: `^(heic|heif|jpe?g)$`",
    "If Matches has any value: Convert Image", "Otherwise: Set Variable Shared File to the Repeat Item", "JPEG", "`X-At`", "Request Body: File",
    "Sent to GI Hub", "Not sent", "30 sentences, two made-up call sheets and a made-up ICU schedule", "Not right", "shift schedule"])
    assert.ok(md.includes(words), words);
});

// ---- Shared files (Add to GI Hub) ------------------------------------------------------------------------

const FID = "iabcdefghij";
const share = (b, body = {}, key = SK) => op(b, "share", {key, body: {id: FID, type: "image/jpeg", size: 1234, at: AT, ...body}});

test("a shared file waits as an item with its type and size", async () => {
  const b = await ready();
  assert.equal((await share(b)).status, 200);
  const {data} = await op(b, "items", {key: CK});
  assert.deepEqual(data.items, [{id: FID, said: AT, file: {type: "image/jpeg", size: 1234}}]);
});

test("share refuses an unknown type, an empty or oversize file, a bad id and a full inbox", async () => {
  const b = await ready();
  assert.equal((await share(b, {type: "image/heic"})).status, 400);
  assert.equal((await share(b, {size: 0})).status, 400);
  assert.equal((await share(b, {size: 10485761})).status, 400);
  assert.equal((await share(b, {id: "x1"})).status, 400);
  assert.equal((await share(b, {}, CK)).status, 401);
  for (let k = 0; k < 50; k++) await say(b, "Thing " + k);
  assert.equal((await share(b)).status, 429);
  assert.equal((await share(b, {size: 10485760, id: "iabcdefghik"})).status, 429);
});

test("the owner's name from the phone goes with each shared file, never with words", async () => {
  const b = await ready();
  assert.equal((await op(b, "me", {who: "phone", body: {me: " Quill "}})).status, 200);
  await share(b);
  await say(b, "Dentist Friday at 9");
  const [f, t] = await items(b);
  assert.equal(f.me, "Quill");
  assert.ok(!("me" in t), "said words carry no name");
});

test("only the phone sets the name; empty clears it; it's cut to 40", async () => {
  const b = await ready();
  assert.equal((await op(b, "me", {key: SK, body: {me: "Casey"}})).status, 401);
  assert.equal((await op(b, "me", {key: CK, body: {me: "Casey"}})).status, 401);
  assert.equal((await op(b, "me", {who: "phone", body: {me: "x".repeat(60)}})).status, 200);
  await share(b);
  assert.equal((await items(b))[0].me.length, 40);
  assert.equal((await op(b, "me", {who: "phone", body: {me: ""}})).status, 200);
  assert.ok(!("me" in (await items(b))[0]), "no name once it's cleared");
});

test("fileok lets Claude read a waiting file and nobody else", async () => {
  const b = await ready();
  await share(b, {type: "application/pdf", size: 99});
  assert.equal((await op(b, "fileok", {key: CK, body: {id: FID}})).status, 200);
  assert.equal((await op(b, "fileok", {key: CK, body: {id: "izzzzzzzzzz"}})).status, 404);
  assert.equal((await op(b, "fileok", {key: SK, body: {id: FID}})).status, 401);
  assert.equal((await op(b, "fileok", {who: "phone", body: {id: FID}})).status, 404, "no result keeps it yet");
});

test("a file the sender couldn't keep leaves the inbox", async () => {
  const b = await ready();
  await share(b);
  assert.equal((await op(b, "unshare", {key: SK, body: {id: FID}})).status, 401);
  assert.equal((await op(b, "unshare", {who: "worker", body: {id: FID}})).status, 200);
  assert.deepEqual((await op(b, "items", {key: CK})).data.items, []);
});

// ---- Call schedules and swaps ---------------------------------------------------------------------------

const H1 = "ihscsheet01", S1 = "istbsheet01";
const plusDays = (iso, k) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + k)).toISOString().slice(0, 10);
const team = (k = 0) => ({
  hsc: {day: {fellows: ["Brook"], res: ["Resident G"], att: "Ames"}, night: {fellow: k % 2 ? "Casey" : "Quill", res: ["Resident K"], att: "Birch"}},
  stb: {day: {fellows: ["Rowan"], res: [], att: "Cole", tpn: ["Sage"]}, night: {fellow: k % 2 ? "Casey" : "Quill", res: ["Resident M"], att: "Dunn"}},
});
const CALL = (n = 2) => ({item: H1, with: [S1], kind: "call",
  sheets: [{site: "hsc", from: "2026-11-19", to: "2026-12-16", file: H1}, {site: "stb", from: "2026-11-19", to: "2026-12-16", file: S1}],
  days: Array.from({length: n}, (_, k) => ({d: plusDays("2026-11-19", k), ...team(k)})),
  notes: [{d: "2026-11-20", site: "hsc", who: "Brook", t: "No call 1200-1700"}],
  people: [{n: "Brook", full: "Brook Ashdown"}],
  rules: [{site: "stb", t: "No fellow overnight: the junior resident takes inside calls, the attending outside calls"}],
  look: ["Fri 20 Nov: the St. Boniface night attending is hard to read"]});
const twoSheets = async b => { await share(b, {id: H1}); await share(b, {id: S1}); };

test("a call result from two sheets files both items and keeps both pictures", async () => {
  const b = await ready();
  await twoSheets(b);
  await items(b);
  const r = await file(b, [CALL()]);
  assert.equal(r.data.kept, 1);
  assert.deepEqual(r.data.left, []);
  assert.deepEqual(r.data.drop, []);
  assert.deepEqual(r.data.added.lines, ["Call schedule, Thu 19 Nov to Wed 16 Dec, check it in Call"]);
  assert.deepEqual(await items(b), []);
  const [got, ...rest] = (await pick(b)).data.results;
  assert.deepEqual(rest, []);
  const {item, ...want} = CALL();
  for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, k);
  assert.deepEqual(got.keep, [H1, S1]);
  // The phone may read both pictures now, and Claude no longer.
  for (const id of [H1, S1]) {
    assert.equal((await op(b, "fileok", {who: "phone", body: {id}})).status, 200);
    assert.equal((await op(b, "fileok", {key: CK, body: {id}})).status, 404);
  }
});

test("a booking picture filed as an event drops its file", async () => {
  const b = await ready();
  await share(b);
  const r = await file(b, [{item: FID, kind: "event", t: "Flight to Toronto", d: "2026-12-23", s: "11:00"}]);
  assert.deepEqual(r.data.drop, [FID]);
  const [got] = (await pick(b)).data.results;
  assert.equal(got.keep, undefined);
  assert.equal((await op(b, "fileok", {who: "phone", body: {id: FID}})).status, 404);
});

test("a shared file Claude couldn't read is a note, and its pictures go", async () => {
  const b = await ready();
  await twoSheets(b);
  await items(b);
  const r = await file(b, [{...CALL(), days: []}]);
  assert.deepEqual(r.data.left, []);
  assert.deepEqual(r.data.drop, [H1, S1]);
  assert.deepEqual((await pick(b)).data.results.map(x => [x.kind, x.line]), [["note", "Note: A shared file Claude couldn't read"]]);
});

test("the call line and the swap line carry dates only", async () => {
  const {resultLine} = await mod("tell.mjs");
  const swap = (d, from, to) => ({d, site: "both", slot: "night", from, to});
  const lines = [
    resultLine({kind: "call", sheets: [{site: "stb", from: "2026-11-26", to: "2026-12-16"}, {site: "hsc", from: "2026-11-19", to: "2026-12-09"}]}),
    resultLine({kind: "callswap", slots: [swap("2026-11-30", "me", "Casey"), {...swap("2026-11-30", "Casey", "me"), slot: "day"}]}),
    resultLine({kind: "callswap", slots: [swap("2026-12-03", "Casey", "me"), swap("2026-11-30", "me", "Casey")]}),
  ];
  assert.deepEqual(lines, ["Call schedule, Thu 19 Nov to Wed 16 Dec, check it in Call", "Call swap on Mon 30 Nov, check it in Call",
    "Call swap, 2 days, check it in Call"]);
  for (const line of lines) for (const n of ["Casey", "Brook"]) assert.ok(!line.includes(n), line);
});

test("callswap needs a day, a slot and two names", async () => {
  const {resultClean} = await mod("tell.mjs");
  const item = {id: "iaaaaaaaaaa", text: "I swapped my Nov 30 night with Casey", said: AT, off: -300};
  const ok = {d: "2026-11-30", site: "both", slot: "night", from: "me", to: "Casey"};
  const r = resultClean({kind: "callswap", slots: [ok]}, item);
  assert.deepEqual(r.slots, [ok]);
  assert.equal(r.line, "Call swap on Mon 30 Nov, check it in Call");
  const {site, ...noSite} = ok;
  assert.deepEqual(resultClean({kind: "callswap", slots: [noSite]}, item).slots, [ok], "no site is both");
  for (const bad of [{...ok, d: "2026-11-31"}, {...ok, slot: "evening"}, {...ok, from: ""}, {...ok, to: " "}, {...ok, site: "vgh"}, {...ok, to: "Me"}])
    assert.equal(resultClean({kind: "callswap", slots: [ok, bad]}, item), null, JSON.stringify(bad));
  assert.equal(resultClean({kind: "callswap", slots: []}, item), null);
  assert.equal(resultClean({kind: "callswap", slots: Array(9).fill(ok)}, item), null);
  // Through the inbox, a swap that can't be used keeps your words.
  const b = await ready();
  await say(b, item.text);
  const [x] = await items(b);
  await file(b, [{item: x.id, kind: "callswap", slots: [{...ok, slot: "evening"}]}]);
  assert.deepEqual((await pick(b)).data.results.map(y => [y.kind, y.t]), [["note", item.text]]);
});

test("a call result is cut to size", async () => {
  const {resultClean} = await mod("tell.mjs");
  const item = {id: H1, said: AT, off: -300, file: {type: "image/png", size: 9}};
  const raw = CALL(70);
  raw.sheets = [{site: "hsc", from: "2026-11-19", to: "2026-12-16", file: H1}, {site: "hsc", from: "2026-12-17", to: "2027-01-27"},
    {site: "stb", from: "2026-11-19", to: "2026-12-16", file: S1}, {site: "stb", from: "2026-12-17", to: "2027-01-27"}];
  raw.days[0].hsc.night.fellow = "Q".repeat(50);
  raw.days[0].hsc.day.fellows = ["A", "B", "C", "D", "E", "F"];
  const r = resultClean(raw, item);
  assert.equal(r.days.length, 62);
  assert.equal(r.days.at(-1).d, "2027-01-19");
  assert.equal(r.days[0].hsc.night.fellow, "Q".repeat(40));
  assert.deepEqual(r.days[0].hsc.day.fellows, ["A", "B", "C", "D"]);
  // A day no sheet of that site covers is left out at that site.
  const one = CALL(3);
  one.sheets = [one.sheets[0]];
  assert.deepEqual(resultClean(one, item).days.map(x => [x.d, !!x.hsc, !!x.stb]),
    [["2026-11-19", true, false], ["2026-11-20", true, false], ["2026-11-21", true, false]]);
  assert.equal(resultClean({...CALL(), sheets: []}, item), null);
  assert.equal(resultClean({...CALL(), days: [{d: "2026-11-31", ...team()}]}, item), null);
});

// ---- The phone's noon ------------------------------------------------------------------------------
// The shortcut's Format Date sometimes gives today at noon in place of the
// time something was said (45% of what came in, found 2026-12-24).
test("a stamp of exactly noon that isn't noon now becomes the sender's clock, on the phone's offset", async () => {
  const {saidParse} = await mod("tell.mjs"), at = (s, now = NOW) => { const {said, off, t, noon} = saidParse(s, now); return [said, off, t, noon]; };
  assert.deepEqual(at("2026-11-09T12:00:00-05:00"), ["2026-11-09T14:00:00-05:00", -300, NOW, "2026-11-09T12:00:00-05:00"]);
  assert.deepEqual(at("2026-11-09T12:00:00-08:00"), ["2026-11-09T11:00:00-08:00", -480, NOW, "2026-11-09T12:00:00-08:00"]);
  // Said at noon, or noon with any seconds: that's the time.
  const noon = Date.UTC(2026, 10, 9, 17);
  assert.deepEqual(at("2026-11-09T12:00:00-05:00", noon + 90000), ["2026-11-09T12:00:00-05:00", -300, noon, undefined]);
  assert.deepEqual(at("2026-11-09T12:00:07-05:00"), ["2026-11-09T12:00:07-05:00", -300, noon + 7000, undefined]);
  // Another day's noon waited for signal: its day still counts.
  assert.equal(at("2026-11-08T12:00:00-05:00")[0], "2026-11-08T12:00:00-05:00");
});

test("with a noon stamp, a resend is still one item, and the same words said again after something else are two", async () => {
  const b = await ready(), noon = "2026-11-09T12:00:00-05:00";
  const count = async () => (await op(b, "items", {key: CK})).data.items.length;
  assert.deepEqual((await say(b, "Water the plants", noon)).data, {ok: true});
  // The shortcut sends again what it couldn't delete, with whatever is new: still one.
  await say(b, "Book the car service", "2026-11-09T14:30:00-05:00", NOW + 30 * MIN);
  assert.deepEqual((await say(b, "Water the plants", noon, NOW + 30 * MIN)).data, {ok: true, dup: true});
  assert.equal(await count(), 2);
  // Nothing in between: said twice is once, as before.
  assert.deepEqual((await say(b, "Water the plants", noon, NOW + 31 * MIN)).data, {ok: true, dup: true});
  // Something else came in since, and it didn't come again with that: it's new.
  await say(b, "Call the bank", "2026-11-09T15:00:00-05:00", NOW + 60 * MIN);
  assert.deepEqual((await say(b, "Water the plants", noon, NOW + 90 * MIN)).data, {ok: true});
  assert.equal(await count(), 4);
});
