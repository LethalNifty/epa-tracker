// Tell GI Hub's inbox: a Durable Object (SQLite storage, on the free plan) that
// keeps what you say until Claude files it, and what Claude filed until GI Hub
// picks it up. It is a Durable Object rather than KV because three writers in
// three places touch the same list (the shortcut, Claude in the cloud, the
// phone), and KV's last write wins across locations, which would lose things
// said. It only stores and decides: worker.mjs makes every network call.
//
// Storage:
//   keys     {shortcut, claude}: SHA-256 fingerprints of the keys Settings made
//   inbox    [{id, text | file, said, off, got, test?}]: what waits for Claude. said
//            is the phone's clock with its offset, off that offset in minutes;
//            file {type, size} is a picture, PDF or spreadsheet shared to Add to GI Hub, its
//            bytes in KV under file:<id> (worker.mjs), 3 days at most
//   seen     {hash: {at, id}}: what was said lately, so a resend from Reminders is one item
//   run      {at, took, tries, next, err, fails, firing}: Claude's run
//   results  [{id, item, kind, ..., said, off, line, at, with?, keep?, ack?}]: what
//            Claude filed, until the phone confirms it (and ten minutes more), 200
//            at most. with: the other items it came from (one share's sheets);
//            keep: the shared files the phone keeps with it (call sheets)
//   tests    {item id: results}, testIds [item id by place in the set], testSheet
//            {hsc, stb}: the items the made-up sheets went in as: the test run
//   last     when Claude last filed anything
//
// A request is a POST of {op, who, fp, now, body}: who is "phone" when the
// Worker matched the phone's token, "worker" for the Worker's own calls; fp is
// the SHA-256 of any other bearer key. The answer is {status, data}.
import {TELL_TESTS, TELL_SHEET, TELL_SHIFTS, tellScore} from "./tell-tests.mjs";
import {DAY, ITEM_ID, MINUTE, TEXT_MAX, list, pad, rec, resultClean, str, tellId} from "./items.mjs";
import {alertsNow} from "./talk.mjs";
export {resultClean, resultLine, tellId} from "./items.mjs";

const INBOX_MAX = 50, SEEN_KEEP = 3 * DAY, UNREAD = "A shared file Claude couldn't read";
const HEX64 = /^[0-9a-f]{64}$/;
// What Add to GI Hub takes: pictures, PDFs and spreadsheets (.xlsx, as Mail
// shares a call schedule sent as one), 10 MB each at most. GI Hub can show
// the pictures and PDFs, so only those stay with a call result for the phone.
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const SHOWN_TYPES = ["image/jpeg", "image/png", "application/pdf"];
export const FILE_TYPES = [...SHOWN_TYPES, XLSX], FILE_MAX = 10485760;
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
  .map(b => b.toString(16).padStart(2, "0")).join("");

