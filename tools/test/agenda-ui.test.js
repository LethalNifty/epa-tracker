"use strict";
// The Agenda tab: the bar with the + in the middle, Day, Week and Month, the event
// sheet, your usual week, Add from file, and Week's Next line. Full app only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {load, state, ROOT} = require("./harness");

const sample = fs.readFileSync(path.join(ROOT, "tools", "test", "fixtures", "call-sample.ics"), "utf8");
const ev = (id, t, d, s, e, x = {}) => ({id, t, d, s, e, ...x});
function agenda(today, items = [], opts = {}) {
  const h = load({today, state: state({}, {agenda: {items}})});
  if (opts.call) { h.ctx.__src = sample; h.run(`callImport(__src, "call-sample.ics"); toast = null`); }
  if (opts.now) h.setNow(opts.now);
  h.click("tab", {page: "agenda"});
  return h;
}
const tabs = html => [...html.slice(html.indexOf('<nav class="bnav"')).matchAll(/data-action="tab" data-page="(\w+)"/g)].map(m => m[1]);

// ---- The bar --------------------------------------------------------------------------------
test("the full app's bar: three tabs, the + in the middle, three tabs", () => {
  const h = load({today: "2026-10-27"});
  const html = h.html();
  assert.deepEqual(tabs(html), ["week", "agenda", "epas", "study", "endo", "guides"]);
  const nav = html.slice(html.indexOf('<nav class="bnav"')), plus = nav.indexOf('<button class="fab mid" data-action="scopeopen" aria-label="Log a case">');
  assert.ok(nav.indexOf('data-page="epas"') < plus && plus < nav.indexOf('data-page="study"'));
  assert.doesNotMatch(html, /fab float/);
  assert.match(html, /data-page="week"[^>]*><svg class="ic" aria-hidden="true"><use href="#i-dial"\/><\/svg><span>Week<\/span>/);
  assert.match(html, /data-page="agenda"[^>]*><svg class="ic" aria-hidden="true"><use href="#i-week"\/><\/svg><span>Agenda<\/span>/);
});

test("the fellows' bar doesn't change, and Agenda isn't theirs to open", () => {
  const h = load({today: "2026-10-27", edition: "fellows", state: state({}, {setup: {d: "2026-10-01"}})});
  const html = h.html();
  assert.deepEqual(tabs(html), ["week", "epas", "endo", "guides"]);
  assert.match(html, /fab float/);
  assert.doesNotMatch(html, /fab mid|data-page="agenda"/);
  h.run(`go({page: "agenda"})`);
  assert.equal(h.val("route.page"), "week");
});

test("Agenda opens from the bar, on today", () => {
  const h = agenda("2026-10-27");
  assert.equal(h.val("route.page"), "agenda");
  assert.match(h.html(), /<h1 class="title">Tue 27 Oct<\/h1>/);
  assert.match(h.html(), /data-page="agenda" aria-current="page"/);
});

// ---- The page -------------------------------------------------------------------------------
// The title, the block over it, and whether Today is offered.
const title = html => (/<h1 class="title[^"]*">([^<]*)<\/h1>/.exec(html) || [])[1];
const over = html => (/<p class="eyebrow">([^<]*)<\/p>/.exec(html) || [])[1];
const today = html => /<button class="ag-tod" data-action="agtoday">Today<\/button>/.test(html);
// The dates of the strip or the month, and the heads over 3 days: each day with how it's marked.
const dates = html => [...html.matchAll(/<button class="ag-dt([^"]*)" data-action="agday" data-day="([\d-]+)"/g)].map(m => [m[2], m[1].trim()]);
const heads = html => [...html.matchAll(/<button class="ag-dt([^"]*)" data-action="agview" data-view="d" data-day="([\d-]+)"/g)].map(m => [m[2], m[1].trim()]);
// What's under a date: its bars (kind, from, how wide, in % of the day) and its dots.
const under = (html, iso) => { const b = new RegExp(`<button class="ag-dt[^"]*" data-action="agday" data-day="${iso}".*?</button>`).exec(html)[0], [bars, dots] = b.split('<span class="ag-dots">');
  return {bars: [...bars.matchAll(/<i class="([^"]*)" style="margin-left:([\d.]+)%;width:([\d.]+)%">/g)].map(m => [m[1], +m[2], +m[3]]), dots: [...dots.matchAll(/<i class="([^"]*)">/g)].map(m => m[1])}; };
const arrows = html => [...html.matchAll(/<button class="ag-arr[^"]*" data-action="agstep" data-step="(-?1)" aria-label="([^"]*)">/g)].map(m => m.slice(1, 3));

test("Day, Week and Month, opening on Day; the title says what's shown, and the block over it is that day's", () => {
  const h = agenda("2026-10-27");
  assert.match(h.html(), /<div class="segtabs three ag-seg" role="group" aria-label="Agenda views"><button class="on" data-action="agview" data-view="d" aria-current="page">Day<\/button><button class="" data-action="agview" data-view="w">Week<\/button><button class="" data-action="agview" data-view="m">Month<\/button><\/div>/);
  const at = (day, view = "d", n) => { h.click("agview", {view, day}); if (n) h.click("agwd", {n}); return [title(h.html()), over(h.html())]; };
  assert.deepEqual(at("2026-10-27"), ["Tue 27 Oct", "Block 5 · Consults SBH"]);
  assert.deepEqual(at("2026-11-19"), ["Thu 19 Nov", "Block 6 · Radiology"]);
  assert.deepEqual(at("2026-10-27", "w"), ["26 Oct – 1 Nov", "Block 5 · Consults SBH"]);
  assert.deepEqual(at("2026-11-04", "w"), ["2 – 8 Nov", "Block 5 · Consults SBH"]);
  assert.deepEqual(at("2026-12-30", "w", "3"), ["30 Dec – 1 Jan", "Block 7 · Consults SBH"]);
  assert.deepEqual(at("2026-10-27", "m"), ["October 2026", "Block 5 · Consults SBH"]);
});

test("Today is there only when today isn't, and goes back to it", () => {
  const h = agenda("2026-10-27"), at = (view, day) => { h.click("agview", {view, day}); return today(h.html()); };
  assert.deepEqual([at("d", "2026-10-27"), at("d", "2026-10-28"), at("w", "2026-11-01"), at("w", "2026-11-02"), at("m", "2026-10-01"), at("m", "2026-11-02")],
    [false, true, false, true, false, true]);
  h.click("agtoday");
  assert.deepEqual([h.val("agView"), h.val("agSel"), title(h.html()), today(h.html())], ["m", "2026-10-27", "October 2026", false]);
});

test("the bar over the page carries Today and + Add on Agenda, as the page's head does, and nothing on another tab", () => {
  const h = agenda("2026-10-27"), bar = page => h.val(`liveBarTools("${page}")`), add = `<button class="ag-add" data-action="agnew"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg>Add</button>`;
  assert.equal(bar("agenda"), add);
  h.click("agstep", {step: "1"});
  assert.equal(bar("agenda"), `<button class="ag-tod" data-action="agtoday">Today</button>` + add);
  assert.ok(h.html().includes(`<div class="ag-tops">${bar("agenda")}</div>`));
  assert.deepEqual(["week", "study", "call"].map(bar), ["", "", ""]);
});

test("the arrows sit at the two ends of the row and go a week, 3 days or a month", () => {
  const h = agenda("2026-10-27"), row = () => /<div class="ag-nav[^"]*">.*?<\/div>/.exec(h.html())[0];
  const go = step => { h.click("agstep", {step}); return h.val("agSel"); };
  assert.deepEqual(arrows(h.html()), [["-1", "Previous week"], ["1", "Next week"]]);
  assert.match(row(), /^<div class="ag-nav days"><button class="ag-arr" .*<button class="ag-arr fwd" [^>]*>.{0,120}<\/button><\/div>$/);
  assert.deepEqual([go("1"), go("-1"), go("-1")], ["2026-11-03", "2026-10-27", "2026-10-20"]);
  h.click("agtoday"); h.click("agview", {view: "w"});
  assert.deepEqual([arrows(h.html())[1][1], go("1")], ["Next week", "2026-11-03"]);
  h.click("agtoday"); h.click("agwd", {n: "3"});
  assert.deepEqual([arrows(h.html())[0][1], go("-1")], ["Previous 3 days", "2026-10-24"]);
  h.click("agtoday"); h.click("agview", {view: "m"});
  assert.deepEqual([arrows(h.html())[1][1], go("1"), go("-1")], ["Next month", "2026-11-01", "2026-10-27"]);
});

