"use strict";
// GI Hub in the iPhone's Calendar, and so in its widget and on the Watch: your
// events, your calls and your reading nights as a calendar file, made here and
// served by the reminder sender (tools/agenda/calendar.mjs) at an address that
// works like a key, which the iPhone subscribes to. Names and times only: no
// details, no to-dos or work hours, not who's on call or what's read, and none
// of the iPhone's own events (cal-in.js), which would come back to it. It has no
// alerts: GI Hub's own reminders ring for these.
// Loaded after cal-in.js. Full app only: the fellows' build leaves this file out.

// ---- What's in it -----------------------------------------------------------------------------------------
// From four weeks back to a year ahead: [{u, t, a, z}], soonest first. u: the
// same name for the same thing every time it's made; a and z: its start and end
// as the file has them, a day ("20261110"), an hour by whatever clock the
// iPhone is on ("20261110T093000"), or for a call, which is a moment, UTC
// ("20261110T220000Z"); z is null with no end.
const COUT_BACK = 28, COUT_AHEAD = 366, COUT_MAX = 450000;
const coutDay = iso => iso.replace(/-/g, ""), coutAt = (iso, hm) => `${coutDay(iso)}T${hm.replace(":", "")}00`;
const coutUtc = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, "");
function coutList(now, parts) {
  const today = fmtDate(new Date(now)), from = agAddDays(today, -COUT_BACK), days = [], out = [];
  for (let k = 0; k <= COUT_BACK + COUT_AHEAD; k++) days.push(agAddDays(from, k));
  const put = (at, u, t, a, z) => out.push({at, u, t, a, z});
  if (parts.ev) for (const it of agItems()) {
    if (it.todo) continue;
    // What began before the first day and runs into it counts too.
    const len = it.d2 ? agDiff(it.d, it.d2) : 0, first = agAddDays(from, -len);
    const starts = !it.rep ? [it.d].filter(d => d >= first && d <= days[days.length - 1])
      : Array.from({length: len}, (_, k) => agAddDays(first, k)).concat(days).filter(d => agStartsOn(it, d));
    for (const d of starts) {
      const over = agAddDays(d, len + 1);
      put(agStamp(d, it.s || "00:00"), it.id + "-" + coutDay(d), it.t, it.s ? coutAt(d, it.s) : coutDay(d),
        !it.s ? coutDay(over) : it.e ? coutAt(agAddDays(d, len), it.e) : len ? coutAt(over, "00:00") : null);
    }
  }
  const a = agStamp(from, "00:00"), z = agStamp(agAddDays(today, COUT_AHEAD + 1), "00:00");
  if (parts.call) for (const st of callStretches(CallStore.list())) if (st.e > a && st.s < z) put(st.s, "call-" + coutUtc(st.s), "On call", coutUtc(st.s), coutUtc(st.e));
  // The nights the reminders have: the plan is only that far ahead.
  if (parts.read) for (const x of alertPlan(now)) if (x.kind === "study") { const d = fmtDate(new Date(x.t)); put(x.t, "read-" + coutDay(d), "Reading", coutAt(d, "20:00"), null); }
  return out.sort((p, q) => p.at - q.at || (p.u < q.u ? -1 : 1)).map(({u, t, a, z}) => ({u, t, a, z}));
}

// ---- The file ---------------------------------------------------------------------------------------------
const COUT_HEAD = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GI Hub//Agenda//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "NAME:GI Hub", "X-WR-CALNAME:GI Hub",
  "X-APPLE-CALENDAR-COLOR:#D58CFF", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
const coutWords = t => t.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/[\\;,]/g, "\\$&");
// A line over 75 bytes goes on in the next one, which starts with a space; never cut inside a letter.
function coutFold(line) {
  let out = "", n = 0;
  for (const c of line) {
    const p = c.codePointAt(0), w = p < 128 ? 1 : p < 2048 ? 2 : p < 65536 ? 3 : 4;
    if (n + w > 75) { out += "\r\n "; n = 1; }
    out += c; n += w;
  }
  return out;
}
// The list as a calendar file. One with more in it than the sender takes leaves out the furthest off.
function coutText(list, now) {
  const stamp = "DTSTAMP:" + coutUtc(now), foot = "END:VCALENDAR\r\n", when = (k, v) => v.length === 8 ? `${k};VALUE=DATE:${v}` : `${k}:${v}`;
  let out = COUT_HEAD.join("\r\n") + "\r\n";
  for (const x of list) {
    const one = ["BEGIN:VEVENT", `UID:${x.u}@gi-hub`, stamp, when("DTSTART", x.a), ...(x.z ? [when("DTEND", x.z)] : []), "SUMMARY:" + coutWords(x.t), "END:VEVENT"].map(coutFold).join("\r\n") + "\r\n";
    if (out.length + one.length + foot.length > COUT_MAX) break;
    out += one;
  }
  return out + foot;
}
