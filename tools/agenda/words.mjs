// Words to days, times, repeats and reminders, by TELL.md's own rules. The AI
// only picks the words out of what was said; this works out what they mean, so
// a date is never the AI's arithmetic. Everything is in the wall clock the
// thing was said in: said is "2027-01-05T13:10:22-05:00", and only its date and
// time are read. No time zone database anywhere.

const DAY = 864e5;
const pad = n => String(n).padStart(2, "0");
const ms = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const isoOf = t => new Date(t).toISOString().slice(0, 10);
export const addDays = (iso, k) => isoOf(ms(iso) + k * DAY);
export const weekday = iso => new Date(ms(iso)).getUTCDay();
const lastDate = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();   // m from 1
const real = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= lastDate(y, m);
const mk = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const hm = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const minutes = s => +s.slice(0, 2) * 60 + +s.slice(3);

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// "Wed 11 Nov", as the app writes a day.
export const dayWords = iso => `${DAYS[weekday(iso)]} ${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;

const WD = {sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tues: 2, tue: 2, wednesday: 3, weds: 3, wed: 3, thursday: 4, thurs: 4, thur: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6};
const MO = {january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12};
const byLength = o => Object.keys(o).sort((a, b) => b.length - a.length).join("|");
const WDS = `(?:${byLength(WD)})`, MOS = `(?:${byLength(MO)})`;
const FIXED = [["christmas eve", 12, 24], ["christmas day", 12, 25], ["christmas", 12, 25], ["boxing day", 12, 26], ["new years eve", 12, 31], ["new year's eve", 12, 31],
  ["new years day", 1, 1], ["new year's day", 1, 1], ["valentine's day", 2, 14], ["valentines day", 2, 14], ["canada day", 7, 1], ["halloween", 10, 31], ["remembrance day", 11, 11]];

// ---- Words made plain ------------------------------------------------------------------------
const ONES = {zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19};
const TENS = {twenty: 20, thirty: 30, forty: 40, fifty: 50};
const ORD = {first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13,
  fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30};
const suffix = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
// Lower case, plain quotes, no commas or full stops but the ones inside a time,
// numbers and ordinals as digits, "a.m." as am.
export function plain(s) {
  let t = String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2015]/g, "-");
  t = t.replace(/\b([ap])\s?\.\s?m\b\.?/g, "$1m").replace(/(\d)\s?([ap])\s?m\b/g, "$1 $2m");
  t = t.replace(/(\d)[.](\d)/g, "$1:$2").replace(/[.,;!?"()]/g, " ").replace(/\s+/g, " ").trim();
  const out = [], w = t.split(" ");
  for (let i = 0; i < w.length; i++) {
    const a = w[i], b = w[i + 1], [h, k] = a.split("-");
    if (k && h in TENS && (k in ONES || k in ORD)) { out.push(k in ORD ? suffix(TENS[h] + ORD[k]) : String(TENS[h] + ONES[k])); continue; }
    if (a in TENS && b in ORD && ORD[b] < 10) { out.push(suffix(TENS[a] + ORD[b])); i++; continue; }
    if (a in TENS && b in ONES && ONES[b] > 0 && ONES[b] < 10) { out.push(String(TENS[a] + ONES[b])); i++; continue; }
    if (a in TENS) { out.push(String(TENS[a])); continue; }
    if (a in ONES) { out.push(String(ONES[a])); continue; }
    if (a in ORD) { out.push(suffix(ORD[a])); continue; }
    out.push(a);
  }
  return out.join(" ").replace(/\b(\d{1,2}) (?:oh|o) (\d)\b/g, "$1:0$2").trim();
}

// ---- A day --------------------------------------------------------------------------------------
// {d, chk, by} or null. by says how it was worked out. at: the start in minutes
// when one was said, for a weekday or date that is today's own.
const nextDom = (from, n) => {   // the next day n of a month, from a day on
  let y = +from.slice(0, 4), m = +from.slice(5, 7);
  for (let k = 0; k < 14; k++) { if (real(y, m, n) && mk(y, m, n) >= from) return mk(y, m, n); if (++m > 12) { m = 1; y++; } }
  return null;
};
const nextWd = (from, wd) => addDays(from, (wd - weekday(from) + 7) % 7);
const comingSunday = iso => nextWd(iso, 0);
export const addMonths = (iso, n) => { const i = +iso.slice(5, 7) - 1 + n, y = +iso.slice(0, 4) + Math.floor(i / 12), m = ((i % 12) + 12) % 12 + 1;
  return mk(y, m, Math.min(+iso.slice(8, 10), lastDate(y, m))); };
// The same date n months before, or that month's last day.
export const monthsBack = (iso, n) => addMonths(iso, -n);
const COUNT = "(\\d{1,2}|an?|a couple(?: of)?|couple(?: of)?)";
const count = v => /couple/.test(v) ? 2 : /^an?$/.test(v) ? 1 : +v;
// Days that move from year to year, and weeks said by number or by another day: not worked out here.
const MOVING = /\b(?:(?:good|black) friday|cyber monday|easter|thanksgiving|labou?r day|victoria day|louis riel day|family day|mother'?s day|father'?s day|long weekend|\d(?:st|nd|rd|th) week|(?:week|weekend|month)s? (?:after|before))\b/;
// Last Friday, the Monday just past: gone, so never the next one by that name.
const PAST = new RegExp(`\\b(?:last|past) (?:${WDS}|week(?:end)?|month|year)\\b|\\b${WDS} (?:last|past)\\b(?! \\d)|\\bago\\b`);
// ahead: for a move, where the same weekday always means the one a week on.
export function dayOf(words, said, at = null, ahead = false) {
  const x = readDay(words, said, at, ahead);
  return x && /\bor\b|\bweek of\b/.test(plain(words)) ? {...x, chk: true} : x;
}
function readDay(words, said, at, ahead) {
  const t = plain(words).replace(/^(?:on|for|by|before|this coming|coming)\s+/, ""), today = said.slice(0, 10), now = minutes(said.slice(11, 16));
  if (!t) return null;
  const night = now < 300;   // between midnight and 05:00 the owner hasn't slept yet
  const later = at === null || at > now;
  let m;
  if ((m = /\b(\d{4})-(\d\d)-(\d\d)\b/.exec(t)) && real(+m[1], +m[2], +m[3])) return {d: m[0], chk: false};
  // A week from Friday, 2 weeks from tomorrow, 2 days before Christmas; a week Friday.
  if ((m = new RegExp(`\\b${COUNT} (day|week|month)s? (from|after|before) (.+)$`).exec(t)) || (m = new RegExp(`^${COUNT} (week)s? (on )?(tomorrow|today|${WDS})$`).exec(t))) {
    const base = /^(?:now|today)\b/.test(m[4]) ? {d: today, chk: false} : dayOf(m[4], said, at), n = count(m[1]) * (m[3] === "before" ? -1 : 1);
    if (base) { const d = m[2] === "month" ? addMonths(base.d, n) : addDays(base.d, n * (m[2] === "week" ? 7 : 1)); return d >= today ? {d, chk: base.chk} : null; }
  }
  // Friday in 2 weeks, Friday week, 2 Fridays from now, the Friday after next.
  if ((m = new RegExp(`^(${WDS}) in ${COUNT} weeks?$|^in ${COUNT} weeks? (?:on )?(${WDS})$`).exec(t)) && dayOf(m[1] || m[4], said, at)) return {d: addDays(dayOf(m[1] || m[4], said, at).d, 7 * count(m[2] || m[3])), chk: true};
  if ((m = new RegExp(`^(tomorrow|${WDS}) week$`).exec(t)) && (m = dayOf(m[1], said, at))) return {d: addDays(m.d, 7), chk: m.chk};
  if ((m = new RegExp(`^${COUNT} (${WDS})s from now$`).exec(t))) return {d: addDays(nextWd(addDays(today, 1), WD[m[2]]), 7 * count(m[1]) - 7), chk: false};
  if ((m = /^(?:the )?(\w+) after next$/.exec(t)) && (m = dayOf("next " + m[1], said, at))) return {d: addDays(m.d, 7), chk: true};
  if (/\bday after tomorrow\b/.test(t)) return {d: addDays(today, night ? 1 : 2), chk: night};
  // The day after Christmas, the Friday before the 20th; the first Monday in February.
  if ((m = new RegExp(`^(?:the )?(?:1st )?(day|night|evening|morning|${WDS}) (after|before) (${DAYSAID})$`).exec(t))) {
    const base = dayIn(m[3], said), step = m[2] === "after" ? 1 : -1;
    let d = base && addDays(base.d, step);
    while (d && m[1] in WD && weekday(d) !== WD[m[1]]) d = addDays(d, step);
    return d && d >= today ? {d, chk: base.chk} : null;
  }
  if ((m = new RegExp(`\\b(1st|2nd|3rd|4th|5th|last) (${WDS}) (?:of|in) (?:(the|this|next) month|(${MOS}))\\b`).exec(t))) {
    const nth = {n: m[1] === "last" ? -1 : +m[1][0], wd: WD[m[2]]}, cur = today.slice(0, 8) + "01";
    const month = m[4] ? mk(+today.slice(0, 4) + (MO[m[4]] < +today.slice(5, 7) ? 1 : 0), MO[m[4]], 1) : addMonths(cur, m[3] === "next" ? 1 : 0);
    const [d, later] = [month, addMonths(month, m[4] ? 12 : 1)].map(f => { const x = firstOn(f, {nth}); return x.slice(0, 7) === f.slice(0, 7) ? x : null; });
    return d && d >= today ? {d, chk: d > addDays(today, 330)} : d && later ? {d: later, chk: true} : null;
  }
  if (MOVING.test(t) || PAST.test(t)) return null;
  if (/\btomorrow\b/.test(t)) return {d: addDays(today, night ? 0 : 1), chk: night};
  if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(t)) return {d: today, chk: false};
  if ((m = new RegExp(`\\bin ${COUNT} (day|week|month)s?\\b`).exec(t))) { const n = count(m[1]);
    return {d: m[2] === "month" ? addMonths(today, n) : addDays(today, n * (m[2] === "week" ? 7 : 1)), chk: false}; }
  const wdm = new RegExp(`\\b(next |this )?(${WDS})s?\\b`).exec(t), wd = wdm ? WD[wdm[2]] : null;
  // A month and a day, either way round, with a year or not.
  const md = new RegExp(`\\b(${MOS}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`).exec(t);
  const dm = md ? null : new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MOS})\\b(?: (\\d{4}))?`).exec(t);
  if (md || dm) {
    const mo = MO[md ? md[1] : dm[2]], d = +(md ? md[2] : dm[1]), y = (md || dm)[3];
    let iso = null;
    if (y) iso = real(+y, mo, d) ? mk(+y, mo, d) : null;
    else for (let k = 0; k < 5 && !iso; k++) { const yy = +today.slice(0, 4) + k; if (real(yy, mo, d) && mk(yy, mo, d) >= today) iso = mk(yy, mo, d); }
    return iso ? {d: iso, chk: (wd !== null && weekday(iso) !== wd) || iso > addDays(today, 330)} : null;
  }
  // Friday the 8th, the 11th, the 11.
  const dom = /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(t) || /\bthe (\d{1,2})\b(?!:)/.exec(t);
  if (dom && /\bnext month\b/.test(t)) { const x = addMonths(today.slice(0, 8) + "01", 1), y = +x.slice(0, 4), mo = +x.slice(5, 7); return real(y, mo, +dom[1]) ? {d: mk(y, mo, +dom[1]), chk: false} : null; }
  if (dom && +dom[1] >= 1 && +dom[1] <= 31) {
    const same = nextDom(today, +dom[1]), d = same === today && !later ? nextDom(addDays(today, 1), +dom[1]) : same;
    if (d) return {d, chk: same === today || (wd !== null && weekday(d) !== wd)};
  }
  for (const [name, mo, d] of FIXED) if (t.includes(name)) { const y = +today.slice(0, 4); return {d: mk(y, mo, d) >= today ? mk(y, mo, d) : mk(y + 1, mo, d), chk: false}; }
  const nextWeek = /\bnext week\b/.test(t);
  if (wd !== null) {
    // Next Tuesday, or Tuesday next week: the one after the coming Sunday.
    if (nextWeek || (wdm[1] || "").trim() === "next") return {d: nextWd(addDays(comingSunday(today), 1), wd), chk: !nextWeek};
    const d = nextWd(today, wd);
    // Said on that same weekday: today when its time is still to come, else a week ahead.
    return d === today ? {d: !ahead && at !== null && at > now ? today : addDays(today, 7), chk: true} : {d, chk: false};
  }
  if (/\bnext weekend\b/.test(t)) return {d: nextWd(addDays(comingSunday(today), 1), 6), chk: true};
  if (/\bweekend\b/.test(t)) return {d: weekday(today) === 0 ? today : nextWd(today, 6), chk: true};
  if (nextWeek) return {d: addDays(comingSunday(today), /\bend of\b/.test(t) ? 5 : 1), chk: true};
  if ((m = /\b(?:end|last day) of (the |this |next )?month\b/.exec(t))) { const x = m[1] === "next " ? addMonths(mk(+today.slice(0, 4), +today.slice(5, 7), 1), 1) : today, [y, mo] = [+x.slice(0, 4), +x.slice(5, 7)]; return {d: mk(y, mo, lastDate(y, mo)), chk: true}; }
  if (/\bend of (?:the |this )?year\b/.test(t)) return {d: today.slice(0, 4) + "-12-31", chk: true};
  if (/\bend of (?:the |this )?week\b/.test(t)) return {d: nextWd(today, 5), chk: true};
  // The end of March, March: the month's last day, or its first.
  if ((m = new RegExp(`\\b(?:end|last day) of (${MOS})\\b`).exec(t))) { const y = +today.slice(0, 4) + (MO[m[1]] < +today.slice(5, 7) ? 1 : 0); return {d: mk(y, MO[m[1]], lastDate(y, MO[m[1]])), chk: false}; }
  if ((m = new RegExp(`^(?:in )?(${MOS})$`).exec(t))) { const y = +today.slice(0, 4) + (MO[m[1]] <= +today.slice(5, 7) ? 1 : 0); return {d: mk(y, MO[m[1]], 1), chk: true}; }
  if (/\bnext month\b/.test(t)) return {d: mk(+addMonths(today, 1).slice(0, 4), +addMonths(today, 1).slice(5, 7), 1), chk: true};
  return null;
}

