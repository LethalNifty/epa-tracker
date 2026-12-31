"use strict";
// The Agenda tab: Day, Week and Month, the event sheet, your usual week, Add from
// file and call requests, over agenda.js. Full app only.

let agView = "d", agWd = 7, agSel = null, agMonth = null, agSheet = null, agSheetFresh = false, agUsual = null, agError = null, agReq = null;
let agFull = false, agWas = null; // the hours tapped open to their start; today, as Agenda last drew it
const agToday = () => fmtDate(getToday());
const agDayWords = iso => { const d = agDate(iso); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const agHeading = iso => { const t = agToday();
  return iso === t ? "Today · " + agDayWords(iso) : iso === agAddDays(t, 1) ? "Tomorrow · " + agDayWords(iso) : agDayWords(iso); };

// ---- Rows ------------------------------------------------------------------------------------
// One row of a day: the time, a dot in its colour, what it is and a line under it.
function agRowHTML(r) {
  const time = r.from || (r.allDay ? "All day" : "");
  const sub = r.k === "work" ? `until ${r.to}` : r.k === "ev" ? agJoin(r, [r.to ? `until ${r.to}` : r.more ? "continues tomorrow" : "", r.sub])
    : r.k === "all" ? agAllWords(r) : r.k === "todo" ? [r.done ? "Done" : "To-do", r.sub].filter(Boolean).join(" · ") : r.sub;
  const inner = `<span class="ct">${time}</span><i class="cdot"></i><span class="cm"><b>${agTag(r)}${esc(r.t)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</span>`;
  const cls = `ag-row k-${r.k}${r.c ? " c-" + r.c : ""}${r.off ? " off" : ""}${r.done ? " done" : ""}`;
  if (r.k === "ev" || r.k === "all" || r.k === "todo") return `<button class="${cls}" ${agOpens(r)}>${inner}</button>`;
  if (r.k === "call") return `<button class="${cls}" data-action="agcall">${inner}</button>`;
  if (r.k === "read") return `<button class="${cls}" data-action="agstudy">${inner}</button>`;
  return `<div class="${cls}">${inner}</div>`;
}
// Its thing, and the day of it for one that repeats: for a tap that opens it, or ticks it.
const agThis = r => `data-id="${esc(r.id)}"${r.on ? ` data-on="${r.on}"` : ""}`;
// One of the iPhone's (ph) is only looked at. It says so on a tag, where there's
// room for one, and its line is its time and its calendar.
const agOpens = r => `data-action="${r.ph ? "ipcopen" : "agopen"}" ${agThis(r)}`;
const agTag = r => r.ph ? `<i class="ag-tag">iPhone</i>` : "";
const agJoin = (r, parts) => parts.filter(Boolean).join(r.ph ? ", " : " · ");
// What an all-day event says for itself: away or not, until when, and its note.
const agAllWords = r => agJoin(r, [r.last ? (r.away ? "Away until " : "Until ") + agDayWords(r.last) : r.away ? "Away" : "All day", r.sub]);
// A day's rows in a card; today's carry a line at the time it is now.
function agListHTML(iso, ctx) {
  const rows = agDay(iso, ctx), hol = rows.filter(r => r.k === "hol"), rest = rows.filter(r => r.k !== "hol");
  let h = hol.map(r => `<div class="ag-hol">${esc(r.t)}</div>`).join(""), now = iso === agToday() ? agHM(callNow()) : null;
  for (const r of rest) {
    if (now && !r.allDay && !r.cont && r.from && r.from > now) { h += `<div class="ag-now"><span>Now</span></div>`; now = null; }
    h += agRowHTML(r);
  }
  if (!rest.length) h += `<p class="ag-empty">Nothing on.</p>`;
  return `<div class="ag-list">${h}</div>`;
}

// ---- Day, Week and Month -----------------------------------------------------------------------
// The title says what's shown. Day: the week's dates, what has the whole day,
// then its hours to scale. Week: 7 days as a list, each with a strip of its
// hours and everything on it by name, or 3 days' hours side by side. Month: its
// dates, the chosen day's rows, then what's on later in the month. A date
// carries the same marks in the strip and in Month. Each kind has its colour:
// call in blue stripes, reading an amber outline, holidays red, to-dos an
// outline, work hours grey, your own events the colour picked in their sheet;
// pink is now and today, purple what you've chosen.
const agMins = hm => hm === "24:00" ? 1440 : typeof hm === "string" && AG_HM.test(hm) ? agMin(hm) : null;
const agMinsHM = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
// The days Week shows: from Monday, or 3 from the chosen day.
const agWeekStart = () => agWd === 7 ? agMonday(agSel) : agSel;
// What's drawn as a block: your events and the night's reading, at a time.
const agTimed = r => (r.k === "ev" || (r.k === "read" && !r.off)) && !r.allDay;
// Where a row with hours starts and ends, in minutes from midnight: midnight
// when it runs on (or is call until then), 45 minutes when it has no end. And the time it is.
const agFrom = r => r.cont ? 0 : agMins(r.from);
const agEnds = r => { const a = agFrom(r) || 0, e = agMins(r.to); return r.more ? 1440 : r.k === "call" ? e || 1440 : e !== null && e > a ? e : a + 45; };
const agNowMins = () => agMins(agHM(callNow()));
const agAlertCount = id => { const it = agState().items.find(x => x.id === id); return it ? agAlerts(it).length : 0; };

// What the title says: the day, the days of the week or the month shown; here:
// whether today is in it; unit: how far an arrow goes.
function agShown() {
  const t = agToday();
  if (agView === "d") return {t: agDayWords(agSel), here: agSel === t, unit: "week"};
  if (agView === "w") {
    const a = agWeekStart(), b = agAddDays(a, agWd - 1), A = agDate(a), B = agDate(b), one = A.getMonth() === B.getMonth();
    return {t: `${A.getDate()}${one ? "" : " " + MONTHS[A.getMonth()]} – ${B.getDate()} ${MONTHS[B.getMonth()]}`, here: t >= a && t <= b, unit: agWd === 7 ? "week" : "3 days"};
  }
  const [y, m] = agMonth.split("-").map(Number);
  return {t: `${LONG_MONTHS[m - 1]} ${y}`, here: t.slice(0, 7) === agMonth, unit: "month"};
}
// Beside the title, and in the bar over the page once it has scrolled (liveAfterRender).
const agTodayBtn = here => here ? "" : `<button class="ag-tod" data-action="agtoday">Today</button>`;
const agAddBtn = () => `<button class="ag-add" data-action="agnew">${ic("plus")}Add</button>`;
// The row under Day, Week and Month: an arrow at each end, always in the same
// place and a thumb wide, and between them what they move.
const agRowed = (unit, inner, cls = "") => `<div class="ag-nav${cls}"><button class="ag-arr" data-action="agstep" data-step="-1" aria-label="Previous ${unit}">${ic("back")}</button>${inner}` +
  `<button class="ag-arr fwd" data-action="agstep" data-step="1" aria-label="Next ${unit}">${ic("back")}</button></div>`;

// One date, in the strip and in Month alike: its number, and under it what's on.
function agDateHTML(iso, ctx, named, cls = "") {
  const c = ["ag-dt", iso === agToday() ? "today" : "", iso === agSel ? "sel" : "", agStat(iso) ? "hol" : "", cls].filter(Boolean).join(" ");
  return `<button class="${c}" data-action="agday" data-day="${iso}" aria-label="${agDayWords(iso)}"${iso === agSel ? ` aria-pressed="true"` : ""}>` +
    (named ? `<span>${DAYS[agDate(iso).getDay()]}</span>` : "") + `<b>${agDate(iso).getDate()}</b>${agUnderHTML(agDay(iso, ctx))}</button>`;
}
// Under a date: call as a blue bar over the part of the day it takes, so a
// night runs on into the next morning; an all-day event as a bar in its colour;
// then a dot for each thing at a time, three at most.
function agUnderHTML(rows) {
  const bar = (cls, a, b, r) => `<i class="${cls}${r.cont ? " on" : ""}${r.more ? " off" : ""}" style="margin-left:${(a / 14.4).toFixed(1)}%;width:${((b - a) / 14.4).toFixed(1)}%"></i>`;
  const bars = rows.map(r => r.k === "call" ? bar("call", agFrom(r), agEnds(r), r) : r.k === "all" ? bar("c-" + (r.c || "pers"), 0, 1440, r) : "").join("");
  const dots = rows.filter(r => (r.k === "ev" && !r.cont) || (r.k === "todo" && !r.done)).slice(0, 3)
    .map(r => `<i class="c-${r.k === "todo" ? "todo" : r.c || "pers"}"></i>`).join("");
  return `<span class="ag-un">${bars}</span><span class="ag-dots">${dots}</span>`;
}

// said, in all three, between the row of days and what's on: the Just added
// card, and a word when the iPhone's events are old.
function agDayViewHTML(ctx, said = "") {
  const mon = agMonday(agSel);
  let strip = "";
  for (let k = 0; k < 7; k++) strip += agDateHTML(agAddDays(mon, k), ctx, true);
  return agRowed("week", strip, " days") + said + agTopRowsHTML(agDay(agSel, ctx)) + agGridHTML([agSel], ctx, 56);
}
// What has the whole day, over its hours: a holiday, all-day events, a day on
// call from midnight to midnight, and the day's to-dos, each with its tick.
function agTopRowsHTML(rows) {
  return rows.map(r => r.k === "hol" ? `<div class="ag-all k-hol"><b>${esc(r.t)}</b></div>`
    : r.k === "all" ? `<button class="ag-all c-${r.c || "pers"}" ${agOpens(r)}><b>${agTag(r)}${esc(r.t)}</b><span>${esc(agAllWords(r))}</span>` + (r.away ? `<span>No work hours, EPA brief or reading</span>` : "") + `</button>`
    : r.k === "call" && r.allDay ? `<button class="ag-all k-call" data-action="agcall"><b>On call all day</b><span>${esc(r.sub)}</span></button>` : "").join("") +
    rows.filter(r => r.k === "todo").map(agTickHTML).join("");
}
const agTickHTML = r => `<div class="ag-tick${r.done ? " done" : ""}"><button class="tk" data-action="agtick" ${agThis(r)} role="checkbox" aria-checked="${!!r.done}" aria-label="${esc(r.t)}"><i>${ic("check")}</i></button>` +
  `<button class="tx" ${agOpens(r)}><b>${esc(r.t)}</b><span>${r.from}</span></button></div>`;

// Week: 7 days as a list, each with its strip of hours, or 3 days side by side.
function agWeekHTML(ctx, said = "") {
  const a = agWeekStart(), days = [];
  for (let k = 0; k < agWd; k++) days.push(agAddDays(a, k));
  const wd = (n, label) => `<button class="${agWd === n ? "on" : ""}" data-action="agwd" data-n="${n}" aria-pressed="${agWd === n}">${label}</button>`;
  return agRowed(agWd === 7 ? "week" : "3 days", `<div class="segtabs ag-wds" role="group" aria-label="How many days">${wd(7, "7 days")}${wd(3, "3 days")}</div>`) + said +
    (agWd === 3 ? agGridHTML(days, ctx, 56) : `<div class="ag-wk"><div class="ag-wkh" aria-hidden="true"><i></i><span>Morning</span><span>Afternoon</span><span>Evening</span></div>` +
      days.map(iso => agWeekDayHTML(iso, agDay(iso, ctx), true)).join("") + `</div>`);
}
// A day in the list: its date (which opens it, from anywhere on the day), its
// hours as a strip, and what's on by name; no strip in Month's days to come.
function agWeekDayHTML(iso, rows, strip) {
  const d = agDate(iso), t = agToday(), cls = ["ag-wd", iso === t ? "today" : iso < t ? "past" : "", strip ? "" : "bare"].filter(Boolean).join(" ");
  return `<section class="${cls}"><button class="ag-wdh" data-action="agview" data-view="d" data-day="${iso}" aria-label="Open ${agDayWords(iso)}"><span>${DAYS[d.getDay()]}</span><b>${d.getDate()}</b></button>` +
    `<div class="ag-wdb">${strip ? agHoursHTML(iso, rows) : ""}${rows.filter(agNamed).map(agLineHTML).join("")}</div></section>`;
}
// What a list names: all but work hours and reading, which the strip shows.
const agNamed = r => r.k !== "work" && r.k !== "read";
// A day's hours from 06:00 to midnight in three parts: a day away, work, call, then what's on, and now.
function agHoursHTML(iso, rows) {
  const x = m => Math.max(0, Math.min(1080, m - 360)) / 10.8, bit = (cls, a, b) => b > 360 ? `<i class="${cls}" style="left:${x(a).toFixed(1)}%;width:${(x(b) - x(a)).toFixed(1)}%"></i>` : "";
  const of = (k, f) => rows.filter(k).map(f).join(""), now = iso === agToday() ? agNowMins() : null;
  return `<div class="ag-hrs" aria-hidden="true">` + of(r => r.away, r => bit("all c-" + (r.c || "pers"), 0, 1440)) + of(r => r.k === "work", r => bit("work", agMins(r.from), agMins(r.to))) +
    of(r => r.k === "call", r => bit("call", agFrom(r), agEnds(r))) + `<u></u><u></u>` + of(agTimed, r => bit(`ev k-${r.k} c-${r.k === "read" ? "read" : r.c || "pers"}`, agFrom(r), agEnds(r))) +
    of(r => r.k === "todo", r => bit("todo", agMins(r.from), agMins(r.from) + 30)) + (now !== null && now >= 360 ? `<em style="left:${x(now).toFixed(1)}%"></em>` : "") + `</div>`;
}
// One thing on a day, its name in full: when, its mark, what.
function agLineHTML(r) {
  const when = r.k === "hol" ? "" : r.allDay ? (r.away ? "Away" : "All day") : r.cont ? "to " + (r.to || "24:00") : r.from;
  const inner = `<span>${when}</span><i></i><b>${esc(r.t)}</b>`, cls = `ag-ln k-${r.k} c-${r.c || "pers"}${r.done ? " done" : ""}`;
  return r.k === "hol" ? `<div class="${cls}">${inner}</div>` : `<button class="${cls}" ${r.k === "call" ? `data-action="agcall"` : agOpens(r)}>${inner}</button>`;
}

// The hours of one day or of three, H pixels to the hour: 07:00 to 22:00, wider
// for anything earlier or later. They start further down, with one row for the
// hours above, when that hides three hours or more: Day starts today just before
// now, and a night shift's morning doesn't open its day at midnight.
function agGridHTML(days, ctx, H) {
  const rowsBy = days.map(iso => agDay(iso, ctx)), n = days.length;
  let lo = 7 * 60, hi = 22 * 60, from = lo;
  for (const r of rowsBy.flat()) {
    const a = agTimed(r) ? agFrom(r) : null;
    if (a === null) continue;
    const top = Math.floor(a / 60) * 60;
    lo = Math.min(lo, top);
    if (!r.cont) from = Math.min(from, top);
    hi = Math.max(hi, Math.min(1440, Math.ceil(agEnds(r) / 60) * 60));
  }
  const now = days.includes(agToday()) ? agNowMins() : null;
  if (n === 1 && now !== null) {
    hi = Math.max(hi, Math.floor(now / 60) * 60 + 60);
    from = Math.min(Math.floor((now - 30) / 60) * 60, hi - 180);
  }
  const early = from - lo >= 180 && !agFull ? agEarlyHTML(rowsBy.flat(), from) : "";
  if (early) lo = from;
  const px = m => Math.round((m - lo) / 6 * H) / 10, g = {lo, hi, px, H, n}, nowIn = now !== null && now >= lo && now <= hi;
  let gut = "";
  // The time it is stands in for an hour it would lie over.
  for (let m = lo; m <= hi; m += 60) if (!nowIn || Math.abs(px(m) - px(now)) >= 16) gut += `<span style="top:${px(m)}px">${m === 1440 ? "24:00" : agMinsHM(m)}</span>`;
  if (nowIn) gut += `<span class="nw" style="top:${px(now)}px">${agMinsHM(now)}</span>`;
  const heads = n > 1 ? `<div class="ag-heads"><i></i>${days.map(agHeadHTML).join("")}</div>` + agAllDayHTML(rowsBy) : "";
  return `<div class="ag-grid${n > 1 ? " multi" : ""}" lang="en" style="--n:${n};--h:${H}px">${heads}${early}` +
    `<div class="ag-body" style="height:${px(hi)}px"><div class="ag-gut">${gut}</div>${days.map((iso, i) => agColHTML(iso, rowsBy[i], g)).join("")}</div></div>`;
}
// The hours above the ones drawn, in one row that opens them: from when, and
// what was over by then.
function agEarlyHTML(rows, from) {
  const at = agMinsHM(from), names = [...new Set(rows.filter(r => (agTimed(r) || r.k === "work" || r.k === "call") && agEnds(r) <= from).map(r => r.t))];
  return `<button class="ag-early" data-action="agearly" aria-label="Show the hours before ${at}">${ic("chev", "sm")}<b>Before ${at}</b><span>${esc(names.join(", "))}</span></button>`;
}
// A day's head over 3 days: it opens the day.
function agHeadHTML(iso) {
  const d = agDate(iso), cls = ["ag-dt", iso === agToday() ? "today" : "", agStat(iso) ? "hol" : ""].filter(Boolean).join(" ");
  return `<button class="${cls}" data-action="agview" data-view="d" data-day="${iso}" aria-label="Open ${agDayWords(iso)}"><span>${DAYS[d.getDay()]}</span><b>${d.getDate()}</b></button>`;
}

// Bars across days, each in the first lane it overlaps nothing in.
function agBarLanes(spans) {
  const lanes = [];
  for (const s of spans.slice().sort((p, q) => p.a - q.a || (q.b - q.a) - (p.b - p.a))) {
    let l = 0;
    while ((lanes[l] || []).some(o => !(s.b < o.a || s.a > o.b))) l++;
    (lanes[l] = lanes[l] || []).push(s); s.lane = l;
  }
}
// Over 3 days' hours: holidays, all-day events and whole days on call, as bars
// across their days, and each day's to-dos.
function agAllDayHTML(rowsBy) {
  const spans = [];
  rowsBy.forEach((rows, i) => {
    for (const r of rows) {
      const key = r.k === "hol" || r.k === "todo" ? r.k + i + r.id : r.k === "all" ? r.id : r.k === "call" && r.allDay ? "call" : null;
      if (!key) continue;
      const prev = spans.find(x => x.key === key && x.b === i - 1);
      if (prev) prev.b = i; else spans.push({key, r, a: i, b: i});
    }
  });
  if (!spans.length) return "";
  agBarLanes(spans);
  return `<div class="ag-lanes"><i></i>` + spans.map(({r, a, b, lane}) => {
    const tag = r.k === "hol" ? "div" : "button", act = r.k === "hol" ? "" : " " + (r.k === "call" ? `data-action="agcall"` : agOpens(r));
    return `<${tag} class="ag-bar k-${r.k} c-${r.c || "pers"}${r.done ? " done" : ""}"${act} style="grid-column:${a + 2} / span ${b - a + 1};grid-row:${lane + 1}">${r.k === "todo" ? "<i></i>" : ""}<b>${esc(r.t)}${r.away ? ", away" : ""}</b></${tag}>`;
  }).join("") + `</div>`;
}

// One day's column: an hour to tap for a new event, work hours and call as
// bands under your events and reading, and a line at now.
function agColHTML(iso, rows, g) {
  const {lo, hi, px, H, n} = g, today = iso === agToday(), mins = p => p / H * 60;
  let slots = "", bands = "";
  const blocks = [];
  for (let m = lo; m < hi; m += 60)
    slots += `<button class="kal-slot" data-action="agslot" data-day="${iso}" data-at="${agMinsHM(m)}" style="top:${px(m)}px;height:${H}px" aria-label="New event ${agDayWords(iso)} at ${agMinsHM(m)}"></button>`;
  // A block is never less than half an hour, so its name has a line, at either end of the hours too.
  for (const r of rows) if (agTimed(r) && agFrom(r) !== null && agEnds(r) > lo) {
    const a = Math.min(Math.max(lo, agFrom(r)), hi - 32);
    blocks.push({r, a, b: Math.min(hi, Math.max(agEnds(r), a + 32))});
  }
  agLanes(blocks);
  // Over 3 days a short one grows, up to 20 minutes, when its name needs the lines and nothing starts there.
  if (n > 1) for (const x of blocks) {
    const next = Math.min(hi, ...blocks.filter(y => y.a > x.a).map(y => y.a)), want = x.a + mins(Math.min(3, agLinesFor(agBlockName(x.r, n), 12)) * 16 + 7);
    if (x.cols === 1 && want > x.b) x.b = Math.max(x.b, Math.min(want, next, x.b + 20));
  }
  // A band's own words go where no block covers them: work's at its foot, or its head; call's from its start on.
  const clear = (a, b) => !blocks.some(y => y.a < b && y.b > a);
  for (const r of rows) {
    if (r.k !== "work" && r.k !== "call") continue;
    // A call to midnight ends at the bottom, not the top.
    const work = r.k === "work", a = Math.max(lo, agFrom(r)), b = Math.min(hi, work ? agMins(r.to) : agEnds(r)), box = `style="top:${px(a)}px;height:${px(b) - px(a)}px"`;
    if (b <= a) continue;
    if (work) {
      const at = n > 1 || b - a < mins(26) ? "" : clear(b - mins(26), b) ? "foot" : clear(a, a + mins(26)) ? "head" : "";
      bands += `<div class="ag-band work" ${box}>${at ? `<span class="${at}">${esc(r.t)} to ${r.to}</span>` : ""}</div>`;
    } else {
      // Two lines in Day, who's on with it; one over 3 days.
      const tall = mins(n > 1 ? 26 : 44), at = r.allDay ? undefined : [a, ...blocks.map(y => y.b).sort((p, q) => p - q)].find(m => m >= a && m + tall <= b + 1 && clear(m, m + tall));
      bands += `<div class="ag-band call" ${box}>${at === undefined ? "" : `<button data-action="agcall" style="margin-top:${px(at) - px(a)}px">${esc(n > 1 ? "On call" : "On call " + r.sub)}</button>`}</div>`;
    }
  }
  // Where another lies over it, a block's own words stay above that one.
  for (const x of blocks) x.free = Math.min(x.b, ...blocks.filter(y => y.top && y.a > x.a && y.a < x.b).map(y => y.a));
  const now = today ? agNowMins() : null;
  return `<div class="ag-col${today ? " today" : ""}">${slots}${bands}${blocks.map(x => agBlockHTML(x, g)).join("")}` +
    (now !== null && now >= lo && now <= hi ? `<div class="ag-now2" style="top:${px(now)}px"></div>` : "") + `</div>`;
}

// Overlaps: one that starts half an hour or more after another lies over it,
// set in; ones that start within half an hour of each other sit side by side,
// and the next to join them takes the first column that's free by then.
function agLanes(list) {
  list.sort((p, q) => p.a - q.a || q.b - p.b);
  const placed = [], rows = new Map();
  for (const x of list) {
    const over = placed.filter(y => y.b > x.a && y.a < x.b), near = over.find(y => x.a - y.a < 30), row = near ? rows.get(near) : [];
    x.col = 0; x.cols = 1; x.ind = 0; x.top = false;
    if (near) {
      while (row.some(y => y.col === x.col && over.includes(y))) x.col++;
      x.ind = near.ind; x.top = near.top;
      const cols = Math.max(near.cols, x.col + 1);
      for (const y of [...row, x]) y.cols = cols;
    } else if (over.length) { x.ind = Math.max(...over.map(y => y.ind)) + 1; x.top = true; }
    row.push(x); rows.set(x, row); placed.push(x);
  }
}

// A block's name: yours as you wrote it; reading's pages in Day, just the word over 3 days.
const agBlockName = (r, n) => r.k !== "read" || r.done ? r.t : n > 1 ? "Reading" : "Read " + r.t.replace(" · ", ", ");
// One block: its name and its time, on one line when that's all there's room
// for, and in Day a bell with how many alerts it has, or the iPhone's tag. Over 3
// days the name comes first: its time goes when both don't fit.
function agBlockHTML(x, g) {
  const r = x.r, day = g.n === 1, top = g.px(x.a) + 1, h = g.px(x.b) - g.px(x.a) - 2, room = g.px(x.free) - g.px(x.a) - 2, ind = x.ind * (day ? 28 : 12);
  const left = `calc(${ind}px + ${x.col} * (100% - ${ind}px - 2px) / ${x.cols} + 2px)`, width = `calc((100% - ${ind}px - 2px) / ${x.cols} - 2px)`;
  const read = r.k === "read", time = r.cont ? "" : r.from + (r.to && !r.more ? " to " + r.to : ""), title = agBlockName(r, g.n), sub = day && r.sub && (read || r.ph) ? agJoin(r, [time, r.sub]) : time;
  // The room its words have, on the narrowest iPhone, in letters.
  const half = !day && x.cols > 1, al = day && r.k === "ev" && x.cols === 1 ? agAlertCount(r.id) : 0, tag = day && x.cols === 1 ? agTag(r) : "";
  const wide = ((day ? 304 : 102) - ind) / x.cols - (day ? 26 : half ? 9 : 15) - (al ? 32 : tag ? 56 : 0), per = day ? 7.7 : half ? 6.1 : 6.8, row = day ? 19 : half ? 15 : 16;
  const one = day && room < 40, need = agLinesFor(title, Math.max(4, Math.floor(wide / per)));
  const timed = !half && sub && !one && room - (day ? 5 : 7) >= Math.min(need, 2) * row + 16, lines = one ? 1 : Math.max(1, Math.floor((room - 5 - (timed ? 16 : 0)) / row));
  const spare = wide - title.length * per, short = !one ? "" : spare >= 104 ? time : spare >= 48 ? r.from || "" : "";
  const cls = `ag-ev k-${r.k} c-${read ? "read" : r.c || "pers"}${r.done ? " done" : ""}${one ? " one" : ""}${half ? " half" : ""}${al ? " bell" : tag ? " tagged" : ""}${x.top ? " over" : ""}`;
  return `<button class="${cls}" ${read ? `data-action="agstudy"` : agOpens(r)} style="top:${top}px;height:${h}px;left:${left};width:${width};--l:${lines}">` +
    `<b>${esc(title)}</b>${timed || short ? `<span>${esc(timed ? sub : short)}</span>` : ""}` +
    (al ? `<i class="ag-bell" aria-label="${al} alert${al === 1 ? "" : "s"}">${ic("bell")}${al}</i>` : tag) + `</button>`;
}
// How many lines a name takes at n letters a line.
function agLinesFor(t, n) {
  let lines = 1, at = 0;
  for (const w of t.split(/\s+/)) {
    if (at && at + 1 + w.length > n) { lines++; at = 0; }
    at += (at ? 1 : 0) + w.length;
    while (at > n) { lines++; at -= n; }
  }
  return lines;
}

// Month: its dates, with five months to pick from over them; under them the
// chosen day's rows, then what's on the rest of the month, every name in full.
function agMonthHTML(ctx, said = "") {
  const [y, m] = agMonth.split("-").map(Number), first = agMonday(agMonth + "-01"), now = agToday().slice(0, 7);
  const count = new Date(y, m, 0).getDate(), weeks = Math.ceil((agDiff(first, agMonth + "-01") + count) / 7);
  const pick = [-2, -1, 0, 1, 2].map(k => { const d = new Date(y, m - 1 + k, 1), id = fmtDate(d).slice(0, 7);
    return `<button class="${[id === agMonth ? "on" : "", id === now ? "now" : ""].filter(Boolean).join(" ")}" data-action="agmonth" data-m="${id}" aria-label="${LONG_MONTHS[d.getMonth()]} ${d.getFullYear()}">${MONTHS[d.getMonth()]}</button>`; }).join("");
  let cells = "", later = "";
  for (let k = 0; k < weeks * 7; k++) { const iso = agAddDays(first, k); cells += agDateHTML(iso, ctx, false, iso.slice(0, 7) === agMonth ? "" : "out"); }
  // From the day after the chosen one; from the 1st when that one is a greyed date before it.
  const next = agAddDays(agSel, 1), day1 = agMonth + "-01";
  for (let iso = next > day1 ? next : day1; iso.slice(0, 7) === agMonth; iso = agAddDays(iso, 1)) { const rows = agDay(iso, ctx); if (rows.some(agNamed)) later += agWeekDayHTML(iso, rows, false); }
  return agRowed("month", `<div class="segtabs ag-ms" role="group" aria-label="Month">${pick}</div>`) + said +
    `<div class="ag-mon"><div class="ag-mwd" aria-hidden="true">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<span>${d}</span>`).join("")}</div><div class="ag-cells">${cells}</div></div>` +
    `<section class="sec ag-msec"><div class="sec-head"><h2>${agHeading(agSel)}</h2><button class="textbtn" data-action="agview" data-view="d" data-day="${agSel}">Open the day</button></div>${agListHTML(agSel, ctx)}</section>` +
    (later ? `<section class="sec ag-msec"><div class="sec-head"><h2>Later in ${LONG_MONTHS[m - 1]}</h2></div><div class="ag-wk">${later}</div></section>` : "");
}

// ---- The page --------------------------------------------------------------------------------
// The day shown is today until you pick another, and left open overnight it
// moves on with the date.
function agFollow() {
  const t = agToday();
  if (!agSel || (agSel === agWas && t !== agWas)) { agSel = t; agMonth = t.slice(0, 7); }
  agWas = t;
}
// Another month: on today when it's in it, or its first day.
function agToMonth(id) { agMonth = id; agSel = agToday().slice(0, 7) === id ? agToday() : id + "-01"; }
// Opening the tab, or coming back to the app on it after ten minutes away:
// the hours fold again, and today opens at the top of the page, where now is.
function agOpened() { agFull = false; agFollow(); return agView === "d" && agSel === agToday(); }
const agBack = away => away > 600000 && agOpened();
function viewAgenda() {
  agFollow();
  if (!agMonth) agMonth = agSel.slice(0, 7);
  const sh = agShown(), blk = blockFor(agDate(agSel)), ctx = agCtx(), said = FELLOWS ? "" : tellCardHTML(1) + cinOldHTML(), seg = (v, label) =>
    `<button class="${agView === v ? "on" : ""}" data-action="agview" data-view="${v}"${agView === v ? ` aria-current="page"` : ""}>${label}</button>`;
  const body = (agView === "m" ? agMonthHTML : agView === "w" ? agWeekHTML : agDayViewHTML)(ctx, said);
  return `<header class="ph ag-ph"><p class="eyebrow">${blk ? `Block ${blk.num} · ${esc(blk.name)}` : "GI Hub"}</p>` +
    `<div class="ag-hd"><h1 class="title${sh.t.length > 11 ? " long" : ""}">${esc(sh.t)}</h1><div class="ag-tops">${agTodayBtn(sh.here)}${agAddBtn()}</div></div></header>` +
    `<div class="segtabs three ag-seg" role="group" aria-label="Agenda views">${seg("d", "Day")}${seg("w", "Week")}${seg("m", "Month")}</div>` +
    body + (FELLOWS ? "" : cinCapHTML(body)) + agNotesHTML() +
    `<section class="sec"><div class="card ag-links">` +
    `<button class="ag-link" data-action="agfilepick">${ic("download")}<span><b>Add from file</b><span>An invite or a calendar export (.ics)</span></span></button>` +
    `<button class="ag-link" data-action="agusual">${ic("clock")}<span><b>Your usual week</b><span>The work hours shown on each day</span></span></button>` +
    agReqLinkHTML() + `</div>` +
    (agError ? `<div class="err" role="alert">${esc(agError)}</div>` : "") + `<input type="file" id="agfile" hidden></section>`;
}

// Notes, newest first: the words open one, and under them Event, To-do and
// Delete; nothing when there are none.
function agNotesHTML() {
  const notes = agState().notes;
  if (!notes.length) return "";
  const b = (act, id, label) => `<button class="pick ghost" data-action="${act}" data-id="${esc(id)}">${label}</button>`;
  return `<section class="sec"><div class="sec-head"><h2>Notes</h2></div><div class="card ag-notes">` + notes.slice().reverse().map(n =>
    `<div class="agnote"><button class="agnote-t" data-action="agopen" data-id="${esc(n.id)}">${esc(n.t)}</button><div class="agtodo-a">${b("agnoteev", n.id, "Event")}${b("agnotetodo", n.id, "To-do")}${b("agnotedel", n.id, "Delete")}</div></div>`).join("") +
    `</div></section>`;
}

// ---- The sheet: an event, a to-do or a note ----------------------------------------------------------
// was: what the one opened is ("event", "todo", "note"), or null for a new one;
// kind: what the sheet makes it. A note's words (words) are its name (t) and
// details (n) together. on: the day of the time tapped, for a repeating one; a
// to-do that repeats opened without one is opened at the next still to do.
function agOpen(id, on) {
  const it = id ? agThing(id) : null, day = it && it.rep && agValidIso(on) ? on : null;
  agSheet = {mode: "new", kind: "event", was: null, t: "", words: "", d: (route.page === "agenda" && agSel) || agToday(), d2: null, s: "09:00", e: "10:00", allDay: false, multi: false, rep: null, n: "",
    uid: null, al: null, c: "pers", err: null, every: 1, until: "", days: null, nth: null, skip: [], on: null, pair: null, away: false};
  if (it) {
    const was = !it.d ? "note" : it.todo ? "todo" : "event";
    Object.assign(agSheet, {mode: "edit", kind: was, was, id: it.id}, !it.d ? {words: it.t} : {t: it.t, d: it.d, d2: it.d2, s: it.s || "09:00", e: it.e || "", allDay: !it.s, multi: !!it.d2,
      n: it.n, uid: it.uid, al: it.al, away: !!it.away, c: it.c || "pers", rep: it.rep, every: it.every || 1, until: it.until || "", days: it.days || null, nth: it.nth || null, skip: it.skip || [],
      on: day || (it.todo && it.rep ? agTodoNext(it, agToday()) : null)});
  }
  agSheetFresh = true;
}
// A note opened as the event or to-do it's to become.
function agOpenNote(id, kind) {
  agOpen(id);
  if (agSheet.was === "note") agKindTo(kind); else agSheet = null;
}
// Event, To-do or Note. Going to or from a note its words are the name and the
// details, with the day and time of one that's saved, so they aren't lost; and
// switched back with nothing changed since, all is as it was (pair). All day is
// 08:00 as a to-do, like one said without a time.
const AG_KINDS = [["event", "Event", "an event"], ["todo", "To-do", "a to-do"], ["note", "Note", "a note"]];
function agKindTo(kind) {
  const s = agSheet, day = () => [s.d, s.multi ? s.d2 : "", s.allDay ? "" : s.s, agRepWords(s)].join(), same = p => p && p.t === s.t && p.n === s.n && p.day === day();
  if (kind === s.kind) return;
  if (kind === "note") {
    const when = !s.was || s.was === "note" ? [] : [s.rep ? agRepSay(s) : agDayWords(s.d) + (s.multi && agValidIso(s.d2) ? " to " + agDayWords(s.d2) : ""), ...(s.allDay ? [] : [s.s])];
    if (!same(s.pair)) s.words = [[s.t.trim(), ...when].filter(Boolean).join(", "), s.n.trim()].filter(Boolean).join("\n");
  } else if (s.kind === "note") Object.assign(s, s.pair && s.pair.words === s.words ? {t: s.pair.t, n: s.pair.n} : agSplit(s.words));
  if (kind === "note" || s.kind === "note") s.pair = {words: s.words, t: s.t, n: s.n, day: day()};
  if (kind === "todo" && s.allDay) s.s = "08:00";
  s.kind = kind; s.err = null;
}
// A new thing, and a note made into something else, are "New" and "Add"; the rest "Edit" and "Save".
const agIsNew = s => !s.was || (s.was === "note" && s.kind !== "note");
// The repeat chips: Never, Weekly, Every 2 weeks, Monthly, Yearly; a repeat
// from a calendar file that none of them is ("Mon, Wed and Fri") shows as its own.
const AG_REP_CHIPS = [["", "Never"], ["w", "Weekly"], ["w2", "Every 2 weeks"], ["m", "Monthly"], ["y", "Yearly"]];
function agRepChip(s) {
  if (!s.rep) return "";
  if (s.days || s.nth || s.rep === "d") return "keep";
  if (s.rep === "w" && (s.every || 1) === 2) return "w2";
  return (s.every || 1) === 1 ? s.rep : "keep";
}
// The top of the sheet, for all three: its title, and the switch between them.
function agSheetTopHTML(s) {
  const title = `${agIsNew(s) ? "New" : "Edit"} ${{event: "event", todo: "to-do", note: "note"}[s.kind]}`, fresh = agSheetFresh ? " fresh" : "";
  return `<div class="scrim${fresh}" data-action="agclose"></div><div class="sheet agsheet${fresh}" role="dialog" aria-modal="true" aria-label="${title}">` +
    `<div class="grab"></div><div class="shead"><b>${title}</b><button class="iconbtn" data-action="agclose" aria-label="Close">${ic("x")}</button></div>` +
    `<div class="segtabs three ag-kind" role="group" aria-label="Event, to-do or note">` + AG_KINDS.map(([k, label]) =>
      `<button class="${s.kind === k ? "on" : ""}" data-action="agkind" data-kind="${k}" aria-pressed="${s.kind === k}">${label}</button>`).join("") + `</div>` +
    (s.restored ? draftStripHTML("ag", s.restored) : "");
}
// And its end: what's wrong, a button before Save (Delete, for one that's there), and Save.
const agSheetEndHTML = (s, before = agIsNew(s) ? "" : `<button class="btn danger" data-action="agdelete">Delete</button>`) => (s.err ? `<div class="err" role="alert">${esc(s.err)}</div>` : "") +
  `<div class="sactions">${before}<button class="btn primary" data-action="agsave">${agIsNew(s) ? "Add " + {event: "event", todo: "to-do", note: "note"}[s.kind] : "Save"}</button></div></div>`;
// A note: its words.
const agNoteSheetHTML = s => agSheetTopHTML(s) + `<label class="lbl mono">Note<textarea rows="5" maxlength="${AG_NOTE_T}" data-ag="words" placeholder="Anything to keep" autocapitalize="sentences">${esc(s.words)}</textarea></label>` +
  `<p class="ssub">No day, so no alert. It's kept under Notes in Agenda.</p>` + agSheetEndHTML(s);
