// What comes of something said, answered on the spot, and what a tap does after
// it. heard() takes what the quick sorter made of the words and files it,
// changes something, or asks; tapped() does what a button says. Each leaves a
// record of what was said, what was done and what can be tapped next, so "undo
// that", "no, 9:45" and the buttons all know what they're about, for a day (a
// new thing said, for ten minutes). What isn't for here is left to Claude, and
// filed() keeps the record of that. Pure: tell.mjs keeps the state.
//
// st is {have, results, inbox, talk, now, item}: item is what was said. A record
// is {id, at, said, off, text, out, pick, did, own?, tap?, q?, wait?, bin?}: out, the words
// back (say.mjs); pick, the buttons; did, what was done, each {id, was, now,
// r?, chk?} (talk.mjs); own, that they made something new; tap, that a button under
// it was tapped; q {ask, note, r?, ids?}, a question, its words kept as
// that note until it's answered; wait, the inbox item it left to Claude; bin,
// that item when it was binned instead.
import {DAY, MINUTE, resultClean, saidAt} from "./items.mjs";
import {addResult, back, calls, cutItem, fixed, known, match, put, setItem, still, twin} from "./talk.mjs";
import {agree, lastWords, noNames, readAnswer, understand} from "./quick.mjs";
import {addDays, plain} from "./words.mjs";
import {pushWords, sayAdded, sayAsk, sayBin, sayClaude, sayDone, sayGone, sayNone, sayOld, sayOne, sayRepeats, saySent, sayThere, sayUndone, sayWhich} from "./say.mjs";

const TALK_MAX = 20, RECENT = 10 * MINUTE, CHOICES = 6;
// The most the quick part is asked to read. Longer is a story: Claude's.
export const ASK_MAX = 500;
// The buttons. One that starts with Say is answered by talking.
const GOOD = "Good", SAY = "Say a change", UNDO = "Undo", BACK = "Put it back", EVENT = "Make it an event", TODO = "Make it a to-do",
  REST = "Say the rest", WHEN = "Say when", AGAIN = "Say it again", NEW = "Add it as new", KEEP = "Keep it as a note", BIN = "Bin it", NONE = "None of these";
const clock = st => ({now: st.now, off: st.item.off});
const today = st => st.item.said.slice(0, 10);

// ---- The records ---------------------------------------------------------------------------------------
export const recordOf = (st, id) => st.talk.find(r => r.id === id && r.at > st.now - DAY) || null;
// The last thing said or tapped, when that was in the last ten minutes.
export const lastRec = st => { const r = st.talk.at(-1); return r && r.at > st.now - RECENT ? r : null; };
function record(st, id, r) {
  const {said, off, text} = st.item, kept = {id, at: st.now, said, off, text, did: [], ...r};
  st.talk = [...st.talk.filter(x => x.id !== id && x.at > st.now - DAY), kept].slice(-TALK_MAX);
  return kept;
}
export const answerOf = r => ({id: r.id, lines: r.out.lines, pick: r.pick});
// For words that only went to the inbox: there's no record, so nothing to do but nod.
export const sentAnswer = () => ({...saySent(), pick: [GOOD]});
// The thing a record last did something to, as it is now, or as it was when it's gone; or null.
function about(st, rec) {
  const did = rec && !rec.q && rec.did.at(-1);
  if (!did) return null;
  const cur = known(st.have, st.results).get(did.id), was = did.now || did.was;
  // The phone never says a note's words; the record has them.
  return {rec, did, gone: !cur, x: cur ? {...cur, t: cur.t || was.t} : was};
}
// The same words as made something new in the last ten minutes: that thing again.
const sameWords = (st, item) => item.re ? null : st.talk.findLast(r => r.own && r.at > st.now - RECENT && plain(r.text) === plain(item.text)) || null;
// The record that words are about: the one they're told to, or the last. The same
// words again are about none: they say it all.
const saidTo = (st, item) => item.re ? recordOf(st, item.re) : sameWords(st, item) ? null : lastRec(st);
// What the AI is told was just saved, for the words that answer a record (null: nothing).
export const lastSaid = (st, item) => { const a = about(st, saidTo(st, item)); return a && lastWords(a.x); };
// Whether what a record says still holds: no button under it was tapped since, and
// what it put in GI Hub is still there. While it does, its words sent again are a resend.
export const holds = (st, rec) => !rec.tap && (!st.have || rec.did.every(d => !d.now || known(st.have, st.results).has(d.id)));

