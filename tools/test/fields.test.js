"use strict";
// iOS draws a date or time field's value at the top of a fixed-height box and
// centred across it. A sheet's date and time fields size their box by its
// padding and line the value up left, like every other field (Agenda's Starts,
// Ends and a to-do's Time). An alert's own small time box is left as it is.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "..", "app.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

// The declarations of the rule whose selector list names sel, or null.
function rule(sel) {
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g))
    if (m[1].split(",").map(s => s.trim()).includes(sel)) return m[2];
  return null;
}

test("a sheet's time field sizes its box by its padding, like its date field", () => {
  for (const sel of [".lbl > input[type=date]", ".lbl > input[type=time]"]) {
    const r = rule(sel);
    assert.ok(r, `${sel} has a rule`);
    for (const d of [/height: auto/, /min-height: 48px/, /padding-top: 12px/, /padding-bottom: 12px/, /line-height: 22px/])
      assert.match(r, d, `${sel}: ${d}`);
  }
});

test("a sheet's time field lines its value up left, like its date field", () => {
  for (const sel of ["input[type=date]::-webkit-date-and-time-value", ".lbl > input[type=time]::-webkit-date-and-time-value"]) {
    const r = rule(sel);
    assert.ok(r, `${sel} has a rule`);
    assert.match(r, /text-align: left/);
    assert.match(r, /margin: 0/);
  }
});