// ---- A time ---------------------------------------------------------------------------------------
// {min, chk, vague, bare} | {rel} (minutes from now) | null. bare: an hour with
// nothing to say morning or evening. title: what it's for, since a dinner at 7
// is in the evening.
const EVENING = /\b(?:dinner|supper|drinks?|games?|shows?|concert|movies?|film|party|trivia|theatre|theater|gala|date night|night out|night shift|pub|bar|karaoke|play|opera|hockey)\b/;
const PART = [[/\b(?:noon|midday|lunch ?time|lunch)\b/, 720], [/\b(?:1st thing|morning)\b/, 480], [/\bafternoon\b/, 780],
  [/\b(?:end of (?:the )?day|eod|after work|close of business)\b/, 1020], [/\b(?:evening|tonight|night)\b/, 1140]];
export function timeOf(words, {title = "", said = null, today = false} = {}) {
  let t = plain(words).replace(/^(?:at|around|about|by|before|from|starting at|starting|for)\s+/, "").replace(/(\d|noon|midnight) ?-?ish\b/g, "$1").replace(/(\d)([ap])$/, "$1 $2m"), m;
  if (!t) return null;
  if (/\bhalf an? hour\b/.test(t) && /\bin\b|\bfrom now\b/.test(t)) return {rel: 30};
  if ((m = /\bin (\d{1,3}|an?)(?: and a half)? (minute|min|hour|hr)s?( and a half)?\b/.exec(t)) || (m = /\b(\d{1,3}|an?) (minute|min|hour|hr)s?( and a half)? from now\b/.exec(t))) {
    const hour = m[2][0] === "h", n = /^an?$/.test(m[1]) ? 1 : +m[1];
    return {rel: n * (hour ? 60 : 1) + (hour && /and a half/.test(m[0]) ? 30 : 0)};
  }
  if (/\bmidnight\b/.test(t)) return {min: 0, chk: true, midnight: true};
  const pm = /\b(?:pm|in the (?:afternoon|evening)|at night|tonight|this evening|this afternoon|evening|afternoon|night)\b/.test(t), am = !pm && /\b(?:am|in the morning|this morning|morning)\b/.test(t);
  let h = null, mi = 0, lead = false, either = /\d(?: [ap]m)? or \d/.test(t);
  if ((m = /\b(half|quarter|\d{1,2})(?: minutes?)? (past|after|to|til|till|before) (\d{1,2})\b/.exec(t)) && !(/^\d/.test(m[1]) && m[2] === "to" && +m[1] < 13 && +m[1] % 5)) {
    const k = m[1] === "half" ? 30 : m[1] === "quarter" ? 15 : +m[1];
    h = +m[3]; mi = k;
    if (/^(?:to|til|till|before)$/.test(m[2])) { h = h === 1 ? 12 : h - 1; mi = 60 - k; either = either || (/^\d/.test(m[1]) && !/minute/.test(m[0])); }
  } else if ((m = /\b(\d{1,2})(?::|h| )([0-5]\d)\b/.exec(t))) { h = +m[1]; mi = +m[2]; lead = m[1].length === 2 && m[1][0] === "0"; }
  else if ((m = /\b(\d{1,2})([0-5]\d)\b/.exec(t))) { h = +m[1]; mi = +m[2]; lead = m[1].length === 2 && m[1][0] === "0"; }
  else if ((m = /\b(\d{1,2})(?:h\b|\b(?!st|nd|rd|th))/.exec(t))) h = +m[1];
  if (h !== null) {
    if (h > 24 || mi > 59) return null;
    if (h === 24) h = 0;
    if (h > 12 || h === 0 || lead) return {min: h * 60 + mi, chk: either};
    if (pm && h === 12 && /night\b/.test(t)) return {min: mi, chk: true, midnight: true};
    if (pm) return {min: (h === 12 ? 12 : h + 12) * 60 + mi, chk: either};
    if (am) return {min: (h === 12 ? 0 : h) * 60 + mi, chk: either};
    // No am or pm: 7 to 11 is morning, 12 is noon, 1 to 6 is afternoon, but a dinner or a show at 7 is evening.
    if (h >= 7 && h <= 11) { const eve = EVENING.test(plain(title)); return {min: (eve ? h + 12 : h) * 60 + mi, chk: eve || either, bare: true}; }
    if (h >= 4 && h <= 6 && /\b(?:breakfast|sunrise)\b/.test(plain(title))) return {min: h * 60 + mi, chk: true, bare: true};
    return {min: (h === 12 ? 12 : h + 12) * 60 + mi, chk: either, bare: true};
  }
  for (const [re, min] of PART) if (re.test(t)) {
    if (min === 1140 && today && said) { const n = minutes(said.slice(11, 16)); if (n >= 1140) return n >= 1380 ? {min: 1439, chk: true, vague: true} : {min: (Math.floor(n / 60) + 1) * 60, chk: false, vague: true}; }
    return {min, chk: /\b(?:late|early|mid|after)\b(?! work)/.test(t), vague: true};
  }
  return null;
}
// The part of the day said with a day or a time: in the words picked for them ("tomorrow
// night"), or right after those in what was said; "" when it wasn't. The night before isn't one.
export function partOf(picked, text = "") {
  const own = picked.map(plain).filter(Boolean), PARTS = "(morning|afternoon|evening|night)s?\\b(?! before)";
  for (const [list, lead, all] of [[own, "\\b(?:to)?", null], [own, "", plain(text)]]) for (const w of list) {
    const m = new RegExp(all === null ? lead + PARTS : `\\b${w.replace(/[^a-z0-9 ]/g, "\\$&")} (?:in the |at )?${PARTS}`).exec(all === null ? w : all);
    if (m) return m[1];
  }
  return "";
}
// "8 to 9", "from 3 until 4:30": the two times, or null ("quarter to 4" is one time).
export function rangeOf(words) {
  const b = /^between (.+?) and (.+)$/.exec(plain(words));
  if (b) return timeOf(b[1]) && timeOf(b[2]) ? [b[1], b[2]] : null;
  const m = /^(?:from )?(.+?) ?(?:to|until|till|-) ?(.+)$/.exec(plain(words));
  if (!m || /\b(?:half|quarter|minutes?)$/.test(m[1])) return null;
  if (!/^from /.test(plain(words)) && /^(?:5|10|20|25)$/.test(m[1])) return null;
  return timeOf(m[1]) && /\d|noon|midnight/.test(m[1]) && (timeOf(m[2]) || {}).min !== undefined ? [m[1], m[2]] : null;
}
// An end: a time after the start, or how long it lasts.
export function endOf(words, start) {
  const t = plain(words).replace(/^(?:to|til|till|until|ending at|ends at|end at|for|about)\s+/, "");
  if (!t || /\b(?:later|earlier|sooner|longer|shorter)$/.test(t)) return null;
  let m;
  if (/^half an? hour\b/.test(t)) return start + 30;
  if ((m = /^(\d{1,3}|an?)( and a half)? (minute|min|hour|hr)s?( and a half)?\b/.exec(t))) { const h = m[3][0] === "h", n = /^an?$/.test(m[1]) ? 1 : +m[1]; return start + n * (h ? 60 : 1) + (h && (m[2] || m[4]) ? 30 : 0); }
  const x = timeOf(t);
  if (!x || x.min === undefined) return null;
  if (x.bare) { let e = x.min % 720; while (e <= start) e += 720; return e; }
  return x.min > start ? x.min : x.min + 1440;
}