// ---- What can be tapped next ------------------------------------------------------------------------------
function picks(dids) {
  const [d] = dids;
  if (dids.length > 1) return [GOOD, SAY, UNDO];
  if (!d.now) return [GOOD, BACK];
  if (!d.was) return [GOOD, ...{event: [SAY], todo: [SAY, EVENT], note: [TODO]}[d.now.kind], UNDO];
  return still(d) ? [GOOD, SAY] : [GOOD, SAY, d.was.d !== d.now.d && d.was.kind === d.now.kind ? BACK : UNDO];
}
const done = (st, dids) => ({did: dids, out: sayDone(dids, clock(st)), pick: picks(dids)});
const gone = x => ({out: sayGone(x && x.t), pick: [GOOD]});

// ---- Doing it ------------------------------------------------------------------------------------------------
const marked = (did, chk) => chk ? {...did, chk: true} : did;
// One filed thing: added, or when it's one GI Hub has, only what's new about it;
// a change goes to x. id: what the same words made a moment ago.
function apply(st, r, x, id = null) {
  if (r.kind === "change") return marked(r.cancel ? cutItem(st, x) : setItem(st, x, fixed(x, r.to, {said: st.item.said}), r.chk), r.chk);
  const two = twin(known(st.have, st.results), r, id);
  if (!two) return marked(addResult(st, r), r.chk);
  return two.more ? marked(setItem(st, two.x, put(two.x, two.more), r.chk), r.chk) : {id: two.x.id, was: two.x, now: two.x};
}
// The words kept as a note while a question waits.
function ask(st, q, out, pick) {
  const did = addResult(st, resultClean({kind: "note", t: noNames(st.item.text)}, st.item));
  return {did: [did], q: {...q, note: did.id}, out, pick};
}
// The note a question's words were kept as, unless it's gone or something else
// was made of it on the phone; it goes when the question is answered another way.
function noteOf(st, rec) {
  const n = rec && rec.q ? known(st.have, st.results).get(rec.q.note) : null;
  return n && n.kind === "note" ? n : null;
}
const answered = (st, rec) => { const n = noteOf(st, rec); if (n) cutItem(st, n); };
// A change to something by name: done when one thing has it, or else asked.
// None by that name, and it's to be moved: it may be new.
function byName(st, r) {
  const {one, rep} = match(known(st.have, st.results), r.m, today(st));
  if (one.length === 1) return done(st, [apply(st, r, one[0])]);
  const pick = {m: r.m, ...(r.cancel ? {cancel: true} : {to: r.to}), ...(r.chk ? {chk: true} : {})};
  if (one.length) {
    const some = one.slice(0, CHOICES), names = [];
    for (const x of some) { let t = sayOne(x, clock(st)); while (names.includes(t)) t += " (again)"; names.push(t); }
    return ask(st, {ask: "which", r: pick, ids: some.map(x => x.id)}, sayWhich(r.m, r, clock(st)), [...names, NONE]);
  }
  return rep.length ? ask(st, {ask: "repeats"}, sayRepeats(rep[0]), [KEEP, BIN]) : ask(st, {ask: "none", r: pick}, sayNone(r.m), nobody(pick));
}
const nobody = r => [...(r.to && (r.to.d || r.to.s) ? [NEW] : []), AGAIN, KEEP, BIN];
// Everything a record did, taken back; or what it binned, back in the inbox.
function undo(st, rec) {
  if (rec.bin) { st.inbox.push({...rec.bin, got: st.now}); return {wait: rec.bin.id, why: rec.why, bin: undefined, out: sayClaude(rec.why), pick: [GOOD, BIN]}; }
  const real = rec.did.filter(d => !still(d));
  if (!real.length) return {out: rec.did.length ? sayAsk("undo") : sayThere(), pick: [GOOD]};
  const dids = real.reverse().map(d => back(st, d)).filter(Boolean);
  return dids.length ? {did: dids, out: sayUndone(dids, clock(st)), pick: dids.every(d => !d.now) ? [GOOD, BACK] : [GOOD, SAY]} : {did: [], ...gone(real[0].now || real[0].was)};
}
// A question's note, or what was left to Claude, dropped.
function bin(st, rec) {
  if (!rec.wait) {
    const note = rec.did[0].now;
    if (!noteOf(st, rec)) return {q: undefined, did: [], ...gone(note)};
    const dids = [{...cutItem(st, note), was: note}];
    return {q: undefined, did: dids, out: sayUndone(dids, clock(st)), pick: [GOOD, BACK]};
  }
  const i = st.inbox.findIndex(x => x.id === rec.wait);
  if (i < 0) return {wait: undefined, ...gone()};
  const [item] = st.inbox.splice(i, 1);
  return {wait: undefined, bin: item, why: rec.why, out: sayBin(item.text), pick: [GOOD, BACK]};
}

