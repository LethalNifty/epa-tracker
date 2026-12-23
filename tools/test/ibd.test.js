"use strict";
// IBD drugs: the third Guides view. The data (ibd.js) is checked for shape,
// sources and wording; the view (ibd-view.js) is driven through the app's own
// taps on a phone with the guideline library loaded.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {load, ROOT} = require("./harness");

const LIB = JSON.parse(fs.readFileSync(path.join(ROOT, "guides.json"), "utf8"));
// A phone on Guides, switched to IBD drugs unless told otherwise.
function phone(tab = "d") {
  const h = load({today: "2026-10-11"});
  h.run(`guidesAccept(${JSON.stringify(LIB)}); guidesRedraw();`);
  h.click("tab", {page: "guides"});
  if (tab) h.click("guidestab", {tab});
  return h;
}
const H = load({today: "2026-10-11"});
const DRUGS = H.val("IBD_DRUGS"), SRC = H.val("IBD_SRC"), BASE = H.val("IBD_BASE"), PREP = H.val("IBD_PREP");
const SITS = H.val("IBD_SITS"), CLASSES = H.val("IBD_CLASSES");
const byId = Object.fromEntries(DRUGS.map(d => [d.id, d]));
const keys = line => String(line[1] || "").split(/\s+/).filter(Boolean);
// A card's dose lines: the older drugs keep one list, the rest have rows.
const doseOf = d => Array.isArray(d.dose) ? d.dose : Object.values(d.dose).flat();
// Every [text, sources] line in the data, with where it sits.
function allLines() {
  const out = [];
  for (const d of DRUGS) {
    const add = (where, ls) => ls.forEach(l => out.push({where: d.id + " " + where, l}));
    add("how", [d.how]); add("use", d.use); add("dose", doseOf(d)); add("avoid", d.avoid); add("harm", d.harm); add("preg", d.preg);
    add("monitor", d.monitor); add("before", d.before.extra);
    if (d.warn) add("warn", [d.warn]);
    if (d.differ) add("differ", d.differ);
  }
  for (const [id, l] of Object.entries(BASE)) out.push({where: "base " + id, l});
  for (const [k, ls] of Object.entries(PREP)) ls.forEach(l => out.push({where: "prep " + k, l}));
  for (const s of SITS) {
    out.push({where: "sit " + s.id, l: [s.sum, s.src]});
    for (const [id, r] of Object.entries(s.r)) out.push({where: "sit " + s.id + " " + id, l: [r[1], r[2]]});
  }
  return out;
}

// ---- The data -------------------------------------------------------------------------------
test("one entry for every IBD drug sold in Canada", () => {
  assert.deepEqual(DRUGS.map(d => d.id), ["mesalamine", "sulfasalazine", "budesonide", "steroids", "thiopurines", "mtx", "cyclosporine",
    "infliximab", "adalimumab", "golimumab", "certolizumab", "vedolizumab", "ustekinumab", "risankizumab", "mirikizumab", "guselkumab",
    "tofacitinib", "upadacitinib", "ozanimod", "etrasimod"]);
  // Not sold here: listed apart, never as a card.
  assert.ok(H.val("IBD_SOON").some(([n]) => /filgotinib/i.test(n)));
  assert.ok(!DRUGS.some(d => /filgotinib|jyseleca/i.test(d.n + d.brands)));
});

test("every card has the parts a card needs", () => {
  const cls = new Set(CLASSES.map(c => c.id));
  for (const d of DRUGS) {
    assert.ok(cls.has(d.cls), d.id + " class");
    assert.ok(d.n && d.brands && d.k !== undefined, d.id);
    assert.ok(d.dz.length && d.dz.every(z => z === "uc" || z === "cd"), d.id + " disease");
    assert.ok(d.route.length && d.route.every(r => ["oral", "rectal", "iv", "sc"].includes(r)), d.id + " route");
    for (const part of ["use", "avoid", "harm", "monitor"]) assert.ok(d[part].length, d.id + " has no " + part);
    assert.ok(doseOf(d).length, d.id + " has no dose");
    assert.ok(Array.isArray(d.preg), d.id + " pregnancy");
    assert.ok(d.before.base.every(id => BASE[id]), d.id + " work-up");
  }
});

test("no line on a card is too long to scan on a phone", () => {
  for (const d of DRUGS)
    for (const part of ["use", "avoid", "harm", "preg", "monitor", "differ"])
      for (const l of d[part] || []) assert.ok(l[0].length <= 240, `${d.id} ${part}, ${l[0].length} characters: ${l[0].slice(0, 60)}`);
});

test("no sentence on a card has two colons, which read as a topic inside a topic", () => {
  for (const d of DRUGS) {
    const lines = [...H.val(`ibdDoseLines(IBD_BY_ID.${d.id})`), ...["use", "avoid", "harm", "preg", "monitor", "differ"].flatMap(k => d[k] || [])];
    for (const l of lines) for (const x of l[0].split(/(?<=[.;]) /)) assert.ok((x.match(/: /g) || []).length < 2, `${d.id}: ${x}`);
  }
});

test("only drugs that suppress the immune system point to the shared vaccine advice", () => {
  const h = phone();
  const card = id => { h.click("guidesdrug", {id}); return h.html().split(`id="d-${id}"`)[1].split("</article>")[0]; };
  // The 5-ASAs list as many blood tests as some immunosuppressants do.
  for (const id of ["mesalamine", "sulfasalazine"]) assert.doesNotMatch(card(id), /Vaccines: see/, id);
  for (const id of ["thiopurines", "mtx", "cyclosporine", "infliximab", "etrasimod"]) assert.match(card(id), /Vaccines: see/, id);
});

test("every line names its source, and every source is cited", () => {
  const used = new Set();
  for (const {where, l} of allLines()) {
    assert.equal(typeof l[0], "string", where);
    assert.ok(l[0].length >= 3, where + " is empty");
    const ks = keys(l);
    assert.ok(ks.length, where + " has no source: " + l[0]);
    for (const k of ks) { assert.ok(SRC[k], where + " cites unknown " + k); used.add(k); }
  }
  assert.deepEqual(Object.keys(SRC).filter(k => !used.has(k)), []);
});