// Repeats and Until, for an event and a to-do alike; and the days left out of one, to bring back.
const agRepeatsHTML = (s, chip) => `<div class="lbl mono">Repeats</div><div class="pickrow">` +
  (agRepChip(s) === "keep" ? [["keep", agRepWords(s)]] : []).concat(AG_REP_CHIPS)
    .map(([r, label]) => chip("agrep", agRepChip(s) === r, esc(label), ` data-rep="${r}"`)).join("") + `</div>` +
  (s.rep ? `<label class="lbl mono">Until<input type="date" value="${esc(s.until || "")}" data-ag="until"></label>` +
    (s.until ? "" : `<p class="ssub">Blank keeps it repeating.</p>`) : "");
const agLeftOutHTML = s => s.rep && s.skip && s.skip.length ? `<p class="ssub">${s.skip.length === 1 ? "One day" : s.skip.length + " days"} left out ` +
  `<button class="textbtn sm" data-action="agunskip">Bring back</button></p>` : "";
const agSheetChip = (act, on, label, extra = "") => `<button class="pick ghost${on ? " on" : ""}" data-action="${act}"${extra} aria-pressed="${on}">${label}</button>`;
// What saving a sheet keeps of its repeat.
const agRepOf = s => s.rep ? {rep: s.rep, every: s.every || 1, until: agValidIso(s.until) ? s.until : undefined, days: s.days || undefined, nth: s.nth || undefined, skip: s.skip}
  : {rep: null, every: undefined, until: undefined, days: undefined, nth: undefined, skip: undefined};
