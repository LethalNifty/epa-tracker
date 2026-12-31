// Calendar sharing at the sender. In: what the iPhone's shortcut sends, read
// into events (the Durable Object, tell.mjs, keeps one copy until GI Hub takes
// it). The shortcut's Text card has five lines: Current Date, then the calendar
// events four times over, as Title, Start Date, End Date and Calendar. A card
// with several events in one variable writes each on its own line, so the text
// is a time, the names, the starts, the ends, the calendars; the dates in the
// middle divide it. Read here rather than on the phone, so the shortcut can say
// what's wrong while it's being made. Out: GI Hub's own calendar, which the
// phone writes (cal-out.js) and the iPhone's Calendar subscribes to, at an
// address that works like a key: only its fingerprint is kept, beside the text.
//
// With the Shortcut key:
//   POST   /calendar       {text}: a copy. The answer is a sentence, for the shortcut to show
// With the phone's token:
//   PUT    /calendar       the iPhone's events on: copies are taken from now
//   DELETE /calendar       off: none are, and the one waiting goes
//   GET    /calendar       {id, at, off, items}: the copy waiting
//   DELETE /calendar/<id>  taken
//   PUT    /feed           {h, text}: GI Hub's calendar, and its address's fingerprint
//   DELETE /feed           off: it's gone
// With no key, for whoever has the address, over https only:
//   GET, HEAD /feed/<43 letters>.ics
// GET /results says when one waits, and why the last one was no good.
import {DAY, MINUTE, dayMs, pad, realDay, tellId} from "./items.mjs";

const COPY_BYTES = 200000, COPY_KEEP = 3 * DAY, COPY_ID = /^c[a-z0-9]{10}$/;
const FEED_MAX = 500000, FEED_KEEP = 30 * DAY, FEED = /^\/feed\/([A-Za-z0-9_-]{43})\.ics$/, HEX64 = /^[0-9a-f]{64}$/;
const COPY_MAX = 1000, NAME_MAX = 120, OWN = "gi hub";

// ---- A date as an iPhone writes it in English ----------------------------------------------------
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
// 1 to 12 for "Dec", "December" or "Sept"; 0 for another word.
const monthOf = word => { const w = word.toLowerCase(); return w === "sept" ? 9 : w.length > 2 ? MONTHS.findIndex(m => m.startsWith(w)) + 1 : 0; };
const WHEN = new RegExp("^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?,? )?" +
  "(?:([a-z]+)\\.? (\\d{1,2}),? (\\d{4})|(\\d{1,2}) ([a-z]+)\\.?,? (\\d{4})|(\\d{4})-(\\d{2})-(\\d{2}))" +
  "(?:,? at |,? |t)(\\d{1,2}):(\\d{2})(?::\\d{2})?(?:\\.\\d+)?(?: ?([ap])\\.?m\\.?)?(?:z|[+-]\\d{2}:?\\d{2})?$", "i");