// ---- When it was said --------------------------------------------------------------------------
// An instant written as the phone's wall clock with its offset: 2026-11-09T14:05:00-05:00.
function saidAt(t, off) {
  const d = new Date(t + off * MINUTE), a = Math.abs(off);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:` +
    `${pad(d.getUTCSeconds())}${off < 0 ? "-" : "+"}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
const SAID = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
// The phone's clock reading, made whole: {said, off, t}. A time that isn't
// one, or is more than 30 days old or a day ahead, is now in Winnipeg (UTC-5
// all year), never a time zone database's idea of it. The shortcut's Format
// Date sometimes gives today at noon in place of the time (45% of what came
// in, found 2026-12-24): exactly noon when it isn't noon is now, on that
// offset, with noon the stamp as it came.
const NEAR_NOON = 2 * MINUTE;
export function saidParse(at, now) {
  const m = typeof at === "string" ? SAID.exec(at.trim()) : null;
  if (m) {
    const off = m[7] === "Z" ? 0 : (m[7][0] === "-" ? -1 : 1) * (+m[7].slice(1, 3) * 60 + +m[7].slice(4));
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - off * MINUTE;
    const said = Math.abs(off) <= 14 * 60 ? saidAt(t, off) : "";
    // A day or hour that doesn't exist (31 November, 25:00) doesn't survive the round trip.
    if (said.slice(0, 16) === `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` && t >= now - 30 * DAY && t <= now + DAY) {
      const here = saidAt(now, off);
      return said.slice(11, 19) === "12:00:00" && Math.abs(t - now) > NEAR_NOON && here.slice(0, 10) === said.slice(0, 10) ? {said: here, off, t: now, noon: said} : {said, off, t};
    }
  }
  return {said: saidAt(now, -300), off: -300, t: now};
}

// ---- What was filed, for the phone -----------------------------------------------------------------
const LINES = 6, PUSH_MAX = 3900, RESULTS_MAX = 200, ACK_KEEP = 10 * MINUTE, RESULTS_KEEP = 30 * DAY, WAIT_SHOW = 15 * MINUTE;
// Confirmed results go ten minutes after the phone confirmed them (by then
// every copy of its new plan has the alerts); any result after 30 days.
const fresh = (results, now) => results.filter(r => !(r.ack && r.ack <= now - ACK_KEEP) && r.at > now - RESULTS_KEEP);
// The push that says what was filed: the first six lines, how many more, and
// what each event says (ev, i its place), so the phone can tell a new one from
// one it has. A push holds 4096 bytes sealed: a long list's events stop there.
function notice(added, now) {
  const msg = {kind: "added", t: now, lines: added.slice(0, LINES).map(r => r.line), more: Math.max(0, added.length - LINES), fin: added.some(r => r.kind === "change")};
  const bytes = x => new TextEncoder().encode(JSON.stringify(x)).length, ev = [];
  let room = PUSH_MAX - bytes({...msg, ev});
  for (const [i, {kind, id, t, d, d2, s, e, n, al, shift}] of added.entries()) {
    if (kind !== "event") continue;
    const x = {i, id, t, d, d2, s, e, n, al, shift};
    if ((room -= bytes(x) + 1) < 0) break;
    ev.push(x);
  }
  return ev.length ? {...msg, ev} : msg;
}

// ---- Starting Claude -----------------------------------------------------------------------------
// A minute after the newest thing said (so a few things said in a row go in
// one run), never while a start is under way, and again on the same items if
// a run hasn't filed them in time. Minutes:
const QUIET = MINUTE, FIRING = 2 * MINUTE;
const RERUN = [15, 30, 60, 120], FAIL = [2, 5, 15, 30], BUSY = 10, BUSY_MAX = 60, REFUSED = 60;

// ---- The object --------------------------------------------------------------------------------
const answer = (status, data) => new Response(JSON.stringify({status, data}), {status, headers: {"Content-Type": "application/json"}});

// Each op: who may ask, and what it does: [status, data].
const OPS = {
  // Settings turned Tell GI Hub on, or made new keys: their fingerprints.
  keys: {who: ["phone"], async run(b) {
    if (!HEX64.test(b.shortcut || "") || !HEX64.test(b.claude || "") || b.shortcut === b.claude) return [400, {error: "two key fingerprints"}];
    await this.storage.put("keys", {shortcut: b.shortcut, claude: b.claude});
    return [200, {ok: true}];
  }},
  // The owner's name as the call sheets write it (the call roster's), for
  // Claude to find their shifts on a shared shift schedule; empty forgets it.
  me: {who: ["phone"], async run(b) {
    const me = str(b.me, 40);
    if (me) await this.storage.put("me", me);
    else await this.storage.delete("me");
    return [200, {ok: true}];
  }},
  // Turned off: neither key opens anything.
  off: {who: ["phone"], async run() {
    await this.storage.delete("keys");
    return [200, {ok: true}];
  }},
  // Something said (the shortcut) or typed (the + box): kept until Claude files it.
  say: {who: ["shortcut", "phone"], async run(b, now) {
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (!text || text.length > TEXT_MAX) return [400, {error: text ? "too long" : "nothing said"}];
    const {said, off, noon} = saidParse(b.at, now), h = await sha256((noon || said) + "|" + text);
    const seen = (await this.storage.get("seen")) || {}, when = k => seen[k].at || seen[k];
    // A noon stamp doesn't say when. The same words with one are a resend until
    // something else has come in that they didn't come again with; then they're new.
    if (seen[h] && !(noon && Object.keys(seen).some(k => when(k) > when(h) && when(k) < now - MINUTE))) {
      seen[h] = {id: seen[h].id, at: noon ? now : when(h)};
      await this.storage.put("seen", seen);
      return [200, {ok: true, dup: true}];
    }
    const inbox = (await this.storage.get("inbox")) || [], id = tellId("i");
    if (inbox.length >= INBOX_MAX) return [429, {error: "the inbox is full"}];
    inbox.push({id, text, said, off, got: now});
    for (const k of Object.keys(seen)) if (when(k) < now - SEEN_KEEP) delete seen[k];
    seen[h] = {at: now, id};
    await this.storage.put("inbox", inbox);
    await this.storage.put("seen", seen);
    return [200, {ok: true}];
  }},
  // A file shared to Add to GI Hub: the Worker has its bytes; the item keeps
  // what it is, its size and when it was shared (one share's files carry the same).
  share: {who: ["shortcut", "phone"], async run(b, now) {
    if (!ITEM_ID.test(b.id || "") || !FILE_TYPES.includes(b.type) || !Number.isInteger(b.size) || b.size < 1 || b.size > FILE_MAX)
      return [400, {error: "not a picture, PDF or spreadsheet the inbox takes"}];
    const inbox = (await this.storage.get("inbox")) || [];
    if (inbox.length >= INBOX_MAX) return [429, {error: "the inbox is full"}];
    const {said, off} = saidParse(b.at, now);
    inbox.push({id: b.id, file: {type: b.type, size: b.size}, said, off, got: now});
    await this.storage.put("inbox", inbox);
    return [200, {ok: true}];
  }},
  // The Worker couldn't keep a shared file's bytes: its item goes too.
  unshare: {who: ["worker"], async run(b) {
    const inbox = (await this.storage.get("inbox")) || [], i = inbox.findIndex(x => x.id === b.id && x.file);
    if (i < 0) return [404, {error: "no such file"}];
    inbox.splice(i, 1);
    await this.storage.put("inbox", inbox);
    return [200, {ok: true}];
  }},
  // Claude drew a spreadsheet it read (a PDF of the periods it filed) for the
  // phone to show in its place: the item stays, now that PDF. Only a
  // spreadsheet that still waits, never a test's; the Worker then keeps the bytes.
  drawn: {who: ["claude"], async run(b) {
    if (b.type !== "application/pdf" || !Number.isInteger(b.size) || b.size < 1 || b.size > FILE_MAX) return [400, {error: "a PDF"}];
    const inbox = (await this.storage.get("inbox")) || [], item = inbox.find(x => x.id === b.id && x.file);
    if (!item) return [404, {error: "no such file"}];
    if (item.file.type !== XLSX || item.test) return [409, {error: "not a spreadsheet"}];
    item.file = {type: b.type, size: b.size};
    await this.storage.put("inbox", inbox);
    return [200, {ok: true}];
  }},
  // Whether a shared file's bytes may be read: by Claude while its item
  // waits, by the phone while a result it hasn't confirmed keeps it.
  fileok: {who: ["claude", "phone"], async run(b, now, who) {
    const ok = who === "claude" ? ((await this.storage.get("inbox")) || []).some(x => x.id === b.id && x.file)
      : fresh((await this.storage.get("results")) || [], now).some(r => !r.ack && (r.keep || []).includes(b.id));
    return ok ? [200, {ok: true}] : [404, {error: "no such file"}];
  }},
  // Claude reads what waits; the run now holds those items. A shared file
  // carries the owner's name, for a shift schedule (a test's own placeholder first).
  items: {who: ["claude"], async run() {
    const inbox = (await this.storage.get("inbox")) || [], run = (await this.storage.get("run")) || {}, me = (await this.storage.get("me")) || "";
    run.took = [...new Set([...(run.took || []), ...inbox.map(x => x.id)])];
    await this.storage.put("run", run);
    const fileItem = x => ({id: x.id, said: x.said, file: x.file, ...(x.repo ? {repo: x.repo} : {}), ...(x.me || me ? {me: x.me || me} : {})});
    return [200, {items: inbox.map(x => x.file ? fileItem(x) : {id: x.id, text: x.text, said: x.said})}];
  }},
  // Claude's results, by the item each came from. An item that's no longer
  // waiting was filed already (a late second run): skipped. A result that
  // can't be used never loses what was said: the item's own words go in as a
  // note, beside the results that could (in place of them all, if none could).
  // The items a result came with (one share's other sheets) are filed with it.
  // drop: the shared files filed here that no result keeps, for the Worker to delete.
  file: {who: ["claude"], async run(b, now) {
    if (!Array.isArray(b.results)) return [400, {error: "results, a list"}];
    if (b.results.length > RESULTS_MAX) return [413, {error: "too many results"}];
    const inbox = (await this.storage.get("inbox")) || [], byItem = new Map(), waiting = new Map(inbox.map(x => [x.id, x]));
    for (const raw of b.results) if (raw && typeof raw.item === "string") byItem.set(raw.item, [...(byItem.get(raw.item) || []), raw]);
    const results = fresh((await this.storage.get("results")) || [], now), tests = (await this.storage.get("tests")) || {};
    const added = [], ideas = [], filed = new Set();
    let kept = 0, skipped = 0;
    for (const [id, raws] of byItem) {
      const item = waiting.get(id);
      if (!item) { skipped += raws.length; continue; }
      // What came with it, whether or not its results can be used: waiting, and a test only with a test.
      const own = [id, ...raws.flatMap(r => list(rec(r).with)).filter(w => w !== id && waiting.has(w) && !waiting.get(w).test === !item.test)];
      const good = raws.map(r => resultClean(r, item)).filter(Boolean);
      const rs = good.length === raws.length ? good : [...good, resultClean({kind: "note", t: item.file ? UNREAD : item.text}, item)];
      for (const r of rs) {
        r.at = now;
        if (r.with && !(r.with = r.with.filter(w => own.includes(w))).length) delete r.with;
        // A call result keeps its sheets' pictures: its own files, never a test's,
        // and never a spreadsheet (its sheet goes without a picture).
        if (r.kind !== "call") continue;
        const mine = [id, ...(r.with || [])].filter(w => waiting.get(w).file && SHOWN_TYPES.includes(waiting.get(w).file.type));
        r.sheets = r.sheets.map(x => !x.file || mine.includes(x.file) ? x : {site: x.site, from: x.from, to: x.to});
        const keep = [...new Set(r.sheets.map(x => x.file).filter(Boolean))];
        if (keep.length && !item.test) r.keep = keep;
      }
      // A shift off a shared schedule that's the day's only one of its name: the
      // phone takes a newer schedule's for the same shift, whatever its start.
      const one = r => r.kind === "event" && r.c === "work" && r.s && /\bshift\b/i.test(r.t) &&
        rs.filter(x => x.kind === "event" && x.d === r.d && x.t.toLowerCase() === r.t.toLowerCase()).length === 1;
      if (item.file) for (const r of rs) if (one(r)) r.shift = true;
      kept += rs.length;
      for (const w of own) filed.add(w);
      if (item.test) { tests[id] = rs; continue; }
      results.push(...rs); added.push(...rs);
      for (const r of rs) if (r.kind === "idea") ideas.push({id: r.id, for: r.for, t: r.t, said: r.said});
    }
    results.splice(0, Math.max(0, results.length - RESULTS_MAX));
    const keep = new Set(added.flatMap(r => r.keep || []));
    const drop = inbox.filter(x => filed.has(x.id) && x.file && !x.test && !keep.has(x.id)).map(x => x.id);
    const rest = inbox.filter(x => !filed.has(x.id));
    // The run is over once nothing it took still waits.
    const run = (await this.storage.get("run")) || {}, left = (run.took || []).filter(id => rest.some(x => x.id === id));
    await this.storage.put("inbox", rest);
    await this.storage.put("results", results);
    if (Object.keys(tests).length) await this.storage.put("tests", tests);
    await this.storage.put("run", left.length ? run : {});
    if (kept) await this.storage.put("last", now);
    return [200, {ok: true, kept, skipped, left, drop, ideas, added: added.length ? notice(added, now) : null}];
  }},
  // The phone picks up what it hasn't confirmed, and whether anything waits
  // too long for Claude (a quarter hour, or the last start failed).
  results: {who: ["phone"], async run(b, now) {
    const all = (await this.storage.get("results")) || [], results = fresh(all, now);
    if (results.length !== all.length) await this.storage.put("results", results);
    const inbox = (await this.storage.get("inbox")) || [], run = (await this.storage.get("run")) || {};
    const since = inbox.length ? Math.min(...inbox.map(x => x.got)) : null;
    const wait = inbox.length && (now - since >= WAIT_SHOW || run.err) ? {n: inbox.length, since, err: run.err || null} : null;
    return [200, {results: results.filter(r => !r.ack), wait}];
  }},
  // The phone's plan upload confirmed these (the Worker passes them on, with
  // the time that upload was kept). drop: the files they kept, on the phone now.
  ack: {who: ["worker"], async run(b, now) {
    const ids = new Set(Array.isArray(b.ids) ? b.ids : []), at = Number.isFinite(b.at) ? b.at : now;
    const results = (await this.storage.get("results")) || [], drop = [];
    let n = 0;
    for (const r of results) if (ids.has(r.id) && !r.ack) { r.ack = at; n++; drop.push(...(r.keep || [])); }
    if (n) await this.storage.put("results", results);
    return [200, {ok: true, n, drop}];
  }},
  // The test set (tell-tests.mjs): the sentences go in the inbox as if said at
  // their fixed times, the made-up call sheets as if shared together, and the
  // made-up ICU schedule as if shared by its placeholder owner (Claude reads the
  // pictures from its checkout of the repository), in place of any earlier
  // run's; Claude files them like anything else, and their results stay here
  // and never reach the phone.
  test: {who: ["phone"], async run(b, now) {
    const inbox = ((await this.storage.get("inbox")) || []).filter(x => !x.test), ids = [], sheet = {};
    for (const x of TELL_TESTS) {
      const z = x.at.slice(-6), off = (z[0] === "-" ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(4));
      ids.push(tellId("i"));
      inbox.push({id: ids.at(-1), text: x.say, said: x.at, off, got: now, test: true});
    }
    for (const f of TELL_SHEET.files) {
      sheet[f.site] = tellId("i");
      inbox.push({id: sheet[f.site], said: TELL_SHEET.at, off: -300, got: now, test: true, repo: f.repo, file: {type: "image/png"}});
    }
    // The made-up ICU schedule, shared by its own placeholder owner: the last test.
    ids.push(tellId("i"));
    inbox.push({id: ids.at(-1), said: TELL_SHIFTS.at, off: -300, got: now, test: true, repo: TELL_SHIFTS.repo, file: {type: "image/png"}, me: TELL_SHIFTS.me});
    await this.storage.put("inbox", inbox);
    await this.storage.put("tests", {});
    await this.storage.put("testIds", ids);
    await this.storage.put("testSheet", sheet);
    return [200, {ok: true, n: ids.length + 1}];
  }},
  score: {who: ["phone"], async run() {
    const tests = (await this.storage.get("tests")) || {}, ids = (await this.storage.get("testIds")) || [], got = {};
    const sheet = await this.storage.get("testSheet");
    ids.forEach((id, i) => { if (tests[id]) got[i] = tests[id]; });
    const rs = sheet && (tests[sheet.hsc] || tests[sheet.stb]) ? [...(tests[sheet.hsc] || []), ...(tests[sheet.stb] || [])] : null;
    return [200, tellScore([...TELL_TESTS, TELL_SHIFTS], got, sheet ? {ids: sheet, rs} : undefined)];
  }},
  // The minute check: whether to start Claude now, and the alerts Claude's
  // results need until the phone has them. It tidies the results as it goes.
  tick: {who: ["worker"], async run(b, now) {
    const at = Number.isFinite(b.at) ? b.at : now;
    const all = (await this.storage.get("results")) || [], results = fresh(all, at);
    if (results.length !== all.length) await this.storage.put("results", results);
    const inbox = (await this.storage.get("inbox")) || [], run = (await this.storage.get("run")) || {}, was = JSON.stringify(run);
    let fire = false;
    if (inbox.length) {
      if (b.ready !== true) run.err = "setup";
      else if (Math.max(...inbox.map(x => x.got)) <= at - QUIET && at >= (run.next || 0) && !((run.firing || 0) > at - FIRING)) {
        fire = true;
        run.firing = at;
      }
    }
    if (JSON.stringify(run) !== was) await this.storage.put("run", run);
    return [200, {fire, ...alertsNow(null, results, at)}];
  }},
  // How the start went (the status Claude's side answered, 0 for no answer).
  fired: {who: ["worker"], async run(b, now) {
    const at = Number.isFinite(b.at) ? b.at : now, st = Number.isInteger(b.status) ? b.status : 0;
    const run = (await this.storage.get("run")) || {};
    delete run.firing;
    if (st >= 200 && st < 300) {
      // Under way. If it hasn't filed by then, start it again on the same items.
      const tries = run.tries || 0;
      Object.assign(run, {at, tries: tries + 1, next: at + RERUN[Math.min(tries, RERUN.length - 1)] * MINUTE, err: null, fails: 0});
    } else if (st === 429) {
      // Busy, or out of usage for now: as long as it says (10 minutes if it doesn't), an hour at most.
      const wait = Number.isFinite(b.retry) && b.retry >= 0 ? b.retry * 1000 : BUSY * MINUTE;
      Object.assign(run, {next: at + Math.min(wait, BUSY_MAX * MINUTE), fails: 0});
    } else if (st === 0 || st >= 500) {
      // No answer, or trouble on their side: soon, then less often.
      const k = run.fails || 0;
      Object.assign(run, {next: at + FAIL[Math.min(k, FAIL.length - 1)] * MINUTE, fails: k + 1});
    } else Object.assign(run, {next: at + REFUSED * MINUTE, err: st, fails: 0});   // the address or key is wrong: say so, try hourly
    await this.storage.put("run", run);
    return [200, {ok: true}];
  }},
};

export class Tell {
  constructor(state, env) { this.storage = state.storage; this.env = env; }
  async fetch(req) {
    let m = null;
    try { m = await req.json(); } catch (e) {}
    if (!m || typeof m.op !== "string") return answer(400, {error: "not a request"});
    const f = Object.hasOwn(OPS, m.op) ? OPS[m.op] : null;
    if (!f) return answer(404, {error: "no such op"});
    const who = await this.role(m);
    if (!f.who.includes(who)) return answer(401, {error: "locked"});
    const [status, data] = await f.run.call(this, m.body && typeof m.body === "object" ? m.body : {}, Number.isFinite(m.now) ? m.now : Date.now(), who);
    return answer(status, data);
  }
  // Who's asking: the phone or the Worker as the Worker says, else whichever key matches.
  async role(m) {
    if (m.who === "phone" || m.who === "worker") return m.who;
    if (typeof m.fp !== "string" || !HEX64.test(m.fp)) return null;
    const keys = await this.storage.get("keys");
    return !keys ? null : m.fp === keys.shortcut ? "shortcut" : m.fp === keys.claude ? "claude" : null;
  }
}