const agRepErr = s => s.rep && s.until && agValidIso(s.until) && s.until < s.d ? "It stops repeating before it starts." : null;
// A to-do: what, its day and the time it asks, and whether it repeats. Open, it
// answers like Week does: Tomorrow and Drop it as chips, Done as a full button
// beside Save. One that repeats answers for one day, and says which.
function agTodoSheetHTML() {
  const s = agSheet, saved = s.was === "todo", many = saved && agState().items.some(x => x.id === s.id && x.rep), ans = saved && (!many || s.on);
  const at = `data-action="agtodo" data-id="${esc(s.id)}"${s.on ? ` data-on="${s.on}"` : ""}`;
  const how = (h, label) => `<button class="pick ghost" ${at} data-how="${h}">${label}</button>`;
  return agSheetTopHTML(s) +
    `<label class="lbl mono">What<input type="text" value="${esc(s.t)}" data-ag="t" placeholder="Reply to the email, renew the pass" autocapitalize="sentences"></label>` +
    `<div class="ag-times"><label class="lbl mono">Day<input type="date" value="${esc(s.d)}" data-ag="d"></label>` +
    `<label class="lbl mono">Time<input type="time" value="${esc(s.s)}" data-ag="s"></label></div>` +
    `<label class="lbl mono">Note<input type="text" value="${esc(s.n || "")}" data-ag="n" placeholder="Anything to remember"></label>` +
    agRepeatsHTML(s, agSheetChip) + agLeftOutHTML(s) +
    `<p class="ssub">${ans && s.rep && s.on ? `It asks each time. Done, Tomorrow and Drop this one are for ${agDayWords(s.on)}.`
      : `It asks ${s.rep ? "each time" : "once at this time"}: Done, Tomorrow or Drop it.`}</p>` +
    (saved ? `<div class="agtodo-a">${ans ? how("tomorrow", "Tomorrow") + how("drop", s.on ? "Drop this one" : "Drop it") : ""}` +
      `${many ? `<button class="pick ghost" data-action="agdelete">Delete them all</button>` : ""}</div>` : "") +
    agSheetEndHTML(s, ans ? `<button class="btn" ${at} data-how="done">${ic("check")}Done</button>` : saved ? "" : undefined);
}
function agSheetHTML() {
  const s = agSheet, chip = agSheetChip;
  if (s.kind === "todo") return agTodoSheetHTML();
  if (s.kind === "note") return agNoteSheetHTML(s);
  return agSheetTopHTML(s) +
    (s.uid ? `<p class="ssub">From a calendar file. Adding that file again updates it.</p>` : "") +
    `<label class="lbl mono">What<input type="text" value="${esc(s.t)}" data-ag="t" placeholder="Dentist, soccer, a flight" autocapitalize="sentences"></label>` +
    `<label class="lbl mono">${s.multi ? "First day" : "Day"}<input type="date" value="${esc(s.d)}" data-ag="d"></label>` +
    (s.multi ? `<label class="lbl mono">Last day<input type="date" value="${esc(s.d2 || "")}" data-ag="d2"></label>` : "") +
    `<div class="pickrow">${chip("agallday", s.allDay, "All day")}${chip("agmulti", s.multi, "Ends another day")}</div>` + (s.allDay ? agAwayHTML(s) : "") +
    (s.allDay ? "" : `<div class="ag-times"><label class="lbl mono">Starts<input type="time" value="${esc(s.s)}" data-ag="s"></label>` +
      `<label class="lbl mono">Ends<input type="time" value="${esc(s.e)}" data-ag="e"></label></div>`) +
    agRepeatsHTML(s, chip) +
    (s.was === "event" && s.rep && s.on ? `<button class="btn" data-action="agskip">Skip ${esc(agDayWords(s.on))} only</button>` : "") + agLeftOutHTML(s) +
    agColourHTML(s) + agAlertsHTML(s, chip) +
    `<label class="lbl mono">Note<input type="text" value="${esc(s.n)}" data-ag="n" placeholder="Where, who, what to bring"></label>` + agSheetEndHTML(s);
}
// An all-day event that has you away: a switch, under All day.
const agAwayHTML = s => `<button class="ag-sw" role="switch" aria-checked="${!!s.away}" data-action="agaway"><span><b>I'm away</b>` +
  `<small>Hides work hours, the EPA brief and reading reminders</small></span><i></i></button>`;
