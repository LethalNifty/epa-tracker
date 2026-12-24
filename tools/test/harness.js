"use strict";
// Boots GI Hub's real page scripts (index.html inline blocks plus local
// <script src> files, in page order) inside a Node vm context with just enough
// DOM to run, so tests call the app's own functions. Top-level const, let and
// function declarations are shared across the scripts exactly as in a browser.
// A phone in Winnipeg: UTC-5 all year (see clock.test.js).
process.env.TZ = "Etc/GMT+5";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..", "..");
// opts.edition "fellows" boots the fellows' edition, which saves under its own key.
const KEYS = {full: "epa-state-v1", fellows: "gihub-fellows-v1"};

function pageScripts(root = ROOT) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const out = [];
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    const src = /\bsrc="([^"]+)"/.exec(m[1] || "");
    out.push(src
      ? {name: src[1], code: fs.readFileSync(path.join(root, src[1]), "utf8")}
      : {name: "index.html#script" + out.length, code: m[2]});
  }
  return out;
}

// JS source for local noon on an ISO date, evaluated inside the app's context.
function dateExpr(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `new Date(${y}, ${m - 1}, ${d}, 12)`;
}

// opts.store: another load's storage, for the same phone opening the app again.
// opts.location: the address it opens at, as a tapped reminder's link.
// opts.root: another copy of the app to boot, such as the fellows' build.
// opts.on: an object to keep what the page listens for on the window, by event.
function load(opts = {}) {
  const store = opts.store || new Map(), KEY = KEYS[opts.edition || "full"];
  if (opts.state) store.set(KEY, JSON.stringify(opts.state));
  const downloads = [];
  const els = {
    app: {
      innerHTML: "",
      // The app's own listeners, kept so a test can fire the real event path.
      on: {},
      addEventListener(type, fn) { (this.on[type] = this.on[type] || []).push(fn); },
      insertAdjacentHTML(pos, html) { this.innerHTML += html; },
    },
  };
  const ctx = {
    console, clearTimeout, TextDecoder, TextEncoder, atob, btoa, crypto: globalThis.crypto,
    // Unref'd so a pending toast timer never holds the test process open.
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: k => { store.delete(k); },
    },
    navigator: opts.navigator || {},
    document: {
      getElementById: id => els[id] || null,
      createElement: tag => ({tag, style: {}, click() { downloads.push(this.download); }, remove() {}}),
      body: {appendChild() {}},
    },
    URL: {createObjectURL: () => "blob:test", revokeObjectURL() {}},
    Blob: class Blob { constructor(parts, o) { this.parts = parts; this.type = o && o.type; } },
    File: class File { constructor(parts, name, o) { this.parts = parts; this.name = name; this.type = o && o.type; } },
    confirm: () => true,
    scrollTo() {},
  };
  if (opts.location) Object.assign(ctx, {location: opts.location, history: {replaceState() {}}});
  // opts.fetch: the network as the page sees it, there from the first script on.
  if (opts.fetch) ctx.fetch = opts.fetch;
  if (opts.on) ctx.addEventListener = (type, fn) => { (opts.on[type] = opts.on[type] || []).push(fn); };
  ctx.window = ctx;
  vm.createContext(ctx);
  const run = code => vm.runInContext(code, ctx);
  if (opts.today) run(`window.__today = ${dateExpr(opts.today)};`);
  if (opts.edition) run(`window.GI_EDITION = ${JSON.stringify(opts.edition)};`);
  for (const s of pageScripts(opts.root)) vm.runInContext(s.code, ctx, {filename: s.name});
  return {
    ctx, store, downloads, els, run,
    val: expr => { const s = run(`JSON.stringify(${expr})`); return s === undefined ? undefined : JSON.parse(s); },
    html: () => els.app.innerHTML,
    setToday: iso => run(`window.__today = ${dateExpr(iso)};`),
    // Local wall-clock time, "2026-10-31T20:00", for the call card.
    setNow: local => { const [d, t] = local.split("T"), [y, m, dd] = d.split("-").map(Number), [hh, mm] = t.split(":").map(Number);
      run(`window.__now = new Date(${y}, ${m - 1}, ${dd}, ${hh}, ${mm});`); },
    saved: () => JSON.parse(store.get(KEY)),
    click: (action, data = {}) => run(`dispatch(${JSON.stringify(action)}, ${JSON.stringify(data)})`),
    // Fires the app's listener for an event (input, change, submit) on a field
    // or form. Returns the event, to see whether the app stopped what a browser
    // would do next (a form sent to its address).
    fire: (type, target) => {
      const ev = {target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }};
      for (const fn of els.app.on[type] || []) fn(ev);
      return ev;
    },
  };
}

// One observation dated d (YYYY-MM-DD), approved unless extra says otherwise.
function obs(d, extra = {}) {
  return {d, status: "approved", ts: d + "T18:00:00.000Z", ...extra};
}
// A saved app state holding these observations.
function state(obsByPart = {}, extra = {}) {
  return {v: 1, obs: obsByPart, lines: {}, lastBackup: null, ...extra};
}
// n observations dated d.
function many(n, d, extra) {
  return Array.from({length: n}, () => obs(d, extra));
}

module.exports = {load, obs, state, many, dateExpr, ROOT};
