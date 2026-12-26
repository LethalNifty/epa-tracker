// GI Hub's reminder sender, and Tell GI Hub's inbox: a Cloudflare Worker that
// sends every reminder on the minute, from the list the phone keeps up to date
// (alerts.js), and answers what you tell GI Hub: two small free AI models pick
// the words out (quick.mjs), it's filed and said back in the same request, and
// what they can't do waits for Claude. A reminder from the phone's list says
// only what kind it is and when; the phone writes the words from what it has
// saved. What you tell GI Hub is the one exception: its words wait in the inbox
// (tell.mjs) until they're filed, and what was filed until GI Hub picks it up
// (gone ten minutes after it confirms); the "added" push, and the alerts for
// what GI Hub hasn't picked up yet, carry their own words. So that "move the
// vet" can be answered, the phone also sends what GI Hub has (names, days and
// times, never details or notes) while Tell GI Hub is on.
// Its own Worker (wrangler.toml beside this file), never in functions/, which
// deploys to the fellows' site.
//
// Storage, the KV namespace AGENDA:
//   vapid   the sender's own key pair, made the first time it's asked
//   auth    the SHA-256 of the phone's token, set when the phone first connects
//   sub     the phone's push subscription
//   alerts  {at, list: [{t, kind, s?, d?, id?, ids?}]}, the next five weeks
//   sent    the reminders sent in the last quarter hour, so a late one goes only once
//   idea:<id>  {for, t, said}: an idea Claude filed, for the desktop to read
//   file:<id>  a picture, PDF or spreadsheet shared to Add to GI Hub, as it came, until
//              nobody needs it (3 days at most): Claude reads it, the phone keeps a
//              call sheet's picture or PDF
//   cards:...  new Anki cards for Study, and the phone's approvals (cards.mjs has its own list
//              of addresses and keys, under /cards)
// the Durable Object TELL (tell.mjs): the inbox, what GI Hub has, Claude's run, the results,
// and AI, Cloudflare's own models, free for this much (10,000 units a day; a sentence is about 16).
// Secrets, set once by the user: TASK_URL, the Claude task's start address,
// and TASK_TOKEN, its token.
//
// With the phone's token:
//   GET    /vapid    the sender's public key, for the phone to subscribe with (no token)
//   PUT    /sub      {sub, key}: this phone, subscribed with that key
//   PUT    /alerts   {list, ack?, have?}: every reminder the phone wants; ack, the results it
//                    now has (their call sheets go from KV: the phone keeps them now); have,
//                    its events and to-dos (talk.mjs), kept while Tell GI Hub is on
//   POST   /test     one test reminder, now
//   GET    /status   {sub, key, kept, next}
//   DELETE /sub      forget the phone, its reminders and its calendars (its token stays)
//   PUT    /tell     {shortcut, claude}: the fingerprints of the keys Settings made
//   DELETE /tell     Tell GI Hub off: neither key opens anything
//   PUT    /tell/me  {me}: the owner's name as the call sheets write it, for shift schedules
//   GET    /results  what Claude filed that the phone hasn't confirmed, and whether anything waits
//   DELETE /idea/<id>  an idea taken back with Undo
//   POST   /tell/test  the test set (tell-tests.mjs) into the inbox; GET: how Claude did
//   GET    /file/<id>  a picture a result Claude filed keeps (a call sheet), until confirmed
// With the shortcut's key (or the phone's token, from the + box):
//   POST   /inbox    {text, at, show?}: something said, and the phone's clock then. With
//                    show the answer is {id, say, lines, pick}: the words to show and the
//                    buttons; without it a notification says it. {re, pick, show?}: a
//                    button tapped under answer re, with text when it's one to say
//                    something (and at, or it's now, where re was said). Or a picture,
//                    PDF or text as the body, its time in X-At (Add to GI Hub)
// Calendar sharing has its own list, under /calendar and /feed (calendar.mjs).
// With Claude's key:
//   GET    /inbox    what waits to be filed
//   GET    /file/<id>  a shared file while it waits
//   POST   /results  {results}: what Claude filed, by item
import {newVapid, sendPush} from "./webpush.mjs";
import {tellId, FILE_MAX, XLSX} from "./tell.mjs";
import {messages, SCHEMA} from "./quick.mjs";
import {ASK_MAX, sentAnswer} from "./reply.mjs";
import {cardsRoute} from "./cards.mjs";
import {MISSENT, calendarRoute, feedAnswer, isCopy} from "./calendar.mjs";
export {Tell} from "./tell.mjs";