// ---- An event's colour in its sheet ---------------------------------------------------------------
// Work, Personal (the default, never stored), Social or Travel.
const AG_COLOUR_CHIPS = [["work", "Work"], ["pers", "Personal"], ["soc", "Social"], ["trav", "Travel"]];
function agColourHTML(s) {
  const on = AG_COLOURS.includes(s.c) ? s.c : "pers";
  return `<div class="lbl mono">Colour</div><div class="pickrow kal-cats">` + AG_COLOUR_CHIPS.map(([k, label]) =>
    `<button class="pick ghost kal-cat c-${k}${on === k ? " on" : ""}" data-action="agcolour" data-c="${k}" aria-pressed="${on === k}"><i class="kal-sw"></i>${label}</button>`).join("") + `</div>`;
}
// ---- An event's alerts in its sheet ------------------------------------------------------------
// A chip for each usual alert (minutes before only for a timed event), then
// one for any other the event has (one Claude filed, from what you said), to
// turn it off. Under them a line for each alert that's on: when it goes, and for
// one a day or more before, its own time.
const AG_ALERT_CHIPS = [["30", "30 min"], ["60", "1 hour"], ["0d", "Day of"], ["1d", "Day before"], ["1w", "1 week"], ["2w", "2 weeks"], ["1m", "1 month"]];
const AG_ALERT_AT = {"0d": "07:00"};   // the time a chip's alert starts at: 19:00 for the rest
// The sheet's alerts as chosen, or the usual two when none was, in the order of their lines.
const agSheetAlerts = s => Array.isArray(s.al) ? s.al : AG_ALERT_DEFAULT;
function agAlertsHTML(s, chip) {
  const list = agSheetAlerts(s), timed = !s.allDay, shown = c => timed || agAlertDay(c);
  const on = new Set(list.filter(shown).map(agAlertBase));
  const chips = AG_ALERT_CHIPS.filter(([b]) => timed || /[dwm]$/.test(b))
    .concat([...on].filter(b => !AG_ALERT_CHIPS.some(x => x[0] === b))
      .map(b => [b, agAlertWords(list.find(c => agAlertBase(c) === b)).replace(/ before$/, "")]));
  const lines = list.map((c, i) => {
    if (!shown(c)) return "";
    const w = agAlertWhen(s, c), words = agAlertWords(c);
    return `<div class="agal-r"><span class="agal-l">${words}</span><span id="agw${i}" class="agal-w${w.past ? " past" : ""}">${esc(w.txt)}</span>` +
      (agAlertDay(c) ? `<input type="time" value="${c.slice(-5)}" data-agal="${i}" aria-label="${words}, its time">` : "") + `</div>`;
  }).join("");
  return `<div class="lbl mono">Alerts</div><div class="pickrow">` +
    chips.map(([b, label]) => chip("agalert", on.has(b), label, ` data-al="${b}"`)).join("") + `</div>` +
    (lines ? `<div class="agal">${lines}</div>` : "");
}
// When an alert goes, for its line: the day, and the time for one minutes
// before; for a repeating event only the time. Struck through once it's past,
// or when one a day or more before would come at or after the start.
function agAlertWhen(s, c) {
  const start = s.allDay ? null : AG_HM.test(s.s) ? s.s : undefined, none = {txt: "", past: false}, late = {txt: "After it starts", past: true};
  if (start === undefined) return none;
  if (s.rep) {
    if (!agAlertDay(c)) return start ? {txt: agHM(agStamp("2026-01-01", start) - +c * 60000), past: false} : none;
    return start && agAlertBase(c) === "0d" && c.slice(-5) >= start ? late : none;
  }
  if (!agValidIso(s.d)) return none;
  const t = agAlertAt(c, s.d, start);
  if (t === null) return none;
  if (agAlertDay(c) && t >= agAlertBy(s.d, start)) return late;
  return {txt: agDayWords(fmtDate(new Date(t))) + (agAlertDay(c) ? "" : ", " + agHM(t)), past: t <= callNow()};
}
// A new day, start or alert time relabels the lines where they are: a redraw could lose a tap.
function agAlertsRelabel() {
  if (!agSheet || agSheet.kind !== "event" || typeof document === "undefined") return;
  agSheetAlerts(agSheet).forEach((c, i) => {
    const el = document.getElementById("agw" + i);
    if (!el) return;
    const w = agAlertWhen(agSheet, c);
    el.textContent = w.txt;
    el.className = "agal-w" + (w.past ? " past" : "");
  });
}
// One alert's own time, for one a day or more before; a cleared time keeps the one it had.
function agAlertTime(i, hm) {
  const list = [...agSheetAlerts(agSheet)], c = list[i];
  if (!c || !agAlertDay(c) || !AG_HM.test(hm)) return;
  list[i] = agAlertBase(c) + "@" + hm;
  agSheet.al = list;
}