// So much later or earlier than it was ("half an hour later", "push it back a week"), or
// longer or shorter: {min, days or months; end: only its end moves; chk: some mean the other
// way by it; words}, or null. "Move it forward an hour" is said for both.
const MUCH = "(half an?|an?|a couple(?: of)?|\\d{1,3})( and a half)? (minute|min|hour|hr|day|week|month)s?( and a half)?";
const BY = new RegExp(`\\b${MUCH} (later|earlier|sooner|longer|shorter)\\b`);
const PUSH = new RegExp(`\\b(push|put|set|move|bring|pull|delay|postpone) (?:it|this|that|(?:the|my) [a-z' ]+?)(?: (back|off|out|up|forward))?(?: by)? ${MUCH}\\b(?! (?:before|after|long))`);
export function shiftOf(text) {
  const t = plain(text), a = BY.exec(t), b = a ? null : PUSH.exec(t);
  if ((!a && !b) || /\b(?:remind|alert|notif)/.test(t)) return null;
  const [n, half, unit, half2] = a ? a.slice(1) : b.slice(3), [, verb, way] = b || [], end = !!a && /longer|shorter/.test(a[5]);
  const less = a ? /earlier|sooner|shorter/.test(a[5]) : way === "up" || (way === "forward" && /bring|pull/.test(verb));
  if (b && !less && (way ? way === "forward" : !/push|delay|postpone/.test(verb))) return null;
  const by = ((/^half/.test(n) ? 0.5 : count(n)) + (half || half2 ? 0.5 : 0)) * (less ? -1 : 1) * ({h: 60, w: 7}[unit[0]] || 1);
  if (!Number.isInteger(by) || (end && !/^[mh](?!onth)/.test(unit))) return null;
  return {[unit === "month" ? "months" : /^[dw]/.test(unit) ? "days" : "min"]: by, ...(end ? {end} : {}), ...(way === "back" && verb !== "push" ? {chk: true} : {}), words: (a || b)[0]};
}