// Its spaces are often narrow ones that don't break, and marks for the writing direction come along.
const plain = line => line.replace(/[\u200e\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
// {d: "YYYY-MM-DD", m: minutes from midnight} for "Dec 28, 2026 at 3:00 PM", "28 Dec 2026 at 15:00"
// or "2026-12-28, 3:00 p.m.", or null for anything else.
function when(line) {
  const x = WHEN.exec(line);
  if (!x) return null;
  const d = `${x[3] || x[6] || x[7]}-${pad(x[8] ? +x[8] : monthOf(x[1] || x[5]))}-${pad(+(x[2] || x[4] || x[9]))}`;
  const half = (x[12] || "").toLowerCase(), h = +x[10], mi = +x[11];
  if (!realDay(d) || mi > 59 || (half ? h < 1 || h > 12 : h > 23)) return null;
  return {d, m: (half ? h % 12 + (half === "p" ? 12 : 0) : h) * 60 + mi};
}
const written = w => `${w.d}T${pad(Math.floor(w.m / 60))}:${pad(w.m % 60)}`;

// ---- The copy ------------------------------------------------------------------------------------------
const linesOf = text => String(text).split(/\r?\n/).map(plain);
// Whether this is the calendar, sent where things said go: a time, then dates of its own.
export function isCopy(text) {
  const [first, ...rest] = linesOf(text);
  return !!when(first) && rest.filter(when).length > 1;
}
// So many letters at most, and never half of one that takes two.
const cut = v => v.slice(0, NAME_MAX).replace(/[\ud800-\udbff]$/, "").trim();
const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
// The text read: {off, items}, off the iPhone's distance from UTC in minutes
// (null when its time says nothing), and items [{t, s, e, c}], soonest first: s
// and e "YYYY-MM-DDTHH:MM", or both days, e the last, for one that's all day. Or
// {no}: what's wrong with it, in words. A copy that isn't whole is never half taken.
export function calendarOf(text, now) {
  const [first, ...rest] = linesOf(text), at = when(first || "");
  if (!first && !rest.some(Boolean)) return {no: "Nothing came. In the web card, text should be the Text card."};
  if (!at) return {no: "The first line isn't a date and time. In the Text card it should be Current Date."};
  if (!rest.some(Boolean)) return {no: "No events came, so GI Hub kept the ones it had. A locked iPhone can do that."};
  // The dates divide it: names before them, calendars after.
  const a = rest.findIndex(when);
  if (a < 0) return {no: "No dates came that GI Hub can read. In the Text card, line 3 is Start Date and line 4 End Date, each with Date Format on Medium."};
  let z = a;
  while (z < rest.length && when(rest[z])) z++;
  const names = rest.slice(0, a), dates = rest.slice(a, z).map(when), cals = rest.slice(z), n = dates.length / 2;
  while (cals.length && !cals.at(-1) && (cals.length > n || !cals.some(Boolean))) cals.pop();
  // How many of each came shows which line of the card is wrong.
  if (!names.length) return {no: "No names came. In the Text card, line 2 is Title."};
  if (names.length === dates.length && cals.length !== n) return {no: "Only one date came for each event. In the Text card, line 3 is Start Date and line 4 End Date, with no blank line between them."};
  if (names.length === 2 * dates.length) return {no: "What came first for each event isn't a date. In the Text card, line 3 is Start Date."};
  if (dates.length === 3 * names.length) return {no: "Dates came where the calendars go. In the Text card, line 5 is Calendar."};
  if (dates.length % 2) return {no: "Each event needs two dates. In the Text card, line 3 is Start Date and line 4 End Date."};
  if (names.length !== n) return {no: `${count(names.length, "name")} came for ${count(n, "event")}. There's a blank line in the Text card, or an event's name has a line break in it.`};
  if (cals.length && cals.length !== n) return {no: `${count(cals.length, "calendar")} came for ${count(n, "event")}. In the Text card, line 5 is Calendar, with no blank line over it.`};
  if (n > COPY_MAX) return {no: `More than ${COPY_MAX} events came. Ask for fewer days in the first card.`};
  // The time the iPhone gives in place of the real one now and then: today at noon.
  if (dates.every(w => w.d === at.d && w.m === 720)) return {no: "Every time came as noon today. Run it again."};
  // One line of the card twice: events that last no time, or named after their
  // calendars. One or two can really be so, and all-day ones at midnight.
  if (n > 2 && dates.some(w => w.m) && dates.every((w, i) => i >= n || (w.d === dates[n + i].d && w.m === dates[n + i].m))) return {no: "Every event starts and ends at the same time. In the Text card, line 3 is Start Date and line 4 End Date."};
  if (n > 2 && names.every((t, i) => t && t === cals[i])) return {no: "Every event has the same name as its calendar. In the Text card, line 2 is Title and line 5 Calendar."};
  const items = [], had = new Set();
  for (let i = 0; i < n; i++) {
    const from = dates[i], to = dates[n + i], c = cut(cals[i] || ""), t = cut(names[i]) || "No name";
    if (to.d < from.d || (to.d === from.d && to.m < from.m)) return {no: "An event ends before it starts. In the Text card, line 3 is Start Date and line 4 End Date."};
    // All day: from midnight to 23:59, or to the midnight after its last day.
    const all = !from.m && (!to.m || to.m === 1439);
    const last = all && !to.m && to.d > from.d ? new Date(dayMs(to.d) - DAY).toISOString().slice(0, 10) : to.d;
    const x = {t, s: all ? from.d : written(from), e: all ? last : written(to), c}, key = [t.toLowerCase(), x.s, x.e].join("\n");
    if (c.toLowerCase() === OWN || had.has(key)) continue;
    had.add(key); items.push(x);
  }
  items.sort((p, q) => (p.s < q.s ? -1 : p.s > q.s ? 1 : 0));
  const off = Math.round((dayMs(at.d) + at.m * MINUTE - now) / MINUTE / 15) * 15;
  return {off: at.m !== 720 && off >= -720 && off <= 840 ? off : null, items};
}

// ---- Kept ------------------------------------------------------------------------------------------------
// The Durable Object's part (tell.mjs runs these; this is the object). Storage:
//   cal      {on, id?, err?: {at, why}}: the iPhone's events are on; id, the copy
//            waiting; err, why the last one was no good
//   calCopy  {id, at, off, items}: that copy
//   feed     {h, text, at}: GI Hub's calendar and the fingerprint of its address,
//            in one, so a new address and the end of the old one are one write.
//            at, when the phone last sent it: it does once a day at least
const forget = async (storage, ...keys) => { for (const k of keys) await storage.delete(k); };
const TOO_LONG = "That's more than GI Hub takes at once. Ask for fewer days in the first card.";
const shortDay = iso => `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1].slice(0, 3).replace(/^./, c => c.toUpperCase())}`;
export const CAL_OPS = {
  calon: {who: ["phone"], async run() {
    await this.storage.put("cal", {...(await this.storage.get("cal")), on: true});
    return [200, {ok: true}];
  }},
  caloff: {who: ["phone"], async run() {
    await forget(this.storage, "cal", "calCopy");
    return [200, {ok: true}];
  }},
  // A copy in place of the one waiting. One that's no good leaves that one as it was.
  calput: {who: ["shortcut"], async run(b, now) {
    const cal = await this.storage.get("cal");
    if (!cal) return [409, {say: "Turn on your iPhone's events in GI Hub first: Settings, iPhone Calendar."}];
    const {no, off, items} = b.long ? {no: TOO_LONG} : calendarOf(b.text, now);
    if (no) {
      await this.storage.put("cal", {...cal, err: {at: now, why: no}});
      return [b.long ? 413 : 400, {say: no}];
    }
    const id = tellId("c");
    await this.storage.put("calCopy", {id, at: now, off, items});
    await this.storage.put("cal", {on: true, id});
    return [200, {say: items.length ? `Copied ${count(items.length, "event")}, to ${shortDay(items.at(-1).s)}.` : "Copied. Nothing there but GI Hub's own events."}];
  }},
  calget: {who: ["phone"], async run() {
    const copy = await this.storage.get("calCopy");
    return copy ? [200, copy] : [404, {error: "none waiting"}];
  }},
  caltook: {who: ["phone"], async run(b) {
    const {id, ...cal} = (await this.storage.get("cal")) || {};
    if (id && id === b.id) { await this.storage.put("cal", cal); await this.storage.delete("calCopy"); }
    return [200, {ok: true}];
  }},
  feedput: {who: ["phone"], async run(b, now) {
    if (typeof b.text === "string" && b.text.length > FEED_MAX) return [413, {error: "too long"}];
    if (!HEX64.test(b.h || "") || typeof b.text !== "string" || !/^BEGIN:VCALENDAR\r\n[^]*\r\nEND:VCALENDAR\r\n$/.test(b.text)) return [400, {error: "a calendar, and its address's fingerprint"}];
    await this.storage.put("feed", {h: b.h, text: b.text, at: now});
    return [200, {ok: true}];
  }},
  feedoff: {who: ["phone"], async run() {
    await forget(this.storage, "feed");
    return [200, {ok: true}];
  }},
  feedget: {who: ["worker"], async run(b) {
    const feed = await this.storage.get("feed");
    return feed && HEX64.test(b.h || "") && feed.h === b.h ? [200, {text: feed.text}] : [404, {error: "not found"}];
  }},
  // Reminders turned off: the sender has no phone, so nothing of its calendars.
  calgone: {who: ["phone"], async run() {
    await forget(this.storage, "cal", "calCopy", "feed");
    return [200, {ok: true}];
  }},
};
// What GET /results says of it: nothing while it's off.
export async function calNews(storage) {
  const cal = await storage.get("cal");
  if (!cal) return {};
  const {on, ...news} = cal;
  return {cal: news};
}
// On the hour, from the minute check: a copy nobody took goes, and GI Hub's
// calendar once the phone has sent nothing for so long.
export async function calTidy(storage, at) {
  if (Math.floor(at / MINUTE) % 60) return;
  const feed = await storage.get("feed");
  if (feed && feed.at <= at - FEED_KEEP) await storage.delete("feed");
  const copy = await storage.get("calCopy");
  if (!copy || copy.at > at - COPY_KEEP) return;
  const {id, ...cal} = (await storage.get("cal")) || {};
  if (cal.on) await storage.put("cal", cal);
  await storage.delete("calCopy");
}

// ---- Asked for ------------------------------------------------------------------------------------------
// A key that isn't the shortcut's: a sentence too, since the shortcut shows it.
const NOT_OPEN = "That key doesn't open GI Hub. In the web card, Authorization is Bearer, a space, then the Shortcut key from GI Hub's Settings. Tell GI Hub has to be on.";
// A calendar sent where things said go.
export const MISSENT = "That's your calendar. At the end of this card's address, change inbox to calendar.";
// ask(op, body) goes to the Durable Object as whoever is calling.
export async function calendarRoute(req, path, m, {ask, reply, headers}) {
  const out = r => reply(r.status, r.data);
  if (path === "/feed" && m === "PUT") {
    // Written as JSON it's longer than it is: line ends and quotes take two letters.
    const raw = await req.text();
    if (raw.length > 2 * FEED_MAX) return reply(413, {error: "too long"});
    let b = null;
    try { b = JSON.parse(raw); } catch (e) {}
    return out(await ask("feedput", {h: b && b.h, text: b && b.text}));
  }
  if (path === "/feed") return m === "DELETE" ? out(await ask("feedoff")) : reply(405, {error: "not allowed"});
  if (path === "/calendar" && m === "POST") {
    const raw = await req.text(), long = raw.length > COPY_BYTES;
    let b = null;
    if (!long) { try { b = JSON.parse(raw); } catch (e) {} }
    const r = await ask("calput", long ? {long} : {text: b && typeof b.text === "string" ? b.text : ""});
    return new Response(r.status === 401 ? NOT_OPEN : r.data.say || r.data.error, {status: r.status, headers: {...headers, "Content-Type": "text/plain; charset=utf-8"}});
  }
  if (path === "/calendar") {
    const op = {PUT: "calon", DELETE: "caloff", GET: "calget"}[m];
    return op ? out(await ask(op)) : reply(405, {error: "not allowed"});
  }
  const id = path.slice(10);
  if (!COPY_ID.test(id)) return reply(404, {error: "not found"});
  return m === "DELETE" ? out(await ask("caltook", {id})) : reply(405, {error: "not allowed"});
}
// The calendar, to whoever has its address. Every other address, an old one
// and plain http get what any unknown path does: null here, and worker.mjs says so.
export async function feedAnswer(req, m, {ask, sha256}) {
  const url = new URL(req.url), x = FEED.exec(url.pathname);
  if (!x || url.protocol !== "https:" || (m !== "GET" && m !== "HEAD")) return null;
  const r = await ask("feedget", {h: await sha256(x[1])});
  if (r.status !== 200) return null;
  return new Response(m === "HEAD" ? null : r.data.text, {status: 200, headers: {"Content-Type": "text/calendar; charset=utf-8",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex"}});
}
