"use strict";
// Guides: the guideline library (guides.json, built outside this repository),
// search, this block's topics, what's new, and the tab itself.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {load, state, ROOT} = require("./harness");

const FILE = path.join(ROOT, "guides.json");
const LIB = JSON.parse(fs.readFileSync(FILE, "utf8"));
// A phone with the library loaded, on the Guides tab unless told otherwise.
function phone(today = "2026-10-08", st, page = "guides") {
  const h = load({today, state: st});
  h.run(`guidesAccept(${JSON.stringify(LIB)}); guidesRedraw();`);
  if (page) h.click("tab", {page});
  return h;
}
const ids = (h, expr) => h.val(`${expr}.map(t => t.id)`);
// Unfolds the section a topic sits in.
const unfold = (h, id) => h.click("guidessec", {id: LIB.topics.find(t => t.id === id).s});

// ---- The file -----------------------------------------------------------------------------
test("the library file: shape, links and years", () => {
  assert.equal(LIB.v, 1);
  assert.match(LIB.checked, /^\d{4}-\d{2}-\d{2}$/);
  const secs = new Set(LIB.sections.map(s => s.id));
  assert.equal(secs.size, LIB.sections.length);
  const seen = new Set();
  for (const t of LIB.topics) {
    assert.ok(!seen.has(t.id), "duplicate id " + t.id); seen.add(t.id);
    assert.ok(secs.has(t.s), t.id + " section");
    assert.ok(t.n && t.k !== undefined, t.id);
    if (t.id !== "biopsy") assert.ok(t.p.length >= 1, t.id + " has no lead guideline");
    const keys = new Set();
    for (const d of t.p.concat(t.a)) {
      assert.match(d.u, /^https:\/\//, t.id + " " + d.t);
      assert.ok(d.y >= 1985 && d.y <= 2027, t.id + " year " + d.y);
      assert.ok(d.w && d.t, t.id);
      assert.ok(!keys.has(d.k), t.id + " lists " + d.t + " twice"); keys.add(d.k);
    }
    for (const c of t.c) assert.match(c.u, /^https:\/\//, t.id + " " + c.t);
  }
  assert.ok(LIB.topics.length >= 113, "the library has at least 113 topics");
  assert.ok(fs.statSync(FILE).size < 150 * 1024, "guides.json stays small");
});

test("every title is written out: no cut-off titles, em-dashes or Elentra", () => {
  const text = LIB.topics.flatMap(t => [t.n, t.note, ...t.p.concat(t.a).map(d => d.t), ...t.c.map(c => c.t)]);
  assert.deepEqual(text.filter(s => /[…—]|elentra/i.test(s)), []);
});

test("European society guidelines are held back; none leads a topic", () => {
  const eu = /^(ECCO|EASL|ESGE|ESPEN|BSG|UEG|ESNM)\b/;
  assert.deepEqual(LIB.topics.flatMap(t => t.p.concat(t.a)).filter(d => eu.test(d.w)).map(d => d.w + " " + d.t), []);
});

test("Canadian guidance leads where it is current", () => {
  const lead = id => LIB.topics.find(t => t.id === id).p[0];
  for (const id of ["eoe", "dyspepsia", "h-pylori", "ibs", "chronic-diarrhea", "upper-gi-bleeding", "antithrombotics", "masld", "hbv", "hcv", "lynch", "crc-screening", "crc-family-history"])
    assert.ok(lead(id).ca, id + " should lead with Canadian guidance");
  assert.equal(lead("diverticulitis").w, "ACG");
  assert.equal(lead("diverticulitis").y, 2026);
});

test("chapters, rotations and biopsy links all point at real things", () => {
  const h = load({today: "2026-10-08"});
  const chapters = new Set(Object.keys(h.val("STUDY_CH")).map(Number));
  const fams = new Set(Object.values(h.val("BLOCK_FAMILY")));
  const biopsy = new Set(h.val("BIOPSY_DATA.map(d => d.title)"));
  for (const t of LIB.topics) {
    for (const c of t.ch) assert.ok(chapters.has(c), t.id + " chapter " + c);
    for (const f of t.fam) assert.ok(fams.has(f), t.id + " rotation " + f);
    for (const b of t.bx) assert.ok(biopsy.has(b), t.id + " biopsy " + b);
  }
});

// ---- Search ----------------------------------------------------------------------------------
test("search: names first, then aliases, societies and titles", () => {
  const h = phone();
  const first = q => ids(h, `guidesSearch(Guides.data.topics, ${JSON.stringify(q)})`)[0];
  assert.equal(first("diverticulitis"), "diverticulitis");
  assert.equal(first("c diff"), "c-difficile");
  assert.equal(first("H. pylori"), "h-pylori");
  assert.equal(first("pylori"), "h-pylori");
  assert.equal(first("SBP"), "ascites");
  assert.equal(first("fidaxomicin"), "c-difficile");
  const crohn = ids(h, `guidesSearch(Guides.data.topics, "Crohn's")`);
  assert.equal(crohn[0], "crohns");
  assert.ok(crohn.includes("perianal-crohns") && crohn.includes("postop-crohns"));
  const baveno = ids(h, `guidesSearch(Guides.data.topics, "baveno")`);
  assert.ok(baveno.includes("variceal-bleeding") && baveno.includes("varices-prophylaxis"));
  const acg = ids(h, `guidesSearch(Guides.data.topics, "ACG 2026")`);
  assert.ok(acg.includes("diverticulitis") && acg.includes("hepatic-encephalopathy"));
  assert.deepEqual(ids(h, `guidesSearch(Guides.data.topics, "zzzz")`), []);
});

// ---- This block -------------------------------------------------------------------------------
test("this block: the reading's topics first, then the rotation's", () => {
  const h = phone();
  const b4 = ids(h, "guidesForBlock(Guides.data.topics, 4)");
  for (const id of ["achalasia", "esophageal-testing", "gastroparesis", "nutrition-support", "short-bowel", "peg"]) assert.ok(b4.includes(id), "block 4 " + id);
  assert.ok(b4.indexOf("achalasia") < b4.indexOf("ibs"), "reading before rotation");
});
// The bookmark at a chapter's first page as of a day.
const reads = log => state({}, {study: {log, q: {}, pauses: []}});
const START = (() => { const h = load({today: "2026-12-22"}); return id => h.val(`studyItemStart(STUDY_BY_ID.${id})`); })();
// The topics under "This block's reading" on the block's chip.
function blockReading(h) {
  h.click("guideschip", {chip: "block"});
  const html = h.html(), i = html.indexOf("This block's reading");
  return i < 0 ? null : [...html.slice(i, html.indexOf('class="bgrp"', i)).matchAll(/id="g-([^"]+)"/g)].map(m => m[1]);
}
test("this block's reading is what your bookmark reaches in it, not the first plan's chapters", () => {
  // Block 7 (17 Dec to 13 Jan), with the bookmark at the first IBD chapter. The first plan had chapters 19 to 22 here.
  const got = blockReading(phone("2026-12-22", reads({"2026-12-16": START("c15")})));
  for (const id of ["uc", "c-difficile", "acute-pancreatitis"]) assert.ok(got.includes(id), "reads " + id);
  for (const id of ["ibs", "constipation", "hemorrhoids", "crc-screening"]) assert.ok(!got.includes(id), "doesn't reach " + id);
});
test("a chapter read earlier in the block still counts, and one read before it doesn't", () => {
  const got = blockReading(phone("2027-01-12", reads({"2026-12-16": START("c8"), "2026-12-20": START("c9"), "2027-01-11": START("c37")})));
  for (const id of ["celiac", "uc", "acute-pancreatitis"]) assert.ok(got.includes(id), "chapters 8 to 37: " + id);
  const later = blockReading(phone("2027-01-12", reads({"2026-12-16": START("c9"), "2027-01-11": START("c37")})));
  assert.ok(!later.includes("celiac"), "chapter 8 was read before this block");
});
test("with the book read before this block, it's the rotation's topics alone", () => {
  assert.equal(blockReading(phone("2026-12-22", reads({"2026-12-10": 460}))), null);
});
test("a topic's chapter says when your bookmark gets there, or that it's read", () => {
  const line = st => { const h = phone("2026-12-22", st); h.click("guidestoggle", {id: "diverticulitis"}); return /Mayo ch\. 18 · Intestinal Infections · pp\. 207–220[^<]*/.exec(h.html())[0]; };
  assert.match(line(reads({"2026-12-16": START("c15")})), / · comes up in Jan$/);
  assert.match(line(reads({"2026-12-16": START("c18") + 5})), / · comes up in Dec$/, "part read: its next page");
  assert.match(line(reads({"2026-12-16": START("c37")})), / · read$/);
});

// ---- New ------------------------------------------------------------------------------------------
test("new: published online in the last 30 days, newest first", () => {
  const h = phone("2026-10-08");
  const news = h.val("guidesNews(Guides.data.topics, getToday()).map(n => [n.d, n.k])");
  const keys = news.map(n => n[1]);
  assert.ok(keys.includes("42831646"), "ACG cirrhosis preventive care, Oct 5");
  assert.ok(keys.includes("42814045"), "serrated polyposis, Sep 30");
  assert.ok(news.every(n => n[0] >= "2026-09-08" && n[0] <= "2026-10-08"));
  assert.deepEqual(news.map(n => n[0]), news.map(n => n[0]).slice().sort().reverse());
  assert.equal(new Set(keys).size, keys.length);
});

// ---- The tab ------------------------------------------------------------------------------------
test("before the library loads, the tab says so and Biopsy still works", () => {
  const h = load({today: "2026-10-08"});
  h.click("tab", {page: "guides"});
  assert.match(h.html(), /<h1 class="title">Guides<\/h1>/);
  assert.match(h.html(), /Loading the guideline library|downloads the first time/);
  h.click("guidestab", {tab: "b"});
  assert.match(h.html(), /Open the full Manitoba guideline/);
});

test("the tab: white-light monitor, new, search, chips and every topic", () => {
  const h = phone();
  const html = h.html();
  assert.match(html, new RegExp(`${LIB.topics.length} topics · Canadian first`));
  assert.match(html, /class="monitor guidemon"/);
  assert.match(html, /Checked [A-Z][a-z]{2} \d{1,2}</);
  assert.match(html, /New · last 30 days/);
  assert.match(html, /id="guidesq"/);
  assert.match(html, /data-chip="block">.*Block 4 · Motility/);
  assert.match(html, /class="nv on" data-action="tab" data-page="guides"/);
});

test("search sits right under the tabs on Guidelines, Trials and IBD drugs, before the chart and the New list", () => {
  const h = phone();
  const order = (html, ...marks) => {
    const at = marks.map(m => html.indexOf(m));
    assert.ok(at.every(i => i >= 0), "all present: " + marks.filter((m, i) => at[i] < 0).join(", "));
    assert.deepEqual(at.slice().sort((a, b) => a - b), at, "in order: " + marks.join(" < "));
  };
  order(h.html(), 'class="segtabs four"', 'id="guidesq"', 'class="monitor guidemon"', "New · last 30 days");
  h.click("guidestab", {tab: "t"});
  order(h.html(), 'class="segtabs four"', 'id="trialsq"', 'class="monitor guidemon ltmon');
  h.click("guidestab", {tab: "d"});
  order(h.html(), 'class="segtabs four"', 'id="ibdq"', 'class="monitor guidemon ibdmon', 'id="ibd-prep"');
});

test("the list opens on this block's topics, then every section folded to one row", () => {
  const h = phone();
  let html = h.html();
  const n = h.val("guidesForBlock(Guides.data.topics, 4).length");
  assert.ok(n > 6, "this block has more than six topics");
  assert.match(html, /<span class="mono">Block 4 · Motility\/Nutrition<\/span><span class="mono n">\d+<\/span>/);
  assert.equal((html.match(/class="gt"/g) || []).length, 6);
  assert.match(html, new RegExp(`data-action="guideschip" data-chip="block">${n - 6} more for this block`));
  assert.match(html, new RegExp(`Every topic</span><span class="mono n">${LIB.topics.length}</span>`));
  assert.equal((html.match(/class="gsec"/g) || []).length, LIB.sections.length);
  // A section unfolds in place, and folds again.
  const liver = LIB.topics.filter(t => t.s === "liver").length;
  h.click("guidessec", {id: "liver"});
  html = h.html();
  assert.match(html, /class="gsec open" data-action="guidessec" data-id="liver" aria-expanded="true"/);
  assert.equal((html.match(/class="gt"/g) || []).length, 6 + liver);
  h.click("guidessec", {id: "liver"});
  assert.equal((h.html().match(/class="gt"/g) || []).length, 6);
  // The block's own copies carry their own ids, so a topic is never on the page twice under one id.
  assert.doesNotMatch(h.html(), /(id="g-[^"]+")[\s\S]*/);
});

test("a topic opens to its links, chapter and note; links open the publisher's page", () => {
  const h = phone();
  h.click("guidestoggle", {id: "diverticulitis"});
  // Opening a topic unfolds its section.
  const art = h.html().slice(h.html().indexOf('id="g-diverticulitis"'));
  const body = art.slice(0, art.indexOf("</article>"));
  assert.match(body, /class="glink" href="https:\/\/doi\.org\/[^"]+" target="_blank" rel="noopener"><span class="who mono">ACG<span class="yr">2026<\/span>/);
  assert.match(body, /Also/);
  assert.match(body, /ASCRS<span class="yr">2026/);
  assert.match(body, /Mayo ch\. 18 · Intestinal Infections · pp\. 207–220 · comes up in Nov/);
  h.click("guidestoggle", {id: "diverticulitis"});
  assert.doesNotMatch(h.html(), /<button class="gt-head"[^>]*aria-expanded="true"/);
});

test("a topic's row shows its lead guideline's own society and year", () => {
  const h = phone();
  unfold(h, "barretts"); unfold(h, "diverticulitis");
  assert.match(h.html(), /id="g-barretts"><button[^>]*>.*?<span class="gt-lead mono">ACG 2022<span class="more">\+1<\/span><\/span>/);
  assert.match(h.html(), /id="g-diverticulitis"><button[^>]*>.*?<span class="gt-lead mono">ACG 2026<\/span>/);
});

test("Canadian leads are marked CA; old leads warn", () => {
  const h = phone();
  h.click("guidestoggle", {id: "h-pylori"});
  h.click("guidestoggle", {id: "foreign-body"});
  const html = h.html();
  assert.match(html, /<span class="catag mono">CA<\/span>/);
  assert.match(html, /The lead guideline is 10 or more years old/);
});

test("chips: a section, this block, then all", () => {
  const h = phone();
  h.click("guideschip", {chip: "liver"});
  assert.equal((h.html().match(/class="gt"/g) || []).length, LIB.topics.filter(t => t.s === "liver").length);
  assert.doesNotMatch(h.html(), /New · last 30 days/);
  h.click("guideschip", {chip: "block"});
  assert.match(h.html(), /This block's reading/);
  assert.match(h.html(), /On Motility\/Nutrition/);
  h.click("guideschip", {chip: "all"});
  assert.equal((h.html().match(/class="gsec"/g) || []).length, LIB.sections.length);
});

test("search from the box ranks the list flat, with each topic's section", () => {
  const h = phone();
  h.run(`guidesTerm = "diverticulitis"; render();`);
  assert.match(h.html(), /id="g-diverticulitis"><button class="gt-head"[^>]*aria-expanded="true"/);
  h.run(`guidesTerm = "baveno"; render();`);
  assert.match(h.html(), /found across Guides/);
  assert.match(h.html(), /<span class="gt-sec mono">Bleeding<\/span>/);
  h.click("guidesclear");
  assert.equal(h.val("guidesTerm"), "");
});

test("pins: saved, shown first as a chip, kept in the backup", () => {
  const h = phone();
  h.click("guidespin", {id: "ascites"});
  assert.deepEqual(h.saved().guides.pins, ["ascites"]);
  assert.match(h.html(), /data-chip="pins">.*Pinned 1/);
  h.click("guideschip", {chip: "pins"});
  assert.equal((h.html().match(/class="gt( open)?"/g) || []).length, 1);
  const backup = h.run("Store.exportJSON()");
  const h2 = phone();
  assert.equal(h2.run(`Store.importJSON(${JSON.stringify(backup)}).ok`), true);
  assert.deepEqual(h2.saved().guides.pins, ["ascites"]);
  h.click("guidespin", {id: "ascites"});
  assert.deepEqual(h.saved().guides.pins, []);
});

test("an old backup without Guides still imports", () => {
  const h = phone("2026-10-08", state(), null);
  assert.deepEqual(h.val("Store.state.guides"), {pins: [], seen: []});
  assert.equal(h.run(`Store.importJSON(JSON.stringify({v: 1, obs: {}, lines: {}}))`).ok, true);
  assert.deepEqual(h.val("Store.state.guides"), {pins: [], seen: []});
});

test("the bar's dot shows new guidelines until Guides is opened; the list keeps its dots for that visit", () => {
  const h = phone("2026-10-08", undefined, "week");
  // The weekly watch's trials light it too, until Trials is opened (trials.test.js).
  h.run("Store.markGuidesSeen(trialsWatch(Guides.data).map(trialsWatchKey)); render();");
  assert.match(h.html(), /data-page="guides">.*class="nvdot"/);
  h.click("tab", {page: "guides"});
  assert.ok(h.saved().guides.seen.includes("42831646"));
  assert.match(h.html(), /class="gdot"/);
  h.click("guidestoggle", {id: "cirrhosis-care"});
  assert.match(h.html(), /class="gdot"/);
  h.click("tab", {page: "week"});
  assert.doesNotMatch(h.html(), /class="nvdot"/);
  h.click("tab", {page: "guides"});
  assert.doesNotMatch(h.html(), /class="gdot"/);
});

test("a new guideline opens its topic; a biopsy link opens the protocol", () => {
  const h = phone();
  h.click("guidesopen", {id: "polyposis"});
  assert.match(h.html(), /id="g-polyposis"><button class="gt-head" data-action="guidestoggle" data-id="polyposis" aria-expanded="true"/);
  h.click("guidestoggle", {id: "celiac"});
  assert.match(h.html(), /data-action="guidesbx" data-q="Celiac disease"/);
  h.click("guidesbx", {q: "Celiac disease"});
  assert.match(h.html(), /id="biopsyq"[^>]*value="Celiac disease"/);
  assert.match(h.html(), /1 of 16 shown/);
});

test("the old Biopsy link lands on Guides' Biopsy view", () => {
  const h = phone("2026-10-08", undefined, null);
  h.click("tab", {page: "biopsy"});
  assert.match(h.html(), /<h1 class="title">Guides<\/h1>/);
  assert.match(h.html(), /Open the full Manitoba guideline/);
});

test("Study links tonight's reading to its guidelines", () => {
  const h = phone("2026-10-07", undefined, "study");
  assert.equal(h.val("studyState().t.kind"), "read");
  // Folded to a row with how many there are, until it's tapped.
  assert.match(h.html(), /<span>Guidelines for this reading<\/span><em>\d+<\/em>/);
  assert.doesNotMatch(h.html(), /data-action="guidesopen"/);
  h.click("quizfold", {k: "guides"});
  const id = h.html().match(/data-action="guidesopen" data-id="([^"]+)"/)[1];
  h.click("guidesopen", {id});
  assert.match(h.html(), /<h1 class="title">Guides<\/h1>/);
  assert.match(h.html(), new RegExp(`id="g-${id}"><button class="gt-head"[^>]*aria-expanded="true"`));
});