const ORIGIN = "https://lethalnifty.github.io";
const SUBJECT = "https://lethalnifty.github.io/epa-tracker/";
const KINDS = ["week", "ask", "pearls", "call", "study", "eve", "ev", "todo"];
const MAX = 800, MAX_BYTES = 200000, DAY = 864e5, MINUTE = 60000;
// Where a phone's push address can be: Apple's, and the other browsers' push services.
const PUSH_HOST = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
// How long the push service keeps trying a phone that's offline: an event's
// 30-minute alert and a call's hour are no use after the fact.
const TTL = {ev: 1800, call: 3600, test: 600}, TTL_REST = 21600;
const HEADERS = {
  "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store", Vary: "Origin",
};
const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body),
  {status, headers: body === undefined ? HEADERS : {...HEADERS, "Content-Type": "application/json"}});

const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
  .map(b => b.toString(16).padStart(2, "0")).join("");
// The bearer token's fingerprint matches the one kept; with claim, the first
// phone to connect sets it.
async function allowed(req, env, claim) {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get("Authorization") || "");
  if (!m) return false;
  const h = await sha256(m[1]), kept = await env.AGENDA.get("auth");
  if (kept) return kept === h;
  if (!claim) return false;
  await env.AGENDA.put("auth", h);
  return true;
}
async function vapid(env) {
  const kept = await env.AGENDA.get("vapid");
  if (kept) return JSON.parse(kept);
  const v = await newVapid();
  await env.AGENDA.put("vapid", JSON.stringify(v));
  return v;
}
const readJSON = async req => { try { return JSON.parse(await req.text()); } catch (e) { return null; } };
function subOk(s) {
  try {
    const u = new URL(s.endpoint);
    return u.protocol === "https:" && PUSH_HOST.test(u.hostname) && typeof s.keys.p256dh === "string" && s.keys.p256dh.length < 200 &&
      typeof s.keys.auth === "string" && s.keys.auth.length < 100;
  } catch (e) { return false; }
}
// One reminder made whole, or null: a kind, a time from a day back to 40 days
// ahead, and only the fields the phone reads (a stretch's or an event's start,
// a day, an event's id) and the ids of the events an evening is for.
function alertClean(a, now) {
  if (!a || !KINDS.includes(a.kind) || !Number.isInteger(a.t) || a.t < now - DAY || a.t > now + 40 * DAY) return null;
  const out = {t: a.t, kind: a.kind};
  if (Number.isInteger(a.s)) out.s = a.s;
  if (typeof a.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.d)) out.d = a.d;
  if (typeof a.id === "string" && /^[a-z0-9]{1,25}@\d{4}-\d{2}-\d{2}$/.test(a.id)) out.id = a.id;
  if (a.kind === "eve" && Array.isArray(a.ids)) { const ids = a.ids.filter(x => typeof x === "string" && /^[a-z0-9]{1,25}$/.test(x)).slice(0, 50); if (ids.length) out.ids = ids; }
  return out;
}
async function push(env, sub, msg, fetchImpl) {
  let r = {status: 0};
  for (let k = 0; k < 2; k++) {
    try { r = await sendPush(sub, msg, await vapid(env), {subject: SUBJECT, ttl: TTL[msg.kind] || TTL_REST, fetchImpl}); }
    catch (e) { r = {status: 0}; }
    if (r.status && r.status < 500 && r.status !== 429) break;
  }
  // Gone: the phone turned reminders off or dropped the connection. GI Hub
  // sees it next time it opens and offers to turn them on again.
  if (r.status === 404 || r.status === 410) await env.AGENDA.delete("sub");
  return r.status;
}