// ---- Something said ---------------------------------------------------------------------------------------------
// a and b: what the two models answered. The first is used; when the second
// differs, or it's all there is, what's filed is marked to check.
export function heard(st, a, b) {
  const {item} = st, prev = saidTo(st, item), on = about(st, prev);
  const [one, two] = [a, b].map(readAnswer).map(x => x && x.length ? x : null);
  const read = items => understand(items, item.text, item.said, {last: on && on.x, told: !!item.re});
  const u = read(one || two), chk = one ? !!two && !agree(u, read(two)) : !!two;
  st.inbox = st.inbox.filter(x => x.id !== item.id);
  if (item.re && u.ask !== "undo") answered(st, prev);
  const r = act(st, u, chk, prev, on);
  if (r && u.file && !r.wait && !r.q && u.file.every(x => x.kind !== "change")) r.own = true;
  return r ? record(st, item.id, r) : {id: item.id, out: sayAsk("undo"), pick: [GOOD]};
}
// What the words come to, for the record; null when there's nothing to undo.
function act(st, u, chk, prev, on) {
  const {item} = st, c = clock(st);
  const leave = why => {
    if (on && !on.gone) item.after = {id: on.x.id, text: on.rec.text, filed: lastWords(on.x)};
    st.inbox.push(item);
    return {wait: item.id, why, out: sayClaude(why), pick: [GOOD, BIN]};
  };
  if (u.claude) return leave(u.claude === "down" && item.text.length > ASK_MAX ? "long" : u.claude);
  if (u.undo) return undo(st, prev);
  if (u.ask === "undo") return !prev ? null : prev.q || prev.wait ? bin(st, prev) : undo(st, prev);
  // The thing as a correction has it. One that had gone is back in, however it went.
  const set = (x, look) => {
    if (on.gone) back(st, on.did);
    const did = marked({...setItem(st, on.x, x, look), was: on.gone ? null : on.x}, look);
    return on.gone ? {did: [did], out: sayUndone([did], c), pick: picks([did])} : done(st, [did]);
  };
  const nothing = () => !on.gone ? {did: on.rec.did, out: sayAsk("fix", {x: on.x, c}), pick: [SAY, UNDO, GOOD]}
    // Out of GI Hub: one tap puts back what was taken out here, not there.
    : on.did.now ? {did: [], ...gone(on.x)} : {did: on.rec.did, ...gone(on.x), pick: [GOOD, BACK]};
  if (u.ask === "fix") return on.gone && u.same ? set(on.x) : nothing();
  // Too thin alone, right after something Claude has: it goes with it.
  if (u.ask === "what" && prev && prev.wait) return leave("mixed");
  if (u.ask === "when") return ask(st, {ask: "when"}, sayAsk("when", {title: u.title}), [WHEN, KEEP, BIN]);
  if (u.ask) return ask(st, {ask: "what"}, sayAsk("what", {text: item.text}), [REST, KEEP, BIN]);
  if (u.cut) return on.gone ? {did: [], ...gone(on.x)} : done(st, [{...cutItem(st, on.x), was: on.x}]);
  if (u.fix) {
    const first = st.talk.find(r => r.did.some(d => d.id === on.x.id && !d.was)), x = fixed(on.x, u.fix, {said: item.said, words: first && first.text});
    return !x || still({was: on.x, now: x}) ? nothing() : set(x, chk || !!u.fix.chk);
  }
  const rs = u.file.map(raw => resultClean(raw, item));
  if (rs.includes(null)) return leave("unsure");
  if (chk) for (const r of rs) if (r.kind !== "note") r.chk = true;
  if (rs.length === 1 && rs[0].kind === "change") return byName(st, rs[0]);
  // Several at once: all of them here, or all of them Claude's.
  const map = known(st.have, st.results), which = rs.map(r => r.kind === "change" ? match(map, r.m, today(st)).one : [true]);
  if (which.some(w => w.length !== 1)) return leave("mixed");
  const again = rs.length === 1 && about(st, sameWords(st, item));
  return done(st, rs.map((r, i) => apply(st, r, which[i][0], again && !again.gone ? again.did.id : null)));
}

