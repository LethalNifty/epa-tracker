// What GI Hub says back to something said: the pop-up's lines, the first its
// headline, and the same as a notification for a phone that can't show one. The
// kind, the day and the alerts are said every time, and the alerts are the ones
// that will really go (alertsOf in items.mjs). c is {now, off}: the moment, and
// the clock it was said by, in minutes from UTC.
import {DAY, MINUTE, alertsOf, dayMs, instant, without} from "./items.mjs";
import {addDays, dayOf, dayWords, plain, repWords, startsOn, timeOf} from "./words.mjs";
import {still} from "./talk.mjs";

const KIND = {event: "Event", todo: "To-do", note: "Note"}, A_KIND = {event: "an event", todo: "a to-do", note: "a note"};
const REPEATS = {d: ["daily", "days"], w: ["weekly", "weeks"], m: ["monthly", "months"], y: ["yearly", "years"]};
const cut = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
const and = list => list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list.at(-1) : list[0] || "";
const wall = (ms, c) => new Date(ms + c.off * MINUTE).toISOString();
const dayNow = c => wall(c.now, c).slice(0, 10);
const far = (iso, c) => dayWords(iso) + (iso > addDays(dayNow(c), 300) ? " " + iso.slice(0, 4) : "");
const night = x => x.s && x.e && x.e <= x.s && (!x.d2 || x.d2 === addDays(x.d, 1));   // runs past midnight, no more
const timeSaid = x => !!x.s && !x.auto;

// ---- When, in words -----------------------------------------------------------------------------------------
// The day a repeat comes next (today only while its start is still to come), or its own day.
function shown(x, c) {
  if (!x.rep) return x.d;
  const today = dayNow(c), hm = wall(c.now, c).slice(11, 16);
  for (let k = 0, d = x.d > today ? x.d : today; k < 800; k++, d = addDays(d, 1)) if (startsOn(x, d) && !(d === today && x.s && x.s <= hm)) return d;
  return x.d;
}
// "Fri 8 Jan, 09:30 to 10:30", "Fri 8 Jan to Mon 11 Jan", "Fri 8 Jan, all day"; a to-do nobody gave a time, its day alone.
function span(x, c, d = x.d) {
  const last = x.d2 && !night(x) ? addDays(d, Math.round((dayMs(x.d2) - dayMs(x.d)) / DAY)) : null;
  if (!timeSaid(x)) return far(d, c) + (last ? " to " + far(last, c) : x.kind === "event" ? ", all day" : "");
  return `${far(d, c)}, ${x.s}` + (last ? ` to ${far(last, c)}` + (x.e ? ", " + x.e : "") : x.e ? " to " + x.e : "");
}
const near = (d, c) => d === dayNow(c) ? "today" : d === addDays(dayNow(c), 1) ? "tomorrow" : "";
// The same with a repeat's "then", today or tomorrow, and what it was before a change.
function when(x, c, was = "") {
  const d = shown(x, c), notes = [near(d, c), was && "was " + was].filter(Boolean).join(", ");
  return (x.rep ? "Next on " : "") + span(x, c, d) + (x.rep ? ", then " + repWords(x) : "") + (notes ? ` (${notes})` : "");
}

// ---- Its alerts ------------------------------------------------------------------------------------------------
// The sender still sends one up to a quarter hour late, so one due in the last
// thirteen minutes goes within a couple.
const JUST = 13 * MINUTE;
function alertWords(x, c) {
  if (x.kind === "note") return "No day, no alert";
  const d = shown(x, c), today = dayNow(c), one = {...x, d, rep: undefined}, ahead = 800 * DAY;
  if (x.kind === "todo") {
    const t = instant(d, x.s, c.off);
    if (t <= c.now) return t > c.now - JUST ? "Alert any minute now" : "That time has passed, so no alert";
    return `Alert at ${x.s}` + (timeSaid(x) ? "" : d === today ? " today" : " that day");
  }
  if (x.al && !x.al.length) return "No alerts";
  // This time's; for a repeat whose have gone, the next time's.
  let list = alertsOf(one, c.off, c.now + 1, ahead), day = d;
  if (!list.length && x.rep) for (let k = 1; k < 800 && !list.length; k++) if (startsOn(x, day = addDays(d, k))) list = alertsOf({...one, d: day}, c.off, c.now + 1, ahead);
  if (!list.length) {
    if (alertsOf(one, c.off, c.now - JUST, JUST).length) return "Alert any minute now";
    const start = instant(d, x.s || "00:00", c.off), left = Math.round((start - c.now) / MINUTE);
    if (x.s ? left <= 0 : d < today) return "That's already past, so no alerts";
    return "No alert, it" + (x.s && left < 60 ? ` starts in ${left} minute${left === 1 ? "" : "s"}` : d === today ? "'s today" : "'s too close for one");
  }
  const at = [...new Set(list.map(a => a.t))].map(t => wall(t, c)), hm = w => w.slice(11, 16);
  if (at.length === 1 && !x.s && at[0].slice(0, 10) === d) return `Alert at ${hm(at[0])} that day`;
  // The weekday for one in the week up to the day said above it, or else the date.
  const words = at.map(w => { const a = w.slice(0, 10); return (a <= d && a >= addDays(d, -6) ? dayWords(a).slice(0, 3) : dayWords(a).slice(4)) + " " + hm(w); });
  return (words.length > 1 ? "Alerts " : "Alert ") + and(words);
}