// ---- When something ends, and a repeat starts --------------------------------------------------------
// A day as it's said after "until" or "starting"; WORD, anything else there: a time, or nothing it knows.
const NEWYEAR = "(?:the )?new year(?:'?s)?";
const NTH = "\\d{1,2}(?:st|nd|rd|th)";
const DAYSAID = `(?:(?:the )?end of (?:(?:the|this|next) )?[a-z]+|(?:the )?(?:${FIXED.map(([n]) => n).join("|")})(?:'?s\\b)?|${NEWYEAR}\\b|(?:(?:next|this) )?(?:${WDS}|week|weekend|month|year)\\b(?: (?:the )?${NTH})?` +
  `|(?:the )?${NTH}(?: (?:of )?${MOS}\\b)?|${MOS}\\b(?: (?:the )?\\d{1,2}(?:st|nd|rd|th)?\\b(?!:))?|tomorrow|today|tonight)`;
const WORD = "(?:the )?[a-z0-9']+";
const ENDS = new RegExp(`\\b(until|till|til|through|ending|ends)(?: (?:on|in|at|about|around|maybe))* (${DAYSAID}|${WORD})`);
const LONG = /\bfor (?:(?:about|another|only|just|the) )?(?:next )?(?:(\d{1,2}|an?|a couple(?: of)?) (day|night|week|month|year)s?|the next (day|week|month|year))\b/;
const TIMES = /\b(?:(\d{1,2}) times\b(?! (?:an?|per|every|each|the|daily|weekly)\b)|for (\d{1,2}) (?:sessions|classes|lessons|visits|appointments)\b)/;
const START = new RegExp(`\\b(?:(starting|starts|beginning|as of)(?! (?:at|now|right|immediately)\\b)(?: on| in| from)? (${DAYSAID}|${WORD})|from (${DAYSAID}))(?: to (${DAYSAID}))?`);
const dayIn = (words, at) => dayOf(words.replace(new RegExp(`^${NEWYEAR}$`), "new year's day"), at);
const until = (words, at) => !new RegExp(`^${MOS}$`).test(words) && dayIn(words, at) || dayOf("end of " + words, at);
// The words that say when it ends, and when it starts, as said.
export const findEnds = text => { const t = plain(text); return [ENDS, LONG, TIMES].flatMap(re => t.match(new RegExp(re, "g")) || []); };
export const findStart = text => (START.exec(plain(text)) || [""])[0];
// The day a repeat was said to start, or null.
export function startAt(text, said) { const m = START.exec(plain(text)), x = m && dayIn(m[2] || m[3], said); return x ? x.d : null; }
// The first words that end something, where they are, and whether they're a day or
// a length: "until 9" is a time, and "through the slides" says nothing of when.
function endIn(t, said) {
  const m = ENDS.exec(t);
  if (m) return {i: m.index, text: m[0], end: !!until(m[2], said) || (m[1] !== "through" && !timeOf(m[2]))};
  const l = LONG.exec(t) || TIMES.exec(t);
  return l && {i: l.index, text: l[0], end: true};
}
// The words without them, and the ones that are an end: the fullest, since the AI may have cut it short.
function cutEnds(t, said) {
  let end = "";
  for (let x; (x = endIn(t, said)); t = t.slice(0, x.i) + t.slice(x.i + x.text.length)) if (x.end && x.text.length > end.length) end = x.text;
  return {rest: t.replace(/\s+/g, " ").trim(), end};
}
export const saysEnd = (text, said) => cutEnds(plain(text), said).end;
// Whether the words only say when a repeat ends or starts, not how often: "six weeks", "until June".
export const onlyEnds = (words, said) => /^(?:(?:for|just|only|it|it's) ?)*$/.test(cutEnds("for " + plain(words).replace(START, ""), said).rest);
// Days a repeat is said to leave out ("every weekday but Friday"), which it can't be told.
export const saysExcept = text => new RegExp(`\\b(?:except|excluding|skipping|other than|but (?:not|never|for|on|${WDS}))\\b`).test(plain(text));
// The day after so long from a day: "for 6 weeks".
const after = (m, d) => { const n = m[1] ? count(m[1]) : 1, u = m[2] || m[3]; return u === "month" || u === "year" ? addMonths(d, u === "year" ? 12 * n : n) : addDays(d, u === "week" ? 7 * n : n); };
// The last day of a stay, from its first and how long it is or when it ends; null when that isn't said, or is a day.
export function stayTo(words, d, said = d + "T00:00") {
  const t = plain(words), m = LONG.exec(t), u = m ? null : ENDS.exec(t), at = u && [said, d + "T00:00"].map(x => until(u[2], x)).find(x => x && x.d > d);
  const last = m ? addDays(after(m, d), m[2] === "night" ? 0 : -1) : at ? at.d : null;   // away five nights is home on the sixth day
  return last && last > d ? last : null;
}
// The last time a repeat comes, counting from one of its days: within so long of it, or so many times.
function lastTime(r, first, to, n) {
  let last = first, k = 1;
  for (let i = 1; i < 3700 && (to ? addDays(first, i) < to : k < n); i++) if (startsOn(r, addDays(first, i))) { last = addDays(first, i); k++; }
  return to || k === n ? last : null;
}
// The last day a repeat can come, from the words that end it, or null: not a day it
// knows. One that's been going a while counts from the next time it comes.
export function endsOn(words, r, said) {
  const end = saysEnd(words, said), one = {...r, until: undefined, skip: undefined}, today = said.slice(0, 10);
  let first = r.d, m;
  for (let k = 0; first < today && k < 800; k++) if (startsOn(one, addDays(today, k))) first = addDays(today, k);
  if ((m = ENDS.exec(end))) return [said, first + "T00:00"].map(at => (until(m[2], at) || {}).d).find(d => d >= first) || null;
  if ((m = LONG.exec(end))) return lastTime(one, first, after(m, first), 0);
  return (m = TIMES.exec(end)) ? lastTime(one, first, null, +(m[1] || m[2])) : null;
}
// The first day from one on that a repeat can start again, on the days it comes.
export function startFrom(r, from) {
  if (r.rep === "w") return firstOn(from, {days: r.days || [weekday(r.d)]});
  if (r.rep === "m") return r.nth ? firstOn(from, {nth: r.nth}) : nextDom(from, +r.d.slice(8));
  return r.rep === "y" ? (from.slice(5) > r.d.slice(5) ? +from.slice(0, 4) + 1 : from.slice(0, 4)) + r.d.slice(4) : from;
}

// ---- Repeats -------------------------------------------------------------------------------------
// {rep, every, days, nth, dom, until, d, lost} or null: agenda.js's own words for a
// repeat, and d, the first time it comes (from a day when one was said). lost: when
// it ends or starts was said, and it isn't a day this knows.
export function repOf(words, said, {at = null, from = null} = {}) {
  let t = plain(words), m, lost = false;
  while ((m = START.exec(t))) {
    from = startAt(m[0], said) || from;
    if (m[2] && !startAt(m[0], said) && !timeOf(m[2])) lost = true;
    t = t.slice(0, m.index) + (m[4] ? " until " + m[4] : "") + t.slice(m.index + m[0].length);
  }
  const {rest, end} = cutEnds(t, said);
  // "Twice a week" is more often than GI Hub repeats, and isn't weekly.
  t = rest.replace(/\b(?:twice|(?:\d+|a few|a couple of) times) (?:an?|per|every|each) (?:day|week|month|year)\b/, () => { lost = true; return ""; }).trim();
  if (!t) return null;
  const today = said.slice(0, 10), now = minutes(said.slice(11, 16)), start = at === null || at > now ? today : addDays(today, 1);
  const out = r => { const last = end && r.d ? endsOn(end, r, said) : null; return {...r, ...(last ? {until: last} : {}), ...(lost || (end && !last) ? {lost: true} : {})}; };
  const first = from || start;
  const alt = /\bevery (?:other|2nd)\b|\bbiweekly\b|\bfortnight/.test(t) && !/\bof (?:the|each|every) month\b/.test(t);
  const n = (m = /\bevery (\d{1,2}) (day|week|month|year)s?\b/.exec(t)) ? {k: +m[1], u: m[2]} : null;
  const days = [...new Set([...t.matchAll(new RegExp(`\\b(${WDS})s?\\b`, "g"))].map(x => WD[x[1]]))].sort();
  // The first Monday of every month, the last Friday of the month.
  if ((m = new RegExp(`\\b(1st|2nd|3rd|4th|5th|last) (${WDS})\\b`).exec(t)) && /\bmonth/.test(t) && !/^every (?:2nd)/.test(t)) {
    const nth = {n: m[1] === "last" ? -1 : +m[1][0], wd: WD[m[2]]};
    return out({rep: "m", nth, d: firstOn(first, {nth})});
  }
  if (/\b(?:every weekday|weekdays|monday (?:to|through) friday)\b/.test(t)) return out({rep: "w", days: [1, 2, 3, 4, 5], d: firstOn(first, {days: [1, 2, 3, 4, 5]})});
  if (/\b(?:every weekend|weekends)\b/.test(t)) return out({rep: "w", days: [0, 6], d: firstOn(first, {days: [0, 6]})});
  if (days.length && !(n && n.u !== "week")) {
    const d = firstOn(first, {days}), every = alt ? 2 : n ? n.k : 1;
    return out({rep: "w", ...(every > 1 ? {every} : {}), ...(days.length > 1 ? {days} : {}), d});
  }
  // The 17th of every month, every month on the 1st, every 17th.
  const dom = /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(t), md = new RegExp(`\\b(${MOS}) (\\d{1,2})|\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MOS})\\b`).exec(t);
  if (/\b(?:year|yearly|annual|annually|anniversary|birthday)\b/.test(t) || (md && !/month/.test(t))) {
    const d = md ? (dayOf(md[0], said) || {}).d : from;
    return d ? out({rep: "y", ...(n && n.u === "year" && n.k > 1 ? {every: n.k} : {}), d}) : out({rep: "y", d: null});
  }
  const mk = /\bquarterly\b/.test(t) ? 3 : n && n.u === "month" ? n.k : /\bevery (?:other|2nd) month\b/.test(t) ? 2 : 1;
  if (/\b(?:month|months|monthly|quarterly)\b/.test(t) || (dom && /\bevery\b/.test(t) && !/\bevery (?:2nd|3rd) (?:day|week)/.test(t))) {
    const d = dom ? nextDom(first, +dom[1]) : from;
    return out({rep: "m", ...(mk > 1 ? {every: mk} : {}), d: d || null});
  }
  if (/\b(?:weeks?|weekly|biweekly|fortnight\w*)\b/.test(t)) { const every = alt ? 2 : n && n.u === "week" ? n.k : 1; return out({rep: "w", ...(every > 1 ? {every} : {}), d: from}); }
  if (/\b(?:every ?day|daily|each day|every (?:single )?(?:night|morning|evening|afternoon))\b/.test(t) || (n && n.u === "day") || /\bevery (?:other|2nd) day\b/.test(t)) {
    const every = n && n.u === "day" ? n.k : /\bevery (?:other|2nd) day\b/.test(t) ? 2 : 1;
    return out({rep: "d", ...(every > 1 ? {every} : {}), d: first});
  }
  return null;
}
const nthIs = (iso, {n, wd}) => { if (weekday(iso) !== wd) return false; const d = +iso.slice(8, 10); return n > 0 ? Math.ceil(d / 7) === n : d > lastDate(+iso.slice(0, 4), +iso.slice(5, 7)) - 7; };
// Whether something ({d, rep, every, until, days, nth, skip}) starts on a day: agenda.js's agStartsOn, to the letter.
export function startsOn(x, iso) {
  if (x.skip && x.skip.includes(iso)) return false;
  if (iso === x.d) return true;
  if (!x.rep || iso < x.d || (x.until && iso > x.until)) return false;
  const k = x.every || 1, monday = d => ms(d) - ((weekday(d) + 6) % 7) * DAY;
  if (x.rep === "d") return (ms(iso) - ms(x.d)) / DAY % k === 0;
  if (x.rep === "w") return (x.days || [weekday(x.d)]).includes(weekday(iso)) && (monday(iso) - monday(x.d)) / (7 * DAY) % k === 0;
  if (x.rep === "m") return ((+iso.slice(0, 4) - +x.d.slice(0, 4)) * 12 + +iso.slice(5, 7) - +x.d.slice(5, 7)) % k === 0 &&
    (x.nth ? nthIs(iso, x.nth) : iso.slice(8) === x.d.slice(8));
  return (+iso.slice(0, 4) - +x.d.slice(0, 4)) % k === 0 && iso.slice(5) === x.d.slice(5);
}
// The first day from one on that a repeat's weekdays, or its weekday of the month, fall on (a fifth Monday can be months off).
export function firstOn(from, {days, nth}) {
  for (let k = 0, d = from; k < 130; k++, d = addDays(d, 1)) if (days ? days.includes(weekday(d)) : !nth || nthIs(d, nth)) return d;
  return from;
}
// A repeat after its first day, in words: "every 2 weeks", "every Monday", "the 1st of each month until Mon 1 Mar".
export function repWords(x) {
  const k = x.every || 1, of = k > 1 ? ` every ${k} months` : " of each month", short = n => DAYS[n];
  const days = ds => ds.length > 1 ? ds.slice(0, -1).map(short).join(", ") + " and " + short(ds.at(-1)) : FULL[ds[0]];
  const w = x.rep === "d" ? k > 1 ? `every ${k} days` : "every day"
    : x.rep === "w" ? x.days && x.days.length === 5 && k === 1 && !x.days.includes(0) && !x.days.includes(6) ? "every weekday"
      : x.days ? k > 1 ? `${days(x.days)} every ${k} weeks` : "every " + days(x.days) : k > 1 ? `every ${k} weeks` : "every " + FULL[weekday(x.d)]
    : x.rep === "m" ? (x.nth ? `the ${x.nth.n === -1 ? "last" : suffix(x.nth.n)} ${FULL[x.nth.wd]}` : `the ${suffix(+x.d.slice(8))}`) + of
    : k > 1 ? `every ${k} years` : "every year";
  return w + (x.until ? " until " + dayWords(x.until) : "");
}

// ---- Phrases that are plain enough to find without the AI ------------------------------------------
// The repeat in what was said ("every other wednesday until march"), "in 20
// minutes", and the reminders asked for ("a week before"), as said, or "" and [].
const UNIT = "(?:weekday|weekend|day|night|morning|afternoon|evening|week|month|year)s?";
const FULLWD = "(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)";
const UNTIL = `(?: (?:until|till|til|through) (?:${DAYSAID}|${WORD}))?`;
const REPEATS = [`(?:${NTH}|last)(?: ${WDS})? (?:of|in) (?:every|each) (?:(?:other|2nd) )?month`,
  `(?:every|each) (?:(?:other|single|${NTH}|\\d{1,2}) )?(?:${WDS}s?|${UNIT})\\b(?:(?: and| or)? ${WDS}s?\\b)*(?: (?:night|morning|afternoon|evening)s?\\b)?(?: on (?:the )?(?:${NTH}|${WDS})\\b)?`,
  `every ${NTH}`, `(?:everyday|daily|weekly|biweekly|monthly|quarterly|yearly|annually)\\b(?: on (?:the )?(?:${NTH}|${WDS}s?)\\b)?`,
  "(?:weekdays|weekends)", `${FULLWD}s(?: and ${FULLWD}s)*`].map(x => new RegExp(`\\b${x}${UNTIL}`));
export function findRepeat(text) {
  const t = plain(text);
  for (const re of REPEATS) { const m = re.exec(t); if (m) return m[0].trim(); }
  return "";
}
// The clock times said ("at 3", "2 pm", "9:40"), each once.
export const findClocks = text => [...new Set((plain(text).match(/\bat \d{1,2}(?:[: ][0-5]\d)?\b(?! ?(?:st|nd|rd|th))(?: [ap]m\b)?|\b\d{1,2}(?::[0-5]\d)? [ap]m\b|\b\d{1,2}:[0-5]\d\b/g) || []).map(x => x.replace(/^at /, "")))];
// A time said in words alone ("after work", "by noon"), and a holiday, or "".
export const findVague = text => (/\b(?:after work|end of (?:the )?day|close of business|1st thing|(?:at|by|before|around) (?:noon|lunch(?: ?time)?)|about (?:noon|lunch ?time)|in the (?:morning|afternoon|evening))\b/.exec(plain(text)) || [""])[0];
export const findHoliday = text => (FIXED.find(([n]) => plain(text).includes(n)) || [""])[0];
export const findIn = text => (/\bin (?:about )?(?:half an?|\d{1,3}|an?)(?: and a half)? ?(?:minute|min|hour|hr)s?\b(?: and a half)?|\b(?:\d{1,3}|an?) (?:minute|min|hour|hr)s? from now\b/.exec(plain(text)) || [""])[0];
export const findBefore = text => plain(text).match(/\b(?:(?:\d{1,3}|an?|half an?|the|a couple(?: of)?) )?(?:minute|min|hour|hr|day|night|evening|morning|week|month)s? (?:before|ahead|prior|early)\b|\b(?:the )?morning of\b/g) || [];
// Whether a time of day, a day or a month was said at all.
export const saysTime = text => new RegExp(`\\b\\d{1,2}(?::[0-5]\\d)? (?:am|pm)\\b|\\b\\d{1,2}:[0-5]\\d\\b|\\b(?:at|to|till|until|around|about) \\d{1,4}\\b(?! (?:day|week|month|year|minute|hour|percent|people))|\\b(?:noon|midnight|o'clock|half past|quarter (?:to|past))\\b`).test(plain(text));
export const saysDay = text => new RegExp(`\\b(?:${WDS}s?|${MOS} (?:the )?\\d{1,2}|the ${NTH}|today|tonight|tomorrow|next (?:week|month)|this weekend)\\b`).test(plain(text));
// A day at the end of a name ("Exam registration closes January 29"), and the name without it.
export function tailDay(title) {
  const m = new RegExp(`^(.+?)(?:,? (?:on|by|for|due))? ((?:next |this )?${FULLWD}|tomorrow|today|tonight|(?:the )?${NTH}|${MOS}\\.? (?:the )?\\d{1,2}(?:st|nd|rd|th)?)$`, "i").exec(title.trim());
  return m ? {name: m[1].trim(), day: m[2]} : null;
}

// ---- A reminder -----------------------------------------------------------------------------------
// In GI Hub's own words ("1d@19:00", "60"), "none" for no reminders, or null. start: the event's, in minutes, or null.
export function alertOf(words, start = null) {
  const t = plain(words);
  let m;
  if (!t) return null;
  if (/\bno (?:reminders?|alerts?|notifications?)\b|\bdon'?t remind\b/.test(t)) return "none";
  const at = (m = /\bat (.+)$/.exec(t)) ? timeOf(m[1]) : null, hour = d => at && at.min !== undefined ? hm(at.min) : d;
  if (/\bat the (?:time|start)\b|\bwhen it starts\b/.test(t)) return start === null ? null : "0";
  if (/\bhalf an? hour\b/.test(t)) return start === null ? null : "30";
  if ((m = /\b(\d{1,3}|an?|a couple(?: of)?) (minute|min|hour|hr|day|night|week|month)s?\b/.exec(t))) {
    const n = /couple/.test(m[1]) ? 2 : /^an?$/.test(m[1]) ? 1 : +m[1], u = m[2];
    if (u[0] === "m" && u !== "month") return start === null ? null : n <= 1440 ? String(n) : null;
    if (u[0] === "h") return start === null ? null : n <= 24 ? String(n * 60) : null;
    if (u === "week") return n <= 8 ? `${n}w@${hour("19:00")}` : null;
    if (u === "month") return n <= 6 ? `${n}m@${hour("19:00")}` : null;
    return n <= 60 ? `${n}d@${hour("19:00")}` : null;
  }
  if (/\b(?:week) (?:before|ahead|prior|early)\b/.test(t)) return `1w@${hour("19:00")}`;
  if (/\bmonth (?:before|ahead|prior|early)\b/.test(t)) return `1m@${hour("19:00")}`;
  if (/\bhour (?:before|ahead|prior|early)\b/.test(t)) return start === null ? null : "60";
  if (/\bmorning before\b/.test(t)) return `1d@${hour("08:00")}`;
  if (/\b(?:day|night|evening) (?:before|ahead|prior)\b/.test(t)) return `1d@${hour("19:00")}`;
  if (/\b(?:that (?:morning|day)|morning of|day of|same day|on the day|the morning)\b/.test(t)) return at ? `0d@${hour("08:00")}` : start !== null && start <= 480 ? "60" : "0d@08:00";
  return null;
}