// The cron, every minute (`at`, the run's scheduled time): the reminders due in
// the minute up to it, and any that a run Cloudflare skipped, or a push service
// too busy to answer, left behind: those go once they're three minutes late, up
// to a quarter hour. What went out is kept a quarter hour so nothing goes twice
// (three minutes gives storage time to agree). Reads a key or two a minute and
// writes only after it sends.
//
// told (tellTick): pending, the alerts that what was filed needs until the phone
// has it, and over, the things whose alerts in the phone's plan are out of date
// (moved or cancelled out loud). Neither counts once the plan read here is at
// least as new as the phone's confirming it (that plan has it), so a thing
// alerts once whichever copy of the plan this reads. Alerts that share a key go
// as one push, an evening's events joined; an evening some of whose events are
// over goes without those (gone), and one with none left doesn't go.
const LATE = 3 * MINUTE, CATCH_UP = 15 * MINUTE;
const alertKey = a => `${a.t}:${a.kind}:${a.id || a.d || a.s || ""}`;
export async function sendDue(env, at, fetchImpl = fetch, {pending = [], over = []} = {}) {
  const raw = await env.AGENDA.get("alerts"), plan = raw ? JSON.parse(raw) : {list: []};
  const isDue = a => a.t <= at && a.t > at - CATCH_UP && (a.t > at - MINUTE || a.t <= at - LATE), counts = x => !(x.ack && plan.at >= x.ack);
  const due = new Map();
  for (const x of pending.filter(x => isDue(x) && counts(x))) {
    const {ack, ...a} = x, k = alertKey(a), had = due.get(k);
    if (!had) due.set(k, a);
    else if (a.kind === "eve") had.w.push(...a.w.filter(y => !had.w.some(z => z.id === y.id)));
  }
  for (const x of (plan.list || []).filter(isDue)) {
    const {ids, ...a} = x, k = alertKey(a), its = ids || (a.id ? [a.id.split("@")[0]] : []), had = due.get(k);
    const gone = over.filter(o => counts(o) && its.includes(o.id)).map(({id, r}) => ({id, r})), some = ids && gone.length ? {gone} : {};
    if (had) Object.assign(had, some);
    else if (!gone.length || gone.length < its.length) due.set(k, {...a, ...some});
  }
  if (!due.size) return 0;
  const sentRaw = await env.AGENDA.get("sent"), done = new Set(sentRaw ? JSON.parse(sentRaw) : []);
  const left = [...due.values()].filter(a => !done.has(alertKey(a))).sort((a, b) => a.t - b.t);
  if (!left.length) return 0;
  const subRaw = await env.AGENDA.get("sub");
  if (!subRaw) return 0;
  const sub = JSON.parse(subRaw);
  let sent = 0, more = false;
  for (const a of left) {
    const status = await push(env, sub, a, fetchImpl);
    if (status === 404 || status === 410) { console.log("The phone isn't connected to reminders any more."); break; }
    // Answered, either way: done. No answer, too busy, or failing: tried again later.
    if (status && status < 500 && status !== 429) { done.add(alertKey(a)); more = true; }
    if (status >= 200 && status < 300) sent++;
    else console.log("The push service turned a reminder away (" + status + ").");
  }
  if (more) await env.AGENDA.put("sent", JSON.stringify([...done].filter(k => parseInt(k, 10) > at - CATCH_UP - MINUTE)));
  return sent;
}

