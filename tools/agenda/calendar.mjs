// Calendar sharing at the sender. In: what the iPhone's shortcut sends, read
// into events (the Durable Object, tell.mjs, keeps one copy until GI Hub takes
// it). The shortcut's Text card has five lines: Current Date, then the calendar
// events four times over, as Title, Start Date, End Date and Calendar. A card
// with several events in one variable writes each on its own line, so the text
// is a time, the names, the starts, the ends, the calendars; the dates in the
// middle divide it. Read here rather than on the phone, so the shortcut can say
// what's wrong while it's being made.
import {DAY, MINUTE, dayMs, pad, realDay} from "./items.mjs";

export const COPY_BYTES = 200000, COPY_KEEP = 3 * DAY;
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
  if (dates.length % 2 || (dates.length === names.length && cals.length === names.length)) return {no: "Each event needs two dates. In the Text card, line 3 is Start Date and line 4 End Date."};
  if (!names.length) return {no: "No names came. In the Text card, line 2 is Title."};
  if (names.length !== n) return {no: `${count(names.length, "name")} came for ${count(n, "event")}. In the Text card, line 2 is Title. An event's name can't have a line break in it.`};
  if (cals.length && cals.length !== n) return {no: `${count(cals.length, "calendar")} came for ${count(n, "event")}. In the Text card, line 5 is Calendar.`};
  if (n > COPY_MAX) return {no: `More than ${COPY_MAX} events came. Ask for fewer days in the first card.`};
  // The time the iPhone gives in place of the real one now and then: today at noon.
  if (dates.every(w => w.d === at.d && w.m === 720)) return {no: "Every time came as noon today. Run it again."};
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