test("Day: a date tapped is the day shown; the days are its week's, today and the one shown marked", () => {
  const h = agenda("2026-10-27");
  assert.deepEqual(dates(h.html()), [["2026-10-26", ""], ["2026-10-27", "today sel"], ["2026-10-28", ""], ["2026-10-29", ""], ["2026-10-30", ""], ["2026-10-31", ""], ["2026-11-01", ""]]);
  h.click("agday", {day: "2026-10-30"});
  assert.deepEqual([h.val("agSel"), title(h.html())], ["2026-10-30", "Fri 30 Oct"]);
  assert.deepEqual(dates(h.html()).filter(d => d[1]), [["2026-10-27", "today"], ["2026-10-30", "sel"]]);
  h.click("agday", {day: "2026-10-12"});
  assert.deepEqual(dates(h.html())[0], ["2026-10-12", "sel hol"]);
});

test("under a date: call over the hours it takes, a night into its morning; all-day things as bars; a dot for the rest", () => {
  const h = agenda("2026-10-27", [ev("a1", "Conference", "2026-10-26", null, null, {d2: "2026-10-28", c: "work"}), ev("a2", "Dentist", "2026-10-29", "16:30", "17:30"),
    ev("a3", "Dinner", "2026-10-29", "19:00", "21:00", {c: "soc"}), ev("a4", "Flight", "2026-10-29", "22:00", "06:00", {d2: "2026-10-30", c: "trav"}), ev("a5", "Run", "2026-10-29", "06:00", "07:00")], {call: true});
  h.run(`agAdd({t: "Reply", d: "2026-10-27", s: "09:00", todo: {q: "", tom: 0, done: null}}); agAdd({t: "Sent", d: "2026-10-27", s: "10:00", todo: {q: "", tom: 0, done: "2026-10-27T15:00:00.000Z"}}); render()`);
  const at = d => under(h.html(), d);
  assert.deepEqual(at("2026-10-26").bars, [["c-work off", 0, 100]]);
  assert.deepEqual(at("2026-10-27"), {bars: [["c-work on off", 0, 100]], dots: ["c-todo"]}, "a to-do that's done isn't marked, nor is reading");
  assert.deepEqual(at("2026-10-28").bars, [["c-work on", 0, 100], ["call off", 70.8, 29.2]]);
  assert.deepEqual(at("2026-10-29"), {bars: [["call on", 0, 33.3]], dots: ["c-pers", "c-pers", "c-soc"]}, "three dots at most");
  assert.deepEqual(at("2026-10-30"), {bars: [["call off", 70.8, 29.2]], dots: []}, "what runs on from the night before has its dot on its own day");
  assert.deepEqual(at("2026-10-31").bars, [["call on off", 0, 100]]);
});

// What has the whole day, in order: [kind, words...]; a to-do's row by itself.
const overs = html => [...html.slice(0, html.indexOf('class="ag-grid')).matchAll(/<(?:div|button) class="ag-all ([^"]*)"[^>]*>(.*?)<\/(?:div|button)>/g)].map(m => [m[1], ...[...m[2].matchAll(/>([^<]+)</g)].map(x => x[1])]);
test("Day: a holiday, an all-day event and a day on call sit over the hours, each until when", () => {
  const h = agenda("2026-10-12", [ev("a1", "Conference", "2026-10-12", null, null, {d2: "2026-10-14", c: "work", n: "Room 4"}), ev("a2", "Toronto", "2026-10-15", null, null, {d2: "2026-10-18", c: "trav", away: true})], {call: true});
  const at = day => { h.click("agday", {day}); return overs(h.html()); };
  assert.deepEqual(at("2026-10-12"), [["k-hol", "Thanksgiving"], ["c-work", "Conference", "Until Wed 14 Oct · Room 4"]]);
  assert.deepEqual(at("2026-10-14"), [["c-work", "Conference", "All day · Room 4"]]);
  assert.deepEqual(at("2026-10-16"), [["c-trav", "Toronto", "Away until Sun 18 Oct", "No work hours, EPA brief or reading"]]);
  assert.deepEqual(at("2026-10-18"), [["c-trav", "Toronto", "Away", "No work hours, EPA brief or reading"]]);
  assert.match(h.html(), /<button class="ag-all c-trav" data-action="agopen" data-id="a2">/);
  const [call] = at("2026-10-31");
  assert.deepEqual(call.slice(0, 2), ["k-call", "On call all day"]);
  assert.match(call[2], /^to Mon 08:00 · /);
});