// ---- Tell GI Hub -----------------------------------------------------------------------------------
// One request to the inbox: {status, data}. who is "phone" only when the
// phone's token was matched here, "worker" only for this Worker's own calls;
// any other key goes as its fingerprint, for the inbox to match.
async function tellOp(env, op, {who = null, fp = null, now, body = null}) {
  const stub = env.TELL.get(env.TELL.idFromName("inbox"));
  const res = await stub.fetch(new Request("https://tell/op", {method: "POST", body: JSON.stringify({op, who, fp, now, body})}));
  return res.json();
}
async function caller(req, env) {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get("Authorization") || "");
  if (!m) return {who: null, fp: null};
  const h = await sha256(m[1]), kept = await env.AGENDA.get("auth");
  return kept === h ? {who: "phone", fp: null} : {who: null, fp: h};
}
// A JSON body no longer than max: undefined when it's longer, null when it isn't JSON.
async function readCapped(req, max) {
  const text = await req.text();
  if (text.length > max) return undefined;
  try { return JSON.parse(text); } catch (e) { return null; }
}
const RESULT_ID = /^a[a-z0-9]{10}$/, ITEM_ID = /^i[a-z0-9]{10}$/;
// Shared files nobody needs any more. One that won't go now expires on its own.
async function dropFiles(env, ids) {
  for (const id of Array.isArray(ids) ? ids : []) { try { await env.AGENDA.delete("file:" + id); } catch (e) {} }
}
const obj = b => (b && typeof b === "object" ? b : {});
const FILE_KEEP = 3 * 86400, TEXT_BYTES = 20000;   // seconds a shared file waits at most; the most a text body can be
// Whether the bytes hold this ASCII text anywhere (a zip's file names).
function hasText(b, text) {
  const t = new TextEncoder().encode(text);
  for (let i = b.indexOf(t[0]); i >= 0 && i <= b.length - t.length; i = b.indexOf(t[0], i + 1))
    if (t.every((x, k) => b[i + k] === x)) return true;
  return false;
}
// What a shared body is, from its first bytes: "image/jpeg", "image/png",
// "application/pdf", a spreadsheet (a zip with xl/workbook.xml in it),
// "text" (UTF-8 with no NULs), or null.
export function sniff(b) {
  const starts = sig => sig.every((x, i) => b[i] === x);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  if (starts([0x50, 0x4b, 0x03, 0x04]) && hasText(b, "xl/workbook.xml")) return XLSX;
  if (b.includes(0)) return null;
  try { new TextDecoder("utf-8", {fatal: true}).decode(b); return "text"; } catch (e) { return null; }
}
// The two small free models that pick the words out of what was said, both asked
// at once. The first is the better reader (tried on 130 made-up sentences); the
// second is a second look.
const MODELS = [["@cf/google/gemma-4-26b-a4b-it", {response_format: {type: "json_schema", json_schema: {name: "items", schema: SCHEMA}}}], ["@cf/zai-org/glm-4.7-flash", {}]];
// Both answers, or null for one that failed or took too long: so many
// milliseconds at most for the two, and so many more for the other once one has answered.
export async function readBoth(env, text, last, {most = 8000, more = 1500} = {}) {
  const got = [null, null], timers = [], wait = ms => new Promise(ok => timers.push(setTimeout(ok, ms)));
  const asked = MODELS.map(async ([model, extra], i) => {
    const r = await env.AI.run(model, {messages: messages(text, {last}), max_completion_tokens: 700, temperature: 0, chat_template_kwargs: {enable_thinking: false}, ...extra});
    got[i] = r.response ?? r.choices?.[0]?.message?.content ?? null;
    if (got[i] === null) throw new Error("no answer");
  });
  await Promise.race([Promise.any(asked).catch(() => {}), wait(most)]);
  if (got.some(x => x !== null)) await Promise.race([Promise.allSettled(asked), wait(more)]);
  timers.forEach(clearTimeout);
  return [...got];
}
// Something said, typed, or tapped under an answer. It's in the inbox before
// anything else, so whatever fails after that, Claude files it. The answer goes
// back to a caller that shows it (there's always one to show, unless what was said
// is old by now), or to the phone as a notification.
async function answered(b, env, now, fetchImpl, ask) {
  if (isCopy(b.text)) return reply(400, {error: MISSENT});
  const spoken = typeof b.text === "string" && b.text.trim() !== "", shown = a => ({id: a.id, say: a.lines.join("\n"), lines: a.lines, pick: a.pick});
  if (typeof b.pick === "string" && !spoken) {
    const r = await ask("pick", {re: b.re, pick: b.pick});
    return reply(r.status, r.status === 200 ? {ok: true, ...shown(r.data)} : r.data);
  }
  const r = await ask("say", {text: b.text, at: b.at, re: b.re});
  if (r.status !== 200) return reply(r.status, r.data);
  const kept = {ok: true, ...(r.data.dup ? {dup: true} : {})}, sent = b.show ? {...kept, ...shown(sentAnswer())} : kept;
  // The phone hasn't said what GI Hub has (an older one), or there's nobody to ask: Claude's, as before.
  if (!r.data.id || (!r.data.lines && !env.AI)) return reply(200, sent);
  try {
    const {id, text, last, late} = r.data;
    let a = r.data;
    if (!a.lines) {
      const [one, two] = text.length <= ASK_MAX ? await readBoth(env, text, last) : [null, null];
      a = (await tellOp(env, "quick", {who: "worker", now, body: {id, a: one, b: two}})).data;
    }
    if (b.show && !late) return reply(200, {...kept, ...shown({...a, id})});
    const sub = a.push ? await env.AGENDA.get("sub") : null;
    if (sub) await push(env, JSON.parse(sub), {kind: "added", t: now, say: a.push}, fetchImpl);
    return reply(200, kept);
  } catch (e) { console.log("Kept, but the quick answer didn't work."); }
  return reply(200, sent);
}
async function tellRoute(req, env, now, fetchImpl, path, m) {
  if (!env.TELL) return reply(404, {error: "not found"});
  const {who, fp} = await caller(req, env), ask = (op, body) => tellOp(env, op, {who, fp, now, body});
  const out = r => reply(r.status, r.data);
  if (path === "/inbox" && m === "POST" && /^application\/json\b/i.test(req.headers.get("Content-Type") || "")) {
    const b = await readCapped(req, TEXT_BYTES);
    if (b === undefined) return reply(413, {error: "too long"});
    return answered(obj(b), env, now, fetchImpl, ask);
  }
  // Add to GI Hub: a picture, a PDF, a spreadsheet or text as it came, its
  // time in X-At. The inbox checks the key and makes room before the bytes go in KV.
  if (path === "/inbox" && m === "POST") {
    const bytes = new Uint8Array(await req.arrayBuffer()), at = req.headers.get("X-At") || "", type = sniff(bytes);
    if (bytes.length > FILE_MAX) return reply(413, {error: "too big"});
    if (type === "text") {
      if (bytes.length > TEXT_BYTES) return reply(413, {error: "too long"});
      const text = new TextDecoder().decode(bytes);
      let j = null;
      try { j = JSON.parse(text); } catch (e) {}
      if (j && typeof j === "object" && typeof j.text === "string") return answered(j, env, now, fetchImpl, ask);
      if (isCopy(text)) return reply(400, {error: MISSENT});
      const r = await ask("say", {text, at});
      return reply(r.status, r.status === 200 ? {ok: true, ...(r.data.dup ? {dup: true} : {})} : r.data);
    }
    if (!type) return reply(415, {error: "not a picture, a PDF or a spreadsheet"});
    const id = tellId("i"), r = await ask("share", {id, type, size: bytes.length, at});
    if (r.status !== 200) return out(r);
    try { await env.AGENDA.put("file:" + id, bytes, {expirationTtl: FILE_KEEP}); }
    catch (e) {
      await tellOp(env, "unshare", {who: "worker", now, body: {id}});
      return reply(500, {error: "the sender couldn't keep it"});
    }
    return out(r);
  }
  if (path === "/inbox" && m === "GET") return out(await ask("items"));
  // A shared file's bytes, to whoever the inbox says may read them.
  if (path.startsWith("/file/") && m === "GET") {
    const id = path.slice(6);
    if (!ITEM_ID.test(id)) return reply(400, {error: "not a file"});
    const r = await ask("fileok", {id});
    if (r.status !== 200) return out(r);
    const bytes = await env.AGENDA.get("file:" + id, "arrayBuffer"), type = bytes ? sniff(new Uint8Array(bytes)) : null;
    if (!type || type === "text") return reply(404, {error: "gone"});
    return new Response(bytes, {status: 200, headers: {...HEADERS, "Content-Type": type}});
  }
  // Claude's drawing of a spreadsheet it read, a PDF, in the spreadsheet's
  // place. The inbox checks the key and the item before the bytes go in KV.
  if (path.startsWith("/file/") && m === "PUT") {
    const id = path.slice(6);
    if (!ITEM_ID.test(id)) return reply(400, {error: "not a file"});
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > FILE_MAX) return reply(413, {error: "too big"});
    if (sniff(bytes) !== "application/pdf") return reply(415, {error: "not a PDF"});
    const r = await ask("drawn", {id, type: "application/pdf", size: bytes.length});
    if (r.status !== 200) return out(r);
    try { await env.AGENDA.put("file:" + id, bytes, {expirationTtl: FILE_KEEP}); }
    catch (e) { return reply(500, {error: "the sender couldn't keep it"}); }
    return out(r);
  }
  if (path === "/results" && m === "POST") {
    const b = await readCapped(req, 400000);
    if (b === undefined) return reply(413, {error: "too many results"});
    const r = await ask("file", {results: obj(b).results});
    if (r.status !== 200) return out(r);
    await dropFiles(env, r.data.drop);
    // Filed, whatever happens next. Ideas wait for the desktop (it lists idea: keys);
    // the phone hears what was added.
    try {
      for (const i of r.data.ideas) await env.AGENDA.put("idea:" + i.id, JSON.stringify({for: i.for, t: i.t, said: i.said}));
      const subRaw = r.data.added ? await env.AGENDA.get("sub") : null;
      if (subRaw) await push(env, JSON.parse(subRaw), r.data.added, fetchImpl);
    } catch (e) { console.log("Filed, but the idea or the push didn't go."); }
    const {kept, skipped, left} = r.data;
    return reply(200, {ok: true, kept, skipped, left});
  }
  if (who !== "phone") return reply(401, {error: "locked"});
  if (path === "/results" && m === "GET") return out(await ask("results"));
  if (path === "/tell" && m === "PUT") {
    const b = obj(await readCapped(req, 2000));
    return out(await ask("keys", {shortcut: b.shortcut, claude: b.claude}));
  }
  if (path === "/tell" && m === "DELETE") return out(await ask("off"));
  if (path === "/tell/me" && m === "PUT") return out(await ask("me", {me: obj(await readCapped(req, 2000)).me}));
  if (path === "/tell/test" && m === "POST") return out(await ask("test"));
  if (path === "/tell/test" && m === "GET") return out(await ask("score"));
  if (path.startsWith("/idea/") && m === "DELETE") {
    const id = path.slice(6);
    if (!RESULT_ID.test(id)) return reply(400, {error: "not an idea"});
    await env.AGENDA.delete("idea:" + id);
    return reply(204);
  }
  return reply(405, {error: "not allowed"});
}