// Checks the sheet, then saves it; the sheet stays open with a message when something's missing.
function agSave() {
  if (agSheet.kind === "todo") return agTodoSave();
  if (agSheet.kind === "note") { if (agSheet.words.trim()) agKeep({t: agSheet.words}); else agSheet.err = "Write something first."; return; }
  const s = agSheet, t = s.t.trim(), timed = !s.allDay;
  const err = !t ? "Give it a name first." : !agValidIso(s.d) ? "Pick a day." : s.multi && !(agValidIso(s.d2) && s.d2 > s.d) ? "The last day is before the first." :
    timed && !AG_HM.test(s.s) ? "Pick a start time." : timed && !s.multi && s.e && AG_HM.test(s.e) && s.e <= s.s ? "It ends before it starts." : agRepErr(s);
  if (err) { s.err = err; return; }
  agKeep({t, d: s.d, d2: s.multi ? s.d2 : null, s: timed ? s.s : null, e: timed && AG_HM.test(s.e) ? s.e : null, n: s.n, al: s.al, c: AG_COLOURS.includes(s.c) ? s.c : null, away: s.allDay && !!s.away, ...agRepOf(s), todo: null});
}
// What the sheet made: a new one, or the one opened, still the same thing when it's another kind now.
function agKeep(f) {
  const s = agSheet, before = agSnapshot();
  if (s.was) { agTurn(s.id, f); if (!FELLOWS) tellLooked(s.id); }
  else if (f.d) agAdd(f); else agAddNote(f.t);
  draftsLetGo("ag", s);
  showToast(agIsNew(s) ? `${f.d ? f.t : "Note"} added` : s.was === s.kind ? "Changes saved" : "Now " + AG_KINDS.find(([k]) => k === s.kind)[2], () => agRestore(before));
  agSheet = null;
}
// A day or time you set yourself is a fresh start: it asks again there. One
// that no longer repeats is the one that was open, unless you picked its day.
function agTodoSave() {
  const s = agSheet, t = s.t.trim();
  const err = !t ? "Give it a name first." : !agValidIso(s.d) ? "Pick a day." : !AG_HM.test(s.s) ? "Pick a time." : agRepErr(s);
  if (err) { s.err = err; return; }
  const it = s.was ? agThing(s.id) : null, d = it && it.rep && !s.rep && s.on && it.d === s.d ? s.on : s.d, had = it && it.todo;
  agKeep({t, d, s: s.s, n: s.n, ...agRepOf(s), todo: had ? {...had, ...(it.d !== d || it.s !== s.s ? {tom: 0} : {})} : {q: "", tom: 0, done: null}});
}
// Typing keeps a sheet in step without a redraw (which would drop the keyboard).
function agField(t) {
  const ds = t && t.dataset;
  if (ds && ds.agal !== undefined && agSheet) { agAlertTime(+ds.agal, t.value); agAlertsRelabel(); return true; }
  if (ds && ds.ag && agSheet) { agSheet[ds.ag] = t.value; if (ds.ag === "d" || ds.ag === "s") agAlertsRelabel(); return true; }
  const b = ds && ds.agu && agUsual && (agUsual.days[ds.day] || [])[+ds.i];
  if (b) { b[ds.agu] = t.value; return true; }
  return false;
}