// ---- What was done -----------------------------------------------------------------------------------------------
const line = t => t.replace(/\s*\n\s*/g, " · ");
const name = x => x.t ? cut(line(x.t), 120) : "The note";
// What else was said about it: its details, or those it didn't have before.
const details = (x, old = {}) => { const n = without(x.n, old.n); return n ? ["Details: " + cut(line(n), 91)] : []; };
const repeats = x => x.rep ? `, repeats ${(x.every || 1) > 1 ? `every ${x.every} ${REPEATS[x.rep][1]}` : REPEATS[x.rep][0]}` : "";
const CHECK = "Check the day and time";
// The headline goes with the name in a notification's title; body says how many lines that takes up.
const told = (head, x, rest, chk) => ({lines: [head, name(x), ...rest, ...(chk ? [CHECK] : [])], title: `${head}: ${name(x)}`, body: 2});
const brief = (x, c) => name(x) + (x.kind === "note" ? "" : ", " + span(x, c, shown(x, c)) + (x.rep ? ", then " + repWords(x) : near(x.d, c) ? ` (${near(x.d, c)})` : ""));
// One line of several: its name and when.
export const sayOne = brief;
// Several: counted, then a line each.
const SEVERAL = 6;
const rows = (head, list) => ({lines: [head, ...list.slice(0, SEVERAL), ...(list.length > SEVERAL ? [`and ${list.length - SEVERAL} more`] : [])]});
const added = (x, c) => `${KIND[x.kind]}: ${brief(x, c)}${x.chk ? " (check this)" : ""}`;
// Added. chk on one: it's worth a look.
export function sayAdded(xs, c) {
  const [x] = xs;
  if (xs.length > 1) return rows(`${xs.length} things added`, xs.map(y => added(y, c)));
  return x.kind === "note" ? told("Note kept", x, [alertWords(x, c)]) : told(`${KIND[x.kind]} added${repeats(x)}`, x, [when(x, c), alertWords(x, c), ...details(x)], x.chk);
}
// Changed: old and x, the thing before and after.
export function sayChanged(old, x, c, chk = false) {
  if (x.kind !== old.kind) return told(`Changed to ${A_KIND[x.kind]}`, x, x.kind === "note" ? [alertWords(x, c)] : [when(x, c), alertWords(x, c), ...details(x, old)], chk);
  if (x.kind === "note") {
    const more = old.t && x.t.startsWith(old.t + "\n") ? line(x.t.slice(old.t.length + 1)) : "";
    return more ? told("Note changed", old, ["Added: " + cut(more, 120), alertWords(x, c)]) : told("Note changed", x, [alertWords(x, c)]);
  }
  // The day and times it was, when those are what changed: the times alone on the same day.
  const now = span(x, c), before = span(old, c), day = far(old.d, c) + ", ", was = now === before || old.rep || x.rep ? "" : old.d === x.d && before.startsWith(day) ? before.slice(day.length) : before;
  const more = !old.e && x.e && now.startsWith(before);
  const head = `${KIND[x.kind]} ${x.d !== old.d && !x.rep && !old.rep ? "moved" : "changed"}${repeats(x)}`, t = name(x) + (x.t !== old.t ? ` (was ${name(old)})` : "");
  const lines = [head, t, when(x, c, more ? "" : was) + (old.rep && !x.rep ? ", just once" : ""), alertWords(x, c), ...details(x, old), ...(chk ? [CHECK] : [])];
  return {lines, title: `${head}: ${name(x)}`, body: 2};
}
// Taken out: what was just added, or (cancel) something that was there.
export const sayCut = (x, c, cancel = false) => x.rep && !cancel ? {lines: ["Taken out, with all its repeats", name(x)]}
  : {lines: [cancel ? `${KIND[x.kind]} cancelled` : "Taken out", out(x, c)]};