// The inbox's minute check: start Claude when it's time, and return the alerts
// that what was filed needs until the phone has it, and the things whose alerts
// in the phone's plan are over (sendDue). Never throws: the phone's own
// reminders go whatever the inbox does.
const TASK = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/;
export async function tellTick(env, at, fetchImpl = fetch) {
  const none = {pending: [], over: []};
  if (!env.TELL) return none;
  const ready = TASK.test(env.TASK_URL || "") && typeof env.TASK_TOKEN === "string" && env.TASK_TOKEN.length > 0;
  let r;
  try { r = await tellOp(env, "tick", {who: "worker", now: at, body: {at, ready}}); }
  catch (e) { console.log("The inbox didn't answer."); return none; }
  if (r.status !== 200) return none;
  if (r.data.fire) {
    let status = 0, retry;
    try {
      const res = await fetchImpl(env.TASK_URL, {method: "POST", headers: {Authorization: "Bearer " + env.TASK_TOKEN,
        "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01"}});
      status = res.status;
      retry = retryAfter(res, at);
    } catch (e) {}
    try { await tellOp(env, "fired", {who: "worker", now: at, body: {at, status, retry}}); }
    catch (e) { console.log("Claude was started, but the inbox didn't hear how it went."); }
  }
  return {pending: r.data.pending || [], over: r.data.over || []};
}
// Retry-After as seconds (or a date), from `at`.
function retryAfter(res, at) {
  const v = res.headers && typeof res.headers.get === "function" ? (res.headers.get("Retry-After") || "").trim() : "";
  if (/^\d+$/.test(v)) return +v;
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.round((t - at) / 1000)) : undefined;
}