// ---- Your usual week ----------------------------------------------------------------------------
const AG_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function agUsualHTML() {
  const u = agUsual, fresh = agSheetFresh ? " fresh" : "";
  const day = k => `<div class="agu-day"><div class="agu-h"><b>${AG_WEEKDAYS[k]}</b><button class="textbtn sm" data-action="agblockadd" data-day="${k}">Add</button></div>` +
    (u.days[k].length ? u.days[k].map((b, i) => { const at = `data-day="${k}" data-i="${i}"`;
      return `<div class="agu-b"><input type="text" value="${esc(b.t)}" data-agu="t" ${at} aria-label="What" autocapitalize="sentences">` +
        `<input type="time" value="${esc(b.a)}" data-agu="a" ${at} aria-label="From"><span class="mono">to</span>` +
        `<input type="time" value="${esc(b.b)}" data-agu="b" ${at} aria-label="To">` +
        `<button class="iconbtn" data-action="agblockdel" ${at} aria-label="Remove">${ic("x", "sm")}</button></div>`; }).join("")
      : `<p class="agu-none">Nothing</p>`) + `</div>`;
  return `<div class="scrim${fresh}" data-action="agusualclose"></div><div class="sheet agusual${fresh}" role="dialog" aria-modal="true" aria-label="Your usual week">` +
    `<div class="grab"></div><div class="shead"><b>Your usual week</b><button class="iconbtn" data-action="agusualclose" aria-label="Close">${ic("x")}</button></div>` +
    `<p class="ssub">Your work hours on each day. Work takes the rotation's name.</p>` +
    [1, 2, 3, 4, 5, 6, 0].map(day).join("") +
    (u.err ? `<div class="err" role="alert">${esc(u.err)}</div>` : "") +
    `<div class="sactions"><button class="btn primary" data-action="agusualsave">Save</button></div></div>`;
}
function agUsualSave() {
  const all = Object.values(agUsual.days).flat();
  if (all.some(b => !AG_HM.test(b.a) || !AG_HM.test(b.b) || b.b <= b.a)) { agUsual.err = "Each block needs to end after it starts."; return; }
  const before = agSnapshot();
  agSetUsual(agUsual); agUsual = null;
  showToast("Usual week saved", () => agRestore(before));
}

