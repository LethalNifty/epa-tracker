"use strict";
// One search in Guides: the Guidelines box also finds landmark trials, IBD
// drugs, biopsy protocols and the phone's own pearls, grouped, best kind first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {load, state, ROOT} = require("./harness");

const LIB = JSON.parse(fs.readFileSync(path.join(ROOT, "guides.json"), "utf8"));
const PEARLS = [{id: "pa1", d: "2026-10-09", t: "Vedolizumab is gut selective, so no PML signal.", who: "Brook", topic: "", sent: null, ts: "2026-10-09T15:00:00Z"}];
function phone() {
  const h = load({today: "2026-10-12", state: state({}, {pearls: PEARLS})});
  h.run(`guidesAccept(${JSON.stringify(LIB)}); guidesRedraw();`);
  h.click("tab", {page: "guides"});
  return h;
}
const search = (h, q) => { h.run(`guidesTerm = ${JSON.stringify(q)}; render();`); return h.html(); };

test("one box finds every kind, with a count for each", () => {
  const h = phone(), html = search(h, "vedolizumab");
  const chips = html.slice(html.indexOf('class="bcats gfind"'), html.indexOf("</div>", html.indexOf('class="bcats gfind"')));
  assert.match(chips, /data-tab="g"[^>]*>[\s\S]*?Guidelines <b>\d+<\/b>/);
  assert.match(chips, /data-tab="t"[^>]*>[\s\S]*?Trials <b>[1-9]\d*<\/b>/);
  assert.match(chips, /data-tab="d"[^>]*>[\s\S]*?IBD drugs <b>[1-9]\d*<\/b>/);
  assert.match(chips, /data-tab="b" disabled[^>]*>[\s\S]*?Biopsy <b>0<\/b>/);
  assert.match(chips, /data-tab="p"[^>]*>[\s\S]*?Pearls <b>1<\/b>/);
  // Each kind opens where it lives.
  assert.match(html, /data-action="guidesdopen" data-id="vedolizumab"/);
  assert.match(html, /data-action="guidestropen" data-id="varsity"/);
  assert.match(html, /data-action="pearledit" data-id="pa1"/);
  assert.match(html, /<mark>Vedolizumab<\/mark>/);
  // The topic chips step aside while searching.
  assert.doesNotMatch(html, /class="bcats gcats"/);
});

test("the kind that matches best comes first", () => {
  const h = phone(), html = search(h, "vedolizumab");
  assert.ok(html.indexOf('data-action="guidesdopen" data-id="vedolizumab"') < html.indexOf('class="gt"'), "the drug leads the guideline topics");
  // A topic leads the drug cards that only mention it.
  const html2 = search(h, "diverticulitis"), topic = html2.indexOf('id="g-diverticulitis"');
  assert.ok(topic > 0 && topic < html2.indexOf('data-action="guidesdopen"'), "the topic leads the drugs that mention it");
  // A topic no drug card mentions brings up none of them.
  const html3 = search(h, "achalasia");
  assert.ok(html3.indexOf('id="g-achalasia"') > 0);
  assert.doesNotMatch(html3, /data-action="guidesdopen"/);
});

test("a count jumps to that part of Guides with the search carried over", () => {
  const h = phone();
  search(h, "vedolizumab");
  h.click("guidesfind", {tab: "d"});
  assert.equal(h.val("guidesTab"), "d");
  assert.equal(h.val("ibdTerm"), "vedolizumab");
  h.run(`guidesTab = "g"; render();`);
  h.click("guidesfind", {tab: "t"});
  assert.equal(h.val("guidesTab"), "t");
  assert.equal(h.val("trialsTerm"), "vedolizumab");
  h.run(`guidesTab = "g"; guidesTerm = "celiac"; render();`);
  h.click("guidesfind", {tab: "b"});
  assert.equal(h.val("guidesTab"), "b");
  assert.equal(h.val("biopsyTerm"), "celiac");
  h.run(`guidesTab = "g"; guidesTerm = "vedolizumab"; render();`);
  h.click("guidesfind", {tab: "p"});
  assert.equal(h.val("route.page"), "pearls");
  assert.equal(h.val("pearlsQ"), "vedolizumab");
});

test("long lists show their best three and an All link", () => {
  const h = phone(), html = search(h, "cirrhosis");
  const n = h.val(`trialsSearch(TRIALS, "cirrhosis").length`);
  assert.ok(n > 3, "cirrhosis finds more than three trials");
  assert.match(html, /data-action="guidesfind" data-tab="t">All \d+ in Trials/);
});

test("Trials counts the weekly watch's trials too, as the Trials tab shows them", () => {
  const h = phone(), q = "cirrhosis";
  const landmark = h.val(`trialsSearch(TRIALS, "${q}").length`);
  const watch = h.val(`trialsWatchSearch(trialsWatch(Guides.data), "${q}", Guides.byId).length`);
  assert.ok(watch > 0, "the watch has a cirrhosis trial");
  const html = search(h, q);
  assert.match(html, new RegExp(`data-tab="t"[^>]*>[\\s\\S]*?Trials <b>${landmark + watch}</b>`));
  assert.match(html, new RegExp(`All ${landmark + watch} in Trials`));
  // A watch trial alone in the top three still shows, and opens Trials with the words.
  const k = h.val(`trialsWatchSearch(trialsWatch(Guides.data), "${q}", Guides.byId)[0].n`);
  h.run(`TRIALS.splice(0, TRIALS.length)`);
  assert.match(search(h, q), new RegExp(`<button class="gf-row" data-action="guidesfind" data-tab="t"><span class="gf-t">[^<]*${k}`));
});

test("nothing found says so once", () => {
  const h = phone(), html = search(h, "zzqx");
  assert.match(html, /Nothing in Guides matches/);
  assert.doesNotMatch(html, /class="bgrp"/);
});