// Any failure (storage down) still answers, with the headers that let the
// phone read it, so it reads as a refusal rather than no connection.
export async function handle(req, env, now = Date.now(), fetchImpl = fetch) {
  try { return await route(req, env, now, fetchImpl); }
  catch (e) { return reply(500, {error: "the sender failed"}); }
}

async function route(req, env, now, fetchImpl) {
  if (req.method === "OPTIONS") return reply(204);
  const asked = new URL(req.url).pathname, m = req.method;
  // The end of the calendar shortcut's address is typed by hand: a capital, or a
  // space or slash after it, is still that address.
  const path = m === "POST" && /^\/calendar(?:%20|\/)*$/i.test(asked) ? "/calendar" : asked;
  if (path === "/vapid" && m === "GET") return reply(200, {key: (await vapid(env)).pub});
  if (path === "/sub" && m === "PUT") {
    const body = await readJSON(req);
    if (!body || !subOk(body.sub) || typeof body.key !== "string") return reply(400, {error: "not a push subscription"});
    if (body.key !== (await vapid(env)).pub) return reply(409, {error: "subscribed with another sender's key"});
    // A phone that takes the sender over starts with nothing shared: the one before may have had calendars here.
    const taken = await env.AGENDA.get("auth");
    if (!(await allowed(req, env, true))) return reply(401, {error: "connected to another phone"});
    if (!taken && env.TELL) await tellOp(env, "calgone", {who: "phone", now});
    await env.AGENDA.put("sub", JSON.stringify({endpoint: body.sub.endpoint, keys: {p256dh: body.sub.keys.p256dh, auth: body.sub.keys.auth}}));
    return reply(200, {ok: true});
  }
  if (["/inbox", "/results", "/tell", "/tell/me", "/tell/test"].includes(path) || path.startsWith("/idea/") || path.startsWith("/file/"))
    return tellRoute(req, env, now, fetchImpl, path, m);
  if (path.startsWith("/feed/"))
    return (env.TELL && await feedAnswer(req, m, {sha256, ask: (op, body) => tellOp(env, op, {who: "worker", now, body})})) || reply(404, {error: "not found"});
  if (path === "/feed" || path === "/calendar" || path.startsWith("/calendar/")) {
    if (!env.TELL) return reply(404, {error: "not found"});
    const as = await caller(req, env);
    return calendarRoute(req, path, m, {ask: (op, body = null) => tellOp(env, op, {...as, now, body}), reply, headers: HEADERS});
  }
  if (path === "/cards" || path.startsWith("/cards/")) return cardsRoute(req, env, await caller(req, env), path, m, reply, HEADERS, now);
  if (!["/alerts", "/test", "/status", "/sub"].includes(path)) return reply(404, {error: "not found"});
  if (!(await allowed(req, env, false))) return reply(401, {error: "locked"});
  if (path === "/alerts" && m === "PUT") {
    const text = await req.text();
    if (text.length > MAX_BYTES) return reply(413, {error: "too many reminders"});
    let body = null;
    try { body = JSON.parse(text); } catch (e) {}
    if (!body || !Array.isArray(body.list)) return reply(400, {error: "not a list of reminders"});
    const list = body.list.map(a => alertClean(a, now)).filter(Boolean).sort((a, b) => a.t - b.t).slice(0, MAX);
    await env.AGENDA.put("alerts", JSON.stringify({at: now, list}));
    // What was filed that this plan now has (the inbox keeps it ten minutes
    // more, for a minute check that reads an older copy of the plan), and what
    // GI Hub has now. have in the answer: it was kept.
    const ack = Array.isArray(body.ack) ? body.ack.filter(id => typeof id === "string" && RESULT_ID.test(id)).slice(0, 200) : [];
    const told = (ack.length || body.have !== undefined) && env.TELL ? obj((await tellOp(env, "ack", {who: "worker", now, body: {ids: ack, at: now, have: body.have}})).data) : {};
    await dropFiles(env, told.drop);
    const next = list.find(a => a.t > now);
    return reply(200, {kept: list.length, next: next ? next.t : null, ...(told.have ? {have: true} : {})});
  }
  if (path === "/test" && m === "POST") {
    const subRaw = await env.AGENDA.get("sub");
    if (!subRaw) return reply(404, {error: "no phone connected"});
    return reply(200, {status: await push(env, JSON.parse(subRaw), {kind: "test", t: now}, fetchImpl)});
  }
  if (path === "/status" && m === "GET") {
    const subRaw = await env.AGENDA.get("sub"), raw = await env.AGENDA.get("alerts");
    const list = raw ? JSON.parse(raw).list || [] : [], next = list.find(a => a.t > now);
    return reply(200, {sub: !!subRaw, key: (await vapid(env)).pub, kept: list.length, next: next ? next.t : null});
  }
  // Turn off: the phone and its reminders go; its token stays, so only this
  // phone can turn them back on (the repo is public, so anyone could otherwise
  // take a freed sender). A new phone: `npx wrangler kv key delete auth`.
  if (path === "/sub" && m === "DELETE") {
    if (env.TELL) await tellOp(env, "calgone", {who: "phone", now});
    for (const k of ["sub", "alerts"]) await env.AGENDA.delete(k);
    return reply(204);
  }
  return reply(405, {error: "not allowed"});
}

export default {
  async fetch(req, env) { return handle(req, env); },
  async scheduled(controller, env) {
    const at = controller.scheduledTime;
    await sendDue(env, at, fetch, await tellTick(env, at));
  },
};