// ---- Add from file ----------------------------------------------------------------------------------
// A file's events, or a call file handed to Call; what happened goes in a toast, or why not on the page.
function agImportText(text, name) {
  const r = agImport(text, name);
  if (!r.ok) { agError = r.error || "Couldn't read that file. Try again."; return r; }
  agError = null;
  if (r.call) return r;
  const n = r.added + r.changed + r.removed, odd = r.odd || [];
  // A repeat GI Hub can't follow is said, never imported wrong without a word.
  const oddWords = !odd.length ? "" : odd.length === 1 ? `. “${odd[0]}” has only its first day: its repeat is one GI Hub can't follow`
    : `. ${odd.length} have only their first day: their repeats are ones GI Hub can't follow`;
  showToast((!n ? "Already up to date" : r.added && !r.changed && !r.removed ? `Added ${r.added} event${r.added === 1 ? "" : "s"}` :
    "Updated: " + [r.added && `${r.added} new`, r.changed && `${r.changed} changed`, r.removed && `${r.removed} removed`].filter(Boolean).join(", ")) + oddWords,
    n ? () => agRestore(r.before) : null);
  return r;
}
// No accept filter on the picker, as with Call's: iOS greys out .ics files in some places when one is set.
function agReadFile(f) {
  if (!f) return;
  const done = text => { agImportText(text, f.name); route.keepScroll = true; render(); };
  const fail = () => { agError = "Couldn't read that file. Try again."; route.keepScroll = true; render(); };
  if (typeof f.arrayBuffer === "function") f.arrayBuffer().then(b => done(icsText(new Uint8Array(b))), fail);
  else { const rd = new FileReader(); rd.onload = () => done(icsText(new Uint8Array(rd.result))); rd.onerror = fail; rd.readAsArrayBuffer(f); }
}

// ---- Call requests -------------------------------------------------------------------------------
// The blocks a request can still be for: the next two.
function agReqBlocks() {
  const b = blockFor(getToday());
  return b ? [b.num + 1, b.num + 2].filter(n => blockFor(blockStart(n))) : [];
}
function agReqLinkHTML() {
  const nums = FELLOWS ? [] : agReqBlocks();
  return nums.length ? `<button class="ag-link" data-action="agreq">${ic("phone")}<span><b>Call requests</b><span>Block ${nums[0]}, ready to paste</span></span></button>` : "";
}
// The weekends with why each won't do, Thursdays, days off (an all-day event
// offered as days away with one tap), and the request to paste.
function agReqHTML() {
  const r = agRequest(agReq.num), nums = agReqBlocks(), fresh = agSheetFresh ? " fresh" : "", off = agState().off;
  const away = agAwayIn(r.num), todo = away.filter(a => a.days.some(x => !off.includes(x)));
  const seg = nums.length > 1 ? `<div class="segtabs rq-seg" role="group" aria-label="Which block">` + nums.map(n =>
    `<button class="${n === r.num ? "on" : ""}" data-action="agreqblock" data-num="${n}" aria-pressed="${n === r.num}">Block ${n}</button>`).join("") + `</div>` : "";
  const wk = w => `<div class="rq ${w.why ? "bad" : "ok"}">${ic(w.why ? "x" : "check")}<b>${agSpanWords(w.fri, w.mon)}</b><span>${w.why || "Clear"}</span></div>`;
  const days = r.runs.map(run => { const w = agRunWords(run);
    return `<button class="rq-chip on" data-action="agreqoff" data-day="${run[0]}" aria-label="Remove ${w}">${w}${ic("x", "sm")}</button>`; }).join("") +
    todo.map(a => `<button class="rq-chip add" data-action="agreqaway" data-id="${esc(a.id)}">+ ${esc(a.t)} · ${agRunWords([a.days[0], a.days[a.days.length - 1]])}</button>`).join("") +
    `<label class="rq-chip add">+ Add a day<input type="date" data-agreq="add" min="${r.start}" max="${r.end}" aria-label="Add a day off"></label>` +
    (away.length ? "" : `<span class="rq-chip none">Away in Agenda: none</span>`);
  return `<div class="scrim${fresh}" data-action="agreqclose"></div><div class="sheet agreq${fresh}" role="dialog" aria-modal="true" aria-label="Call requests">` +
    `<div class="grab"></div><div class="shead"><b>Call requests</b><button class="iconbtn" data-action="agreqclose" aria-label="Close">${ic("x")}</button></div>` +
    seg + `<p class="rq-sub mono">Block ${r.num} · ${esc(r.name)} · ${agMD(r.start)} to ${agMD(r.end)}</p>` +
    `<div class="set-h mono"><span>Weekend</span><span>Settle with your co-fellow</span></div><div class="card rq-list">${r.weekends.map(wk).join("")}</div>` +
    `<div class="setgrp"><div class="set-h mono"><span>No call</span><span>Thursdays</span></div>` +
    `<div class="rq-chips">${r.thursdays.map(t => `<span class="rq-chip">${agMD(t)}</span>`).join("")}</div></div>` +
    `<div class="setgrp"><div class="set-h mono"><span>Days off</span><span>Mon to Wed fits best</span></div><div class="rq-chips">${days}</div></div>` +
    `<div class="setgrp"><div class="set-h mono"><span>Ready to paste</span></div><p class="rq-txt">${esc(r.text)}</p></div>` +
    `<div class="setgrp"><button class="btn flu" data-action="agreqcopy">${ic("copy")}Copy request</button></div></div>`;
}
function agReqCopy() {
  const text = agRequest(agReq.num).text;
  const done = ok => { showToast(ok ? "Request copied" : "Copy isn't available here"); route.keepScroll = true; render(); };
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
  else done(false);
}
// A day picked in + Add a day.
function agReqField(t) {
  if (!(t && t.dataset && t.dataset.agreq === "add")) return false;
  if (agReq) agOffAdd(agReq.num, [t.value]);
  route.keepScroll = true; render();
  return true;
}

// ---- Week's Next line ----------------------------------------------------------------------------
function agNextHTML() {
  const nx = agNext(callNow());
  if (!nx) return "";
  const t = agToday(), day = nx.iso === t ? "Today" : nx.iso === agAddDays(t, 1) ? "Tomorrow" : agDayWords(nx.iso);
  return `<button class="card agnext" data-action="agshow" data-day="${nx.iso}"><span class="mono">Next</span><b>${esc(nx.t)}</b>` +
    `<span class="mono">${day} · ${nx.from || "All day"}</span>${ic("chev", "sm")}</button>`;
}

