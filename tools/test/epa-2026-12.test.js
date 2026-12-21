"use strict";
// C3's checklist gains "other diagnosis" (December 2026). The Royal College plan
// asks for at least 1 each of the diagnoses besides IBD and chronic liver disease,
// and its form, like Entrada's, lists "other" among them; the app never had it.
const test = require("node:test");
const assert = require("node:assert/strict");
const {load, obs, state} = require("./harness");

const TODAY = "2026-12-21";
const lines = h => h.val(`PART_BY_ID.c3.items.filter(x => x.id).map(x => [x.id, x.label, x.target])`);

test("C3: other diagnosis is a line to collect, after intestinal failure, still 10 observations", () => {
  const h = load({today: TODAY});
  const l = lines(h);
  assert.equal(l.length, 19);
  const at = l.findIndex(x => x[1] === "1 intestinal failure");
  assert.deepEqual(l[at + 1], ["c3-19", "1 other diagnosis", 1]);
  assert.equal(new Set(h.val("PARTS.flatMap(p => p.items.filter(x => x.id).map(x => x.id))")).size,
    h.val("PARTS.flatMap(p => p.items.filter(x => x.id)).length"));
  assert.equal(h.val("PART_BY_ID.c3.required"), 10);
  assert.equal(h.val("PARTS.reduce((a, p) => a + p.required, 0)"), 139);
  assert.match(h.val(`EPA_DATA.find(e => e.code === "C3").ref.plan[0].collects[2]`), /intestinal failure; other$/);
});

test("logging a C3 can tick Other diagnosis, and the checklist counts it", () => {
  const h = load({today: TODAY});
  h.click("sheet", {part: "c3"});
  assert.match(h.html(), /data-action="sheettick" data-name="other diagnosis" aria-pressed="false">Other diagnosis<span class="tn">0\/1<\/span>/);
  h.click("sheettick", {name: "other diagnosis"});
  h.click("sheetsave");
  const s = h.saved();
  assert.equal(s.lines["c3-19"].v, 1);
  assert.deepEqual(s.obs.c3[0].tk, ["c3-19"]);
});

test("a C3 logged before the line existed can take it from its own sheet", () => {
  const h = load({today: TODAY, state: state({c3: [obs("2026-12-01", {status: "approved"})]})});
  h.click("sheet", {part: "c3", obs: "0"});
  assert.match(h.html(), /Checklist lines for this form/);
  assert.match(h.html(), /data-name="other diagnosis" aria-pressed="false">Other diagnosis<span class="tn">0\/1<\/span>/);
  h.click("sheettick", {name: "other diagnosis"});
  h.click("sheetsave");
  const s = h.saved();
  assert.equal(s.lines["c3-19"].v, 1);
  assert.deepEqual(s.obs.c3[0].tk, ["c3-19"]);
  assert.equal(h.val(`Store.lineOk("c3-19")`), 1);
});
