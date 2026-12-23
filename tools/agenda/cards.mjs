// Cards in Study: new Anki cards from the PC to the phone, and the phone's
// approvals back. The sender only stores and hands over: it never reads a
// card, and a pile goes in and out as bytes (parsing megabytes would run past
// the free plan's CPU time). Every key below has one writer, so KV's slow
// spreading only delays things, and never loses one side's change.
//
// Storage, in the KV namespace AGENDA:
//   cards:pc         SHA-256 of the PC's own key, set once from the PC with wrangler
//   cards:list       what the phone shows: the piles, what's on its way, what went in,
//                    and when it came in (got), by this clock: the PC's own can be an hour out
//   cards:pile:<id>  one pile of cards with its page pictures, until it's done with
//   cards:ok:<id>    one approval from the phone, until the PC takes it
//
// With the phone's token:
//   GET    /cards            {list}: null until the PC has sent one
//   GET    /cards/pile/<id>  a pile
//   POST   /cards/ok         {id, pile, v, at, cards}: what was decided, held to approve
// With the PC's key, which opens nothing else here:
//   GET, PUT /cards          the list
//   PUT, DELETE /cards/pile/<id>
//   GET    /cards/ok         {oks}: the approvals waiting
//   DELETE /cards/ok/<id>    taken
export const LIST_MAX = 100000, PILE_MAX = 12 * 1024 * 1024, OK_MAX = 400000, OKS = 50, CARDS_MAX = 400;
const PILE_ID = /^p[0-9a-f]{10}$/, OK_ID = /^k[a-z0-9]{10}$/;
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const parse = text => { try { return JSON.parse(text); } catch (e) { return null; } };

export async function cardsRoute(req, env, {who, fp}, path, m, reply, headers, now) {
  const kv = env.AGENDA, phone = who === "phone", pc = !phone && !!fp && fp === await kv.get("cards:pc");
  if (!phone && !pc) return reply(401, {error: "locked"});
  const only = ok => (ok ? null : reply(401, {error: "locked"}));

  if (path === "/cards") {
    if (m === "GET") return reply(200, {list: parse(await kv.get("cards:list"))});
    if (m !== "PUT") return reply(405, {error: "not allowed"});
    if (!pc) return only(false);
    const text = await req.text();
    if (text.length > LIST_MAX) return reply(413, {error: "too long"});
    const b = parse(text);
    if (!isObj(b) || !Array.isArray(b.piles)) return reply(400, {error: "not a list"});
    await kv.put("cards:list", JSON.stringify({...b, got: now}));
    return reply(200, {ok: true});
  }

  if (path.startsWith("/cards/pile/")) {
    const id = path.slice(12);
    if (!PILE_ID.test(id)) return reply(400, {error: "not a pile"});
    if (m === "GET") {
      if (!phone) return only(false);
      const bytes = await kv.get("cards:pile:" + id, "arrayBuffer");
      return bytes ? new Response(bytes, {status: 200, headers: {...headers, "Content-Type": "application/json"}}) : reply(404, {error: "gone"});
    }
    if (!pc) return only(false);
    if (m === "DELETE") { await kv.delete("cards:pile:" + id); return reply(204); }
    if (m !== "PUT") return reply(405, {error: "not allowed"});
    const bytes = await req.arrayBuffer();
    if (bytes.byteLength > PILE_MAX) return reply(413, {error: "too big"});
    if (new Uint8Array(bytes)[0] !== 0x7b) return reply(400, {error: "not a pile"});   // "{"
    await kv.put("cards:pile:" + id, bytes);
    return reply(200, {ok: true});
  }

  if (path === "/cards/ok" && m === "POST") {
    if (!phone) return only(false);
    const text = await req.text();
    if (text.length > OK_MAX) return reply(413, {error: "too long"});
    const b = parse(text), n = isObj(b) && isObj(b.cards) ? Object.keys(b.cards).length : 0;
    if (!n || n > CARDS_MAX || !OK_ID.test(b.id) || !PILE_ID.test(b.pile)) return reply(400, {error: "not an approval"});
    await kv.put("cards:ok:" + b.id, text);
    return reply(200, {ok: true});
  }
  if (path === "/cards/ok" && m === "GET") {
    if (!pc) return only(false);
    const {keys} = await kv.list({prefix: "cards:ok:", limit: OKS});
    const oks = await Promise.all(keys.map(async k => parse(await kv.get(k.name))));
    return reply(200, {oks: oks.filter(isObj)});
  }
  if (path.startsWith("/cards/ok/") && m === "DELETE") {
    if (!pc) return only(false);
    const id = path.slice(10);
    if (!OK_ID.test(id)) return reply(400, {error: "not an approval"});
    await kv.delete("cards:ok:" + id);
    return reply(204);
  }
  return reply(404, {error: "not found"});
}