test("Day: to-dos are ticks over the hours: the circle ticks it, its name opens it", () => {
  const h = agenda("2026-10-27", [{id: "a1", t: "Reply to the email", d: "2026-10-27", s: "08:00", todo: {q: "", tom: 0, done: null}}, {id: "a2", t: "Take out the bins", d: "2026-10-20", s: "19:00", rep: "w", todo: {q: "", tom: 0, done: null, did: ["2026-10-27"]}}]);
  const tick = (id, on, done, t, at) => `<div class="ag-tick${done ? " done" : ""}"><button class="tk" data-action="agtick" data-id="${id}"${on} role="checkbox" aria-checked="${done}" aria-label="${t}"><i><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg></i></button>` +
    `<button class="tx" data-action="agopen" data-id="${id}"${on}><b>${t}</b><span>${at}</span></button></div>`;
  const a = tick("a1", "", false, "Reply to the email", "08:00"), b = tick("a2", ` data-on="2026-10-27"`, true, "Take out the bins", "19:00"), html = h.html();
  assert.ok(html.includes(a + b), "in the order of their times");
  assert.ok(html.indexOf(a) < html.indexOf('class="ag-grid') && html.indexOf(a) > html.indexOf('class="ag-nav'));
  assert.doesNotMatch(html, /class="ag-ev[^"]*" data-action="agopen"/, "not blocks in the hours");
  h.click("agtick", {id: "a1"});
  assert.ok(h.html().includes(tick("a1", "", true, "Reply to the email", "08:00")));
});

// One block in the hours: [top, height, words...], whole pixels.
const block = (html, id) => { const m = new RegExp(`<button class="ag-ev[^"]*" data-action="agopen" data-id="${id}"[^>]*style="top:([\\d.]+)px;height:([\\d.]+)px;[^"]*">(.*?)</button>`).exec(html);
  return m && [Math.round(m[1]), Math.round(m[2]), ...[...m[3].replace(/<i.*<\/i>/, "").matchAll(/>([^<]+)</g)].map(x => x[1])]; };