test("sources: monographs open Health Canada's database and carry their date; the rest link securely", () => {
  for (const [k, s] of Object.entries(SRC)) {
    assert.ok(s.w && s.t, k);
    if (s.w === "HC") {
      assert.match(s.u, /^https:\/\/health-products\.canada\.ca\/dpd-bdpp\/info\?lang=eng&code=\d+$/, k);
      assert.match(s.d, /^20\d\d-\d\d-\d\d$/, k + " monograph date");
    } else if (s.u) assert.match(s.u, /^https:\/\//, k);
    else assert.ok(k === "acr15" || s.w === "Practice", k + " has no link");
  }
});

test("written for Canada: no em-dashes, cut-off text or Elentra, and SI units", () => {
  const text = JSON.stringify([DRUGS, PREP, BASE, SITS, SRC, H.val("IBD_SOON"), H.val("IBD_ORDER")]);
  assert.deepEqual(text.match(/[—…]|elentra/gi), null);
  assert.deepEqual(text.match(/mg\/dL|µg\/mL|ng\/mL|\bmcg\b|mmol\/dL/g), null);
  const view = fs.readFileSync(path.join(ROOT, "ibd-view.js"), "utf8");
  assert.deepEqual(view.match(/—/g), null);
});

test("off-label use in Canada is flagged on the card", () => {
  assert.deepEqual(DRUGS.filter(d => d.off).map(d => d.id), ["thiopurines", "mtx", "cyclosporine", "certolizumab"]);
});

test("situations judge real drugs, with a verdict, a reason and a source", () => {
  assert.equal(new Set(SITS.map(s => s.id)).size, SITS.length);
  for (const s of SITS) {
    assert.ok(s.n && s.sum, s.id);
    for (const [id, r] of Object.entries(s.r)) {
      assert.ok(byId[id], s.id + " names unknown drug " + id);
      assert.ok(["ok", "care", "avoid"].includes(r[0]), s.id + " " + id);
    }
  }
  const preg = SITS.find(s => s.id === "preg").r;
  for (const id of ["mtx", "tofacitinib", "upadacitinib", "ozanimod", "etrasimod"]) assert.equal(preg[id][0], "avoid", id);
  for (const id of ["infliximab", "adalimumab", "vedolizumab", "ustekinumab", "thiopurines"]) assert.equal(preg[id][0], "ok", id);
});

test("each work-up adds what that drug needs to the shared tests", () => {
  const own = id => H.val(`ibdWorkup(IBD_BY_ID.${id}).filter(x => x.own).map(x => x.line[0]).join(" ")`);
  assert.match(own("thiopurines"), /TPMT/);
  assert.match(own("thiopurines"), /NUDT15/);
  assert.match(own("tofacitinib"), /lipid/i);
  assert.match(own("upadacitinib"), /lipid/i);
  for (const id of ["ozanimod", "etrasimod"]) { assert.match(own(id), /ECG/, id); assert.match(own(id), /eye|fundus/i, id); }
  // Every advanced therapy starts from TB and hepatitis B.
  for (const d of DRUGS.filter(d => ["tnf", "itg", "il", "jak", "s1p"].includes(d.cls)))
    for (const id of ["tb", "hbv"]) assert.ok(d.before.base.includes(id), d.id + " " + id);
});

test("serious side effects name the specific cancers and harms, not just 'cancer'", () => {
  const harm = id => byId[id].harm.map(l => l[0]).join(" ");
  assert.match(harm("thiopurines"), /Pancreatitis/);
  assert.match(harm("thiopurines"), /hepatosplenic T-cell lymphoma/);
  assert.match(harm("thiopurines"), /melanoma/);
  for (const id of ["infliximab", "adalimumab", "golimumab", "certolizumab"]) {
    assert.match(harm(id), /Hepatosplenic T-cell lymphoma/, id);
    assert.match(harm(id), /melanoma, Merkel cell|melanoma and Merkel cell/, id);
  }
  assert.match(harm("infliximab"), /Hodgkin/);
  assert.match(harm("tofacitinib"), /lung cancer/);
  assert.match(harm("ozanimod"), /basal cell/);
  // Past cancer is never left vague.
  const text = JSON.stringify(DRUGS);
  assert.doesNotMatch(text, /Past cancer: weigh carefully\./);
  assert.doesNotMatch(text, /"(Serious infections including TB; )?lymphoma and other cancers\."/i);
  assert.equal(H.val(`ibdSearch(IBD_DRUGS, "pancreatitis")[0].id`), "thiopurines");
});

// A card's line on this, resting on its own monograph.
const says = (id, src, part, re) =>
  assert.ok(byId[id][part].some(l => re.test(l[0]) && keys(l).includes(src)), `${id} ${part} has no ${re} from ${src}`);

test("Skyrizi's card carries its label's infection, liver and allergy warnings", () => {
  says("risankizumab", "hcSkyrizi", "avoid", /active infection/i);
  says("risankizumab", "hcSkyrizi", "avoid", /cirrhosis/i);
  says("risankizumab", "hcSkyrizi", "harm", /drug-induced liver injury/i);
  says("risankizumab", "hcSkyrizi", "harm", /anaphylaxis/i);
  says("risankizumab", "hcSkyrizi", "monitor", /bilirubin/i);
});

test("Rinvoq's card says the liquid isn't for IBD, and carries the blood sugar and semen colour warnings", () => {
  says("upadacitinib", "hcRinvoq", "use", /from age 2, juvenile idiopathic arthritis/i);
  says("upadacitinib", "hcRinvoq", "use", /Rinvoq Junior.*juvenile arthritis only.*not IBD/i);
  says("upadacitinib", "hcRinvoq", "harm", /low blood sugar/i);
  says("upadacitinib", "hcRinvoq", "monitor", /semen/i);
  assert.deepEqual(H.val(`ibdSearch(IBD_DRUGS, "Rinvoq Junior").map(d => d.id)`), ["upadacitinib"]);
});

test("Rinvoq's card says who shouldn't start it, as its label does", () => {
  for (const re of [/any active infection, even chronic or localized, or active TB: don't start/i, /hepatitis B or C: .*reactivated.*liver specialist/i,
    /raised clot risk: weigh first.*clot symptoms: stop it/i, /65 or older.*smokers.*cardiac or cancer risk/i, /asian patients.*shingles/i,
    /non-melanoma skin cancer.*return.*30 mg/i, /live vaccines: none during treatment or just before/i, /azathioprine, 6-MP, cyclosporine, tacrolimus/,
    /rifampin.*St\. John's wort.*grapefruit/i, /stoma output.*consider another drug/i])
    says("upadacitinib", "hcRinvoq", "avoid", re);
  says("upadacitinib", "hcRinvoq", "preg", /no breastfeeding until 6 days/i);
});

test("Rinvoq's card says when to hold it or stop it, as its label does", () => {
  says("upadacitinib", "hcRinvoq", "harm", /anaphylaxis and angioedema: stop it/i);
  for (const re of [/serious or opportunistic infection: hold it until controlled.*shingles: consider a pause/i, /pause if drug liver injury is suspected/i,
    /muscle pain or weakness: check CK.*belly pain: look for perforation/i, /new cancer, heart attack or stroke: weigh whether to continue/i])
    says("upadacitinib", "hcRinvoq", "monitor", re);
});

test("Skyrizi's card says to hold it for an important infection, and to keep watching for TB", () => {
  says("risankizumab", "hcSkyrizi", "avoid", /active infection.*care with a chronic or recurring one/i);
  says("risankizumab", "hcSkyrizi", "monitor", /TB during and after treatment.*infection: hold it until it clears/i);
});

test("both JAK cards ask about past infections, TB exposure and time where TB or fungi are endemic", () => {
  for (const [id, k] of [["tofacitinib", "hcXeljanz"], ["upadacitinib", "hcRinvoq"]])
    says(id, k, "avoid", /opportunistic infection.*recurring infections.*TB exposure.*endemic TB or fungi/i);
});

test("both JAK cards say to keep watching for infection after stopping, to rethink after a new cancer, and to take care after a skin cancer", () => {
  for (const [id, k] of [["tofacitinib", "hcXeljanz"], ["upadacitinib", "hcRinvoq"]]) {
    says(id, k, "monitor", /watch for infection.*during and after treatment/i);
    says(id, k, "monitor", /new cancer.*weigh whether to continue/i);
    says(id, k, "avoid", /weigh carefully\. care after non-melanoma skin cancer too/i);
  }
});

test("Xeljanz's card carries its label's heart rate, infection, hepatitis, fracture and blood sugar warnings", () => {
  for (const re of [/active infection/i, /hepatitis B or C/i, /resting rate is under 60/i, /beta blockers/i, /other JAK inhibitors/i, /grapefruit/i, /diverticulitis/i])
    says("tofacitinib", "hcXeljanz", "avoid", re);
  for (const re of [/low blood sugar/i, /fractures/i, /PML/, /retinal vein/i, /\bCK\b/]) says("tofacitinib", "hcXeljanz", "harm", re);
  for (const re of [/pulse and blood pressure/i, /once a year/i, /muscle pain or weakness/i]) says("tofacitinib", "hcXeljanz", "monitor", re);
});

test("the thiopurine card carries both labels' boxed warnings, interactions and later harms", () => {
  const w = byId.thiopurines.warn;
  assert.ok(w, "thiopurines have no boxed warning");
  assert.deepEqual(keys(w), ["hcImuran", "hcPurinethol"]);
  for (const re of [/hepatosplenic T-cell lymphoma/i, /marrow/i, /infection/i, /macrophage activation/i, /fetus/i, /liver/i]) assert.match(w[0], re);
  says("thiopurines", "hcPurinethol", "dose", /6-MP to a third or a quarter/i);
  says("thiopurines", "hcPurinethol", "dose", /kidney or liver impairment/i);
  for (const re of [/febuxostat/i, /live vaccines/i, /warfarin/i]) says("thiopurines", "hcImuran", "avoid", re);
  // Neither label says to avoid both drugs after pancreatitis, or when it comes on; these two studies do.
  says("thiopurines", "apt13mp", "avoid", /past pancreatitis on either drug: use neither/i);
  says("thiopurines", "jcc16aza", "harm", /pancreatitis.*7%.*first weeks.*smokers/i);
  says("thiopurines", "hcImuran", "harm", /EBV or CMV can trigger/);
  for (const re of [/platelets with a big spleen/i, /myelodysplastic/i, /pellagra/i]) says("thiopurines", "hcImuran", "harm", re);
  says("thiopurines", "hcImuran", "preg", /cholestasis of pregnancy/i);
  assert.ok(byId.thiopurines.before.base.includes("renal"), "thiopurines start from kidney function");
  for (const re of [/fall in counts/i, /chickenpox or shingles/i]) says("thiopurines", "hcImuran", "monitor", re);
  says("thiopurines", "hcPurinethol", "differ", /contraception/i);
});

test("Metoject's card carries its label's boxed warning, infection, fluid and interaction warnings", () => {
  const w = byId.mtx.warn;
  assert.ok(w, "methotrexate has no boxed warning");
  assert.deepEqual(keys(w), ["hcMetoject"]);
  for (const re of [/once a week/i, /death/i, /birth defects/i, /exclude pregnancy/i]) assert.match(w[0], re);
  says("mtx", "hcMetoject", "dose", /creatinine clearance/i);
  for (const re of [/hepatitis B or C/i, /active infection/i, /peptic ulcer/i, /ascites/i, /TMP-SMX/]) says("mtx", "hcMetoject", "avoid", re);
  for (const re of [/fatty liver/i, /PML/, /Stevens-Johnson/i, /sperm/i]) says("mtx", "hcMetoject", "harm", re);
  says("mtx", "hcMetoject", "monitor", /albumin/i);
  for (const re of [/6 months to a year/i, /every 1 to 2 months/i]) says("mtx", "hcMetoject", "differ", re);
});

test("the mesalamine card carries its labels' ulcer, urinary, allergy and blood count warnings", () => {
  says("mesalamine", "hcPentasa", "avoid", /peptic ulcer or urinary obstruction/i);
  says("mesalamine", "hcMezavant", "avoid", /sulfasalazine.*asthma/i);
  says("mesalamine", "hcMezavant", "harm", /pancreatitis/i);
  // Neither label calls it rare.
  assert.ok(!byId.mesalamine.harm.some(l => /intracranial hypertension, rare/i.test(l[0])), "raised intracranial pressure isn't called rare");
  assert.ok(!byId.mesalamine.harm.some(l => /interstitial nephritis.*rare/i.test(l[0])), "kidney injury isn't called rare");
  says("mesalamine", "hcMezavant", "harm", /kidney failure/i);
  says("mesalamine", "hcPentasa", "monitor", /kidney-toxic drugs.*stop/i);
  says("mesalamine", "hcPentasa", "monitor", /CBC and liver tests/);
  for (const id of ["cbc", "liver"]) assert.ok(byId.mesalamine.before.base.includes(id), "mesalamine starts from " + id);
  says("mesalamine", "hcMezavant", "preg", /breastfed baby.*diarrhea/i);
});

test("Salazopyrin's card carries its label's liver, infection, kidney and stop-now warnings", () => {
  for (const re of [/severe liver impairment/i, /blood disorder/i, /azathioprine or 6-MP/i]) says("sulfasalazine", "hcSalaz", "avoid", re);
  for (const re of [/first rash or mucosal sore/i, /liver failure/i, /pancreatitis/i, /sepsis/i, /interstitial nephritis/i]) says("sulfasalazine", "hcSalaz", "harm", re);
  for (const re of [/sore throat/i, /lab assays/i, /whole in the stool/i]) says("sulfasalazine", "hcSalaz", "monitor", re);
  says("sulfasalazine", "hcSalaz", "preg", /bloody stools/i);
});

test("the budesonide card says which product each contraindication belongs to", () => {
  says("budesonide", "hcUceris", "avoid", /Uceris.*latent TB.*ocular herpes/i);
  says("budesonide", "hcCortiment", "avoid", /soy or peanut/i);
  says("budesonide", "hcEntEnema", "avoid", /perforation.*Entocort Enema/i);
  says("budesonide", "hcEntEnema", "avoid", /untreated infection/i);
  says("budesonide", "hcEntocort", "avoid", /grapefruit/i);
  says("budesonide", "hcUceris", "avoid", /severe liver impairment/i);
  says("budesonide", "hcEntocort", "avoid", /6 mg a day at most/i);
  says("budesonide", "hcEntocort", "avoid", /osteoporosis, diabetes/i);
  says("budesonide", "hcEntocort", "harm", /chickenpox/i);
  says("budesonide", "hcCortiment", "harm", /anaphylaxis/i);
  says("budesonide", "hcEntocort", "monitor", /adrenal function and CBC/i);
  says("budesonide", "hcUceris", "monitor", /surgery/i);
  says("budesonide", "hcUceris", "monitor", /bowel prep/i);
  says("budesonide", "hcEntocort", "preg", /newborn/i);
});

test("the prednisone card carries its label's fungal, TB, bowel, heart and stress-dose warnings", () => {
  for (const re of [/systemic fungal infection/i, /latent TB/i, /threatened perforation/i, /recent heart attack/i, /ocular herpes/i, /cyclosporine.*seizures/i])
    says("steroids", "hcPred", "avoid", re);
  for (const re of [/surgery/i, /warfarin/i]) says("steroids", "hcPred", "monitor", re);
  says("steroids", "hcPred", "preg", /newborn/i);
});

test("Neoral's card carries its label's boxed warning, interactions, IV reaction, pregnancy and creatinine rules", () => {
  const w = byId.cyclosporine.warn;
  assert.ok(w, "cyclosporine has no boxed warning");
  assert.deepEqual(keys(w), ["hcNeoral"]);
  for (const re of [/experienced/i, /drug levels/i, /infection/i, /lymphoma/i]) assert.match(w[0], re);
  for (const re of [/kidney or liver function/i, /dabigatran/i, /colchicine/i, /NSAIDs/, /live vaccines/i]) says("cyclosporine", "hcNeoral", "avoid", re);
  // A lower dose is the label's advice for statins; digoxin and colchicine it says to watch.
  says("cyclosporine", "hcNeoral", "avoid", /lower the statin dose/i);
  for (const re of [/castor oil/i, /liver failure/i, /BK virus/i, /PML/, /thrombotic microangiopathy/i, /ACE inhibitors/i]) says("cyclosporine", "hcNeoral", "harm", re);
  for (const re of [/benefit outweighs the risk/i, /breastfeed/i]) says("cyclosporine", "hcNeoral", "preg", re);
  for (const re of [/creatinine over 30%/i, /PUVA/]) says("cyclosporine", "hcNeoral", "monitor", re);
});

test("all four anti-TNF cards carry the hepatitis B, fungal area, vaccine, blood count and demyelination warnings of their own label", () => {
  const src = {infliximab: "hcRemicade", adalimumab: "hcHumira", golimumab: "hcSimponi", certolizumab: "hcCimzia"};
  for (const [id, k] of Object.entries(src)) {
    says(id, k, "avoid", /HBsAg-positive.*months after stopping/i);
    says(id, k, "avoid", /histoplasmosis, blastomycosis or coccidioidomycosis/i);
    says(id, k, "avoid", /live vaccines.*other biologics/i);
    // The labels ask for caution, not great caution.
    says(id, k, "avoid", /demyelinating disease.*: caution/i);
    says(id, k, "avoid", /NYHA III or IV.*caution/i);
    says(id, k, "harm", /blood: low counts/i);
    says(id, k, "harm", /new psoriasis/i);
  }
  const ms = SITS.find(s => s.id === "ms");
  for (const id of Object.keys(src)) {
    assert.ok(ms.r[id], id + " is missing from MS or optic neuritis");
    assert.equal(ms.r[id][0], "avoid", id);
    assert.doesNotMatch(ms.r[id][1], /great caution/i, id);
    assert.ok(keys(["", ms.r[id][2]]).includes(src[id]), id);
  }
});

test("Remicade's card carries its label's allergy, liver, re-induction and after-infusion rules", () => {
  says("infliximab", "hcRemicade", "avoid", /mouse protein/i);
  assert.match(byId.infliximab.warn[0], /cancers.*children and teenagers/i);
  assert.ok(byId.infliximab.dose.ind.some(l => /consider stopping.*week 14/i.test(l[0])), "no fistula response by week 14 is a reason to consider stopping");
  says("infliximab", "hcRemicade", "avoid", /no more than 5 mg\/kg/i);
  says("infliximab", "hcRemicade", "avoid", /BCG bladder/i);
  says("infliximab", "hcRemicade", "harm", /ALT 5 times normal: stop/i);
  says("infliximab", "hcRemicade", "harm", /^Infusion reactions.*anaphylaxis/);
  says("infliximab", "hcRemicade", "harm", /^Restarted after a long gap: .*advises against a new 3-dose induction/);
  says("infliximab", "hcRemicade", "harm", /stroke.*24 hours.*vision/i);
  says("infliximab", "hcRemicade", "harm", /interstitial lung disease/i);
  says("infliximab", "hcRemicade", "monitor", /1 to 2 hours after/i);
  says("infliximab", "hcRemicade", "monitor", /TB.*negative/i);
  says("infliximab", "hcRemicade", "monitor", /heart failure: stop.*demyelinating disease( or seizures)?: consider stopping/i);
  says("infliximab", "hcRemicade", "monitor", /warfarin or cyclosporine/i);
  says("infliximab", "hcRemicade", "preg", /breastfed baby/i);
});

test("Humira's boxed warning starts with hepatosplenic T-cell lymphoma, and its card carries the liver, allergy and dysplasia lines", () => {
  const w = byId.adalimumab.warn;
  assert.deepEqual(keys(w), ["hcHumira"]);
  assert.match(w[0], /^Hepatosplenic T-cell lymphoma.*thiopurine.*infliximab/);
  assert.match(w[0], /TB and invasive fungal infections/);
  says("adalimumab", "hcHumira", "avoid", /intermediate uveitis/i);
  says("adalimumab", "hcHumira", "monitor", /TB.*during and after treatment.*falsely negative/i);
  says("adalimumab", "hcHumira", "harm", /anaphylaxis/i);
  says("adalimumab", "hcHumira", "harm", /liver failure/i);
  says("adalimumab", "hcHumira", "monitor", /PSC.*dysplasia/i);
  says("adalimumab", "hcHumira", "monitor", /demyelinating disease: consider stopping/i);
  says("adalimumab", "hcHumira", "monitor", /warfarin or cyclosporine/i);
});

test("Simponi's card carries its label's latex, anaphylaxis, 5-month watch, dysplasia and pregnancy lines", () => {
  says("golimumab", "hcSimponi", "avoid", /latex/i);
  says("golimumab", "hcSimponi", "avoid", /BCG bladder/i);
  says("golimumab", "hcSimponi", "harm", /agranulocytosis/i);
  says("golimumab", "hcSimponi", "harm", /anaphylaxis.*first dose/i);
  says("golimumab", "hcSimponi", "harm", /interstitial lung disease/i);
  says("golimumab", "hcSimponi", "monitor", /5 months after the last dose/i);
  says("golimumab", "hcSimponi", "monitor", /PSC.*dysplasia/i);
  says("golimumab", "hcSimponi", "monitor", /heart failure: stop/i);
  says("golimumab", "hcSimponi", "monitor", /warfarin or cyclosporine/i);
  says("golimumab", "hcSimponi", "preg", /6 months after the mother's last dose/i);
  says("golimumab", "hcSimponi", "differ", /contraception and no breastfeeding/i);
  says("golimumab", "gc25", "differ", /contraception and no breastfeeding/i);
});

test("Cimzia's card carries its label's infection contraindication, allergy, latex and blood test lines", () => {
  says("certolizumab", "hcCimzia", "avoid", /active TB or another severe infection/i);
  says("certolizumab", "hcCimzia", "avoid", /allergy to another anti-TNF/i);
  says("certolizumab", "hcCimzia", "avoid", /latex/i);
  says("certolizumab", "hcCimzia", "harm", /allergic reactions.*first dose/i);
  says("certolizumab", "hcCimzia", "monitor", /5 months after the last dose/i);
  says("certolizumab", "hcCimzia", "monitor", /aPTT/);
  says("certolizumab", "hcCimzia", "preg", /live vaccines/i);
});

test("Entyvio's card carries its label's infection, PML, infusion and first-injection lines", () => {
  says("vedolizumab", "hcEntyvio", "avoid", /TB, sepsis, CMV, Listeria.*controlled/i);
  says("vedolizumab", "hcEntyvio", "avoid", /anti-TNF, natalizumab or another biologic that suppresses/i);
  says("vedolizumab", "hcEntyvio", "harm", /PML.*hold it.*confirmed, stop/i);
  // The label only says the risk can't be ruled out; it never says there has been no case.
  assert.ok(!byId.vedolizumab.harm.some(l => /no confirmed case/i.test(l[0])), "the label doesn't say there is no confirmed case of PML");
  says("vedolizumab", "hcEntyvio", "harm", /infections: serious in 4%.*anal abscess/i);
  says("vedolizumab", "hcEntyvio", "monitor", /each infusion.*premedication/i);
  says("vedolizumab", "hcEntyvio", "monitor", /first SC dose/i);
  says("vedolizumab", "hcEntyvio", "monitor", /severe infection: hold it/i);
});

test("Stelara's card carries its label's vaccine, meat allergy, latex, lung and hold-it lines", () => {
  says("ustekinumab", "hcStelara", "avoid", /live vaccines.*at home/i);
  says("ustekinumab", "hcStelara", "avoid", /alpha-gal.*first dose/i);
  says("ustekinumab", "hcStelara", "avoid", /latex.*allergy shots/i);
  says("ustekinumab", "hcStelara", "harm", /CMV colitis/i);
  says("ustekinumab", "hcStelara", "harm", /eosinophilic pneumonia.*stop it/i);
  says("ustekinumab", "hcStelara", "harm", /anaphylaxis.*PRES.*stop it/i);
  says("ustekinumab", "hcStelara", "monitor", /serious infection: hold it/i);
});

test("Omvoh's card carries its label's infection, TB, allergy and baseline liver lines", () => {
  says("mirikizumab", "hcOmvoh", "avoid", /sepsis, active TB, hepatitis B, hepatitis C or HIV/i);
  says("mirikizumab", "hcOmvoh", "harm", /anaphylaxis/i);
  says("mirikizumab", "hcOmvoh", "monitor", /bilirubin at baseline/i);
  says("mirikizumab", "hcOmvoh", "monitor", /TB during and after.*serious infection/i);
});

test("Tremfya's card carries its label's TB, allergy, liver and stop-for-infection lines", () => {
  says("guselkumab", "hcTremfya", "avoid", /treat latent TB first/i);
  says("guselkumab", "hcTremfya", "harm", /anaphylaxis.*days after/i);
  says("guselkumab", "hcTremfya", "harm", /raised liver enzymes|liver:.*raised/i);
  says("guselkumab", "hcTremfya", "monitor", /TB during and after.*serious infection/i);
});

test("Zeposia's card carries its label's age, heart, infection, serotonin and liver test rules", () => {
  says("ozanimod", "hcZeposia", "avoid", /65 or older.*not authorized.*maintenance/i);
  says("ozanimod", "hcZeposia", "avoid", /^The label also says not to use it with: ischemic heart disease.*cardiac arrest.*sleep apnea.*cardiology first/);
  says("ozanimod", "hcZeposia", "avoid", /ask cardiology first.*QTc over 450.*recurrent syncope/i);
  says("ozanimod", "hcZeposia", "avoid", /severe active infection.*until it resolves/i);
  says("ozanimod", "hcZeposia", "avoid", /linezolid and methylene blue/i);
  says("ozanimod", "hcZeposia", "avoid", /SSRIs.*tramadol.*serotonin/i);
  says("ozanimod", "hcZeposia", "avoid", /gemfibrozil and rifampin/i);
  says("ozanimod", "hcZeposia", "avoid", /live vaccines.*3 months/i);
  // Liver failure has been reported; the label doesn't call it rare.
  says("ozanimod", "hcZeposia", "harm", /acute liver failure/i);
  assert.ok(!byId.ozanimod.harm.some(l => /rare acute liver failure/i.test(l[0])), "liver failure isn't called rare");
  says("ozanimod", "hcZeposia", "harm", /PRES.*stop/i);
  says("ozanimod", "hcZeposia", "harm", /FEV1/);
  says("ozanimod", "hcZeposia", "monitor", /months 1, 3, 6, 9 and 12.*5 times normal/i);
  says("ozanimod", "hcZeposia", "monitor", /serious infection.*PML/i);
  says("ozanimod", "hcZeposia", "monitor", /PUVA/);
  says("ozanimod", "hcZeposia", "monitor", /after stopping.*infection for 3 months/i);
});

test("Velsipity's card carries its label's cardiology, infection, eye and missed-dose rules", () => {
  says("etrasimod", "hcVelsipity", "avoid", /any active infection/i);
  // Two lists, by what to look for: as one line it ran nine rows on a phone.
  says("etrasimod", "hcVelsipity", "avoid", /^Ask cardiology first, rhythm: QTc.*antiarrhythmics.*under 50.*Mobitz I/);
  says("etrasimod", "hcVelsipity", "avoid", /^Ask cardiology first, heart and vessels: ischemic heart disease.*stroke.*hypertension.*sleep apnea/);
  says("etrasimod", "hcVelsipity", "avoid", /^Pregnant, breastfeeding/);
  // It read as if breastfeeding were part of the contraception rule.
  assert.ok(!byId.etrasimod.avoid.some(l => /Pregnancy without effective contraception/.test(l[0])), "pregnancy itself is a contraindication");
  says("etrasimod", "hcVelsipity", "harm", /macular edema.*diabetes.*stop/i);
  says("etrasimod", "hcVelsipity", "harm", /PRES.*stop/i);
  says("etrasimod", "hcVelsipity", "monitor", /fundus exam/i);
  says("etrasimod", "hcVelsipity", "monitor", /5 weeks after the last dose/i);
  says("etrasimod", "hcVelsipity", "monitor", /PUVA/);
  assert.ok(byId.etrasimod.dose.adj.some(l => /missed doses.*how to restart/i.test(l[0]) && keys(l).includes("hcVelsipity")), "no missed-dose rule");
});

// The first read-back asked whether each line was true. These came from the second question, asked
// of every "avoid", "hold" and "stop" sentence in the labels: is it on the card at all?
test("the anti-TNF cards rule out any important active infection, and say what to stop for, as each label does", () => {
  says("infliximab", "hcRemicade", "avoid", /severe infection.*any other important active infection.*chronic or recurring/i);
  for (const [id, k] of [["adalimumab", "hcHumira"], ["golimumab", "hcSimponi"]])
    says(id, k, "avoid", /severe infection.*any active infection, even a chronic or localized one.*recurring infections/i);
  says("certolizumab", "hcCimzia", "avoid", /any important one, even chronic or localized.*recurring infections/i);
  for (const [id, k] of [["infliximab", "hcRemicade"], ["adalimumab", "hcHumira"], ["golimumab", "hcSimponi"], ["certolizumab", "hcCimzia"]])
    says(id, k, "monitor", /serious infection.*lupus-like syndrome.*: stop\./i);
  says("certolizumab", "hcCimzia", "monitor", /hepatitis B reactivation: stop, and start antiviral/i);
  says("infliximab", "hcRemicade", "harm", /^Infusion reactions.*stop it for a severe one/i);
  // Two of the four labels ask for care after past low counts.
  for (const [id, k] of [["infliximab", "hcRemicade"], ["golimumab", "hcSimponi"]]) says(id, k, "harm", /blood: low counts.*low before/i);
  says("golimumab", "hcSimponi", "avoid", /liver impairment: not studied/i);
  says("adalimumab", "hcHumira", "monitor", /crohn's.*fixed stricture.*surgery/i);
});

test("the biologic cards ask about TB areas, seizures, earlier drugs and a new cancer where their labels do", () => {
  says("adalimumab", "hcHumira", "avoid", /^TB exposure, or time in areas with endemic TB, histoplasmosis/);
  says("golimumab", "hcSimponi", "avoid", /^Time in areas with endemic TB, histoplasmosis/);
  says("certolizumab", "hcCimzia", "avoid", /^Past opportunistic infection, TB exposure, or time in areas with endemic TB, histoplasmosis/);
  for (const [id, k] of [["infliximab", "hcRemicade"], ["adalimumab", "hcHumira"], ["golimumab", "hcSimponi"], ["ustekinumab", "hcStelara"]])
    says(id, k, "avoid", /^Past cancer, or a new one on treatment: /);
  says("infliximab", "hcRemicade", "avoid", /demyelinating disease.*seizure disorder: caution/i);
  says("infliximab", "hcRemicade", "monitor", /new demyelinating disease or seizures: consider stopping/i);
  says("vedolizumab", "hcEntyvio", "avoid", /^Past natalizumab or rituximab: not recommended/);
});

test("the other biologic cards say to stop for a severe reaction, and take care with infections that keep coming back", () => {
  says("vedolizumab", "hcEntyvio", "harm", /^Infusion reactions and anaphylaxis.*stop it for a severe one/i);
  says("ustekinumab", "hcStelara", "avoid", /severe infection.*any other important active infection.*chronic or recurring/i);
  says("mirikizumab", "hcOmvoh", "avoid", /care with a chronic or recurring infection/i);
});

test("the S1P and JAK cards say to stop for confirmed PML or liver injury, and who gets more infections", () => {
  says("ozanimod", "hcZeposia", "harm", /liver: .*stop it if significant injury is confirmed/i);
  says("ozanimod", "hcZeposia", "avoid", /severe liver impairment: not recommended\. milder liver disease: care/i);
  for (const [id, k] of [["ozanimod", "hcZeposia"], ["etrasimod", "hcVelsipity"]]) says(id, k, "monitor", /suspected PML.*hold it.*confirmed PML: stop/i);
  says("tofacitinib", "hcXeljanz", "avoid", /asian patients.*shingles and opportunistic infections/i);
});

test("past TB without proof of treatment sits on the shared card, with every label that asks about it", () => {
  const l = PREP.positive.find(x => /past TB without proof of full treatment/i.test(x[0]));
  assert.ok(l, "the shared card says nothing on past TB");
  assert.match(l[0], /despite a negative test/i);
  for (const k of ["hcRemicade", "hcHumira", "hcSimponi", "hcStelara", "hcSkyrizi", "hcOmvoh", "hcTremfya", "hcXeljanz", "hcRinvoq"]) assert.ok(keys(l).includes(k), k);
  // On one card alone it read as if the other labels didn't ask.
  assert.deepEqual(DRUGS.filter(d => d.avoid.some(x => /past TB/i.test(x[0]))).map(d => d.id), []);
});

test("the older immunosuppressant cards carry their labels' hold, stop and check-first rules", () => {
  const first = (id, src, re) => assert.ok(byId[id].before.extra.some(l => re.test(l[0]) && keys(l).includes(src)), `${id} work-up has no ${re} from ${src}`);
  says("thiopurines", "hcImuran", "dose", /azathioprine tablets: not with milk or dairy/i);
  says("thiopurines", "hcImuran", "harm", /^Infections, including PML.*lower dose or another drug/);
  for (const k of ["hcImuran", "hcPurinethol"]) says("thiopurines", k, "monitor", /jaundice, hepatitis or cholestasis: hold it/i);
  says("thiopurines", "hcImuran", "monitor", /anesthetist/i);
  says("thiopurines", "hcImuran", "preg", /blood counts more often in pregnancy/i);
  says("mtx", "hcMetoject", "avoid", /^Alcohol: .*none/);
  says("mtx", "hcMetoject", "avoid", /azathioprine, sulfasalazine.*watch the liver/i);
  says("mtx", "hcMetoject", "harm", /^Marrow: .*stop at once for a significant fall in counts/i);
  says("mtx", "hcMetoject", "dose", /^First SC injection: .*supervision/);
  first("mtx", "hcMetoject", /B12 before folic acid/);
  says("cyclosporine", "hcNeoral", "harm", /^Nerves: .*if severe, consider a lower dose or stopping/i);
  says("cyclosporine", "hcNeoral", "harm", /lymphoma and skin cancers.*stop if a cancer develops/i);
  says("cyclosporine", "hcNeoral", "monitor", /creatinine over 30%.*half if over 50%.*a month later/i);
  says("cyclosporine", "hcNeoral", "monitor", /high blood pressure: no diuretics.*diltiazem, verapamil or nicardipine/i);
  first("cyclosporine", "hcNeoral", /creatinine at least twice/i);
  assert.ok((byId.cyclosporine.differ || []).some(l => /IV form for transplant/i.test(l[0]) && keys(l).includes("hcNeoral")), "the label keeps the IV form for transplant");
});

test("the steroid and 5-ASA cards name the drugs to keep apart, who needs care, and when to check the blood", () => {
  for (const k of ["hcEntocort", "hcCortiment", "hcUceris"]) says("budesonide", k, "avoid", /ketoconazole, itraconazole, ritonavir, cobicistat, erythromycin and grapefruit: avoid/i);
  says("budesonide", "hcCortiment", "harm", /infection: .*lower dose or stopping/i);
  says("steroids", "hcPred", "avoid", /hypertension, kidney impairment, osteoporosis or myasthenia gravis.*cirrhosis and hypothyroidism/i);
  says("mesalamine", "hcPentasa", "avoid", /severe kidney impairment.*milder: only if the benefit outweighs the risk/i);
  says("mesalamine", "hcMezavant", "harm", /^Heart: .*prone to either/);
  for (const k of ["hcMezavant", "hcPentasa"]) says("mesalamine", k, "monitor", /^Bleeding, bruising, fever or sore throat: .*stop it/);
  says("sulfasalazine", "hcSalaz", "avoid", /^Digoxin: .*methenamine: not together/i);
});

test("the situations carry what the labels say on age, heart failure, pregnancy and breastfeeding", () => {
  const r = id => SITS.find(s => s.id === id).r;
  const is = (sit, id, verdict, re, src) => {
    const x = r(sit)[id];
    assert.ok(x, sit + " has no " + id);
    assert.equal(x[0], verdict, sit + " " + id);
    assert.match(x[1], re);
    assert.equal(x[2], src);
  };
  is("old", "ozanimod", "care", /not authorized to maintain UC/i, "hcZeposia");
  is("old", "etrasimod", "care", /65 or older/i, "hcVelsipity");
  is("old", "mesalamine", "care", /twice as high.*start low.*kidneys/i, "hcMezavant hcPentasa");
  is("old", "mtx", "care", /lower dose/i, "hcMetoject");
  is("old", "cyclosporine", "care", /kidney/i, "hcNeoral");
  is("old", "upadacitinib", "care", /only maintenance dose.*serious infections/i, "hcRinvoq");
  is("hf", "steroids", "care", /strictly necessary/i, "hcPred");
  is("preg", "cyclosporine", "care", /benefit outweighs the risk/i, "hcNeoral");
  is("bf", "cyclosporine", "avoid", /label/i, "hcNeoral");
  // "Contraindicated in NYHA III or IV" on its own reads as if milder failure were fine.
  for (const [id, k] of [["infliximab", "hcRemicade"], ["adalimumab", "hcHumira"], ["golimumab", "hcSimponi"], ["certolizumab", "hcCimzia"]])
    is("hf", id, "avoid", /milder: caution/i, k);
  is("hf", "infliximab", "avoid", /no more than 5 mg\/kg/, "hcRemicade");
  is("hf", "ozanimod", "avoid", /milder: the label says not to use it/i, "hcZeposia");
  is("hf", "etrasimod", "avoid", /milder: ask cardiology first/i, "hcVelsipity");
  const hf = SITS.find(s => s.id === "hf");
  for (const k of ["hcRemicade", "hcZeposia"]) assert.ok(keys(["", hf.src]).includes(k), "the heart failure summary doesn't cite " + k);
  // All four anti-TNF labels report new psoriasis.
  is("pso", "certolizumab", "care", /new psoriasis/i, "hcCimzia");
  is("pso", "golimumab", "care", /new psoriasis/i, "hcSimponi");
});

test("the labels' live-vaccine waits for babies count from birth or from the mother's last dose, as each label does", () => {
  const l = H.val("IBD_PREP").babies.find(x => /labels are stricter/i.test(x[0]));
  assert.ok(l);
  const [birth, last] = l[0].split(/after the mother's last dose/i);
  assert.match(birth, /after birth.*infliximab 12 months.*ustekinumab 6 months/i);
  assert.match(last, /golimumab 6 months.*adalimumab 5 months/i);
  for (const k of ["hcRemicade", "hcStelara", "hcSimponi", "hcHumira"]) assert.ok(keys(l).includes(k), k);
});

test("the copied work-up reads like an order list", () => {
  const up = H.val("ibdWorkupText(IBD_BY_ID.upadacitinib)");
  assert.match(up, /^Before upadacitinib:\n- IGRA/);
  assert.match(up, /lipid/i);
  assert.match(H.val("ibdWorkupText(IBD_BY_ID.mesalamine)"), /^Before mesalamine \(5-ASA\):/);
  assert.match(H.val("ibdWorkupText(null)"), /^Before advanced therapy:\n(- .+\n)+- Pregnancy test/);
});

test("search finds drugs by brand, test and class", () => {
  const find = q => H.val(`ibdSearch(IBD_DRUGS, ${JSON.stringify(q)}).map(d => d.id)`);
  assert.deepEqual(find("Skyrizi"), ["risankizumab"]);
  assert.deepEqual(find("remicade"), ["infliximab"]);
  assert.deepEqual(find("ecg"), ["ozanimod", "etrasimod"]);
  assert.equal(find("tpmt")[0], "thiopurines");
  assert.deepEqual(find("jak").slice(0, 2), ["tofacitinib", "upadacitinib"]);
  assert.deepEqual(find("zzz"), []);
});

// ---- The view -------------------------------------------------------------------------------
test("Guides has an IBD drugs view, with the map, the shared card and every drug", () => {
  const h = phone();
  const html = h.html();
  assert.match(html, /class="segtabs four"/);
  assert.match(html, /class="on" data-action="guidestab" data-tab="d" aria-current="page">IBD drugs</);
  assert.match(html, /class="monitor guidemon ibdmon intro"/);
  assert.equal((html.match(/data-action="guidesdmap"/g) || []).length, 7);
  assert.match(html, /id="ibd-prep"/);
  assert.equal((html.match(/<article class="dr /g) || []).length, 20);
  assert.match(html, /Not in Canada yet/);
  assert.match(html, /Cards last updated [A-Z][a-z]{2} \d{1,2}, 20\d\d, from (current )?Health Canada monographs\./);
  assert.match(html, /Reference tool: check the monograph/);
});

test("the footer gives the Sunday check's date and names a newer monograph only while it waits", () => {
  const foot = ibd => {
    const h = load({today: "2026-12-14"});
    h.run(`guidesAccept(${JSON.stringify({...LIB, ibd})}); guidesRedraw();`);
    h.click("tab", {page: "guides"});
    h.click("guidestab", {tab: "d"});
    return h.html().match(/<p class="bfoot">(.*?) Tags:/)[1];
  };
  const reviewed = H.val("IBD_CHECKED"), stelara = SRC.hcStelara.d;
  // No check in the file (an older guides.json): the review date alone.
  assert.match(foot(undefined), /^Cards last updated [A-Z][a-z]{2} \d{1,2}, 20\d\d, from current Health Canada monographs\.$/);
  assert.doesNotMatch(foot(undefined), /Sunday/);
  // A check that found nothing, or a monograph the card has since taken: just the date.
  for (const pm of [{}, {hcStelara: stelara}]) {
    const f = foot({d: "2026-12-13", pm});
    assert.match(f, /from current Health Canada monographs\. Health Canada's drug database is rechecked every Sunday, last on Dec 13\.$/);
    assert.doesNotMatch(f, /waiting/);
  }
  // A newer monograph than the card's: named, and "current" is dropped.
  const f = foot({d: "2026-12-13", pm: {hcStelara: "2099-01-01", hcSkyrizi: "2099-01-01", nope: "2099-01-01"}});
  assert.match(f, /from Health Canada monographs\. .*last on Dec 13, which found 2 newer monographs waiting for review: Stelara, Skyrizi\.$/);
  // A malformed block is ignored.
  assert.doesNotMatch(foot({d: "Sunday", pm: {hcStelara: "2099-01-01"}}), /Sunday/);
  for (const s of Object.values(SRC).filter(s => s.w === "HC")) assert.ok(reviewed >= s.d, `reviewed ${reviewed}, before the ${s.t} of ${s.d}`);
});

test("a card with a newer monograph waiting says so on its row and at its top, with the way to it", () => {
  const drugs = pm => {
    const h = load({today: "2026-12-22"});
    h.run(`guidesAccept(${JSON.stringify({...LIB, ibd: {d: "2026-12-21", pm}})}); guidesRedraw();`);
    h.click("tab", {page: "guides"}); h.click("guidestab", {tab: "d"});
    return h;
  };
  const tag = /<span class="dr-new">.*?Newer monograph<\/span>/, art = (h, id) => new RegExp(`<article [^>]*id="d-${id}">.*?</article>`, "s").exec(h.html())[0];
  const h = drugs({hcRinvoq: "2099-01-02"}), mine = SRC.hcRinvoq.d;
  assert.match(art(h, "upadacitinib"), tag);
  assert.equal((h.html().match(/class="dr-new"/g) || []).length, 1, "only the card that rests on it");
  h.click("guidesdrug", {id: "upadacitinib"});
  const open = art(h, "upadacitinib"), at = open.indexOf(`<a class="dr-newer" href="${SRC.hcRinvoq.u.replace(/&/g, "&amp;")}" target="_blank" rel="noopener">`);
  assert.ok(at > 0 && at < open.indexOf("Health Canada boxed warning"), "before anything it would change");
  assert.ok(open.slice(at).includes("Health Canada has a newer Rinvoq monograph, dated Jan 2, 2099. " +
    `This card uses the one from ${H.val(`guidesDay("${mine}")`)}, ${mine.slice(0, 4)}.`));
  assert.doesNotMatch(open, tag, "said once");
  h.click("guidesdchip", {chip: "s:oral"});
  assert.match(h.html(), /Health Canada has a newer Rinvoq monograph/, "in a situation's list too");
  assert.doesNotMatch(drugs({}).html(), /dr-new/);
  assert.doesNotMatch(drugs({hcRinvoq: mine}).html(), /dr-new/, "gone once the card takes it");
});

test("the map plays its entrance once per visit", () => {
  const h = phone();
  assert.match(h.html(), /<animateMotion/);
  h.click("guidesdrug", {id: "vedolizumab"});
  assert.doesNotMatch(h.html(), /<animateMotion|ibdmon intro/);
  h.click("guidestab", {tab: "g"});
  h.click("guidestab", {tab: "d"});
  assert.match(h.html(), /<animateMotion/);
});

test("a drug opens into its card and closes again", () => {
  const h = phone();
  h.click("guidesdrug", {id: "infliximab"});
  const html = h.html();
  assert.match(html, /<article class="dr c-tnf open fresh" id="d-infliximab">/);
  for (const sec of ["Use", "Dose", "Avoid or use with care", "Serious side effects", "Pregnancy and breastfeeding", "Before starting", "Once started", "Where sources differ", "Sources"])
    assert.ok(html.includes(`>${sec}</h4>`), sec);
  assert.match(html, /Health Canada boxed warning/);
  assert.match(html, /href="https:\/\/health-products\.canada\.ca\/dpd-bdpp\/info\?lang=eng&amp;code=\d+"/);
  assert.match(html, /<span class="st ca" title="[^"]*">HC<\/span>/);
  // Only the card just opened slides open; it is plain on the next draw.
  h.click("guidesdrug", {id: "vedolizumab"});
  assert.match(h.html(), /<article class="dr c-tnf open" id="d-infliximab">/);
  h.click("guidesdrug", {id: "infliximab"});
  assert.match(h.html(), /<article class="dr c-tnf" id="d-infliximab">/);
});

test("an off-label drug says so, and the list explains the dot", () => {
  const h = phone();
  assert.match(h.html(), /class="offkey"/);
  h.click("guidesdrug", {id: "certolizumab"});
  assert.match(h.html(), /class="dr-offnote".*Not approved for IBD in Canada/);
});

test("a target on the map shows its class and lights; tapping it again shows all", () => {
  const h = phone();
  h.click("guidesdmap", {pin: "jak"});
  let html = h.html();
  assert.match(html, /class="ibd-pin h-flu on"/);
  assert.match(html, /ibdmon picked/);
  assert.match(html, /JAK inhibitors\. <button/);
  assert.deepEqual([...html.matchAll(/id="d-([a-z]+)"/g)].map(m => m[1]), ["tofacitinib", "upadacitinib"]);
  assert.equal(h.val("guidesJump"), null);
  h.click("guidesdmap", {pin: "broad"});
  assert.deepEqual([...h.html().matchAll(/id="d-([a-z]+)"/g)].map(m => m[1]), ["budesonide", "steroids", "thiopurines", "mtx", "cyclosporine"]);
  h.click("guidesdmap", {pin: "broad"});
  assert.equal((h.html().match(/<article class="dr /g) || []).length, 20);
});

test("UC and Crohn's narrow the list", () => {
  const h = phone();
  h.click("guidesdchip", {chip: "uc"});
  const uc = [...h.html().matchAll(/id="d-([a-z]+)"/g)].map(m => m[1]);
  assert.ok(uc.length < 20 && uc.every(id => byId[id].dz.includes("uc")));
  h.click("guidesdchip", {chip: "cd"});
  const cd = [...h.html().matchAll(/id="d-([a-z]+)"/g)].map(m => m[1]);
  assert.ok(cd.length < 20 && cd.includes("certolizumab"));
  assert.ok(cd.every(id => byId[id].dz.includes("cd")));
});

test("chip rows in Guides keep their place, bring a newly picked chip into view and fade the edges with more chips", () => {
  const h = phone();
  h.run(`
    var __cls = new Set(), __on = {offsetLeft: 900, offsetWidth: 90, getAttribute: k => k === "data-chip" ? window.__chip : null};
    var __row = {scrollLeft: 0, clientWidth: 390, scrollWidth: 1300, querySelector: () => __on,
      classList: {toggle: (c, v) => { if (v) __cls.add(c); else __cls.delete(c); }}};
    document.querySelectorAll = () => [__row];
    window.__chip = "all"; guidesCatsAfterRender();
    __row.scrollLeft = 300; __row.onscroll();
    window.__chip = "s:pso"; guidesCatsAfterRender();`);
  // The new pick (900 to 990) ends up clear of the right fade.
  assert.equal(h.val("__row.scrollLeft"), 900 + 90 + 54 - 390);
  assert.deepEqual(h.val("[...__cls].sort()"), ["fl", "fr"]);
  // A redraw with the same pick keeps the place the user scrolled to.
  h.run(`__row.scrollLeft = 1300 - 390; __row.onscroll(); guidesCatsAfterRender();`);
  assert.equal(h.val("__row.scrollLeft"), 910);
  assert.deepEqual(h.val("[...__cls]"), ["fl"]);
});

test("a situation groups the drugs by verdict, each with its reason", () => {
  const h = phone();
  h.click("guidesdchip", {chip: "s:preg"});
  const html = h.html();
  assert.match(html, /<div class="ibd-sit"><p class="mono">Pregnancy<\/p>/);
  const at = s => html.indexOf(s);
  assert.ok(at(">Good fit<") < at(">Use with care<") && at(">Use with care<") < at(">Avoid<"));
  assert.ok(at(">Avoid<") < at('id="d-mtx"'));
  assert.ok(at('id="d-infliximab"') < at(">Use with care<"));
  assert.match(html, /<span class="dr-sub why">Contraindicated; stop 1 to 3 months before conception\.<\/span>/);
});

test("search: one match opens its card; a search about the shared card opens it", () => {
  const h = phone();
  h.run(`ibdField({id: "ibdq", value: "skyrizi", selectionStart: 7})`);
  let html = h.html();
  assert.match(html, /<article class="dr c-il open" id="d-risankizumab">/);
  assert.match(html, /1 of 20 drugs/);
  assert.match(html, /<mark>Skyrizi<\/mark>/);
  h.click("guidesdclear");
  h.run(`ibdField({id: "ibdq", value: "shingrix", selectionStart: 8})`);
  assert.match(h.html(), /<section class="ibd-prep open" id="ibd-prep">/);
  h.run(`ibdField({id: "ibdq", value: "nothing like this", selectionStart: 1})`);
  assert.match(h.html(), /No drug matches/);
});

test("the shared card opens with tests, results, vaccines, yearly checks and babies", () => {
  const h = phone();
  h.click("guidesdprep");
  const html = h.html();
  for (const sec of ["Tests", "If a result is positive", "Vaccines", "Once on therapy", "Starting in hospital", "Babies exposed in pregnancy"])
    assert.ok(html.includes(`>${sec}</h4>`), sec);
  assert.match(html, /Shingrix/);
  assert.match(html, /data-action="guidesdcopy">/);
});

test("copy: the work-up goes to the clipboard, or the toast says copying isn't available", async () => {
  const h = phone();
  h.click("guidesdcopy", {id: "upadacitinib"});
  assert.match(h.html(), /Copy isn't available here/);
  h.run(`navigator.clipboard = {writeText: t => { window.__copied = t; return Promise.resolve(); }}`);
  h.click("guidesdcopy", {id: "upadacitinib"});
  await new Promise(r => setImmediate(r));
  assert.match(h.val("window.__copied"), /^Before upadacitinib:/);
  assert.match(h.html(), /Copied the work-up/);
});

test("a deep link opens a drug's card from anywhere in the app", () => {
  const h = phone(null);
  h.click("tab", {page: "week"});
  h.click("guidesdopen", {id: "vedolizumab"});
  assert.equal(h.val("route.page"), "guides");
  assert.equal(h.val("guidesTab"), "d");
  assert.match(h.html(), /<article class="dr c-itg open" id="d-vedolizumab">/);
});

test("an IBD topic in Guidelines links to the drug reference", () => {
  const h = phone("g");
  h.click("guidestoggle", {id: "uc"});
  assert.match(h.html(), /data-action="guidestab" data-tab="d">.*Open the IBD drug reference/);
  h.click("guidestoggle", {id: "eoe"});
  assert.doesNotMatch(h.html().split('id="t-eoe"')[1] || "", /Open the IBD drug reference/);
});
