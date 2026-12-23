# Cards view in Study Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, inline (the user has not asked for subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Check new Anki cards in GI Hub on the phone, with the two reviewers seeing every edit before Anki does.

**Architecture:** The PC packs each audited batch into one JSON pile and puts it on GI Hub's sender; the phone keeps it, decides offline and posts an approval; the PC takes the approval, moves the cards into their own batch and banks them through the Studio's `cards.bank`. Edits wait in a `review` batch for a nightly Claude task.

**Tech Stack:** Cloudflare Worker + KV (`tools/agenda`), Python 3.11 + PyMuPDF + AnkiConnect (`tools/anki` in the private tools repo), plain browser JS with IndexedDB (GI Hub), `node --test`, `pytest`.

**Spec:** `docs/superpowers/specs/2026-12-23-cards-view-design.md`

**Where:** app and sender on branch `cards-view` in `C:\Users\jared\Claude\epa-cards-view`; card tools on branch `cards-phone` in `C:\Users\jared\Claude\Claude Code\.worktrees\cards-phone`.

## Global Constraints

- Nothing is pushed to main, deployed, scheduled or sent to the real sender. Tests never touch the real `GI Anki` folder, real Anki or the live sender.
- No em-dashes in prose or UI copy; no real names; no textbook page or real card in the public repo or its fixtures (made-up facts and a tiny drawn picture only).
- Never shown in the fellows' edition: `cards.js` and `cards-view.js` join `OWNER_ONLY` in `tools/fellows/build.mjs`.
- "Holding Bank is the user's approval": the phone's hold is the same approval. No other code path banks.
- Free plan only: one KV write per changed pile, no parsing of a pile inside the Worker (10 ms of CPU).
- Do not bump `CACHE` in `sw.js` on the branch.

## Review Focus

1. The same batch opened in the Studio and on the phone: cards already banked or moved are skipped, never added twice (Task 3).
2. Approve with no signal, reopen later: the approval goes exactly once (Task 6).
3. A card holding `[`, `*`, `_`, `<`, a ratio like 1:1, or two blanks sharing a number: opening and saving it unchanged gives back the same text (Task 6).
4. The PC stops between writing the new batch and trimming the old one: the next run finishes the move, no card lost or doubled (Task 3).
5. Anki refuses (duplicate, or changed since): nothing is half done, the phone says so in plain words, and it is not retried every 15 minutes (Task 4).

---

### Task 1: The sender's `/cards`

**Files:** Create `tools/agenda/cards.mjs`; modify `tools/agenda/worker.mjs` (import, one line in `route`, header comment); test `tools/test/cards-worker.test.js`.

**Interfaces produced:**
- `GET /cards` (phone or PC) → `{list}`, `list` null until the PC has sent one
- `PUT /cards` (PC, 100 KB) → `{ok: true}`
- `GET /cards/pile/<id>` (phone) → the pile's JSON as stored, 404 when gone; `PUT` (PC, 12 MB), `DELETE` (PC)
- `POST /cards/ok` (phone, 400 KB) → `{ok: true}`; `GET /cards/ok` (PC) → `{oks: [...]}`; `DELETE /cards/ok/<id>` (PC)
- ids: pile `/^p[0-9a-f]{10}$/`, approval `/^k[a-z0-9]{10}$/`

- [x] Write the tests: a list and a pile go PC to phone byte for byte; the phone's token can't write a list or pile and the PC's key can't post an approval or reach `/alerts`, `/inbox`, `/results`; no or wrong key is 401; an approval is listed until dropped; the same approval posted twice is one; bad ids 400; too big 413; `/cards/other` 404.
- [x] Run `node --test tools/test/cards-worker.test.js`: all fail with 404.
- [x] Write `cards.mjs` with `export async function cardsRoute(req, env, {who, fp}, path, m, reply, headers)`.
- [x] Run it again with `agenda-worker`, `tell`, `backup-worker`: all pass. Commit.

### Task 2: One pile, ready for the phone

**Files:** Create `tools/anki/phone.py`; test `tools/anki/tests/test_phone.py`.