// ---- Something tapped ----------------------------------------------------------------------------------------------
// The record after it, or null when there's nothing to say (Good). A button the
// record doesn't have any more, or one to say something with nothing said,
// changes nothing: the same answer again.
export function tapped(st, id, label) {
  if (label === GOOD) return null;
  const rec = recordOf(st, id);
  if (!rec) return {id, out: sayOld(), pick: [GOOD]};
  if (!rec.pick.includes(label) || label.startsWith("Say ")) return rec;
  st.item = {id, said: saidAt(st.now, rec.off), off: rec.off, text: rec.text};
  return record(st, id, {...rec, ...press(st, rec, label), at: st.now, said: rec.said, tap: true});
}
function press(st, rec, label) {
  const c = clock(st), q = rec.q;
  if (label === UNDO || label === BACK) return undo(st, rec);
  if (label === BIN) return bin(st, rec);
  if (label === EVENT || label === TODO) {
    const on = about(st, rec), x = on.gone ? null : fixed(on.x, {becomes: label === EVENT ? "event" : "todo"}, {said: st.item.said, words: rec.text});
    return x ? done(st, [{...setItem(st, on.x, x), was: on.x}]) : {did: [], ...gone(on.x)};
  }
  if (label === KEEP) return {q: undefined, out: sayAdded([rec.did[0].now], c), pick: [GOOD, UNDO]};
  if (label === NONE) return {q: {...q, ask: "none"}, out: sayNone(q.r.m, true), pick: nobody(q.r)};
  if (label === NEW) {
    // A time with no day is the next one, worth a look.
    const {m, to} = q.r, day = to.d || (to.s > st.item.said.slice(11, 16) ? today(st) : addDays(today(st), 1));
    const r = resultClean({kind: "event", t: m[0].toUpperCase() + m.slice(1), ...to, d: day, ...(to.d ? {} : {chk: true})}, st.item);
    answered(st, rec);
    return {q: undefined, ...done(st, [apply(st, r)])};
  }
  // One of a list.
  const x = known(st.have, st.results).get(q.ids[rec.pick.indexOf(label)]);
  answered(st, rec);
  return {q: undefined, ...(x ? done(st, [apply(st, {kind: "change", ...q.r}, x)]) : {did: [], ...gone()})};
}

// ---- What Claude filed ---------------------------------------------------------------------------------------------------
// A change goes to the very thing it's about when that's plain: what the words
// were a correction to, or the one thing GI Hub has by that name; and something
// said that GI Hub has already is that one. The rest goes as it came (a shared
// schedule's shifts too: the phone knows a newer one's). True when a change is
// left for the phone to work out.
export function filed(st, rs) {
  const {item} = st, dids = [];
  let open = false;
  for (const r of rs) {
    const x = r.kind === "change" && st.have ? meant(st, r) : null;
    if (x) dids.push(apply(st, r, x));
    else if (["event", "todo", "note"].includes(r.kind)) dids.push(st.have && item.text ? apply(st, r) : marked(addResult(st, r), r.chk));
    else { open = open || r.kind === "change"; r.at = st.now; st.results.push(r); }
  }
  if (!st.have || !item.text) return open;
  const what = dids.length === rs.length ? done(st, dids) : {did: dids, out: {lines: rs.map(r => r.line)}, pick: dids.length ? [GOOD, SAY, UNDO] : [GOOD]};
  if (dids.length === rs.length && rs.every(r => r.kind !== "change")) what.own = true;
  for (const r of st.talk.filter(r => r.wait === item.id && r.id !== item.id)) Object.assign(r, what, {wait: undefined, own: undefined});
  record(st, item.id, what);
  return open;
}
function meant(st, r) {
  const map = known(st.have, st.results), it = st.item.after && map.get(st.item.after.id);
  if (it && calls(it, r.m)) return it;
  const {one} = match(map, r.m, today(st));
  return one.length === 1 ? one[0] : null;
}
export const pushOf = r => pushWords(r.out);