// ---- Week's to-dos ----------------------------------------------------------------------------
// Today's to-dos whose time has come, each with its three answers; nothing when none.
function agTodoDueHTML() {
  const due = agTodosDue(callNow());
  if (!due.length) return "";
  return `<section class="sec"><div class="card agtodos">` + due.map(it => {
    const b = (how, label) => `<button class="pick ghost" data-action="agtodo" data-id="${esc(it.id)}"${it.rep ? ` data-on="${agToday()}"` : ""} data-how="${how}">${label}</button>`;
    return `<div class="agtodo"><span class="mono">To-do · ${it.s}</span><b>${esc(it.t)}</b>${it.todo.q ? `<span>${esc(it.todo.q)}</span>` : ""}` +
      `<div class="agtodo-a">${b("done", "Done")}${b("tomorrow", "Tomorrow")}${b("drop", "Drop it")}</div></div>`;
  }).join("") + `</div></section>`;
}

// ---- Taps --------------------------------------------------------------------------------------
// Returns false when it redraws by itself.
function agDispatch(act, d) {
  // Another day or view folds the hours again.
  if (["agview", "agday", "agstep", "agmonth", "agtoday", "agwd"].includes(act)) agFull = false;
  // Day, Week or Month, on a day when one is given (a head in Week, Open the day).
  if (act === "agview") {
    agView = ["d", "w", "m"].includes(d.view) ? d.view : "d";
    if (agValidIso(d.day)) agSel = d.day;
    agMonth = agSel.slice(0, 7);
  }
  // A day picked in the strip or in Month; Month stays on its month.
  else if (act === "agday" && agValidIso(d.day)) { agSel = d.day; if (agView !== "m") agMonth = agSel.slice(0, 7); }
  // Back or on a week (or 3 days), or a month; or a month picked by name.
  else if (act === "agstep") {
    const k = Math.trunc(+d.step) || 0;
    if (agView === "m") { const [y, m] = agMonth.split("-").map(Number); agToMonth(fmtDate(new Date(y, m - 1 + k, 1)).slice(0, 7)); }
    else { agSel = agAddDays(agSel, k * (agView === "w" ? agWd : 7)); agMonth = agSel.slice(0, 7); }
  }
  else if (act === "agmonth" && agValidIso(d.m + "-01")) agToMonth(d.m);
  else if (act === "agtoday") { agSel = agToday(); agMonth = agSel.slice(0, 7); }
  else if (act === "agwd") agWd = d.n === "3" ? 3 : 7;
  else if (act === "agearly") agFull = true;
  // An empty hour tapped: a new event there, for an hour.
  else if (act === "agslot") {
    agOpen(null);
    if (agValidIso(d.day)) agSheet.d = d.day;
    if (AG_HM.test(d.at || "")) { agSheet.s = d.at; agSheet.e = agMinsHM(Math.min(23 * 60 + 59, agMin(d.at) + 60)); }
  }
  else if (act === "agshow") { agSel = d.day; agView = "d"; go({page: "agenda"}); return false; }
  else if (act === "agcall") { go({page: "call", from: "agenda"}); return false; }
  else if (act === "agstudy") { studyTab = "t"; go({page: "study"}); return false; }
  else if (act === "agnew") { agOpen(null); draftsInto("ag", agSheet); }
  else if (act === "agopen") agOpen(d.id, d.on);
  else if (act === "agkind" && agSheet && AG_KINDS.some(([k]) => k === d.kind)) agKindTo(d.kind);
  // A to-do answered, from Week or its sheet: a toast with Undo.
  else if (act === "agtodo") {
    const before = agSnapshot();
    if (agTodoAnswer(d.id, d.how, callNow(), d.on)) {
      showToast(d.how === "done" ? "Marked done" : d.how === "tomorrow" ? "Moved to tomorrow" : d.on ? `Dropped for ${agDayWords(d.on)}` : "To-do dropped", () => agRestore(before));
      if (agSheet && agSheet.id === d.id) agSheet = null;
    }
  }
  // Its tick on a day: done, with Undo; tapped again, not done. An Undo still
  // showing by then would take back more than it says, so it goes.
  else if (act === "agtick") {
    const before = agSnapshot(), it = agState().items.find(x => x.id === d.id && x.todo), on = it && it.rep ? d.on : undefined;
    const was = it && agTodoDone(it, on);
    if (it && agTodoAnswer(it.id, was ? "undone" : "done", callNow(), on)) {
      if (was) toast = null; else showToast("Marked done", () => agRestore(before));
    }
  }
  // A note: into a new event or to-do sheet, or deleted with Undo.
  else if (act === "agnoteev" || act === "agnotetodo") agOpenNote(d.id, act === "agnotetodo" ? "todo" : "event");
  else if (act === "agnotedel") {
    const before = agSnapshot();
    if (agRemoveNote(d.id)) showToast("Note deleted", () => agRestore(before));
  }
  else if (act === "agclose") { draftsLetGo("ag", agSheet); agSheet = null; }
  else if (act === "agsave" && agSheet) agSave();
  else if (act === "agdelete" && agSheet) {
    const before = agSnapshot(), was = agSheet.was;
    if (was === "note") agRemoveNote(agSheet.id); else agRemove(agSheet.id);
    agSheet = null;
    showToast((AG_KINDS.find(([k]) => k === was) || AG_KINDS[0])[1] + " deleted", () => agRestore(before)); }
  else if (act === "agallday" && agSheet) agSheet.allDay = !agSheet.allDay;
  else if (act === "agaway" && agSheet) agSheet.away = !agSheet.away;
  else if (act === "agmulti" && agSheet) { agSheet.multi = !agSheet.multi; if (agSheet.multi && !(agSheet.d2 > agSheet.d)) agSheet.d2 = agAddDays(agSheet.d, 1); }
  // A chip sets a plain repeat; the calendar file's own pattern stays only on its own chip.
  else if (act === "agrep" && agSheet && d.rep !== "keep") {
    const r = d.rep || "";
    Object.assign(agSheet, {rep: r === "w2" ? "w" : r || null, every: r === "w2" ? 2 : 1, days: null, nth: null});
  }
  // Skip one time of a repeating event: saved at once, with Undo.
  else if (act === "agskip" && agSheet && agSheet.on) {
    const before = agSnapshot(), it = agState().items.find(x => x.id === agSheet.id), on = agSheet.on;
    if (it) { agUpdate(it.id, {skip: [...(it.skip || []), on]}); showToast(`${agDayWords(on)} skipped`, () => agRestore(before)); }
    agSheet = null;
  }
  else if (act === "agunskip" && agSheet) agSheet.skip = [];
  else if (act === "agcolour" && agSheet && AG_COLOUR_CHIPS.some(([k]) => k === d.c)) agSheet.c = d.c;
  // One kind of alert on, at its usual time, or off (however many of it there
  // are); the rest stay as they were (the usual two, when none was chosen).
  else if (act === "agalert" && agSheet && typeof d.al === "string" && d.al) {
    const cur = agSheetAlerts(agSheet), b = d.al;
    agSheet.al = cur.some(c => agAlertBase(c) === b) ? cur.filter(c => agAlertBase(c) !== b)
      : agAlertsClean([...cur, /[dwm]$/.test(b) ? b + "@" + (AG_ALERT_AT[b] || "19:00") : b]);
  }
  else if (act === "agusual") { agUsual = JSON.parse(JSON.stringify(agState().usual)); agSheetFresh = true; }
  else if (act === "agusualclose") agUsual = null;
  else if (act === "agusualsave" && agUsual) agUsualSave();
  else if (act === "agblockadd" && agUsual) agUsual.days[d.day].push({a: "08:00", b: "17:00", t: "Work"});
  else if (act === "agblockdel" && agUsual) agUsual.days[d.day].splice(+d.i, 1);
  else if (act === "agfilepick") { agError = null; const f = document.getElementById("agfile"); if (f) f.click(); return false; }
  else if (act === "agreq") { const n = agReqBlocks()[0]; if (n && !FELLOWS) { agReq = {num: n}; agSheetFresh = true; } }
  else if (act === "agreqclose") agReq = null;
  else if (act === "agreqblock" && agReq && agReqBlocks().includes(+d.num)) agReq.num = +d.num;
  else if (act === "agreqoff" && agReq) agOffDrop(agReq.num, d.day);
  else if (act === "agreqaway" && agReq) { const a = agAwayIn(agReq.num).find(x => x.id === d.id); if (a) agOffAdd(agReq.num, a.days); }
  else if (act === "agreqcopy" && agReq) { agReqCopy(); return false; }
  return true;
}
