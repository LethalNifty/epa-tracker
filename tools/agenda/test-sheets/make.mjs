// Draws the made-up sheets the test set gives Claude to read (TELL_SHEET and
// TELL_SHIFTS in ../tell-tests.mjs): each site's call sheet and the ICU
// schedule as a page in the real layout, then a picture of it from headless
// Chrome, beside this file. Placeholder names only. Name some to draw only those.
//   node tools/agenda/test-sheets/make.mjs [hsc] [stb] [icu]
import {spawnSync} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {TELL_SHEET, TELL_SHIFTS, SHEET_STATS} from "../tell-tests.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROMES = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"];
const CHROME = CHROMES.find(p => p && fs.existsSync(p));
if (!CHROME) { console.error("Chrome not found; set CHROME to its path"); process.exit(1); }

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SITES = {hsc: {name: "Health Sciences Centre", light: "#f8cbad", dark: "#c55a11", height: 835},
  stb: {name: "St. Boniface Hospital", light: "#c5e0b4", dark: "#548235", height: 875}};
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
// Names as the sheets write them, a note after the name it belongs to: "Brook (No call 1200-1700) / Casey".
function cell(names, d, site) {
  return (Array.isArray(names) ? names : names ? [names] : []).map(n => {
    const note = TELL_SHEET.notes.find(x => x.d === d && x.site === site && x.who === n);
    return esc(n) + (note ? ` (${esc(note.t)})` : "");
  }).join(" / ");
}
function page(site) {
  const s = SITES[site], stb = site === "stb";
  const rows = TELL_SHEET.days.map(x => {
    const dd = new Date(x.d + "T12:00:00Z"), wd = dd.getUTCDay(), off = wd === 0 || wd === 6 || SHEET_STATS.includes(x.d), t = x[site];
    return `<tr${off ? ` class="off"` : ""}><td class="date">${WD[wd]} ${MON[dd.getUTCMonth()]} ${dd.getUTCDate()}</td>` +
      `<td>${cell(t.day.fellows, x.d, site)}</td><td>${cell(t.day.res, x.d, site)}</td><td>${cell(t.day.att, x.d, site)}</td>` +
      (stb ? `<td>${cell(t.day.tpn || [], x.d, site)}</td>` : "") +
      `<td class="split">${cell(t.night.fellow, x.d, site)}</td><td>${cell(t.night.res, x.d, site)}</td><td>${cell(t.night.att, x.d, site)}</td></tr>`;
  }).join("\n");
  const foot = !stb ? "" : `<div class="foot"><p>${TELL_SHEET.people.map(p => esc(p.full)).join(" &middot; ")}</p>` +
    TELL_SHEET.rules.filter(r => r.site === site).map(r => `<p><b>${esc(r.t)}</b></p>`).join("") + `</div>`;
  return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:18px 20px;font:13px Arial,Helvetica,sans-serif;color:#000;background:#fff}
h1{font-size:17px;margin:0 0 2px}h2{font-size:13px;font-weight:normal;margin:0 0 10px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #555;padding:3px 6px;height:18px;text-align:left}
th{background:${s.light};font-size:12px}th.grp{background:${s.dark};color:#fff;text-align:center}
tr.off td{background:#e2e2e2}td.date{white-space:nowrap;font-weight:bold}.split{border-left:3px solid #000}
.foot{margin-top:10px;font-size:12px}.foot p{margin:3px 0}
</style>
<h1>${s.name}: GI Call Schedule</h1>
<h2>Block 7, Thursday December 17, 2026 to Wednesday January 13, 2027</h2>
<table><tr><th rowspan="2">Date</th><th class="grp" colspan="${stb ? 4 : 3}">Day 0800-1700</th><th class="grp split" colspan="3">Overnight 1700-0800</th></tr>
<tr><th>1st Call Fellow(s)</th><th>Junior Resident(s)</th><th>Attending</th>${stb ? "<th>TPN Consults</th>" : ""}<th class="split">Fellow</th><th>Junior Resident</th><th>Attending</th></tr>
${rows}</table>${foot}`;
}

// The ICU schedule: the people by role at the top, then each week Monday to
// Sunday, with a row for each day shift, night shift and day off (every row
// carrying its hours, as the real one does), then the attendings and POAP.
// Days outside the period are grey.
const ICU_ROWS = [["DAY 0800-1700", "day", 4], ["NIGHT 1600-0800", "night", 3], ["DAYS OFF", "off", 2]];
const ICU_ONE = [["ATTENDING A", "attA"], ["ATTENDING B", "attB"], ["POAP", "poap"]];
const ICU_HEIGHT = 1600;
const WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
function icuPage() {
  const S = TELL_SHIFTS, byDay = new Map(S.days.map(x => [x.d, x]));
  const iso = t => new Date(t).toISOString().slice(0, 10), mon0 = new Date(S.from + "T12:00:00Z");
  mon0.setUTCDate(mon0.getUTCDate() - (mon0.getUTCDay() + 6) % 7);
  const weeks = [];
  for (let m = mon0.getTime(); iso(m) <= S.to; m += 7 * 864e5) weeks.push(Array.from({length: 7}, (_, k) => iso(m + k * 864e5)));
  const dd = d => { const x = new Date(d + "T12:00:00Z"); return `${x.getUTCDate()}-${MON[x.getUTCMonth()]}`; };
  const cells = (week, f) => week.map(d => byDay.has(d) ? `<td>${esc(f(byDay.get(d)) || "")}</td>` : `<td class="out"></td>`).join("");
  const block = week => `<table class="wk"><tr><th class="lab"></th>${WEEKDAYS.map(n => `<th>${n}</th>`).join("")}</tr>` +
    `<tr><th class="lab"></th>${week.map(d => `<th class="dt">${dd(d)}</th>`).join("")}</tr>` +
    ICU_ROWS.flatMap(([lab, key, n]) => Array.from({length: n}, (_, i) =>
      `<tr class="${key}"><td class="lab">${lab}</td>${cells(week, x => x[key][i])}</tr>`)).join("") +
    ICU_ONE.map(([lab, key]) => `<tr class="one"><td class="lab">${lab}</td>${cells(week, x => x[key])}</tr>`).join("") + `</table>`;
  const people = `<table class="ppl"><tr>${S.people.map(p => `<th>${esc(p.role)}</th>`).join("")}</tr>` +
    `<tr>${S.people.map(p => `<td>${p.names.map(esc).join("<br>")}</td>`).join("")}</tr></table>`;
  return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:14px 18px;font:12px Arial,Helvetica,sans-serif;color:#000;background:#fff}
.top{display:flex;gap:28px;align-items:flex-start;margin-bottom:10px}.title{font-weight:bold;font-size:14px;line-height:1.45}
.title i{font-weight:normal;font-size:12px}table{border-collapse:collapse}td,th{border:1px solid #666;padding:2px 5px;height:15px}
.ppl th{background:#d9e1f2;text-align:left}.ppl td{vertical-align:top}
.wk{width:100%;margin-bottom:8px;table-layout:fixed}.wk th{background:#d9e1f2;font-size:11px}.wk th.dt{background:#eef2f9}
.wk td{text-align:center}.wk .lab{width:118px;text-align:left;font-weight:bold;font-size:11px;background:#f2f2f2}
tr.night td{background:#e7e6f7}tr.off td{background:#fff2cc}tr.one td{background:#e2efda}.wk td.out{background:#bfbfbf}
</style>
<div class="top"><div class="title">${esc(S.unit.site)}<br>${esc(S.unit.name)}<br>${esc(S.unit.period)}<br><i>Revised Dec 12, 2026</i></div>${people}</div>
${weeks.map(block).join("\n")}`;
}

const PAGES = [...TELL_SHEET.files.map(({site, repo}) => ({name: site, repo, height: SITES[site].height, html: () => page(site)})),
  {name: "icu", repo: TELL_SHIFTS.repo, height: ICU_HEIGHT, html: icuPage}];
const pick = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gi-sheets-"));
try {
  for (const {name, repo, height, html: draw} of PAGES.filter(x => !pick.length || pick.includes(x.name))) {
    const html = path.join(tmp, name + ".html"), out = path.join(HERE, path.basename(repo));
    fs.writeFileSync(html, draw());
    fs.rmSync(out, {force: true});
    spawnSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${path.join(tmp, "profile")}`,
      `--screenshot=${out}`, `--window-size=1100,${height}`, pathToFileURL(html).href], {stdio: "ignore", timeout: 60000});
    if (!fs.existsSync(out)) throw new Error("Chrome didn't draw the " + name + " sheet");
    console.log("drew " + path.relative(process.cwd(), out));
  }
} finally { fs.rmSync(tmp, {recursive: true, force: true}); }