test("Day: the hours to scale, on the page: work a band with its name at its foot, your events as long as they last", () => {
  const h = agenda("2026-10-27", [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30")], {call: true, now: "2026-10-27T08:00"});
  let html = h.html();
  // 07:00 to 22:00, 56px an hour: work from 08:00 to 18:00.
  assert.match(html, /<div class="ag-grid" lang="en" style="--n:1;--h:56px"><div class="ag-body" style="height:840px">/);
  assert.match(html, /<div class="ag-band work" style="top:56px;height:560px"><span class="foot">Consults SBH to 18:00<\/span><\/div>/);
  assert.match(html, /<button class="kal-slot" data-action="agslot" data-day="2026-10-27" data-at="07:00" style="top:0px;height:56px"/);
  h.click("agday", {day: "2026-10-29"});
  html = h.html();
  assert.deepEqual(block(html, "a1"), [533, 54, "Dentist", "16:30 to 17:30"]);
  assert.match(html, /<button class="ag-ev k-ev c-pers bell" [^>]*><b>Dentist<\/b><span>16:30 to 17:30<\/span><i class="ag-bell" aria-label="2 alerts">/);
  // An event over the foot of the half day (to 17:00) sends its name to the head.
  assert.match(html, /<span class="foot">Consults SBH to 12:00<\/span>/);
  assert.match(html, /<span class="head">Half day to 17:00<\/span>/);
  // Call: a band with its words, to Call.
  h.click("agday", {day: "2026-10-28"});
  assert.match(h.html(), /<div class="ag-band call" style="top:560px;height:280px"><button data-action="agcall" style="margin-top:0px">On call to Thu 08:00 · HSC Attending A · St\. B Attending B<\/button><\/div>/);
});

test("Day: an empty hour opens a new event at that hour, for an hour", () => {
  const h = agenda("2026-10-27");
  h.click("agslot", {day: "2026-10-28", at: "15:00"});
  assert.match(h.html(), /aria-label="New event"/);
  assert.deepEqual(h.val("[agSheet.d, agSheet.s, agSheet.e, agSheet.allDay]"), ["2026-10-28", "15:00", "16:00", false]);
});

test("Day: a short event is one line, its name with the time that fits beside it; what it covers of the reading stays legible", () => {
  const h = agenda("2026-11-23", [ev("a1", "Call the lab", "2026-11-23", "13:15", "13:45"), ev("a2", "Transplant team call", "2026-11-23", "14:15", "14:45"), ev("a3", "Pre-clinic call with the transplant team", "2026-11-23", "15:15", "15:45"),
    ev("a4", "No end", "2026-11-23", "16:00", null)], {now: "2026-11-23T08:00"}), html = h.html();
  assert.deepEqual([block(html, "a1"), block(html, "a2"), block(html, "a3")].map(b => b.slice(2)), [["Call the lab", "13:15 to 13:45"], ["Transplant team call", "14:15"], ["Pre-clinic call with the transplant team"]]);
  assert.match(html, /class="ag-ev k-ev c-pers one bell" data-action="agopen" data-id="a1"/);
  assert.deepEqual(block(html, "a4"), [505, 40, "No end", "16:00"], "with no end, three quarters of an hour");
  assert.match(html, /<button class="ag-ev k-read c-read" data-action="agstudy" [^>]*><b>Read (Mayo|Yamada) \d+, pp?\. [\d–]+<\/b><span>20:00 · [^<]+<\/span><\/button>/);
});

test("Day: events that overlap sit side by side, or one over the other when it starts later", () => {
  const h = agenda("2026-11-23", [ev("a1", "Clinic", "2026-11-23", "13:00", "17:00"), ev("a2", "Call the lab", "2026-11-23", "13:15", "13:45"), ev("a3", "Meeting", "2026-11-23", "15:00", "16:00")]);
  const html = h.html(), box = id => (html.match(new RegExp(`<button class="ag-ev[^"]*" data-action="agopen" data-id="${id}" style="([^"]*)"`)) || [])[1];
  assert.match(box("a1"), /left:calc\(0px \+ 0 \* \(100% - 0px - 2px\) \/ 2 \+ 2px\);width:calc\(\(100% - 0px - 2px\) \/ 2 - 2px\)/);
  assert.match(box("a2"), /left:calc\(0px \+ 1 \* \(100% - 0px - 2px\) \/ 2 \+ 2px\)/);
  assert.match(box("a3"), /left:calc\(28px \+ 0 \* \(100% - 28px - 2px\) \/ 1 \+ 2px\)/);
  assert.match(html, /<button class="ag-ev k-ev c-pers bell over" data-action="agopen" data-id="a3"/);
});

// The hours drawn, the row for the ones above them (its hour and what it names), and the time it is.
const gutter = html => html.slice(html.indexOf('class="ag-gut')).split("</div>")[0];
const hours = html => { const g = [...gutter(html).matchAll(/<span style="[^"]*">(\d\d:\d\d)</g)].map(m => m[1]); return [g[0], g[g.length - 1]]; };
const early = html => { const m = /<button class="ag-early" data-action="agearly" aria-label="Show the hours before ([\d:]+)">.*?<\/button>/.exec(html);
  return m && m[0].replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, "|").split("|").filter(Boolean); };
const nowAt = html => { const line = /<div class="ag-now2" style="top:([\d.]+)px">/.exec(html), word = /<span class="nw" style="top:([\d.]+)px">(\d\d:\d\d)</.exec(gutter(html)); return line && word && line[1] === word[1] ? [Math.round(line[1]), word[2]] : null; };

test("Day: the hours widen for an early event and one to midnight", () => {
  const h = agenda("2026-11-22", [ev("a1", "Flight", "2026-11-23", "05:30", "07:00"), ev("a2", "Late show", "2026-11-23", "22:30", "23:30")]);
  h.click("agday", {day: "2026-11-23"});
  assert.deepEqual(hours(h.html()), ["05:00", "24:00"]);
});

test("Day: today starts just before now, with the hours gone by in one row that names them and opens", () => {
  const items = [ev("a1", "Journal club", "2026-10-27", "12:00", "13:00"), ev("a2", "Dinner", "2026-10-27", "19:00", "21:00")];
  const h = agenda("2026-10-27", items, {now: "2026-10-27T18:40"});
  let html = h.html();
  assert.deepEqual(hours(html), ["18:00", "22:00"]);
  assert.deepEqual(early(html), ["Before 18:00", "Consults SBH, Journal club"]);
  assert.deepEqual(nowAt(html), [37, "18:40"]);
  assert.equal(block(html, "a2")[0], 57);
  assert.equal(block(html, "a1"), null);
  assert.doesNotMatch(html, /ag-band work/);
  h.click("agearly");
  html = h.html();
  assert.deepEqual([hours(html), early(html)], [["07:00", "22:00"], null]);
  assert.equal(block(html, "a1")[0], 281);
  // A redraw keeps it open; another day, or coming back to the tab, starts at now again.
  h.click("agopen", {id: "a2"}); h.click("agclose");
  assert.equal(early(h.html()), null);
  h.click("tab", {page: "week"}); h.click("tab", {page: "agenda"});
  assert.equal(hours(h.html())[0], "18:00");
  h.click("agearly"); h.click("agday", {day: "2026-10-28"});
  assert.deepEqual([hours(h.html()), early(h.html())], [["07:00", "22:00"], null], "other days open in the morning");
  h.click("agday", {day: "2026-10-27"});
  assert.equal(hours(h.html())[0], "18:00");
  h.click("agearly"); h.click("agmonth", {m: "2026-11"}); h.click("agtoday");
  assert.equal(hours(h.html())[0], "18:00");
});
test("Day: the time it is stands in for an hour it would lie over", () => {
  const says = now => [...gutter(agenda("2026-10-27", [], {now}).html()).matchAll(/>(\d\d:\d\d)</g)].map(m => m[1]);
  assert.deepEqual(says("2026-10-27T08:50"), ["07:00", "08:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "08:50"]);
  assert.deepEqual(says("2026-10-27T18:30").slice(0, 2), ["18:00", "19:00"]);
});
test("Day: what's under way keeps its name; a couple of hours gone by don't fold", () => {
  const items = [ev("a1", "ICU day shift", "2026-10-27", "08:00", "20:00")], at = now => agenda("2026-10-27", items, {now}).html();
  assert.deepEqual(block(at("2026-10-27T18:40"), "a1").slice(0, 3), [1, 110, "ICU day shift"]);
  assert.deepEqual(hours(at("2026-10-27T10:20")), ["07:00", "22:00"]);
  assert.deepEqual(hours(at("2026-10-27T10:40")), ["10:00", "22:00"]);
});
test("Day: a block keeps a line's height at either end of the hours drawn, so its name can be read", () => {
  const night = [ev("a1", "ICU night shift", "2026-10-28", "16:00", "07:10", {d2: "2026-10-29"}), ev("a2", "To the airport", "2026-10-29", "23:50", null)];
  const h = agenda("2026-10-27", night);
  h.click("agday", {day: "2026-10-29"});
  assert.deepEqual([block(h.html(), "a1").slice(0, 3), block(h.html(), "a2").slice(0, 3)], [[1, 28, "ICU night shift"], [923, 28, "To the airport"]]);
  // Just over when now is: what's left of it, still by name.
  assert.deepEqual(block(agenda("2026-10-27", [ev("a1", "Clinic", "2026-10-27", "13:00", "18:10")], {now: "2026-10-27T18:40"}).html(), "a1").slice(0, 3), [1, 28, "Clinic"]);
});
test("Day: late at night today's hours run on to now", () => {
  const html = agenda("2026-10-27", [], {now: "2026-10-27T22:40"}).html();
  assert.deepEqual(hours(html), ["20:00", "23:00"]);
  assert.deepEqual(nowAt(html), [149, "22:40"]);
});
test("a night shift's morning doesn't open the day after it, or 3 days with it, at midnight", () => {
  const night = e => [ev("a1", "ICU night shift", "2026-10-28", "16:00", e, {d2: "2026-10-29"})];
  const h = agenda("2026-10-27", night("08:00"), {now: "2026-10-27T09:00"});
  h.click("agday", {day: "2026-10-29"});
  assert.deepEqual([hours(h.html()), early(h.html())], [["07:00", "22:00"], ["Before 07:00"]]);
  assert.deepEqual(block(h.html(), "a1").slice(0, 2), [1, 54]);
  h.click("agview", {view: "w", day: "2026-10-28"}); h.click("agwd", {n: "3"});
  assert.deepEqual([hours(h.html()), early(h.html())], [["07:00", "24:00"], ["Before 07:00"]]);
  h.click("agearly");
  assert.deepEqual([hours(h.html()), early(h.html())], [["00:00", "24:00"], null]);
  // Over by 06:00: only the row names it.
  const g = agenda("2026-10-27", night("06:00"), {now: "2026-10-27T09:00"});
  g.click("agday", {day: "2026-10-29"});
  assert.deepEqual(early(g.html()), ["Before 07:00", "ICU night shift"]);
  assert.equal(block(g.html(), "a1"), null);
  // Overnight itself, the hours run from midnight to where you are.
  assert.equal(hours(agenda("2026-10-29", night("08:00"), {now: "2026-10-29T02:30"}).html())[0], "00:00");
});
test("left open overnight, Agenda moves on to the new day, unless you'd picked another", () => {
  const next = h => { h.run(`window.__today = new Date(2026, 9, 28, 12); render()`); return h.val("agSel"); };
  assert.equal(next(agenda("2026-10-27")), "2026-10-28");
  const h = agenda("2026-10-27");
  h.click("agday", {day: "2026-10-30"});
  assert.equal(next(h), "2026-10-30");
});
test("back in the app on Agenda: after ten minutes away today opens at now again, sooner it stays as you left it", () => {
  const h = agenda("2026-10-27", [], {now: "2026-10-27T18:40"});
  h.click("agearly");
  assert.equal(h.val("agBack(60000)"), false);
  h.run("render()");
  assert.equal(hours(h.html())[0], "07:00");
  assert.equal(h.val("agBack(11 * 60000)"), true);
  h.run("render()");
  assert.equal(hours(h.html())[0], "18:00");
});
test("today opens at the top, where now is; another day opens where it was scrolled", () => {
  const h = agenda("2026-10-27", [], {now: "2026-10-27T18:40"}), at = [];
  h.ctx.scrollTo = (x, y) => { at.push(y); h.ctx.scrollY = y; };
  h.ctx.scrollY = 400; h.click("tab", {page: "week"}); h.click("tab", {page: "agenda"});
  assert.equal(at.pop(), 0);
  h.click("agday", {day: "2026-10-30"});
  h.ctx.scrollY = 400; h.click("tab", {page: "week"}); h.click("tab", {page: "agenda"});
  assert.equal(at.pop(), 400);
});

// Week's days: [day, how it's marked, its strip ([kind, from, how wide] in % of 06:00 to midnight), its lines ([when, what])].
const days = html => html.split('<section class="ag-wd').slice(1).map(s => { s = s.split("</section>")[0]; const [, cls, iso] = /^([^"]*)"><button class="ag-wdh" data-action="agview" data-view="d" data-day="([\d-]+)"/.exec(s);
  return {iso, cls: cls.trim(), strip: [...s.matchAll(/<i class="([^"]*)" style="left:([\d.]+)%;width:([\d.]+)%"/g)].map(m => [m[1], +m[2], +m[3]]), now: (/<em style="left:([\d.]+)%">/.exec(s) || [])[1],
    lines: [...s.matchAll(/<(?:button|div) class="ag-ln[^"]*"[^>]*><span>([^<]*)<\/span><i><\/i><b>([^<]*)<\/b>/g)].map(m => [m[1], m[2]])}; });

test("Week: 7 days, each with its hours as a strip and everything on it by name", () => {
  const h = agenda("2026-10-27", [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30"), ev("a2", "Night flight", "2026-10-29", "22:00", "05:30", {d2: "2026-10-30", c: "trav"}), ev("a3", "Birthday", "2026-10-26", null, null, {c: "soc"})], {call: true, now: "2026-10-27T15:00"});
  h.run(`agAdd({t: "Reply", d: "2026-10-27", s: "09:00", todo: {q: "", tom: 0, done: null}})`);
  h.click("agview", {view: "w"});
  assert.match(h.html(), /<button class="on" data-action="agwd" data-n="7" aria-pressed="true">7 days<\/button><button class="" data-action="agwd" data-n="3" aria-pressed="false">3 days<\/button>/);
  const w = days(h.html()), at = d => w.find(x => x.iso === d);
  assert.deepEqual(w.map(x => [x.iso.slice(8), x.cls]), [["26", "past"], ["27", "today"], ["28", ""], ["29", ""], ["30", ""], ["31", ""], ["01", ""]]);
  assert.deepEqual(w.map(x => x.lines), [[["All day", "Birthday"]], [["09:00", "Reply"]], [["17:00", "On call"]], [["to 08:00", "On call"], ["16:30", "Dentist"], ["22:00", "Night flight"]],
    [["to 05:30", "Night flight"], ["17:00", "On call"]], [["All day", "On call"]], [["All day", "On call"]]]);
  // 06:00 to midnight: work from 08:00 to 18:00, a to-do at 09:00, reading at 20:00, and now.
  assert.deepEqual(at("2026-10-27").strip.map(x => [x[0], Math.round(x[1]), Math.round(x[2])]), [["work", 11, 56], ["ev k-read c-read", 78, 4], ["todo", 17, 3]]);
  assert.equal(at("2026-10-27").now, "50.0");
  assert.deepEqual(at("2026-10-29").strip.filter(x => x[0].startsWith("call")).concat(at("2026-10-28").strip.filter(x => x[0].startsWith("call"))), [["call", 0, 11.1], ["call", 61.1, 38.9]]);
  assert.equal(at("2026-10-30").strip.some(x => /c-trav/.test(x[0])), false, "over before 06:00");
  // A day opens from anywhere on it, a thing by its name.
  assert.match(h.html(), /data-day="2026-10-31" aria-label="Open Sat 31 Oct"/);
  assert.match(h.html(), /<button class="ag-ln k-ev c-pers" data-action="agopen" data-id="a1">/);
  h.click("agview", {view: "d", day: "2026-10-31"});
  assert.deepEqual([h.val("agView"), h.val("agSel"), title(h.html())], ["d", "2026-10-31", "Sat 31 Oct"]);
});

test("Week: a day away fills its strip in its colour, with no work hours; a holiday says its name", () => {
  const h = agenda("2026-10-12", [ev("a1", "Toronto", "2026-10-14", null, null, {d2: "2026-10-16", c: "trav", away: true})]);
  h.click("agview", {view: "w"});
  const w = days(h.html());
  assert.deepEqual([w[0].lines, w[0].strip.filter(x => x[0] === "work")], [[["", "Thanksgiving"]], []]);
  assert.deepEqual([w[2].lines, w[2].strip], [[["Away", "Toronto"]], [["all c-trav", 0, 100]]]);
});

test("Day: with several at once, no name is ever under another one", () => {
  const h = load({today: "2026-10-27"});
  const lay = sets => h.val(`${JSON.stringify(sets)}.map(l => { l = l.map(([a, b]) => ({a, b})); agLanes(l); return l; })`);
  const cols = l => lay([l])[0].map(x => [x.col, x.cols, x.ind, x.top]);
  // 12:00, 12:15 and 12:30, each on for an hour: three columns.
  assert.deepEqual(cols([[720, 780], [735, 795], [750, 810]]), [[0, 3, 0, false], [1, 3, 0, false], [2, 3, 0, false]]);
  // The first is over by the third, which takes its column.
  assert.deepEqual(cols([[720, 750], [735, 780], [760, 800]]), [[0, 2, 0, false], [1, 2, 0, false], [0, 2, 0, false]]);
  // Two that lie over a longer one are both marked as over it.
  assert.deepEqual(cols([[720, 840], [765, 810], [780, 825]]), [[0, 1, 0, false], [0, 2, 1, true], [1, 2, 1, true]]);
  // And whatever the day: two that share room start half an hour apart or more.
  let n = 7;
  const rnd = k => (n = n * 48271 % 2147483647) % k, sets = [];
  for (let i = 0; i < 3000; i++) sets.push(Array.from({length: 2 + rnd(6)}, () => { const a = 480 + 5 * rnd(60); return [a, a + 32 + 5 * rnd(40)]; }));
  const room = x => { const in0 = x.ind * 28, w = (304 - in0) / x.cols; return [in0 + x.col * w, in0 + (x.col + 1) * w]; };
  for (const l of lay(sets)) for (const x of l) for (const y of l) {
    if (x === y || y.a < x.a || y.a >= x.b || (y.a === x.a && l.indexOf(y) < l.indexOf(x))) continue;
    const [p, q] = room(x), [r, t] = room(y);
    if (r < q - .01 && t > p + .01) assert.ok(y.a - x.a >= 30, JSON.stringify(l));
  }
});

test("Week: 3 days from the chosen one, side by side, what has the whole day as bars over them", () => {
  const h = agenda("2026-10-27", [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30"), ev("a2", "Conference", "2026-10-28", null, null, {d2: "2026-10-30", c: "work"}), ev("a3", "Toronto", "2026-10-27", null, null, {c: "trav", away: true})], {call: true});
  h.run(`agAdd({t: "Reply", d: "2026-10-28", s: "09:00", todo: {q: "", tom: 0, done: null}})`);
  h.click("agview", {view: "w"}); h.click("agwd", {n: "3"});
  const html = h.html();
  assert.equal(title(html), "27 – 29 Oct");
  assert.deepEqual(heads(html), [["2026-10-27", "today"], ["2026-10-28", ""], ["2026-10-29", ""]]);
  assert.match(html, /<div class="ag-grid multi" lang="en" style="--n:3;--h:56px">/);
  const bars = [...html.matchAll(/<(?:button|div) class="ag-bar ([^"]*)"[^>]*style="grid-column:(\d) \/ span (\d);grid-row:(\d)">(?:<i><\/i>)?<b>([^<]*)<\/b>/g)].map(m => m.slice(1, 6));
  assert.deepEqual(bars, [["k-all c-trav", "2", "1", "1", "Toronto, away"], ["k-all c-work", "3", "2", "1", "Conference"], ["k-todo c-pers", "3", "1", "2", "Reply"]]);
  assert.deepEqual(block(html, "a1").slice(2), ["Dentist", "16:30 to 17:30"]);
  assert.match(html, /<button data-action="agcall" style="margin-top:0px">On call<\/button>/);
  assert.doesNotMatch(html, /ag-bell/);
});

test("Month: its dates with the same marks, the chosen day under them, and what's on later in the month by name", () => {
  const h = agenda("2026-10-27", [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30"), ev("a2", "Course", "2026-11-05", "09:00", "12:00")], {call: true});
  h.click("agview", {view: "m"});
  let html = h.html();
  const c = dates(html);
  assert.equal(c.length, 35);
  assert.deepEqual([c[0], c[34]], [["2026-09-28", "out"], ["2026-11-01", "out"]]);
  assert.equal(c.find(x => x[0] === "2026-10-27")[1], "today sel");
  assert.equal(c.find(x => x[0] === "2026-10-12")[1], "hol");
  assert.deepEqual(under(html, "2026-10-29"), {bars: [["call on", 0, 33.3]], dots: ["c-pers"]});
  assert.match(html, /<h2>Today · Tue 27 Oct<\/h2><button class="textbtn" data-action="agview" data-view="d" data-day="2026-10-27">Open the day<\/button>/);
  assert.match(html, /<h2>Later in October<\/h2>/);
  assert.deepEqual(days(html).map(x => [x.iso, x.strip.length, x.lines]), [["2026-10-28", 0, [["17:00", "On call"]]], ["2026-10-29", 0, [["to 08:00", "On call"], ["16:30", "Dentist"]]],
    ["2026-10-30", 0, [["17:00", "On call"]]], ["2026-10-31", 0, [["All day", "On call"]]]]);
  // Another day picked: its rows, and later is later than it.
  h.click("agday", {day: "2026-10-29"});
  html = h.html();
  assert.match(html, /<h2>Thu 29 Oct<\/h2>[^]*?class="ag-row k-ev" data-action="agopen" data-id="a1"/);
  assert.deepEqual([title(html), days(html)[0].iso], ["October 2026", "2026-10-30"]);
  h.click("agday", {day: "2026-10-31"});
  assert.doesNotMatch(h.html(), /Later in/);
});

test("Month: a greyed date from the month before leaves the whole month listed under it", () => {
  const h = agenda("2026-10-27", [ev("a1", "Dentist", "2026-10-01", "16:30", "17:30"), ev("a2", "Course", "2026-10-20", "09:00", "12:00"), ev("a3", "Flight", "2026-11-01", "09:00", "12:00")]);
  h.click("agview", {view: "m"});
  h.click("agday", {day: "2026-09-29"});
  const html = h.html();
  assert.match(html, /<h2>Tue 29 Sep<\/h2>/);
  assert.match(html, /<h2>Later in October<\/h2>/);
  assert.deepEqual(days(html).filter(x => x.lines.length).map(x => [x.iso, x.lines.map(l => l[1])]), [["2026-10-01", ["Dentist"]], ["2026-10-12", ["Thanksgiving"]], ["2026-10-20", ["Course"]]]);
  // One from the month after has nothing of October left after it.
  h.click("agday", {day: "2026-11-01"});
  assert.doesNotMatch(h.html(), /Later in/);
});

test("Month: five months to pick from, the one shown and the one it is now marked", () => {
  const h = agenda("2026-10-27"), months = () => [...h.html().matchAll(/<button class="([^"]*)" data-action="agmonth" data-m="([\d-]+)" aria-label="([^"]*)">(\w+)</g)].map(m => m.slice(1, 5));
  h.click("agview", {view: "m"});
  assert.deepEqual(months(), [["", "2026-08", "August 2026", "Aug"], ["", "2026-09", "September 2026", "Sep"], ["on now", "2026-10", "October 2026", "Oct"], ["", "2026-11", "November 2026", "Nov"], ["", "2026-12", "December 2026", "Dec"]]);
  h.click("agmonth", {m: "2026-12"});
  assert.deepEqual([title(h.html()), h.val("agSel"), months().map(m => m[3]), months()[0][0]], ["December 2026", "2026-12-01", ["Oct", "Nov", "Dec", "Jan", "Feb"], "now"]);
  h.click("agmonth", {m: "2026-10"});
  assert.equal(h.val("agSel"), "2026-10-27");
  h.click("agmonth", {m: "nonsense"});
  assert.equal(h.val("agMonth"), "2026-10");
});

test("a day with everything on it draws, in every view: no band's words lie under a block, nothing with no width", () => {
  const items = [ev("a1", "Conference", "2026-10-12", null, null, {d2: "2026-10-14", c: "work"}), ev("a2", "Toronto", "2026-10-12", null, null, {d2: "2026-10-13", away: true}), ev("a3", "ICU night shift", "2026-10-11", "19:00", "08:00", {d2: "2026-10-12", c: "work"}),
    ...["One", "Two", "Three", "Four", "Five"].map((t, i) => ev("b" + i, t, "2026-10-12", `17:${i}0`, `18:${i}5`)), ev("a4", "To the end", "2026-10-12", "23:50", null)];
  const h = agenda("2026-10-12", items, {now: "2026-10-12T00:05"});
  h.run(`CallStore.state.shifts = {a: {uid: "a", s: new Date(2026, 9, 12, 0).getTime(), e: new Date(2026, 9, 13, 0).getTime(), so: null, hsc: {att: "Attending A", res: null}, stb: {att: "Attending B", res: null}}, b: {uid: "b", s: new Date(2026, 9, 13, 17).getTime(), e: new Date(2026, 9, 14, 8).getTime(), so: null, hsc: {att: "Attending A", res: null}, stb: {att: "Attending B", res: null}}}; render()`);
  let blocks = 0, labels = 0;
  for (const [view, day, n] of [["d", "2026-10-12"], ["d", "2026-10-13"], ["w", "2026-10-12", "7"], ["w", "2026-10-12", "3"], ["m", "2026-10-12"]]) {
    h.click("agview", {view, day}); if (n) h.click("agwd", {n});
    for (const col of h.html().split('<div class="ag-col').slice(1)) {
      const boxes = [...col.matchAll(/class="ag-ev[^>]*style="top:([\d.]+)px;height:([\d.]+)px/g)].map(m => [+m[1], +m[1] + +m[2]]);
      assert.ok(boxes.every(([a, b]) => b - a > 27), "every block has a line's height");
      blocks += boxes.length;
      for (const m of col.matchAll(/class="ag-band call" style="top:([\d.]+)px;height:[\d.]+px"><button data-action="agcall" style="margin-top:([\d.]+)px">/g)) {
        const a = +m[1] + +m[2], b = a + (view === "d" ? 42 : 23);
        labels++;
        assert.ok(boxes.every(x => x[1] <= a + 1 || x[0] >= b - 1), `${view} ${day}: ${a} to ${b} in ${JSON.stringify(boxes)}`);
      }
    }
  }
  assert.deepEqual([blocks, labels], [15, 5], "and there were some to check");
});

test("what epa-v95 saved opens and draws in every view without a letter of it changing", () => {
  const items = [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30", {n: "Bring the card", al: ["1d@19:00"], c: "soc", uid: "x1"}), ev("a2", "Florida", "2026-10-28", null, null, {d2: "2026-10-31"}), ev("a3", "Soccer", "2026-10-01", "20:00", "21:30", {rep: "w", skip: ["2026-10-15"], until: "2026-12-31"}),
    {id: "a4", t: "Take out the bins", d: "2026-10-05", s: "19:00", rep: "w", todo: {q: "Are they out?", tom: 0, done: null, did: ["2026-10-12"]}}, {id: "a5", t: "Reply", d: "2026-10-27", s: "09:00", todo: {q: "", tom: 1, done: "2026-10-27T15:00:00.000Z"}}];
  const first = load({today: "2026-10-27", state: state({}, {agenda: {items, notes: [{id: "n1", t: "Parking moved", ts: "2026-10-20T15:00:00.000Z"}]}})});
  first.run("Store.save()");
  const was = JSON.stringify(first.saved());
  const h = load({today: "2026-10-27", store: first.store});
  h.click("tab", {page: "agenda"});
  for (const view of ["d", "w", "m"]) { h.click("agview", {view}); h.click("agstep", {step: "1"}); h.click("agtoday"); }
  h.click("agview", {view: "w"}); h.click("agwd", {n: "3"});
  h.click("agopen", {id: "a2"}); h.click("agclose");
  h.run("Store.save()");
  assert.equal(JSON.stringify(h.saved()), was);
});

test("call goes to Call and back; reading goes to Study", () => {
  const h = agenda("2026-10-28", [], {call: true});
  h.click("agcall");
  assert.equal(h.val("route.page"), "call");
  assert.match(h.html(), /data-page="agenda" aria-current="page"/);
  assert.match(h.html(), /<button class="back" data-action="back">[^]*?Agenda<\/button>/);
  const g = agenda("2026-10-27");
  assert.match(g.html(), /<button class="ag-ev k-read c-read" data-action="agstudy"/);
  g.click("agstudy");
  assert.equal(g.val("route.page"), "study");
});

// ---- Its styles ----------------------------------------------------------------------------
// app.css's rules, without its comments: [selector, what it sets].
const rules = [...fs.readFileSync(path.join(ROOT, "app.css"), "utf8").replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]);

test("nothing in Agenda is set under 12px, on its page, in its sheets or on the bar's tabs", () => {
  const own = /\.(ag-|agsheet|agusual|agreq|agal|agnote|agu-|rq|kal-)|\.bnav-in\.seven \.nv/;
  const small = rules.filter(([sel]) => own.test(sel)).flatMap(([sel, sets]) => [...sets.matchAll(/\bfont(?:-size)?:[^;]*?([\d.]+)px/g)].map(m => [sel, +m[1]])).filter(x => x[1] < 12);
  assert.deepEqual(small, []);
  // The app's small capitals are 11px: its page has none, and its sheets set them larger.
  const h = load({today: "2026-10-12", state: state({}, {agenda: {items: [ev("a1", "Conference", "2026-10-12", null, null, {d2: "2026-10-14"})], notes: [{id: "n1", t: "Parking moved", ts: "2026-10-10T15:00:00.000Z"}]}})});
  h.click("tab", {page: "agenda"});
  for (const view of ["d", "w", "m"]) { h.click("agview", {view}); assert.doesNotMatch(h.html(), /class="(?:[^"]* )?mono\b/, view); }
  assert.ok(rules.some(([sel, sets]) => sel === ":is(.agsheet, .agusual, .agreq) .mono" && /font-size: 12px/.test(sets)));
});

test("no style is left for a name of Agenda's that no screen uses", () => {
  const code = fs.readdirSync(ROOT).filter(f => /\.js$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  const names = new Set(rules.flatMap(([sel]) => [...sel.matchAll(/\.((?:ag|kal|rq)[\w-]*)/g)].map(m => m[1])));
  assert.deepEqual([...names].filter(n => !new RegExp(`(?<![\\w-])${n}(?![\\w-])`).test(code)), []);
});

// ---- The event sheet --------------------------------------------------------------------------
test("+ Add: a sheet on the chosen day, 9 to 10; it needs a name and an end after its start; Undo takes it back", () => {
  const h = agenda("2026-10-27");
  // It says Add, not Event: the sheet makes a to-do too.
  assert.match(h.html(), /<button class="ag-add" data-action="agnew"><svg class="ic" aria-hidden="true"><use href="#i-plus"\/><\/svg>Add<\/button>/);
  h.click("agday", {day: "2026-10-29"});
  h.click("agnew");
  assert.match(h.html(), /role="dialog" aria-modal="true" aria-label="New event"/);
  assert.deepEqual(h.val("[agSheet.d, agSheet.s, agSheet.e, agSheet.allDay, agSheet.rep]"), ["2026-10-29", "09:00", "10:00", false, null]);
  h.click("agsave");
  assert.match(h.html(), /Give it a name first\./);
  h.fire("input", {dataset: {ag: "t"}, value: "Dentist"});
  h.run(`agSheet.s = "15:00"; agSheet.e = "14:00"`);
  h.click("agsave");
  assert.match(h.html(), /It ends before it starts\./);
  h.run(`agSheet.e = "16:00"`);
  h.click("agsave");
  assert.equal(h.val("agSheet"), null);
  assert.deepEqual(h.saved().agenda.items.map(x => [x.t, x.d, x.s, x.e]), [["Dentist", "2026-10-29", "15:00", "16:00"]]);
  assert.match(h.html(), /Dentist added/);
  h.click("undo");
  assert.deepEqual(h.saved().agenda.items, []);
});

test("All day hides the times, Ends another day asks for the last day, Repeats picks how often", () => {
  const h = agenda("2026-10-27");
  h.click("agnew");
  h.run(`agSheet.t = "Florida"; agSheet.d = "2026-11-13"`);
  h.click("agallday");
  assert.doesNotMatch(h.html(), /data-ag="s"/);
  h.click("agmulti");
  assert.equal(h.val("agSheet.d2"), "2026-11-14");
  assert.match(h.html(), /<label class="lbl mono">Last day<input type="date" value="2026-11-14" data-ag="d2">/);
  h.run(`agSheet.d2 = "2026-11-12"`);
  h.click("agsave");
  assert.match(h.html(), /The last day is before the first\./);
  h.run(`agSheet.d2 = "2026-11-17"`);
  h.click("agrep", {rep: "y"});
  assert.match(h.html(), /data-action="agrep" data-rep="y" aria-pressed="true">Yearly/);
  h.click("agsave");
  assert.deepEqual(h.saved().agenda.items.map(x => [x.t, x.d, x.d2, x.s, x.rep]), [["Florida", "2026-11-13", "2026-11-17", null, "y"]]);
});

test("Edit and delete with Undo; an event from a file says so", () => {
  const h = agenda("2026-10-27", [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30", {uid: "x1"})]);
  h.click("agopen", {id: "a1"});
  assert.match(h.html(), /aria-label="Edit event"/);
  assert.match(h.html(), /From a calendar file\. Adding that file again updates it\./);
  h.run(`agSheet.t = "Dentist cleaning"`);
  h.click("agsave");
  assert.equal(h.saved().agenda.items[0].t, "Dentist cleaning");
  assert.match(h.html(), /Changes saved/);
  h.click("agopen", {id: "a1"});
  h.click("agdelete");
  assert.deepEqual(h.saved().agenda.items, []);
  assert.match(h.html(), /Event deleted/);
  h.click("undo");
  assert.equal(h.saved().agenda.items[0].t, "Dentist cleaning");
});

// ---- Your usual week and Add from file ------------------------------------------------------
test("your usual week: change Thursday's half day, add and remove a block, refuse one that ends before it starts", () => {
  const h = agenda("2026-10-27");
  h.click("agusual");
  let html = h.html();
  assert.match(html, /aria-label="Your usual week"/);
  assert.match(html, /<b>Thursday<\/b>[^]*?value="Work"[^]*?value="08:00"[^]*?value="12:00"[^]*?value="Half day"[^]*?value="12:00"[^]*?value="17:00"/);
  h.fire("input", {dataset: {agu: "b", day: "4", i: "1"}, value: "16:00"});
  h.click("agblockadd", {day: "6"});
  assert.deepEqual(h.val("agUsual.days[6]"), [{a: "08:00", b: "17:00", t: "Work"}]);
  h.click("agblockdel", {day: "6", i: "0"});
  assert.deepEqual(h.val("agUsual.days[6]"), []);
  h.click("agusualsave");
  assert.equal(h.val("agUsual"), null);
  assert.equal(h.saved().agenda.usual.days["4"][1].b, "16:00");
  assert.match(h.html(), /Usual week saved/);
  assert.deepEqual(h.val(`agDay("2026-10-29").filter(r => r.k === "work").map(r => r.to)`), ["12:00", "16:00"]);
  h.click("agusual");
  h.fire("input", {dataset: {agu: "b", day: "1", i: "0"}, value: "07:00"});
  h.click("agusualsave");
  assert.match(h.html(), /Each block needs to end after it starts\./);
  assert.notEqual(h.val("agUsual"), null);
});

test("Add from file: on the page, a file's events land with Undo, a call file goes to Call, a bad file says why", () => {
  const h = agenda("2026-10-27");
  assert.match(h.html(), /data-action="agfilepick"/);
  assert.match(h.html(), /<input type="file" id="agfile" hidden>/);
  h.ctx.__src = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:x1", "SUMMARY:Journal club", "DTSTART:20261104T120000", "DTEND:20261104T130000",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  h.run(`agImportText(__src, "invite.ics"); render()`);
  assert.match(h.html(), /Added 1 event/);
  assert.equal(h.saved().agenda.items[0].t, "Journal club");
  h.click("undo");
  assert.deepEqual(h.saved().agenda.items, []);
  h.ctx.__src = sample;
  h.run(`agImportText(__src, "GI-Call-Block5.ics"); render()`);
  assert.match(h.html(), /Imported \d+ call shifts/);
  h.ctx.__src = "hello";
  h.run(`agImportText(__src, "notes.txt"); render()`);
  assert.match(h.html(), /<div class="err" role="alert">That file isn't a calendar\. Pick an \.ics file\.<\/div>/);
});

// ---- Week's Next line ------------------------------------------------------------------------
test("Week's Next line: your next event this week, opening Agenda on its day; none, no line; never for fellows", () => {
  const items = [ev("a1", "Dentist", "2026-10-29", "16:30", "17:30")];
  const h = load({today: "2026-10-27", state: state({}, {agenda: {items}})});
  assert.match(h.html(), /<button class="card agnext" data-action="agshow" data-day="2026-10-29"><span class="mono">Next<\/span><b>Dentist<\/b><span class="mono">Thu 29 Oct · 16:30<\/span>/);
  h.click("agshow", {day: "2026-10-29"});
  assert.deepEqual(h.val("[route.page, agSel, agView]"), ["agenda", "2026-10-29", "d"]);
  const soon = load({today: "2026-10-28", state: state({}, {agenda: {items}})});
  assert.match(soon.html(), /<span class="mono">Tomorrow · 16:30<\/span>/);
  assert.doesNotMatch(load({today: "2026-10-27"}).html(), /agnext/);
  const fel = load({today: "2026-10-27", edition: "fellows", state: state({}, {setup: {d: "2026-10-01"}, agenda: {items}})});
  assert.doesNotMatch(fel.html(), /agnext/);
});