// Put back as it was: from, what it had been changed to, or null when it had gone.
export function sayBack(x, c, from) {
  const rest = x.kind === "note" ? [alertWords(x, c)] : [when(x, c), alertWords(x, c)];
  if (!from) return told("Back in", x, rest);
  if (from.kind !== x.kind) return told(`Back to ${A_KIND[x.kind]}`, x, rest);
  return x.kind === "note" || span(from, c) === span(x, c) ? told("Changed back", x, rest) : told(`Back to ${span(x, c)}`, x, [alertWords(x, c)]);
}
// Whatever was done, each {was, now, chk?} the thing before and after (talk.mjs).
const out = (x, c) => x.d ? brief({...x, rep: undefined}, c) : name(x);
export function sayDone(dids, c) {
  const [d] = dids, x = y => ({...y.now, ...(y.chk ? {chk: true} : {})});
  if (dids.every(y => !y.was)) return sayAdded(dids.map(x), c);
  if (dids.length === 1) return !d.now ? sayCut(d.was, c, true) : still(d) ? sayHave(d.now, c) : sayChanged(d.was, d.now, c, d.chk);
  return rows(`${dids.length} things done`, dids.map(y => !y.was ? added(x(y), c) : !y.now ? `Cancelled: ${y.was.rep ? name(y.was) : out(y.was, c)}`
    : `${still(y) ? "Already there" : y.was.d !== y.now.d ? "Moved" : "Changed"}: ${brief(y.now, c)}${y.chk ? " (check this)" : ""}`));
}
// The same taken back: was, what it had been made, and now, as it was before that.
export function sayUndone(dids, c) {
  const [d] = dids;
  if (dids.length === 1) return d.now ? sayBack(d.now, c, d.was) : sayCut(d.was, c);
  if (dids.every(y => !y.now)) return rows(`${dids.length} things taken out`, dids.map(y => out(y.was, c)));
  return rows("Put back as it was", dids.map(y => y.now ? `Back: ${brief(y.now, c)}` : `Taken out: ${out(y.was, c)}`));
}
export const sayHave = (x, c) => told("Already in GI Hub", x, [...(x.kind === "note" ? [] : [when(x, c)]), alertWords(x, c)]);
export const sayGone = t => ({lines: ["Nothing changed", `${t || "That"} isn't in GI Hub any more.`]});
// Something Claude hasn't filed yet, dropped; and something Claude filed that only GI Hub can take back.
export const sayBin = text => ({lines: ["Taken out", cut(text.trim(), 120)]});
export const sayThere = () => ({lines: ["Undo that one in GI Hub", "Tell GI Hub can't take back what Claude filed there."]});
export const sayOld = () => ({lines: ["That was too long ago", "Open GI Hub to change it."]});

// ---- What it needs to know ------------------------------------------------------------------------------------------
// kept: the words wait as a note until it's answered, which a notification says, having nothing to tap.
export function sayAsk(kind, {text = "", title = "", x = null, c = null} = {}) {
  const words = cut(text.trim().replace(/[.,;!?]+$/, ""), 100), short = words.replace(/^(?:on|at|for|by) /i, "");
  if (kind === "undo") return {lines: ["Nothing to undo", "Nothing was saved in the last 10 minutes."]};
  if (kind === "fix") return {lines: ["What should change?", `It's ${brief(x, c)} now.`]};
  if (kind === "when") return {lines: [`When is "${title}"?`, "No day or time came through."], kept: true};
  // A time or a day alone can be asked about by name.
  const alone = plain(short).split(" ").length <= 3 && (timeOf(short) || dayOf(short, "2027-01-05T12:00"));
  return {lines: [alone ? `What is ${short} for?` : "What was that?", `Only "${words}" came through.`], kept: true};
}
export function sayWhich(m, r, c) {
  const to = r.to || {};
  return {lines: [`Which ${m}?`, "To " + (r.cancel ? "cancel" : to.d ? `move to ${far(to.d, c)}${to.s ? ", " + to.s : ""}` : to.s ? "move to " + to.s : "end at " + to.e) + "."], kept: true};
}
// other: after a list with none of the ones meant.
export const sayNone = (m, other = false) => ({lines: [`No ${other ? "other " : ""}"${m}" in GI Hub`, `Nothing ${other ? "else " : ""}by that name in the next 90 days.`], kept: true});
export const sayRepeats = x => ({lines: [`${name(x)} repeats`, "Tell GI Hub only changes things that come once. Open it in GI Hub to change or skip it."], kept: true});

// ---- Left for Claude --------------------------------------------------------------------------------------------------
const WHY = {swap: "It's about call.", pearl: "It's a pearl.", idea: "It's an idea.", scope: "It's a scope case.", long: "It's a long one.", down: "The quick part didn't answer."};
// Before the quick part has anything to go on: no list from the phone yet, or no answer worked out.
export const saySent = () => ({lines: ["Sent to Claude", "It files it in a few minutes."]});
export const sayClaude = why => ({lines: ["Left for Claude", `${WHY[why] || "It needs a closer read."} Claude files it in a few minutes.`]});

// ---- As a notification --------------------------------------------------------------------------------------------------
export function pushWords({lines, title, body = 1, kept}) {
  const rest = lines.slice(body).map(l => /[.?!…]$/.test(l) ? l : l + ".");
  return {title: title || lines[0], body: [...rest, ...(kept ? ["Kept as a note for now."] : [])].join(" ")};
}