**Interfaces produced:**
- `pile_id(stem) -> str`, `card_hash(text, extra) -> str` (8 hex), `clean_html(s) -> str`
- `pack(stem) -> dict`: `{v, id, label, sub, kind, cards, crops}`; `kind` is `new | second | fix | back`
- card: `{id, h, text, extra, src, crops, low?, flag?, was?: {text, extra}, rev?: {why, text?, extra?}}`; back adds `theirs: {text, extra}, why, ask?` (text and extra are then the user's own version); stuck adds `why`. crop: `{p, b (base64 jpeg)}`: the user's highlighter is already in the picture

- [x] Tests: a pack holds every card of the batch and only the pictures it uses; `rev` comes from the audit finding for that card; `v` is the same on a second run and changes when a card's words change; a fix carries `was`; a second look is `second`; `clean_html` keeps `b i u em strong br sup sub s small`, drops attributes and escapes the rest.
- [x] Fail, write, pass, commit.

### Task 3: Taking an approval

**Files:** Modify `tools/anki/phone.py`, `tools/anki/cards.py` (`locked(name)`, used by `bank` too); test `tests/test_phone.py`.

**Interfaces produced:**
- `take(stem, ok) -> {"approved": n, "review": n, "skipped": [ids]}`
- `carve(stem, ids, add) -> str` (new stem `<root>_p<N>`), `heal()`
- sidecar `.phone.json`: `{"state": "approved" | "review" | "back" | "stuck", "from", "ok", "at", "cards", "problem"}`

- [x] Tests: all kept, no move, state `approved`; kept + edited, the edits move to `_p1` in `review`; part decided, the rest stays and keeps its decisions; a card whose words changed since is skipped and stays; the same approval twice changes nothing the second time; cards already banked are skipped; a stop after the new batch is written is finished by `heal()`; the reviewers' findings and pictures move with a card; an edit is stored as the decision, the drafted text stays as drafted; an edit equal to the draft counts as kept; HTML from the phone is cleaned.
- [x] Fail, write, pass, commit.

### Task 4: Anki, and the sync

**Files:** Modify `tools/anki/phone.py`, `tools/anki/gi_anki.py` (`phone sync | status | edits | reviewed | setup`); test `tests/test_phone.py`.

**Interfaces produced:**
- `class Sender(url, key)`: `oks()`, `drop_ok(id)`, `put_pile(id, obj)`, `drop_pile(id)`, `put_list(obj)`
- `bank_approved(add_fn) -> {"added": n, "problems": [...]}`, `sync(sender, add_fn) -> dict`
- list: `{v: 1, at, piles: [{id, v, label, sub, kind, n}], way: {anki, edits, asks}, done: {added, changed, paused, at} | null, problems: [str], taken: [ids]}`

- [x] Tests against a fake sender and fake Anki: approve, sync, the cards are in Anki and the pile is gone from the list; Anki closed, they wait and `way.anki` counts them; a refusal sets `stuck` with a plain sentence and is not tried again; the second of two syncs writes nothing; a batch with no audit is never sent; a batch banked in the Studio leaves the phone; `setup` prints the fingerprint and never the key.
- [x] Fail, write, pass, commit.

### Task 5: The reviewers' step

**Files:** Modify `tools/anki/phone.py`, `tools/anki/CARDS.md` (new section "Cards from the phone", which the nightly task follows), `tools/anki/AUDIT_RULES.md` ("The user's own edits"); test `tests/test_phone.py`.

**Interfaces produced:**
- `edits() -> {"batches": [{stem, label, cards: [{id, kind: "edit" | "ask", ask, was, text, extra, printed, page_text, highlights, checks}]}]}`
- `reviewed(answers) -> dict`; `answers = {stem: {"summary": str, "cards": {id: {"ok": true} | {"text", "extra", "why", "rule"}}}}`

- [x] Tests: agreed goes to `approved` and the rest to `back`; every card must be answered; an ask can't be answered `ok`; a rewrite with a checker error is refused and nothing changes; the back pile's pack shows theirs, mine and why; "theirs" and "mine" both bank without a second review; the revisions log records the user's edit.
- [x] Fail, write, pass, commit.

### Task 6: The phone's logic

**Files:** Create `cards.js`; modify `index.html`, `sw.js` (ASSETS only), `app.js` (load, pick, dispatch, `sheetsUp`), `roster.js` (the picture store becomes a small factory both use), `tools/fellows/build.mjs`; test `tools/test/cards.test.js`, `tools/test/fellows-build.test.js`.

**Interfaces produced:**
- `CardsStore` (`gi-cards-v1`): `{list, dec: {pile: {card: {d, h, text?, extra?, why?}}}, sent: [{id, pile, at, cards, body}]}`
- `cardsPick(force)`, `cardsFlush()`, `cardsLeft(pileId)`, `cardsDecide(pileId, id, d)`, `cardsApprove(pileId)`, `cardsAnswer(pileId, id, theirs)`, `cardsCount()`, `cardsWay()`, `cardsShown()`
- `cardFace(text, shown)`, `cardClean(html)`, `cardToPlain(text)`, `cardFromPlain(plain, was)`, `cardEditText(text)`

- [x] Tests: the round trips in Review Focus 3; blank numbers kept; a pile is fetched once per version; decisions survive a restart; approve offline then online posts once; approved cards leave the pile at once and come back undecided if the PC skipped them; markup from a pile can't run (`<img onerror>`, `<script>`); nothing in the fellows' edition; the switch has no Cards until a list has come.
- [x] Fail, write, pass, commit.

### Task 7: The screens

**Files:** Create `cards-view.js`; modify `study-view.js` (switch, `viewStudy`), `app.css`; test `tools/test/cards-ui.test.js`.

**Interfaces consumed:** Task 6. The draft in the scratchpad (`cards-draft/draft.js`, `draft.css`) is the look the user saw: same layout, same words where they still hold.

- [ ] Tests on the HTML: Tonight, Plan and Cards with the count; each kind of pile says the right thing at the end (new, second look, fix); back rows show the topic; each row of On their way; the empty state; a problem row; no Cards for the fellows.
- [ ] Fail, write, pass, commit.
- [ ] Look at every screen at 375, 393 and 440 wide, and a 63-card pile.

### Task 8: The whole loop

**Files:** Create `tools/preview/cards-loop.mjs` (the real Worker code on a local port with KV in memory).

- [ ] Run it: Python sends two made-up batches; the real app in Chrome opens Cards, keeps, edits, asks, cuts and approves; Python takes it, banks into a fake Anki, answers as the reviewers; the phone shows the card back; use theirs; Python banks it. Check the fake Anki holds exactly the right cards, once each.
- [ ] Full suites in both repos.

### Task 9: Review, preview, notes

- [ ] Read the whole diff cold against the spec's "What must never happen"; fix what turns up.
- [ ] Build the fellows' edition: no `cards` file, no new strings.
- [ ] Dry run of `ship.py`; update the private draft page with the built screens; write the turn-on steps for the user.
