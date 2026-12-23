"use strict";
// GI Hub IBD drugs: one card per IBD drug sold in Canada, the work-up before
// advanced therapy, vaccines, and patient situations, each line tagged with
// its source. Written in our own words from the Health Canada monographs and
// the guidelines named in IBD_SRC; nothing is quoted. Pure: no DOM and no
// Store. Loaded after guides.js and before ibd-view.js.

const IBD_CHECKED = "2026-12-22";

// Sources: w is the short tag shown beside a line. Health Canada monographs
// link to the Drug Product Database page, which always opens the newest one;
// d is the one the card was checked against. Move it only once every section
// of the newer one has been compared with the card, not just the doses.
const IBD_DPD = code => "https://health-products.canada.ca/dpd-bdpp/info?lang=eng&code=" + code;
const IBD_SRC = {
  hcPentasa: {w: "HC", t: "Pentasa monograph", d: "2026-04-16", u: IBD_DPD(16855)},
  hcMezavant: {w: "HC", t: "Mezavant monograph", d: "2026-10-29", u: IBD_DPD(78289)},
  hcSalaz: {w: "HC", t: "Salazopyrin monograph", d: "2020-10-19", u: IBD_DPD(17417)},
  hcEntocort: {w: "HC", t: "Entocort capsules monograph", d: "2023-03-09", u: IBD_DPD(43534)},
  hcEntEnema: {w: "HC", t: "Entocort Enema monograph", d: "2023-03-31", u: IBD_DPD(16264)},
  hcPred: {w: "HC", t: "Teva-Prednisone monograph", d: "2025-01-15", u: IBD_DPD(507)},
  hcCortiment: {w: "HC", t: "Cortiment monograph", d: "2018-05-23", u: IBD_DPD(94275)},
  hcUceris: {w: "HC", t: "Uceris rectal foam monograph", d: "2020-04-15", u: IBD_DPD(98785)},
  hcImuran: {w: "HC", t: "Imuran monograph", d: "2026-09-09", u: IBD_DPD(1192)},
  hcPurinethol: {w: "HC", t: "Purinethol monograph", d: "2023-03-23", u: IBD_DPD(960)},
  hcMetoject: {w: "HC", t: "Metoject monograph", d: "2024-09-10", u: IBD_DPD(94144)},
  hcNeoral: {w: "HC", t: "Neoral and Sandimmune monograph", d: "2026-07-30", u: IBD_DPD(17814)},
  hcRemicade: {w: "HC", t: "Remicade monograph", d: "2025-01-30", u: IBD_DPD(67959)},
  hcRemsimaSC: {w: "HC", t: "Remsima SC monograph", d: "2026-09-17", u: IBD_DPD(100077)},
  hcHumira: {w: "HC", t: "Humira monograph", d: "2022-09-16", u: IBD_DPD(94543)},
  hcSimponi: {w: "HC", t: "Simponi monograph", d: "2026-04-07", u: IBD_DPD(81020)},
  hcCimzia: {w: "HC", t: "Cimzia monograph", d: "2019-11-13", u: IBD_DPD(81737)},
  hcEntyvio: {w: "HC", t: "Entyvio monograph", d: "2023-11-17", u: IBD_DPD(92117)},
  hcStelara: {w: "HC", t: "Stelara monograph", d: "2026-11-30", u: IBD_DPD(80608)},
  hcSkyrizi: {w: "HC", t: "Skyrizi monograph", d: "2026-12-10", u: IBD_DPD(100855)},
  hcOmvoh: {w: "HC", t: "Omvoh monograph", d: "2026-06-16", u: IBD_DPD(102858)},
  hcTremfya: {w: "HC", t: "Tremfya monograph", d: "2026-08-14", u: IBD_DPD(95860)},
  hcXeljanz: {w: "HC", t: "Xeljanz monograph", d: "2026-10-29", u: IBD_DPD(90863)},
  hcRinvoq: {w: "HC", t: "Rinvoq monograph", d: "2026-12-11", u: IBD_DPD(98509)},
  hcZeposia: {w: "HC", t: "Zeposia monograph", d: "2024-08-28", u: IBD_DPD(99535)},
  hcVelsipity: {w: "HC", t: "Velsipity monograph", d: "2026-02-12", u: IBD_DPD(103353)},

  cag21l: {w: "CAG", y: 2021, t: "IBD immunizations, part 1: live vaccines", u: "https://doi.org/10.1093/jcag/gwab015"},
  cag21i: {w: "CAG", y: 2021, t: "IBD immunizations, part 2: inactivated vaccines", u: "https://doi.org/10.1093/jcag/gwab016"},
  cag19: {w: "CAG", y: 2019, t: "Luminal Crohn's disease", u: "https://doi.org/10.1093/jcag/gwz019"},
  cag18: {w: "CAG", y: 2018, t: "Perianal fistulizing Crohn's (Toronto consensus)", u: "https://doi.org/10.1093/jcag/gwy047"},
  cag16p: {w: "CAG", y: 2016, t: "IBD in pregnancy (Toronto consensus)", u: "https://doi.org/10.1053/j.gastro.2015.12.003"},
  cag15: {w: "CAG", y: 2015, t: "Nonhospitalized UC (Toronto consensus)", u: "https://doi.org/10.1053/j.gastro.2015.03.001"},
  naciz: {w: "NACI", y: 2025, t: "Herpes zoster vaccine for adults who are immunocompromised",
    u: "https://www.canada.ca/en/public-health/services/publications/vaccines-immunization/national-advisory-committee-immunization-summary-updated-recommendations-herpes-zoster-vaccination-adults-immunocompromised.html"},
  nacip: {w: "NACI", y: 2024, t: "Pneumococcal vaccines in adults, including Pneu-C-21",
    u: "https://www.canada.ca/en/public-health/services/publications/vaccines-immunization/national-advisory-committee-immunization-statement-recommendations-use-pneumococcal-vaccines-adults-pneu-c-21.html"},
  nacir: {w: "NACI", y: 2026, t: "RSV vaccines for older adults and adults at high risk",
    u: "https://www.canada.ca/en/public-health/services/publications/vaccines-immunization/national-advisory-committee-immunization-summary-updated-guidance-respiratory-syncytial-virus-vaccines-older-adults-high-risk-severe-rsv-disease.html"},
  cts: {w: "CTS", y: 2022, t: "Canadian Tuberculosis Standards, chapter 4: diagnosing TB infection",
    u: "https://www.canada.ca/en/public-health/services/diseases/tuberculosis/health-professionals/canadian-tuberculosis-standards/diagnosis-tuberculosis-infection.html"},
  casl: {w: "CASL", y: 2025, t: "Chronic hepatitis B (CASL and AMMI 2025 update)", u: "https://doi.org/10.3138/canlivj-2025-0012-e"},

  aga25h: {w: "AGA", y: 2025, t: "Hepatitis B reactivation: prevention and treatment", u: "https://doi.org/10.1053/j.gastro.2024.11.008"},
  aga24uc: {w: "AGA", y: 2024, t: "Moderate-to-severe UC: drug treatment (living; March 2026 review made no changes)", u: "https://doi.org/10.1053/j.gastro.2024.10.001"},
  aga25cd: {w: "AGA", y: 2025, t: "Moderate-to-severe Crohn's: drug treatment (living; March 2026 review made no changes)", u: "https://doi.org/10.1053/j.gastro.2025.09.038"},
  aga20: {w: "AGA", y: 2020, t: "Moderate-to-severe UC, including acute severe UC", u: "https://www.gastrojournal.org/article/S0016-5085(20)30018-4/fulltext"},
  aga19: {w: "AGA", y: 2019, t: "Mild-to-moderate UC", u: "https://doi.org/10.1053/j.gastro.2018.12.009"},
  aga17: {w: "AGA", y: 2017, t: "Therapeutic drug monitoring in IBD", u: "https://doi.org/10.1053/j.gastro.2017.07.032"},
  aga20old: {w: "AGA", y: 2020, t: "IBD in older adults (clinical practice update)", u: "https://doi.org/10.1053/j.gastro.2020.08.060"},
  acg25uc: {w: "ACG", y: 2025, t: "Ulcerative colitis in adults", u: "https://doi.org/10.14309/ajg.0000000000003463"},
  acg25cd: {w: "ACG", y: 2025, t: "Crohn's disease in adults", u: "https://doi.org/10.14309/ajg.0000000000003465"},
  cgh25up: {w: "CGH", y: 2025, t: "Upadacitinib for perianal fistulas: post hoc analysis of 3 phase 3 trials (Colombel)", u: "https://doi.org/10.1016/j.cgh.2024.08.032"},
  cgh22ust: {w: "CGH", y: 2022, t: "Ustekinumab reinduction or a shorter interval in Crohn's: meta-analysis of 15 cohorts (Meserve)",
    u: "https://doi.org/10.1016/j.cgh.2021.10.002"},
  jcc16aza: {w: "JCC", y: 2016, t: "Azathioprine pancreatitis: registry of 510 IBD patients (Teich)", u: "https://doi.org/10.1093/ecco-jcc/jjv188"},
  apt13mp: {w: "APT", y: 2013, t: "6-MP after azathioprine intolerance: meta-analysis (Kennedy)", u: "https://doi.org/10.1111/apt.12511"},
  ddw26fz: {w: "DDW", y: 2026, t: "FUZION CD: guselkumab for perianal fistulas, week 24 (conference abstract)",
    u: "https://www.hcplive.com/view/guselkumab-shows-efficacy-in-perianal-fistulizing-crohn-s-disease-in-phase-3-fuz"},
  acg25p: {w: "ACG", y: 2025, t: "Preventive care in IBD", u: "https://doi.org/10.14309/ajg.0000000000003541"},
  gc25: {w: "GC", y: 2025, t: "Global consensus on pregnancy in IBD (ACG copy)", u: "https://doi.org/10.14309/ajg.0000000000003651"},
  cpic: {w: "CPIC", y: 2025, t: "Thiopurine dosing by TPMT and NUDT15 (2025 update)", u: "https://doi.org/10.1002/cpt.70209"},
  acr15: {w: "ACR", y: 2015, t: "Rheumatoid arthritis guideline: TB screening before biologics"},
  ecco: {w: "ECCO", t: "ECCO e-guide (European; used where no Canadian or US source gives the detail)", u: "https://e-guide.ecco-ibd.eu/"},
  trial: {w: "Trial", t: "Methotrexate trials in Crohn's (Feagan, NEJM 1995 and 2000)",
    u: "https://pubmed.ncbi.nlm.nih.gov/?term=Feagan+methotrexate+Crohn%27s+disease+N+Engl+J+Med"},
  prac: {w: "Practice", t: "Common practice: a routine step with no specific guideline line behind it"},
};

// Drug classes, in the order the list shows them. hue names a colour token.
const IBD_CLASSES = [
  {id: "asa", n: "5-ASA", hue: "wli", how: "Works on the colonic lining"},
  {id: "ster", n: "Corticosteroids", hue: "capillary", how: "Broad anti-inflammatory"},
  {id: "imm", n: "Immunomodulators", hue: "dim", how: "Slow, broad immune suppression"},
  {id: "cni", n: "Calcineurin inhibitor", hue: "capillary", how: "Blocks T-cell activation"},
  {id: "tnf", n: "Anti-TNF", hue: "mucosa", how: "Neutralizes TNF"},
  {id: "itg", n: "Anti-integrin", hue: "nbi", how: "Stops lymphocytes homing to the gut"},
  {id: "il", n: "IL-12/23 and IL-23", hue: "ttp", how: "Blocks IL-23 signalling"},
  {id: "jak", n: "JAK inhibitors", hue: "flu", how: "Blocks cytokine signals inside the cell"},
  {id: "s1p", n: "S1P modulators", hue: "core", how: "Keeps lymphocytes in the lymph nodes"},
];

// The work-up items every advanced therapy shares. Each drug lists the ones it
// needs (before.base) and adds its own (before.extra).
const IBD_BASE = {
  tb: ["TB: IGRA or tuberculin skin test (5 mm counts as positive before a biologic); chest X-ray if either is positive", "cts"],
  hbv: ["Hepatitis B: HBsAg, anti-HBc and anti-HBs", "casl aga25h"],
  hcv: ["Hepatitis C antibody and HIV test (trials excluded both infections)", "hcOmvoh prac"],
  vzv: ["Varicella immunity: chickenpox history or 2 vaccine doses; if neither, VZV IgG", "acg25p hcZeposia"],
  cbc: ["CBC", "prac"],
  liver: ["ALT, ALP and bilirubin", "prac"],
  renal: ["Creatinine (eGFR)", "prac"],
  preg: ["Pregnancy test if pregnancy is possible", "prac"],
};
const IBD_ADV = ["tb", "hbv", "hcv", "vzv", "cbc", "liver", "renal", "preg"];
// The same tests as a clinic note lists them.
const IBD_ORDER = {tb: "IGRA (or TST); chest X-ray if positive", hbv: "HBsAg, anti-HBc, anti-HBs", hcv: "HCV antibody, HIV",
  vzv: "VZV IgG if immunity is uncertain", cbc: "CBC", liver: "ALT, ALP, bilirubin", renal: "Creatinine", preg: "Pregnancy test if applicable"};

// Reading an anti-TNF drug level: the trough with its antibodies, tested when
// the disease is active. Each anti-TNF card ends Going up with these lines and
// then its own target.
const IBD_TNF_LEVELS = [
  ["Low trough, no antibodies: go up (shorter interval or higher dose) or add an immunomodulator. With a low level, 86% respond to going up, against 17% with antibodies.", "aga17 cag15"],
  ["Undetectable drug with high-titre antibodies: switch to another anti-TNF, given with an immunomodulator, or to another class. Low-titre antibodies: going up can still work.", "aga17 acg25cd"],
  ["On target and still active: another class. Going up can still make sense for perianal disease, where targets may be higher, or for activity seen only on endoscopy.", "aga17"],
];
// The other biologics: no drug levels.
const IBD_NO_LEVELS = ["ACG finds too little evidence to recommend drug levels for vedolizumab, ustekinumab or the IL-23 drugs.", "acg25uc"];
// Stepping down an anti-TNF given with an immunomodulator. Each anti-TNF card
// takes the lines for the diseases it treats.
const IBD_TNF_DOWN = {
  cd: ["Crohn's: steroid-free 6 months or more on an anti-TNF with an immunomodulator, AGA suggests stopping the immunomodulator, not the anti-TNF. Keeping both suits those with past anti-drug antibodies or HLA-DQA1*05.", "aga25cd"],
  uc: ["UC: steroid-free 6 months or more on an anti-TNF with an immunomodulator, AGA suggests keeping the anti-TNF and makes no call on the immunomodulator.", "aga24uc"],
  trough: ["Stopping the immunomodulator: check the trough before and after, especially on infliximab.", "aga25cd"],
};

const IBD_DRUGS = [
  // ---- 5-ASA ------------------------------------------------------------------------------
  {id: "mesalamine", cls: "asa", n: "Mesalamine (5-ASA)",
    brands: "Mezavant, Mezera, Octasa, Pentasa, Salofalk and generics; Pentasa and Salofalk enemas and suppositories",
    dz: ["uc"], route: ["oral", "rectal"], k: "5asa 5-aminosalicylic acid mesalazine asacol",
    how: ["Acts on the colonic lining; little of it reaches the blood.", "hcMezavant"],
    use: [
      ["First line for mild to moderate UC, to induce and to maintain remission.", "aga19 cag15"],
      ["Proctitis: a 1 g suppository nightly. Left-sided disease: add enemas to oral therapy.", "cag15 aga19"],
      ["Crohn's: CAG advises against it, for induction or maintenance.", "cag19"],
      ["Moderate to severe UC: once 5-ASA has failed and an immunomodulator or advanced therapy is started, stopping 5-ASA is suggested.", "aga24uc"],
    ],
    dose: [
      ["Oral 2 to 3 g once daily. Partial response: above 3 g, plus rectal therapy.", "aga19"],
      ["Mezavant: 2.4 to 4.8 g once daily with food to induce, 2.4 g to maintain.", "hcMezavant"],
      ["Suppository 1 g at bedtime. Enema 1 to 4 g at bedtime.", "hcPentasa"],
      ["Judge the response at 4 to 8 weeks.", "cag15"],
    ],
    avoid: [
      ["Allergy to salicylates, including ASA.", "hcMezavant"],
      ["Severe kidney impairment (GFR under 30) or severe liver impairment. Milder: only if the benefit outweighs the risk.", "hcMezavant hcPentasa"],
      ["Peptic ulcer or urinary obstruction: contraindicated for Pentasa, as is renal parenchymal disease; Mezavant only if the benefit outweighs the risk.", "hcPentasa hcMezavant"],
      ["Past reaction to sulfasalazine, or asthma or other chronic lung disease: reactions are likelier, so watch closely.", "hcPentasa hcMezavant"],
    ],
    harm: [
      ["Acute intolerance in about 3%: cramps, bloody diarrhea and fever that mimic a flare. Stop it.", "hcMezavant"],
      ["Kidney: interstitial nephritis, kidney failure and stones have been reported; keep fluid intake up.", "hcMezavant hcPentasa"],
      ["Heart: myocarditis or pericarditis, a rare allergic reaction. Care in anyone prone to either.", "hcMezavant hcPentasa"],
      ["Blood: serious blood dyscrasias, rare; more likely alongside azathioprine or 6-MP.", "hcMezavant hcPentasa"],
      ["Skin: DRESS, Stevens-Johnson syndrome or toxic epidermal necrolysis; stop at the first sign.", "hcMezavant hcPentasa"],
      ["Liver failure has been reported in people with existing liver disease. Pancreatitis in under 1%.", "hcMezavant hcPentasa"],
      ["Brain: idiopathic intracranial hypertension; ask about severe headache, vision changes or tinnitus, and consider stopping.", "hcMezavant"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: a breastfed baby who gets diarrhea may be reacting to it; stop breastfeeding.", "hcPentasa hcMezavant"],
    ],
    before: {base: ["renal", "cbc", "liver"], extra: []},
    monitor: [
      ["Kidney function before starting, then periodically; more often with NSAIDs or other kidney-toxic drugs. If it worsens, stop.", "hcPentasa hcMezavant"],
      ["CBC and liver tests before and during treatment, at your discretion; watch the CBC closely with azathioprine or 6-MP.", "hcPentasa hcMezavant"],
      ["Bleeding, bruising, fever or sore throat: check the CBC, and stop it if a blood disorder is suspected.", "hcMezavant hcPentasa"],
    ],
    differ: [["Pentasa still carries a Canadian label for mild to moderate Crohn's; CAG 2019 advises against 5-ASA in Crohn's.", "hcPentasa cag19"]],
  },
  {id: "sulfasalazine", cls: "asa", n: "Sulfasalazine",
    brands: "Salazopyrin, Salazopyrin EN-tabs and generics",
    dz: ["uc"], route: ["oral"], k: "salazopyrin sulfa",
    how: ["5-ASA joined to sulfapyridine. Colonic bacteria split them; the sulfa half causes most side effects.", "hcSalaz"],
    use: [
      ["Mild to moderate UC. Reasonable if already in remission on it, or if arthritis is prominent.", "aga19"],
      ["Standard-dose mesalamine is preferred over it for extensive UC.", "aga19"],
    ],
    dose: [
      ["Build up over the first weeks. Flares: 1 g three or four times daily. Maintenance: 1 g two or three times daily.", "hcSalaz"],
      ["Side effects climb at 4 g a day or more.", "hcSalaz"],
    ],
    avoid: [
      ["Sulfonamide or salicylate allergy; asthma or hives set off by ASA or NSAIDs.", "hcSalaz"],
      ["Porphyria, intestinal or urinary obstruction, severe kidney or severe liver impairment.", "hcSalaz"],
      ["Blood disorder, severe allergy, asthma, or milder kidney or liver disease: only after weighing the risk.", "hcSalaz"],
      ["With azathioprine or 6-MP: it blocks TPMT, so marrow suppression can run deeper.", "hcSalaz"],
      ["Digoxin: its level can fall, so watch for a weaker effect. Methenamine: not together (crystals in the urine).", "hcSalaz"],
    ],
    harm: [
      ["Common, in about a third: nausea, headache and poor appetite.", "hcSalaz"],
      ["Blood: agranulocytosis, aplastic anemia and other cytopenias; hemolysis, especially with G6PD deficiency.", "hcSalaz"],
      ["Hypersensitivity: DRESS, Stevens-Johnson syndrome or toxic epidermal necrolysis, mostly in the first 3 months. Stop at the first rash or mucosal sore.", "hcSalaz"],
      ["Liver injury, including liver failure; pancreatitis; rarely fibrosing alveolitis in the lungs.", "hcSalaz"],
      ["Infection: sepsis and pneumonia reported with marrow suppression. Stop it for a serious infection.", "hcSalaz"],
      ["Kidney: interstitial nephritis, crystals and stones; keep fluid intake up.", "hcSalaz"],
      ["Men: low sperm count and infertility, reversed 2 to 3 months after stopping.", "hcSalaz"],
      ["Lowers folate.", "hcSalaz"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Add a folate supplement, since it lowers folate. Care breastfeeding a premature or G6PD-deficient baby. Bloody stools or diarrhea in a breastfed baby have cleared once the mother stopped it.", "hcSalaz"],
    ],
    before: {base: ["cbc", "liver", "renal"], extra: [["Urinalysis", "hcSalaz"]]},
    monitor: [
      ["CBC with differential and liver tests every 2 weeks for 3 months, monthly for the next 3, then every 3 months.", "hcSalaz"],
      ["Kidney function and urinalysis monthly for the first 3 months.", "hcSalaz"],
      ["Sore throat, fever, pallor, purpura or jaundice: stop it until the blood tests are back.", "hcSalaz"],
      ["It can throw off ALT, AST, CK-MB and glucose on some lab assays; ask the lab if a result doesn't fit.", "hcSalaz"],
      ["EN-tabs passing whole in the stool: stop them.", "hcSalaz"],
    ],
    differ: [["The Canadian label also lists Crohn's as adjunct use; CAG 2019 advises against it to maintain Crohn's remission.", "hcSalaz cag19"]],
  },

  // ---- Corticosteroids ---------------------------------------------------------------------
  {id: "budesonide", cls: "ster", n: "Budesonide",
    brands: "Entocort (ileal-release capsules), Cortiment (MMX tablets), Entocort Enema, Uceris rectal foam. Jorveza (melt-in-the-mouth tablet) is budesonide for eosinophilic esophagitis, not IBD",
    dz: ["uc", "cd"], route: ["oral", "rectal"], k: "mmx steroid jorveza",
    how: ["A steroid the liver mostly clears on first pass, so less reaches the body.", "hcEntocort"],
    use: [
      ["Mild to moderate ileal or right-colon Crohn's: Entocort to induce remission.", "cag19 hcEntocort"],
      ["Not for maintaining Crohn's remission.", "cag19"],
      ["Mild to moderate UC: Cortiment to induce. Distal UC: the enema or the foam.", "hcCortiment hcEntEnema hcUceris"],
    ],
    dose: [
      ["Entocort 9 mg each morning before food, up to 8 weeks; then 6 mg daily for up to 3 months, then taper.", "hcEntocort"],
      ["Cortiment 9 mg each morning, up to 8 weeks.", "hcCortiment"],
      ["Entocort Enema nightly for 4 weeks, up to 8. Uceris foam twice daily for 2 weeks, then daily for 4.", "hcEntEnema hcUceris"],
    ],
    avoid: [
      ["Active TB or other untreated infection. Uceris also rules out latent TB and ocular herpes.", "hcEntocort hcEntEnema hcUceris"],
      ["Threatened perforation, obstruction, abscess or a fresh anastomosis: contraindicated for Entocort Enema, as are extensive fistulas; caution with the capsules.", "hcEntEnema hcEntocort"],
      ["Cortiment: not with a soy or peanut allergy.", "hcCortiment"],
      ["Ketoconazole, itraconazole, ritonavir, cobicistat, erythromycin and grapefruit: avoid together where you can. Ketoconazole raises exposure 4 to 7 times; grapefruit about doubles it.", "hcEntocort hcCortiment hcUceris"],
      ["Cirrhosis raises the amount that reaches the body. Uceris: not with severe liver impairment unless the benefit clearly outweighs the risk.", "hcEntocort hcUceris"],
      ["Switching from systemic steroids: taper the old one and watch for adrenal insufficiency. If steroid-dependent, Entocort 6 mg a day at most.", "hcEntocort"],
      ["Care with peptic ulcer, diverticulitis, osteoporosis, diabetes, hypertension or psychiatric illness.", "hcEntocort"],
    ],
    harm: [
      ["Fewer steroid effects than prednisone, but still possible: adrenal suppression, Cushingoid features, lower bone density.", "hcEntocort"],
      ["Eyes: cataract, glaucoma and, rarely, central serous chorioretinopathy. Refer for blurred vision.", "hcEntocort"],
      ["Rarely, psychiatric or behavioural changes.", "hcEntocort"],
      ["Infection: likelier, with its signs masked; if one sets in, consider a lower dose or stopping. Chickenpox and measles can be severe; consider immune globulin after contact.", "hcEntocort hcCortiment hcUceris"],
      ["Serious allergic reactions, including anaphylaxis: stop it.", "hcEntocort hcCortiment"],
    ],
    preg: [
      ["Steroids can be used in pregnancy when needed, and while breastfeeding.", "gc25"],
      ["After large doses in pregnancy, watch the newborn for adrenal insufficiency.", "hcEntocort hcUceris"],
    ],
    before: {base: [], extra: [["Ask about TB exposure and current infection", "hcEntocort"]]},
    monitor: [
      ["Long courses: check adrenal function and CBC from time to time.", "hcEntocort"],
      ["Surgery or major stress: cover with a systemic steroid.", "hcEntocort hcCortiment hcUceris"],
      ["Uceris: stop it before bowel prep for colonoscopy. The foam is flammable, so no smoking or flames around a dose.", "hcUceris"],
    ],
  },
  {id: "steroids", cls: "ster", n: "Prednisone and IV steroids",
    brands: "Prednisone (Winpred and generics); IV methylprednisolone (Solu-Medrol) or hydrocortisone (Solu-Cortef)",
    dz: ["uc", "cd"], route: ["oral", "iv"], k: "winpred corticosteroid prednisolone methylprednisolone hydrocortisone asuc acute severe",
    how: ["Broad anti-inflammatory and immune suppression.", "cag15"],
    use: [
      ["Induce remission in moderate to severe UC or Crohn's; never to maintain it.", "cag15 cag19"],
      ["Guidelines favour starting advanced therapy early over repeated steroid courses.", "aga24uc aga25cd"],
      ["Acute severe UC: IV steroids; rescue with infliximab or cyclosporine if there is no response by day 3.", "acg25uc aga20"],
    ],
    dose: [
      ["Acute severe UC: methylprednisolone 40 to 60 mg a day IV, or equivalent; higher doses add nothing.", "aga20"],
      ["Outpatients: no guideline fixes the dose or taper. Prednisone 40 mg daily, tapered by about 5 mg a week, is common.", "prac"],
      ["Reassess oral steroids at about 2 weeks.", "cag15"],
    ],
    avoid: [
      ["Systemic fungal infection: contraindicated.", "hcPred"],
      ["TB: active disease only alongside TB treatment; latent TB needs preventive treatment on a long course.", "hcPred"],
      ["Bowel: caution in UC with a threatened perforation or abscess, and with diverticulitis, a fresh anastomosis or a peptic ulcer.", "hcPred"],
      ["Heart: great caution after a recent heart attack (wall rupture); in heart failure, only if strictly necessary.", "hcPred"],
      ["Ocular herpes: caution, as the cornea can perforate.", "hcPred"],
      ["Care with hypertension, kidney impairment, osteoporosis or myasthenia gravis. Cirrhosis and hypothyroidism make it act more strongly.", "hcPred"],
      ["With cyclosporine: each slows the other's clearance, and seizures have been reported with methylprednisolone.", "hcPred"],
      ["20 mg prednisone or more for 2 weeks or longer counts as immunosuppressed for live vaccines.", "cag21l"],
      ["10 mg or more for 4 weeks or longer: high hepatitis B reactivation risk if HBsAg-positive, moderate if anti-HBc only.", "aga25h"],
      ["15 mg or more for 2 to 4 weeks can make TB skin tests falsely negative, so test first when you can.", "cts"],
      ["With 2 other immunosuppressants, or with a calcineurin inhibitor: consider PJP prophylaxis.", "ecco"],
    ],
    harm: [
      ["Infection: more of it, with its signs masked, including fungal infection and TB reactivation.", "hcPred"],
      ["Bone: osteoporosis, vertebral fractures and avascular necrosis.", "hcPred"],
      ["Eyes: posterior subcapsular cataract and glaucoma.", "hcPred"],
      ["Metabolic: high glucose or new diabetes, high blood pressure, fluid retention and low potassium.", "hcPred"],
      ["Mood: insomnia, euphoria, mood swings, depression and psychosis.", "hcPred"],
      ["Blood clots; peptic ulcer bleeding or perforation with few symptoms; pancreatitis.", "hcPred"],
      ["Adrenal suppression that can last months after stopping, so taper.", "hcPred"],
    ],
    preg: [
      ["Can be used in pregnancy when needed; breastfeeding is fine.", "gc25"],
      ["After large doses in pregnancy, watch the newborn for adrenal insufficiency.", "hcPred"],
    ],
    before: {base: ["hbv"], extra: [["TB test before a long course, if time allows", "cts"]]},
    monitor: [
      ["Bone density with long or repeated courses or other osteoporosis risks.", "acg25p"],
      ["Surgery or major stress: give extra steroid, also for months after stopping.", "hcPred"],
      ["Warfarin: check the INR, as the effect can go either way.", "hcPred"],
    ],
    differ: [["The PJP prophylaxis rule comes from ECCO (European); the Canadian and US IBD guidelines here give no threshold.", "ecco"]],
  },

  // ---- Immunomodulators --------------------------------------------------------------------
  {id: "thiopurines", cls: "imm", n: "Azathioprine and mercaptopurine",
    brands: "Imuran and generics (azathioprine); Purinethol and generics (mercaptopurine, 6-MP)",
    off: "Off-label for IBD in Canada: labelled for transplant and rheumatoid arthritis (azathioprine) and leukemia (6-MP).",
    dz: ["uc", "cd"], route: ["oral"], k: "thiopurine aza 6mp 6-mp tpmt nudt15 imuran purinethol pancreatitis",
    how: ["Purine antimetabolites that suppress lymphocytes.", "hcImuran hcPurinethol"],
    use: [
      ["Maintenance after steroid-induced remission; not for induction on its own.", "aga24uc aga25cd cag15 cag19"],
      ["With infliximab: the combination beats either drug alone in thiopurine-naive patients.", "aga25cd acg25cd acg25uc"],
      ["Crohn's: after 6 months of steroid-free remission on combination therapy, the thiopurine can be withdrawn.", "aga25cd"],
    ],
    dose: [
      ["Standard start: azathioprine 2 mg/kg/day; mercaptopurine 1.5 mg/kg/day.", "cpic"],
      ["TPMT or NUDT15 intermediate: start at 30 to 80% of standard. Both intermediate: 20 to 50%. Poor metabolizer: use another drug.", "cpic"],
      ["On allopurinol: cut azathioprine to a quarter of the dose, 6-MP to a third or a quarter.", "hcImuran hcPurinethol"],
      ["Kidney or liver impairment: start at the low end. The 6-MP label sets this at a creatinine clearance under 50 mL/min.", "hcImuran hcPurinethol"],
      ["Azathioprine tablets: not with milk or dairy, which can lower the level.", "hcImuran"],
      ["Steady state takes 2 to 4 weeks after each change.", "cpic"],
    ],
    warn: ["Cancer, including hepatosplenic T-cell lymphoma and skin cancer; severe marrow suppression; infection; macrophage activation syndrome; harm to the fetus; liver toxicity with 6-MP.", "hcImuran hcPurinethol"],
    avoid: [
      ["TPMT or NUDT15 poor metabolizers: severe, possibly fatal marrow suppression.", "cpic hcImuran"],
      ["Allopurinol without a dose cut; febuxostat at all, as no safe dose is known.", "hcImuran"],
      ["5-ASA inhibits TPMT and can deepen marrow suppression.", "hcImuran"],
      ["Past pancreatitis on either drug: use neither. An allergy to 6-MP rules out azathioprine too.", "apt13mp hcImuran"],
      ["Live vaccines: none during treatment or for 3 months after.", "hcImuran hcPurinethol"],
      ["TMP-SMX and ACE inhibitors can deepen low white cells. Warfarin works less well: check the INR.", "hcImuran hcPurinethol"],
      ["Past lymphoma or skin cancer: weigh carefully; both are linked to thiopurines.", "hcImuran"],
    ],
    harm: [
      ["Marrow suppression: low white cells and platelets, worst with low TPMT or NUDT15 activity; hair loss with NUDT15 variants.", "hcImuran"],
      ["Pancreatitis: common in IBD (7% in one registry), mostly in the first weeks and more often in smokers. Stop for good.", "hcPurinethol jcc16aza"],
      ["Early hypersensitivity, in the first weeks: severe nausea and vomiting, fever, rash and raised liver tests; it returns within hours of a rechallenge.", "hcImuran"],
      ["Liver: cholestatic hepatitis, veno-occlusive disease, nodular regenerative hyperplasia and non-cirrhotic portal hypertension. Low platelets with a big spleen are an early clue.", "hcImuran hcPurinethol"],
      ["Lymphoma: lymphoproliferative disorders, more with age; hepatosplenic T-cell lymphoma, rare and usually fatal, mostly in young men also on an anti-TNF.", "hcImuran aga20old hcRemicade"],
      ["Skin: non-melanoma skin cancer and melanoma. Also cervical carcinoma in situ and Kaposi sarcoma.", "hcImuran acg25p"],
      ["Myeloid leukemia has been reported with either drug, and myelodysplastic syndrome with azathioprine.", "hcImuran hcPurinethol"],
      ["Infections, including PML; some are fatal, so treat hard and consider a lower dose or another drug. Macrophage activation syndrome, which EBV or CMV can trigger: stop it.", "hcImuran"],
      ["Pellagra, reported mostly in IBD: pigmented rash, diarrhea or confusion. Give niacin, and consider a lower dose or stopping.", "hcImuran"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding. Watch liver tests for cholestasis; consider split dosing.", "gc25"],
      ["Cholestasis of pregnancy, with fetal deaths reported: for itch with raised bile acids, check 6-MMP, and consider a lower dose or stopping.", "hcImuran"],
      ["Label: check blood counts more often in pregnancy; some newborns have had low counts.", "hcImuran"],
    ],
    before: {base: ["cbc", "liver", "renal", "hbv", "vzv", "preg"], extra: [["TPMT (activity or genotype) and NUDT15 genotype", "aga17 cpic hcImuran"]]},
    monitor: [
      ["CBC with platelets weekly for 4 weeks, every 2 weeks in months 2 and 3, then monthly.", "hcImuran"],
      ["Large or fast fall in counts: hold it. White cells can also dip for about 3 months after infliximab is started.", "hcImuran"],
      ["Liver tests routinely; on 6-MP, weekly at first, then monthly. Jaundice, hepatitis or cholestasis: hold it and look for the cause.", "hcImuran hcPurinethol"],
      ["Metabolites only for active disease or suspected toxicity: 6-TGN 230 to 450 pmol per 8×10⁸ RBC on monotherapy.", "aga17"],
      ["Yearly skin check; limit sun and UV.", "acg25p hcImuran"],
      ["Contact with chickenpox or shingles without immunity: consider varicella zoster immune globulin.", "hcImuran"],
      ["Surgery: warn the anesthetist, as azathioprine changes how muscle relaxants act.", "hcImuran"],
    ],
    differ: [
      ["TPMT testing: AGA suggests it routinely; the label says to consider it and still monitor counts, since testing misses some.", "aga17 hcImuran"],
      ["Pregnancy: the labels ask for contraception until 6 months after the last dose (women) or 3 months (men), and advise against breastfeeding; the 2025 global consensus continues both.", "hcImuran hcPurinethol gc25"],
    ],
  },
  {id: "mtx", cls: "imm", n: "Methotrexate",
    brands: "Metoject and the Methofill self-dose injector (subcutaneous), generic injection and tablets",
    off: "Off-label for IBD in Canada: labelled for rheumatoid arthritis and psoriasis.",
    dz: ["cd"], route: ["sc", "oral"], k: "mtx metoject methofill folate",
    how: ["Folate antagonist; anti-inflammatory at once-weekly doses.", "hcMetoject"],
    use: [
      ["Crohn's: subcutaneous or intramuscular, to induce and maintain, especially if steroid-dependent. Oral is not recommended.", "aga25cd cag19"],
      ["UC: not recommended on its own.", "aga24uc"],
      ["A partner for anti-TNF combination therapy.", "cag15 cag18"],
    ],
    dose: [
      ["Crohn's: 25 mg once weekly by injection (SC or IM) to induce, over 16 weeks in the trial, then 15 mg weekly.", "trial"],
      ["Folic acid on a different day, often 5 mg once weekly.", "prac"],
      ["Kidney impairment: 75% of the dose at a creatinine clearance of 80 mL/min, 63% at 60, 56% at 50; under 50, use another drug.", "hcMetoject"],
      ["First SC injection: under direct medical supervision.", "hcMetoject"],
    ],
    warn: ["Taken once a week only: dosing errors can be fatal. Fetal death and birth defects, so exclude pregnancy first. For prescribers experienced with it.", "hcMetoject"],
    avoid: [
      ["Pregnancy, and breastfeeding. Exclude pregnancy before starting.", "hcMetoject"],
      ["Severe kidney impairment or dialysis.", "hcMetoject"],
      ["Alcohol use disorder or chronic liver disease; existing blood dyscrasia or immunodeficiency.", "hcMetoject"],
      ["Alcohol: the label says none during treatment.", "hcMetoject"],
      ["With azathioprine, sulfasalazine, leflunomide or a retinoid: watch the liver more closely.", "hcMetoject"],
      ["Nitrous oxide anesthesia.", "hcMetoject"],
      ["Active or chronic hepatitis B or C: not recommended; hepatitis B can flare even after stopping.", "hcMetoject"],
      ["Active infection: extreme caution. TB and shingles can reactivate; live vaccines are generally not advised.", "hcMetoject"],
      ["UC or peptic ulcer: extreme caution.", "hcMetoject"],
      ["Ascites or a pleural effusion holds the drug in the body: drain it first, or cut the dose.", "hcMetoject"],
      ["TMP-SMX, penicillins and ciprofloxacin can raise its toxicity; so can NSAIDs and PPIs, mostly with high-dose methotrexate.", "hcMetoject"],
    ],
    harm: [
      ["Liver: fibrosis and cirrhosis, sometimes with normal liver tests; more likely with obesity, diabetes or fatty liver.", "hcMetoject"],
      ["Lung: pneumonitis at any dose, even low. Dry cough, fever or breathlessness: stop and investigate.", "hcMetoject"],
      ["Marrow: cytopenias, occasionally severe aplastic anemia. Stop at once for a significant fall in counts (label, for its other uses).", "hcMetoject"],
      ["Mouth ulcers or diarrhea: hold it, or risk hemorrhagic enteritis and perforation.", "hcMetoject"],
      ["Infections, including Pneumocystis pneumonia.", "hcMetoject"],
      ["Brain: leukoencephalopathy has been reported even at low dose. PML: hold it if suspected, stop if confirmed.", "hcMetoject"],
      ["Skin: Stevens-Johnson syndrome or toxic epidermal necrolysis, within days of a dose.", "hcMetoject"],
      ["Kidney injury. Low sperm count and period changes, during treatment and for a short time after.", "hcMetoject"],
      ["Lymphoma and other lymphoproliferative disorders; some regress once it is stopped.", "hcMetoject"],
    ],
    preg: [
      ["Contraindicated. Stop 1 to 3 months before trying to conceive.", "gc25"],
      ["Label: avoid pregnancy if either partner is taking it.", "hcMetoject"],
    ],
    before: {base: ["cbc", "liver", "renal", "hbv", "hcv", "preg"], extra: [["Albumin and chest X-ray", "ecco"], ["B12 before folic acid, which can hide a deficiency", "hcMetoject"]]},
    monitor: [
      ["CBC, liver tests and creatinine at least monthly for 6 months, then every 3 months.", "ecco"],
      ["Liver tests that stay abnormal, or a falling albumin: investigate; a biopsy may be needed.", "hcMetoject"],
    ],
    differ: [
      ["Washout before conception: at least 1 month (global consensus 2025), 3 months (CAG 2016), or 6 months to a year for either partner (label).", "gc25 cag16p hcMetoject"],
      ["Blood tests: the label asks for a CBC at least monthly, and liver and kidney tests every 1 to 2 months, throughout; ECCO goes to every 3 months after 6.", "hcMetoject ecco"],
    ],
  },

  // ---- Calcineurin inhibitor ---------------------------------------------------------------
  {id: "cyclosporine", cls: "cni", n: "Cyclosporine",
    brands: "Sandimmune I.V., Neoral (oral)",
    off: "Off-label for UC in Canada: labelled for transplant, psoriasis, rheumatoid arthritis and nephrotic syndrome.",
    dz: ["uc"], route: ["iv", "oral"], k: "ciclosporin asuc acute severe rescue cni",
    how: ["Calcineurin inhibitor; blocks T-cell activation within days.", "hcNeoral"],
    use: [
      ["Acute severe UC with no response to IV steroids by day 3: rescue therapy, an alternative to infliximab.", "acg25uc aga20"],
      ["A bridge to a slower maintenance drug.", "ecco"],
    ],
    dose: [["IV 2 mg/kg/day, adjusted to a trough of 200 to 400 µg/L; switch to oral once responding, usually within about 4 days.", "ecco"]],
    warn: ["For prescribers experienced with it, where drug levels can be measured. Higher risk of infection and lymphoma.", "hcNeoral"],
    avoid: [
      ["Abnormal kidney or liver function, uncontrolled hypertension, active cancer, uncontrolled infection or immunodeficiency (label, for its other uses).", "hcNeoral"],
      ["Bosentan (contraindicated), dabigatran, aliskiren, tacrolimus and grapefruit. St. John's wort lowers levels. Many other CYP3A4 interactions.", "hcNeoral"],
      ["Statins, digoxin and colchicine build up: lower the statin dose, and watch all three for toxicity.", "hcNeoral"],
      ["NSAIDs, aminoglycosides, amphotericin, vancomycin, ciprofloxacin and TMP-SMX add to the kidney damage.", "hcNeoral"],
      ["Live vaccines: avoid.", "hcNeoral"],
      ["Low cholesterol or magnesium raise the seizure risk; correct them first.", "ecco"],
    ],
    harm: [
      ["Kidney: dose-related nephrotoxicity; high blood pressure.", "hcNeoral"],
      ["Nerves: tremor, seizures and PRES (headache, confusion, visual loss). If severe, consider a lower dose or stopping.", "hcNeoral"],
      ["High potassium (more so with ACE inhibitors, ARBs or potassium-sparing diuretics), low magnesium and high uric acid.", "hcNeoral"],
      ["Infections, including Pneumocystis, PML and BK virus kidney disease.", "hcNeoral ecco"],
      ["Lymphoma and skin cancers. Stop if a cancer develops (label, for its other uses).", "hcNeoral"],
      ["Gum overgrowth and excess hair growth.", "hcNeoral"],
      ["IV form: anaphylaxis from its castor oil base. Watch without a break for the first 30 minutes, with adrenaline and oxygen at the bedside.", "hcNeoral"],
      ["Liver: raised enzymes and bilirubin; hepatitis and liver failure have been reported.", "hcNeoral"],
      ["Thrombotic microangiopathy; high glucose and lipids.", "hcNeoral"],
    ],
    preg: [
      ["Label: only if the benefit outweighs the risk. More preterm births in transplant patients, and it contains alcohol.", "hcNeoral"],
      ["Label: don't breastfeed.", "hcNeoral"],
    ],
    before: {base: ["cbc", "liver", "renal", "hbv"], extra: [["Creatinine at least twice, for a reliable baseline", "hcNeoral"], ["Magnesium, potassium, cholesterol and blood pressure", "ecco"]]},
    monitor: [
      ["Trough levels, creatinine, potassium, magnesium, liver tests and blood pressure, closely.", "ecco"],
      ["PJP prophylaxis when given with steroids.", "ecco"],
      ["Creatinine over 30% above baseline on a repeat test: cut the dose by 25 to 50% (half if over 50%). Still up a month later: stop (label, for its other uses).", "hcNeoral"],
      ["High blood pressure: no diuretics, and no diltiazem, verapamil or nicardipine, which raise its level. Can't be controlled: stop (label, for its other uses).", "hcNeoral"],
      ["Sun protection; no UVB or PUVA.", "hcNeoral"],
    ],
    differ: [["The label keeps the IV form for transplant patients, because of its anaphylaxis risk; the guidelines here give it as rescue in acute severe UC.", "hcNeoral acg25uc ecco"]],
  },

  // ---- Anti-TNF ----------------------------------------------------------------------------
  {id: "infliximab", cls: "tnf", n: "Infliximab",
    brands: "Remicade (Janssen's second brand, Omvyence, approved but not sold); biosimilars Avsola, Ixifi, Remdantry (formerly Inflectra), Renflexis; Remsima SC",
    dz: ["uc", "cd"], route: ["iv", "sc"], k: "ifx remicade omvyence avsola ixifi remdantry inflectra renflexis remsima fistula asuc",
    how: ["Antibody that neutralizes TNF.", "hcRemicade"],
    use: [
      ["Moderate to severe UC or Crohn's, and fistulizing Crohn's.", "hcRemicade"],
      ["A higher-efficacy first advanced therapy in UC and in Crohn's.", "aga24uc aga25cd"],
      ["Perianal fistulas: anti-TNF to induce and maintain, with antibiotics at the start.", "cag18"],
      ["Start it with a thiopurine (or methotrexate).", "aga25cd acg25cd cag18 cag15"],
      ["Acute severe UC: rescue if no response to IV steroids by day 3.", "acg25uc"],
      ["High-risk Crohn's after resection: prevents recurrence.", "acg25cd"],
    ],
    dose: {
      ind: [
        ["5 mg/kg IV at weeks 0, 2 and 6.", "hcRemicade"],
        ["Fistulas: consider stopping if there is no response by week 14.", "hcRemicade"],
      ],
      main: [
        ["5 mg/kg IV every 8 weeks.", "hcRemicade"],
        ["Infusions run at least 2 hours. After 3 in a row without a reaction, 5 mg/kg can run over 1 hour; 10 mg/kg stays at 2.", "hcRemicade"],
        ["Remsima SC: 120 mg every 2 weeks, from 4 weeks after the last IV induction dose, or 8 weeks after the last IV maintenance dose.", "hcRemsimaSC"],
      ],
      up: [
        ["Up to 10 mg/kg in UC or Crohn's; check the trough and antibodies first.", "hcRemicade"],
        ["Fistulas: lost response, 10 mg/kg; of those who won it back, most did after 1 dose.", "hcRemicade"],
        ["Remsima SC: no higher dose in the label, and too little data on switching from more than 5 mg/kg every 8 weeks.", "hcRemsimaSC"],
        ["A shorter interval, down to every 4 weeks, alone or with the higher dose; in one open Crohn's study, 83% responded at a year.", "cag15 cag19", "off"],
        ["Acute severe UC with albumin under 25 g/L: ACG says consider intensified dosing. In a trial of 10 vs 5 mg/kg as the first dose, only those with low albumin did better by day 7.", "acg25uc", "off"],
        ["Remsima SC 240 mg every 2 weeks: after 10 mg/kg IV every 4 weeks, 67% relapsed on 120 mg (10% after 5 mg/kg every 8 weeks), and 240 mg won back remission in 93%.", "acg25cd", "off"],
      ],
      down: [IBD_TNF_DOWN.cd, IBD_TNF_DOWN.uc, IBD_TNF_DOWN.trough],
      lv: IBD_TNF_LEVELS.concat([
        ["Infliximab target: trough at least 5 mg/L.", "aga17"],
        ["Perianal fistulas: higher levels go with better healing; no target is set.", "acg25cd"],
      ]),
    },
    warn: ["Serious infections, including TB and invasive fungal infections. Hepatosplenic T-cell lymphoma, mostly in teenage and young adult males with IBD also on a thiopurine. Lymphoma and other cancers, some fatal, in children and teenagers on TNF blockers.", "hcRemicade"],
    avoid: [
      ["Severe infection (sepsis, abscess, TB, opportunistic) or any other important active infection. Care with a chronic or recurring one.", "hcRemicade"],
      ["Moderate to severe heart failure (NYHA III or IV). Milder: caution, and no more than 5 mg/kg.", "hcRemicade"],
      ["Past allergy to infliximab or another mouse protein.", "hcRemicade"],
      ["Demyelinating disease (MS, optic neuritis, Guillain-Barré) or a seizure disorder: caution.", "hcRemicade"],
      ["HBsAg-positive: hepatitis B can reactivate. Get a hepatitis opinion first, and watch for months after stopping.", "hcRemicade"],
      ["Time in areas with histoplasmosis, blastomycosis or coccidioidomycosis: weigh the risk first.", "hcRemicade"],
      ["Live vaccines, BCG bladder treatment and other biologics: not together.", "hcRemicade"],
      ["Past cancer, or a new one on treatment: the label advises caution. The cancers linked to anti-TNFs are lymphoma, leukemia, melanoma, Merkel cell carcinoma and non-melanoma skin cancer.", "hcRemicade"],
    ],
    harm: [
      ["Infections: TB, often disseminated or outside the lungs; invasive fungi (histoplasmosis, blastomycosis, coccidioidomycosis, aspergillosis, Pneumocystis); Listeria and Legionella.", "hcRemicade"],
      ["Hepatosplenic T-cell lymphoma: rare and usually fatal; almost all on azathioprine or 6-MP as well; mostly teenage and young adult males with IBD.", "hcRemicade"],
      ["Other lymphoma (Hodgkin and non-Hodgkin), and acute or chronic leukemia.", "hcRemicade"],
      ["Skin: melanoma and Merkel cell carcinoma; non-melanoma skin cancer, more after phototherapy.", "hcRemicade"],
      ["Cervical cancer: more common in women with RA on infliximab in a Swedish registry; keep screening, including after 60.", "hcRemicade"],
      ["More cancers in heavy smokers with COPD, in a trial.", "hcRemicade"],
      ["Liver: jaundice and hepatitis, some autoimmune; rarely liver failure. Jaundice or ALT 5 times normal: stop.", "hcRemicade"],
      ["Blood: low counts, including pancytopenia; care if counts have been low before. Consider stopping if confirmed.", "hcRemicade"],
      ["Lupus-like syndrome; new psoriasis, often pustular on the palms and soles.", "hcRemicade"],
      ["Infusion reactions, some serious, including anaphylaxis. Stop it for a severe one.", "hcRemicade"],
      ["Restarted after a long gap: a delayed reaction 3 to 12 days later (muscle and joint pain, fever, rash). The label advises against a new 3-dose induction then, as serious reactions are likelier.", "hcRemicade"],
      ["Around an infusion: heart attack, stroke or arrhythmia within 24 hours; brief loss of vision within 2 hours.", "hcRemicade"],
      ["Interstitial lung disease and Stevens-Johnson syndrome have been reported.", "hcRemicade"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Exposed babies: rotavirus on schedule; BCG after 6 months or once levels are undetectable.", "gc25"],
      ["Label: no live vaccines for 12 months after birth, unless exposure was first-trimester only, the baby's level is undetectable, or benefit is clear.", "hcRemicade"],
      ["Label: no live vaccines for a breastfed baby while the mother is on it, unless the baby's level is undetectable.", "hcRemicade"],
    ],
    before: {base: IBD_ADV, extra: []},
    monitor: [
      ["Drug level and antibodies when disease is active.", "aga17"],
      ["Each infusion: watch for at least 1 to 2 hours after, with adrenaline and airway equipment at hand.", "hcRemicade"],
      ["TB: keep watching during and after treatment, even if the first test was negative.", "hcRemicade"],
      ["Periodic skin checks for everyone (melanoma, Merkel cell); keep up cervical screening.", "hcRemicade acg25p"],
      ["Serious infection, lupus-like syndrome, or new or worse heart failure: stop. New demyelinating disease or seizures: consider stopping.", "hcRemicade"],
      ["Warfarin or cyclosporine: recheck the INR or drug level when infliximab starts or stops.", "hcRemicade"],
    ],
    differ: [
      ["Live vaccines after exposure in the womb: label 12 months; global consensus 2025 gives rotavirus on schedule; CAG 2021 made no recommendation.", "hcRemicade gc25 cag21l"],
      ["Label asks for contraception until 6 months after the last dose; the guidelines continue it through pregnancy.", "hcRemicade gc25"],
      ["Proactive drug levels: AGA makes no recommendation; reactive testing is supported.", "aga17"],
    ],
  },
  {id: "adalimumab", cls: "tnf", n: "Adalimumab",
    brands: "Humira; biosimilars Abrilada, Amgevita, Hadlima, Hulio, Hyrimoz, Idacio, Simlandi, Yuflyma",
    dz: ["uc", "cd"], route: ["sc"], k: "ada humira abrilada amgevita hadlima hulio hyrimoz idacio simlandi yuflyma fistula",
    how: ["Antibody that neutralizes TNF.", "hcHumira"],
    use: [
      ["Moderate to severe UC or Crohn's.", "hcHumira"],
      ["Crohn's: higher efficacy, whether naive to or exposed to advanced therapy.", "aga25cd"],
      ["UC: the lower-efficacy option; ACG prefers vedolizumab over it.", "aga24uc acg25uc"],
      ["Perianal fistulas: anti-TNF to induce and maintain.", "cag18"],
      ["UC: combine with an immunomodulator. Crohn's: no recommendation either way.", "aga24uc aga25cd"],
    ],
    dose: {
      ind: [
        ["160 mg SC at week 0 (in one day, or split over 2), then 80 mg at week 2.", "hcHumira"],
        ["Crohn's: response usually shows by week 4; some who haven't responded then do by week 12.", "hcHumira"],
        ["UC: continue only if it worked within the first 8 weeks.", "hcHumira"],
      ],
      main: [["40 mg every other week from week 4.", "hcHumira"]],
      up: [
        ["Crohn's flare: the label allows 40 mg every week.", "hcHumira"],
        ["UC: the adult label has no higher dose.", "hcHumira"],
        ["UC: a shorter interval or a higher dose, guided by the trough.", "cag15 aga17", "off"],
      ],
      down: [IBD_TNF_DOWN.cd, IBD_TNF_DOWN.uc, IBD_TNF_DOWN.trough],
      lv: IBD_TNF_LEVELS.concat([["Adalimumab target: trough at least 7.5 mg/L (weaker evidence than for infliximab).", "aga17"]]),
    },
    warn: ["Hepatosplenic T-cell lymphoma, mostly in Crohn's patients also on a thiopurine who had had infliximab. Serious infections, including TB and invasive fungal infections. Lymphoma and other cancers, some fatal, in children and teenagers on TNF blockers.", "hcHumira"],
    avoid: [
      ["Severe infection (sepsis, TB, opportunistic) or any active infection, even a chronic or localized one, until controlled. Care with recurring infections.", "hcHumira"],
      ["Moderate to severe heart failure (NYHA III or IV). Milder: caution.", "hcHumira"],
      ["Demyelinating disease (MS, optic neuritis, Guillain-Barré): caution. Intermediate uveitis: neurologic exam first.", "hcHumira"],
      ["HBsAg-positive: hepatitis B can reactivate, sometimes fatally. Watch during treatment and for months after stopping.", "hcHumira"],
      ["TB exposure, or time in areas with endemic TB, histoplasmosis, blastomycosis or coccidioidomycosis: weigh the risk first.", "hcHumira"],
      ["Live vaccines and other biologics: not together.", "hcHumira"],
      ["Past cancer, or a new one on treatment: use with caution.", "hcHumira"],
    ],
    harm: [
      ["Infections: TB and invasive fungi (histoplasmosis, aspergillosis, coccidioidomycosis), often disseminated; other opportunistic infections.", "hcHumira"],
      ["Hepatosplenic T-cell lymphoma, mostly in teenage and young adult males also on a thiopurine; other lymphoma and leukemia.", "hcHumira"],
      ["Skin: melanoma, Merkel cell carcinoma and non-melanoma skin cancer.", "hcHumira"],
      ["Lupus-like syndrome, new psoriasis, demyelination and worsening heart failure.", "hcHumira"],
      ["Blood: low counts, rarely aplastic anemia. Consider stopping if confirmed.", "hcHumira"],
      ["Liver: hepatitis, some autoimmune, and liver failure, all very rare.", "hcHumira"],
      ["Serious allergic reactions, including anaphylaxis: stop it.", "hcHumira"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: no live vaccines to the baby for 5 months after the mother's last dose.", "hcHumira"],
    ],
    before: {base: IBD_ADV, extra: [["TB skin test: 5 mm is positive even after BCG", "hcHumira"]]},
    monitor: [
      ["Drug level and antibodies when disease is active.", "aga17"],
      ["TB: keep testing and watching during and after treatment, as a skin test can be falsely negative.", "hcHumira"],
      ["Yearly skin check.", "acg25p"],
      ["UC that is long-standing or with PSC: colonoscopy with biopsies for dysplasia before starting, then regularly.", "hcHumira"],
      ["Serious infection or lupus-like syndrome: stop. New demyelinating disease: consider stopping.", "hcHumira"],
      ["Crohn's that doesn't respond: think of a fixed stricture, which may need surgery.", "hcHumira"],
      ["Warfarin or cyclosporine: recheck the INR or drug level when adalimumab starts or stops.", "hcHumira"],
    ],
    differ: [["Live vaccines after exposure in the womb: label 5 months; global consensus 2025 gives rotavirus on schedule.", "hcHumira gc25"]],
  },
  {id: "golimumab", cls: "tnf", n: "Golimumab",
    brands: "Simponi (biosimilars Livmoty and Upgolyv approved, not yet sold)",
    dz: ["uc"], route: ["sc"], k: "simponi livmoty upgolyv",
    how: ["Antibody that neutralizes TNF.", "hcSimponi"],
    use: [
      ["Moderate to severe UC; not approved for Crohn's.", "hcSimponi"],
      ["Intermediate efficacy as a first advanced therapy in UC.", "aga24uc"],
      ["Combine with an immunomodulator rather than using it alone.", "aga24uc"],
    ],
    dose: {
      ind: [["200 mg SC at week 0, then 100 mg at week 2.", "hcSimponi"]],
      main: [["50 mg every 4 weeks.", "hcSimponi"]],
      up: [["100 mg every 4 weeks, at the physician's discretion; consider a drug level first.", "hcSimponi"]],
      down: [IBD_TNF_DOWN.uc],
      lv: IBD_TNF_LEVELS.concat([["Golimumab: too little data for a target trough.", "aga17"]]),
    },
    warn: ["Serious infections, including TB. Lymphoma and other cancers, some fatal, in children and teenagers on TNF blockers.", "hcSimponi"],
    avoid: [
      ["Severe infection (sepsis, TB, opportunistic) or any active infection, even a chronic or localized one. Care with recurring infections.", "hcSimponi"],
      ["Moderate to severe heart failure (NYHA III or IV). Milder: caution.", "hcSimponi"],
      ["Demyelinating disease (MS, optic neuritis, Guillain-Barré): caution.", "hcSimponi"],
      ["HBsAg-positive: hepatitis B can reactivate, sometimes fatally. Get a hepatitis opinion first, and watch for months after stopping.", "hcSimponi"],
      ["Time in areas with endemic TB, histoplasmosis, blastomycosis or coccidioidomycosis: weigh the risk first.", "hcSimponi"],
      ["Latex allergy: the needle cover contains it.", "hcSimponi"],
      ["Liver impairment: not studied, so use with caution.", "hcSimponi"],
      ["Live vaccines, BCG bladder treatment and other biologics: not together.", "hcSimponi"],
      ["Past cancer, or a new one on treatment: use with caution.", "hcSimponi"],
    ],
    harm: [
      ["Infections: TB and invasive fungi; other opportunistic infections.", "hcSimponi"],
      ["Hepatosplenic T-cell lymphoma, mostly in teenage and young adult males also on a thiopurine; other lymphoma and leukemia.", "hcSimponi"],
      ["Skin: melanoma, Merkel cell carcinoma and non-melanoma skin cancer.", "hcSimponi"],
      ["Lupus-like syndrome, new psoriasis, interstitial lung disease, demyelination and worsening heart failure.", "hcSimponi"],
      ["Blood: low counts, including agranulocytosis and aplastic anemia; care if counts have been low before. Consider stopping if confirmed.", "hcSimponi"],
      ["Anaphylaxis, sometimes with the first dose: stop it.", "hcSimponi"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: no live vaccines to the baby for 6 months after the mother's last dose.", "hcSimponi"],
    ],
    before: {base: IBD_ADV, extra: []},
    monitor: [
      ["TB and other infections: watch until 5 months after the last dose, even if the first TB test was negative.", "hcSimponi"],
      ["Yearly skin check.", "acg25p"],
      ["UC that is long-standing or with PSC: colonoscopy with biopsies for dysplasia before starting, then regularly.", "hcSimponi"],
      ["Serious infection, lupus-like syndrome, or new or worse heart failure: stop. New demyelinating disease: consider stopping.", "hcSimponi"],
      ["Warfarin or cyclosporine: recheck the INR or drug level when golimumab starts or stops.", "hcSimponi"],
    ],
    differ: [
      ["Label asks for contraception and no breastfeeding until 6 months after the last dose; the 2025 global consensus continues it through both.", "hcSimponi gc25"],
    ],
  },
  {id: "certolizumab", cls: "tnf", n: "Certolizumab pegol",
    brands: "Cimzia",
    off: "Not approved for IBD in Canada: labelled for rheumatoid arthritis, psoriatic arthritis, axial spondyloarthritis and psoriasis.",
    dz: ["cd"], route: ["sc"], k: "cimzia czp",
    how: ["Pegylated antibody fragment that neutralizes TNF.", "hcCimzia"],
    use: [
      ["Crohn's: AGA suggests it over no treatment, as a lower-efficacy option.", "aga25cd"],
      ["Not recommended in the CAG perianal guideline.", "cag18"],
    ],
    dose: {
      ind: [],
      main: [["400 mg SC every 4 weeks kept remission better than placebo at 26 weeks (Cochrane review, cited by ACG).", "acg25cd", "off"]],
      up: [],
      down: [IBD_TNF_DOWN.cd, IBD_TNF_DOWN.trough],
      lv: IBD_TNF_LEVELS.concat([["Certolizumab target: trough at least 20 mg/L.", "aga17"]]),
    },
    warn: ["Serious infections, including TB and invasive fungal infections. Lymphoma and other cancers, some fatal, in children and teenagers on TNF blockers.", "hcCimzia"],
    avoid: [
      ["Active TB or another severe infection (sepsis, abscess, opportunistic), or any important one, even chronic or localized. Care with recurring infections.", "hcCimzia"],
      ["Moderate to severe heart failure (NYHA III or IV). Milder: caution.", "hcCimzia"],
      ["Demyelinating disease (MS, Guillain-Barré): caution.", "hcCimzia"],
      ["HBsAg-positive: hepatitis B can reactivate, sometimes fatally. Get a hepatitis opinion first, and watch for months after stopping.", "hcCimzia"],
      ["Past severe allergy to another anti-TNF: caution.", "hcCimzia"],
      ["Latex allergy: the needle shield contains it.", "hcCimzia"],
      ["Past opportunistic infection, TB exposure, or time in areas with endemic TB, histoplasmosis, blastomycosis or coccidioidomycosis: weigh the risk first.", "hcCimzia"],
      ["Live vaccines and other biologics: not together.", "hcCimzia"],
    ],
    harm: [
      ["Infections: TB and invasive fungi (histoplasmosis, aspergillosis, blastomycosis, candidiasis); other opportunistic infections.", "hcCimzia"],
      ["Hepatosplenic T-cell lymphoma, mostly in teenage and young adult males with IBD also on a thiopurine; other lymphoma and leukemia.", "hcCimzia"],
      ["Skin: melanoma, Merkel cell carcinoma and non-melanoma skin cancer.", "hcCimzia"],
      ["Lupus-like syndrome, new psoriasis, demyelination and worsening heart failure.", "hcCimzia"],
      ["Blood: low counts, rarely aplastic anemia. Consider stopping if confirmed.", "hcCimzia"],
      ["Allergic reactions, some with the first dose: stop it.", "hcCimzia"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: little or none reaches the baby; weigh live vaccines against that small exposure.", "hcCimzia"],
    ],
    before: {base: IBD_ADV, extra: []},
    monitor: [
      ["TB and other infections: watch until 5 months after the last dose.", "hcCimzia"],
      ["Serious infection or lupus-like syndrome: stop. Hepatitis B reactivation: stop, and start antiviral treatment.", "hcCimzia"],
      ["Yearly skin check.", "acg25p"],
      ["It can make the aPTT read falsely high, with no sign that clotting itself changes.", "hcCimzia"],
    ],
  },

  // ---- Anti-integrin -----------------------------------------------------------------------
  {id: "vedolizumab", cls: "itg", n: "Vedolizumab",
    brands: "Entyvio (IV; SC pen or syringe)",
    dz: ["uc", "cd"], route: ["iv", "sc"], k: "entyvio vdz integrin alpha4beta7 gut selective",
    how: ["Blocks α4β7 integrin so lymphocytes cannot home to the gut; no known systemic immune suppression.", "hcEntyvio"],
    use: [
      ["Moderate to severe UC or Crohn's after conventional therapy or an anti-TNF fails.", "hcEntyvio"],
      ["UC: higher efficacy as a first advanced therapy; lower after other advanced therapies.", "aga24uc"],
      ["Crohn's: higher efficacy if naive, lower if previously exposed.", "aga25cd"],
      ["UC: preferred over adalimumab.", "acg25uc"],
    ],
    dose: {
      ind: [
        ["300 mg IV at weeks 0, 2 and 6.", "hcEntyvio"],
        ["No benefit by week 10 (UC) or week 14 (Crohn's): stop.", "hcEntyvio"],
        ["Crohn's: judge the response between weeks 10 and 14; without one, skip the week-14 dose and consider another therapy.", "cag19"],
      ],
      main: [
        ["300 mg IV every 8 weeks.", "hcEntyvio"],
        ["SC: 108 mg every 2 weeks, in place of the next IV dose, after at least 2 infusions.", "hcEntyvio"],
      ],
      up: [
        ["Losing response on IV: 300 mg every 4 weeks.", "hcEntyvio"],
        ["On SC: too little data on giving it more often.", "hcEntyvio"],
      ],
      down: [],
      lv: [IBD_NO_LEVELS],
    },
    avoid: [
      ["Active severe infection (TB, sepsis, CMV, Listeria) or opportunistic infection, until it is controlled. Care with recurring severe infections.", "hcEntyvio"],
      ["Do not combine with an anti-TNF, natalizumab or another biologic that suppresses the immune system.", "hcEntyvio"],
      ["Past natalizumab or rituximab: not recommended, as these patients were kept out of the trials.", "hcEntyvio"],
      ["Jaundice or other significant liver injury: stop.", "hcEntyvio"],
    ],
    harm: [
      ["Infusion reactions and anaphylaxis, sometimes hours later. Stop it for a severe one.", "hcEntyvio"],
      ["Infections: serious in 4%, against 3% on placebo; more in Crohn's, where anal abscess led. Sepsis, TB, Listeria meningitis and CMV colitis reported.", "hcEntyvio"],
      ["PML: the label cannot rule it out. New neurologic symptoms: consider a referral. Suspected, hold it; confirmed, stop for good.", "hcEntyvio"],
      ["Liver: raised transaminases or bilirubin; hepatitis in 3 trial patients.", "hcEntyvio"],
      ["Cancer: trial data do not suggest a higher risk, though long-term follow-up is limited.", "hcEntyvio"],
      ["Common: nasopharyngitis, joint pain, headache, nausea and fever.", "hcEntyvio"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label still asks for contraception until 18 weeks after the last dose.", "hcEntyvio"],
    ],
    before: {base: IBD_ADV, extra: [["TB: the label says to consider screening per local practice", "hcEntyvio"]]},
    monitor: [
      ["Watch through each infusion. Mild or moderate reaction: slow or pause it, and consider premedication next time.", "hcEntyvio"],
      ["First SC dose: given with a health professional present, who then watches for a severe reaction.", "hcEntyvio"],
      ["Severe infection: hold it.", "hcEntyvio"],
      ["Live vaccines only when the benefit outweighs the risk.", "hcEntyvio"],
    ],
    differ: [
      ["Pregnancy: label asks for contraception to 18 weeks; the 2025 global consensus continues it.", "hcEntyvio gc25"],
      ["Hepatitis B: AGA rates integrin and cytokine blockers moderate risk when anti-HBc is positive.", "aga25h"],
    ],
  },

  // ---- IL-12/23 and IL-23 ------------------------------------------------------------------
  {id: "ustekinumab", cls: "il", n: "Ustekinumab",
    brands: "Stelara; biosimilars Finlius, Jamteki, Otulfi, Pyzchiva, Steqeyma, Wezlana, Yesintek (Imuldosa approved)",
    dz: ["uc", "cd"], route: ["iv", "sc"], k: "stelara ust finlius jamteki otulfi pyzchiva steqeyma wezlana yesintek imuldosa p40",
    how: ["Blocks p40, the subunit IL-12 and IL-23 share.", "hcStelara"],
    use: [
      ["Moderate to severe UC or Crohn's; since November 2026 also children 2 and older.", "hcStelara"],
      ["UC: intermediate efficacy if naive; higher after other advanced therapies.", "aga24uc"],
      ["Crohn's: higher efficacy if naive; intermediate if exposed.", "aga25cd"],
      ["Also approved for psoriasis and psoriatic arthritis.", "hcStelara"],
    ],
    dose: {
      ind: [
        ["One IV dose by weight: 55 kg or less 260 mg; over 55 to 85 kg 390 mg; over 85 kg 520 mg (about 6 mg/kg).", "hcStelara"],
        ["Crohn's: judge the response at 6 to 10 weeks.", "cag19"],
        ["No benefit 16 weeks after the IV dose: consider stopping.", "hcStelara"],
      ],
      main: [
        ["90 mg SC at week 8, then every 8 weeks.", "hcStelara"],
        ["After a break, restarting 90 mg SC every 8 weeks is safe and effective.", "hcStelara"],
      ],
      up: [
        ["On every 12 weeks: back to every 8 if the response falls short.", "hcStelara"],
        ["IV reinduction, an interval under 8 weeks, or both: 55% regained a response in a meta-analysis of 15 cohorts; a shorter interval alone, 57%.", "acg25cd cgh22ust", "off"],
      ],
      down: [["Low inflammatory burden: every 12 weeks after the week-8 dose, at the physician's discretion.", "hcStelara"]],
      lv: [IBD_NO_LEVELS],
    },
    avoid: [
      ["Severe infection (sepsis, active TB, opportunistic) or any other important active infection. Care with a chronic or recurring one.", "hcStelara"],
      ["Live vaccines: none during treatment, and care when people at home get one.", "hcStelara"],
      ["Alpha-gal syndrome or meat allergy: serious allergic reactions, mostly with the first dose.", "hcStelara"],
      ["Latex allergy (the syringe's needle cover contains it) or allergy shots: caution.", "hcStelara"],
      ["Past cancer, or a new one on treatment: use with caution. Not studied after a past cancer.", "hcStelara"],
    ],
    harm: [
      ["Serious infections, mostly common ones (pneumonia, abscess, sepsis); CMV colitis in UC trials; Listeria meningitis and eye herpes reported once each.", "hcStelara"],
      ["Non-melanoma skin cancer: check the skin, especially over 60 or after long immunosuppression or PUVA. Other cancers matched the general population rate in trials.", "hcStelara"],
      ["Lung: allergic alveolitis or eosinophilic pneumonia after 1 to 3 doses. Stop it if confirmed.", "hcStelara"],
      ["Rare: anaphylaxis and angioedema, and one case of PRES. Stop it for any of these.", "hcStelara"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: contraception until 15 weeks after the last dose; exposed babies wait 6 months for live vaccines.", "hcStelara"],
    ],
    before: {base: IBD_ADV, extra: [["Treat latent TB before the first dose", "hcStelara"]]},
    monitor: [
      ["Watch for TB during and after treatment.", "hcStelara"],
      ["Serious infection: hold it until it clears.", "hcStelara"],
    ],
    differ: [
      ["Hepatitis B: AGA rates it moderate risk when anti-HBc is positive (prophylaxis suggested); anti-TNF is low risk.", "aga25h"],
      ["After anti-TNF failure in Crohn's, ACG favours risankizumab or upadacitinib over it.", "acg25cd"],
      ["Drug levels: the label for children (2026) uses one. On every 8 weeks with lost response and a trough under 1.4 mg/L, go to every 4 weeks; adults have no such rule.", "hcStelara"],
    ],
  },
  {id: "risankizumab", cls: "il", n: "Risankizumab",
    brands: "Skyrizi (IV; SC pen, syringe and on-body injector)",
    dz: ["uc", "cd"], route: ["iv", "sc"], k: "skyrizi rzb p19",
    how: ["Blocks p19, the subunit unique to IL-23.", "hcSkyrizi"],
    use: [
      ["Moderate to severe Crohn's (Canada 2022) and UC (2024).", "hcSkyrizi"],
      ["UC: higher efficacy if naive; intermediate if exposed.", "aga24uc"],
      ["Crohn's: higher efficacy, whether naive or exposed.", "aga25cd"],
      ["Also approved for psoriasis and psoriatic arthritis.", "hcSkyrizi"],
    ],
    dose: {
      ind: [
        ["Crohn's: 600 mg IV at weeks 0, 4 and 8.", "hcSkyrizi"],
        ["UC: 1200 mg IV at weeks 0, 4 and 8.", "hcSkyrizi"],
      ],
      main: [
        ["Crohn's: 360 mg SC at week 12, then every 8 weeks.", "hcSkyrizi"],
        ["UC: 180 or 360 mg SC at week 12, then every 8 weeks; use the lowest dose that keeps the response.", "hcSkyrizi"],
      ],
      up: [
        ["UC: from 180 to 360 mg.", "hcSkyrizi"],
        ["Crohn's: 360 mg is the only dose in the label, so there is no step up.", "hcSkyrizi"],
      ],
      down: [["UC: from 360 to 180 mg once settled, the lowest dose that keeps the response.", "hcSkyrizi"]],
      lv: [IBD_NO_LEVELS],
    },
    avoid: [
      ["Clinically important active infection, until it has cleared or been properly treated. Care with a chronic or recurring one.", "hcSkyrizi"],
      ["Active TB; treat latent TB first.", "hcSkyrizi"],
      ["Cirrhosis: consider other options (the label says so for Crohn's).", "hcSkyrizi"],
      ["Live vaccines during treatment; after a live vaccine, wait 4 weeks to start.", "hcSkyrizi"],
    ],
    harm: [
      ["Liver: serious drug-induced liver injury, with a rash, in one Crohn's patient after two 600 mg IV doses; interrupt it if suspected.", "hcSkyrizi"],
      ["Raised liver enzymes, in Crohn's during induction and in UC.", "hcSkyrizi"],
      ["Serious allergic reactions, including anaphylaxis: stop it.", "hcSkyrizi"],
      ["Infections. The label carries no cancer warning.", "hcSkyrizi"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: contraception until 20 weeks after the last dose.", "hcSkyrizi"],
    ],
    before: {base: IBD_ADV, extra: []},
    monitor: [
      ["Liver enzymes and bilirubin: baseline, then as clinically indicated.", "hcSkyrizi"],
      ["Watch for TB during and after treatment. Clinically important infection: hold it until it clears.", "hcSkyrizi"],
    ],
    differ: [
      ["Hepatitis B: AGA rates cytokine blockers moderate risk when anti-HBc is positive.", "aga25h"],
      ["Crohn's maintenance: the Canadian label gives 360 mg only; AGA describes two maintenance doses, the higher for heavier disease or past anti-TNF failure.", "hcSkyrizi aga25cd"],
    ],
  },
  {id: "mirikizumab", cls: "il", n: "Mirikizumab",
    brands: "Omvoh",
    dz: ["uc", "cd"], route: ["iv", "sc"], k: "omvoh p19",
    how: ["Blocks p19, the subunit unique to IL-23.", "hcOmvoh"],
    use: [
      ["Moderate to severe UC; Crohn's added in July 2025.", "hcOmvoh"],
      ["UC: intermediate efficacy, whether naive or exposed.", "aga24uc"],
      ["Crohn's: higher efficacy if naive; intermediate if exposed.", "aga25cd"],
    ],
    dose: {
      ind: [
        ["UC: 300 mg IV at weeks 0, 4 and 8.", "hcOmvoh"],
        ["Crohn's: 900 mg IV at weeks 0, 4 and 8; no benefit by week 24, consider stopping.", "hcOmvoh"],
      ],
      main: [
        ["UC: 200 mg SC every 4 weeks after induction.", "hcOmvoh"],
        ["Crohn's: 300 mg SC every 4 weeks from week 12.", "hcOmvoh"],
      ],
      up: [
        ["UC, not enough response at week 12: 300 mg IV at weeks 12, 16 and 20, then the usual maintenance if it worked; no benefit by week 24, stop.", "hcOmvoh"],
        ["Crohn's: no extended induction or higher dose in the label.", "hcOmvoh"],
      ],
      down: [],
      lv: [IBD_NO_LEVELS],
    },
    avoid: [
      ["Clinically important active infection: sepsis, active TB, hepatitis B, hepatitis C or HIV. The last three have no safety data. Care with a chronic or recurring infection.", "hcOmvoh"],
      ["Live vaccines: avoid; if needed, give at least 4 weeks before starting.", "hcOmvoh"],
    ],
    harm: [
      ["Liver: ALT or AST over 3 times normal in about 2% in UC trials, over 10 times in 0.2%.", "hcOmvoh"],
      ["Infections and injection-site reactions. The label carries no cancer warning.", "hcOmvoh"],
      ["Serious allergic reactions, including anaphylaxis: stop it.", "hcOmvoh"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: contraception until 12 weeks after the last dose.", "hcOmvoh"],
    ],
    before: {base: IBD_ADV, extra: []},
    monitor: [
      ["Liver enzymes and bilirubin at baseline, every 1 to 4 months through induction, including extended induction, then as needed; stop if drug liver injury is suspected.", "hcOmvoh"],
      ["Watch for TB during and after treatment. Serious infection: consider stopping until it clears.", "hcOmvoh"],
    ],
    differ: [["Hepatitis B: AGA rates cytokine blockers moderate risk when anti-HBc is positive.", "aga25h"]],
  },
  {id: "guselkumab", cls: "il", n: "Guselkumab",
    brands: "Tremfya (IV; SC pen, syringe and One-Press)",
    dz: ["uc", "cd"], route: ["iv", "sc"], k: "tremfya p19",
    how: ["Blocks p19, the subunit unique to IL-23.", "hcTremfya"],
    use: [
      ["Moderate to severe Crohn's and UC, both approved in Canada in 2025.", "hcTremfya"],
      ["UC: higher efficacy if naive; intermediate if exposed.", "aga24uc"],
      ["Crohn's: higher efficacy, whether naive or exposed.", "aga25cd"],
      ["Also approved for psoriasis and psoriatic arthritis.", "hcTremfya"],
    ],
    dose: {
      ind: [["200 mg IV, or 400 mg SC (two 200 mg injections), at weeks 0, 4 and 8.", "hcTremfya"]],
      main: [["100 mg SC at week 16, then every 8 weeks.", "hcTremfya"]],
      up: [
        ["200 mg SC at week 12, then every 4 weeks, if the benefit falls short or by clinical judgement.", "hcTremfya"],
        ["Crohn's: AGA says the higher dose may suit heavy inflammation, more severe disease, or past anti-TNF failure.", "aga25cd"],
      ],
      down: [],
      lv: [IBD_NO_LEVELS],
    },
    avoid: [
      ["Clinically important active infection, including active TB. Treat latent TB first.", "hcTremfya"],
      ["Acute liver disease or cirrhosis: consider other options.", "hcTremfya"],
      ["Live vaccines: avoid.", "hcTremfya"],
    ],
    harm: [
      ["Liver: raised enzymes; drug-induced liver injury in one Crohn's trial patient given more than the label's induction. Interrupt it if suspected.", "hcTremfya"],
      ["Infections. The label carries no cancer warning.", "hcTremfya"],
      ["Serious allergic reactions, including anaphylaxis, sometimes days after the dose: stop it.", "hcTremfya"],
    ],
    preg: [
      ["Continue through pregnancy and breastfeeding.", "gc25"],
      ["Label: contraception until 12 weeks after the last dose.", "hcTremfya"],
    ],
    before: {base: IBD_ADV, extra: []},
    monitor: [
      ["Liver enzymes and bilirubin at baseline and periodically, when clinically indicated.", "hcTremfya"],
      ["Watch for TB during and after treatment. Serious infection: stop until it clears.", "hcTremfya"],
    ],
    differ: [["Hepatitis B: AGA rates cytokine blockers moderate risk when anti-HBc is positive.", "aga25h"]],
  },

  // ---- JAK inhibitors ----------------------------------------------------------------------
  {id: "tofacitinib", cls: "jak", n: "Tofacitinib",
    brands: "Xeljanz and generics (Auro, JAMP, MSN, pms, Sandoz, Taro)",
    dz: ["uc"], route: ["oral"], k: "xeljanz tofa jak",
    how: ["Oral small molecule that blocks JAK enzymes inside immune cells.", "hcXeljanz"],
    use: [
      ["Moderate to severe UC; not approved for Crohn's.", "hcXeljanz"],
      ["UC: intermediate efficacy if naive; higher after other advanced therapies.", "aga24uc"],
      ["Also approved for rheumatoid arthritis, psoriatic arthritis and ankylosing spondylitis.", "hcXeljanz"],
    ],
    dose: {
      ind: [
        ["10 mg twice daily for at least 8 weeks.", "hcXeljanz"],
        ["No benefit by week 16: stop.", "hcXeljanz"],
      ],
      main: [["5 mg twice daily; 10 mg twice daily for some, depending on response. Use the lowest dose, for the shortest time, that keeps the response.", "hcXeljanz"]],
      up: [
        ["No response at week 8: 8 more weeks of 10 mg twice daily (the label allows up to week 16); about half then respond.", "hcXeljanz aga24uc acg25uc"],
        ["Maintenance: 10 mg twice daily if 5 mg isn't enough. ACG would consider it for most, especially after anti-TNF failure.", "hcXeljanz acg25uc"],
      ],
      down: [
        ["From 10 to 5 mg twice daily: about 29% needed 10 mg again, and only 63% of those regained the response. In OCTAVE, 25% stepped down couldn't stay in remission.", "aga24uc"],
        ["The case for stepping down: shingles and clots are more common on 10 mg twice daily.", "aga24uc"],
      ],
      adj: [
        ["Kidney, liver or interacting drugs: creatinine clearance under 60 mL/min, moderate liver impairment, a strong CYP3A4 inhibitor such as ketoconazole, or fluconazole. 10 mg twice daily becomes 5 mg twice daily, and 5 mg twice daily becomes 5 mg once daily.", "hcXeljanz"],
        ["Hemoglobin: down 20 g/L or more, or under 80 g/L on a repeat test, hold until back above 80 g/L.", "hcXeljanz"],
        ["Neutrophils 0.5 to 1.0 ×10⁹/L: if it persists, on 10 mg twice daily drop to 5 mg; on 5 mg, hold. Once above 1.0, resume, back to 10 mg if the response needs it.", "hcXeljanz"],
        ["Neutrophils or lymphocytes: under 0.5 ×10⁹/L on a repeat test, stop.", "hcXeljanz"],
      ],
    },
    warn: ["Serious infections; lymphoma and other cancers, including lung cancer; blood clots; major cardiac events; death. The cancer, clot, cardiac and death signals came from RA patients 50 or older with a cardiac risk factor.", "hcXeljanz"],
    avoid: [
      ["Pregnancy and breastfeeding: contraindicated in Canada.", "hcXeljanz"],
      ["Severe liver impairment.", "hcXeljanz"],
      ["Active infection, even a localized one: don't start. Treat latent TB first.", "hcXeljanz"],
      ["Past serious or opportunistic infection, chronic or recurring infections, TB exposure, or time in areas with endemic TB or fungi: weigh the risk first.", "hcXeljanz"],
      ["Hepatitis B or C: not studied, so the label says not to use it; hepatitis B has reactivated on it.", "hcXeljanz"],
      ["Raised clot risk: avoid; stop and assess any clot symptoms.", "hcXeljanz"],
      ["Slow heart rate: it slows the heart and lengthens PR. Care if the resting rate is under 60, or with syncope, arrhythmia, sick sinus syndrome, SA or AV block, ischemic heart disease or heart failure.", "hcXeljanz"],
      ["Other drugs that slow the heart: beta blockers, diltiazem, verapamil, digoxin and S1P modulators. Avoid alongside where possible.", "hcXeljanz"],
      ["Care at 65 or older, in current or past smokers, and with other cardiac or cancer risk factors.", "hcXeljanz"],
      ["Care in Asian patients, who get more shingles and opportunistic infections.", "hcXeljanz"],
      ["Past cancer, other than treated non-melanoma skin cancer: weigh carefully. Care after non-melanoma skin cancer too, as new ones are more common.", "hcXeljanz"],
      ["Don't start if neutrophils are under 1.0 or lymphocytes under 0.5 ×10⁹/L, or hemoglobin under 90 g/L.", "hcXeljanz"],
      ["Rifampin and other strong CYP3A4 inducers; St. John's wort; grapefruit.", "hcXeljanz"],
      ["Don't combine with biologics, other JAK inhibitors or strong immunosuppressants (azathioprine, 6-MP, cyclosporine, tacrolimus).", "hcXeljanz"],
      ["Past diverticulitis (bowel perforation), interstitial or other chronic lung disease: use with care.", "hcXeljanz"],
      ["Live vaccines during treatment.", "hcXeljanz"],
    ],
    harm: [
      ["Cancer: lymphoma and lung cancer, the excess seen in older RA patients with cardiac risk; non-melanoma skin cancer, dose-related, including squamous cell carcinoma.", "hcXeljanz"],
      ["Clots: deep vein thrombosis, pulmonary embolism, arterial thrombosis and retinal vein thrombosis; a sudden change in vision needs urgent care.", "hcXeljanz"],
      ["Shingles; serious and opportunistic infections, including TB, cryptococcus and Pneumocystis. PML: hold if suspected, stop if confirmed.", "hcXeljanz"],
      ["Major cardiac events; GI perforation, mostly with NSAIDs or steroids; interstitial lung disease.", "hcXeljanz"],
      ["Low lymphocytes, neutrophils or hemoglobin; higher lipids, liver enzymes and CK.", "hcXeljanz"],
      ["Low blood sugar: reported in people on diabetes drugs; the diabetes doses may need adjusting.", "hcXeljanz"],
      ["Fractures, some osteoporotic: care in older patients, women and anyone on steroids.", "hcXeljanz"],
      ["Hypersensitivity: angioedema and urticaria, some serious; stop it while the cause is found.", "hcXeljanz"],
    ],
    preg: [
      ["Avoid unless essential for the mother; stop at least 4 weeks before conception; don't breastfeed.", "gc25"],
      ["Label: contraindicated; contraception until 4 to 6 weeks after the last dose.", "hcXeljanz"],
    ],
    before: {base: IBD_ADV, extra: [
      ["Lipids", "hcXeljanz"],
      ["Cardiac and clot risk review", "hcXeljanz"],
      ["Shingrix first if possible: zoster is more common on JAKs", "hcXeljanz naciz"],
    ]},
    monitor: [
      ["Lymphocytes, neutrophils and hemoglobin at 4 to 8 weeks, then every 3 months.", "hcXeljanz"],
      ["Lipids at 4 to 8 weeks, then every 6 months.", "hcXeljanz"],
      ["Liver tests in routine care; pause if drug liver injury is suspected.", "hcXeljanz"],
      ["Lymphocytes confirmed under 0.5 ×10⁹/L: stop.", "hcXeljanz"],
      ["Watch for infection, TB included, during and after treatment. Test for TB during therapy as well, for example once a year.", "hcXeljanz"],
      ["Pulse and blood pressure at the start, then periodically.", "hcXeljanz"],
      ["Muscle pain or weakness: check CK. New belly pain: look for perforation. Serious infection: hold it until controlled.", "hcXeljanz"],
      ["New cancer: weigh whether to continue.", "hcXeljanz"],
      ["Yearly skin check for non-melanoma skin cancer.", "acg25p"],
    ],
    differ: [
      ["Pregnancy: the label contraindicates it; the 2025 global consensus says avoid unless essential for the mother.", "hcXeljanz gc25"],
      ["Maintenance dose: the label says the lowest dose for the shortest time; ACG would consider 10 mg twice daily for most, as relapse after stepping down isn't always won back.", "hcXeljanz acg25uc"],
    ],
  },
  {id: "upadacitinib", cls: "jak", n: "Upadacitinib",
    brands: "Rinvoq",
    dz: ["uc", "cd"], route: ["oral"], k: "rinvoq upa jak",
    how: ["Oral small molecule that blocks JAK1 inside immune cells.", "hcRinvoq"],
    use: [
      ["Moderate to severe UC and Crohn's.", "hcRinvoq"],
      ["UC: higher efficacy, whether naive or exposed.", "aga24uc"],
      ["Crohn's: higher efficacy after other advanced therapies; lower as a first one (US rules limit JAKs to after anti-TNF).", "aga25cd"],
      ["Also approved for rheumatoid arthritis, psoriatic arthritis, axial spondyloarthritis, giant cell arteritis, atopic dermatitis and, from age 2, juvenile idiopathic arthritis (polyarticular or psoriatic).", "hcRinvoq"],
      ["Rinvoq Junior, the liquid, is for juvenile arthritis only, not IBD. Don't swap it mg for mg with the tablets.", "hcRinvoq"],
    ],
    dose: {
      ind: [
        ["UC: 45 mg once daily for 8 weeks.", "hcRinvoq"],
        ["Crohn's: 45 mg once daily for 12 weeks.", "hcRinvoq"],
      ],
      main: [["15 mg once daily. 30 mg for refractory, severe or extensive UC, or for Crohn's with a heavy burden or too little benefit on 15 mg. Use the lowest dose that keeps the response.", "hcRinvoq"]],
      up: [
        ["From 15 to 30 mg when 15 mg isn't enough.", "hcRinvoq"],
        ["UC: response not kept on 30 mg, stop.", "hcRinvoq"],
        ["Crohn's: AGA says 30 mg may suit heavy inflammation, more severe disease, or past anti-TNF failure. At 52 weeks, 48% were in remission on 30 mg against 37% on 15 mg, with more infections on JAK inhibitors at higher doses.", "aga25cd"],
        ["UC, no response at week 8: 8 more weeks of 45 mg; 48% then responded.", "aga24uc", "off"],
      ],
      down: [["From 30 to 15 mg: the label asks for the lowest dose that keeps the response.", "hcRinvoq"]],
      adj: [
        ["65 or older: 15 mg maintenance only.", "hcRinvoq"],
        ["Kidney or interacting drugs: with severe kidney impairment or a strong CYP3A4 inhibitor (clarithromycin, ketoconazole), 30 mg to induce and 15 mg to maintain. Mild or moderate kidney or liver impairment: no change. End-stage kidney disease: not studied.", "hcRinvoq"],
        ["Blood counts: neutrophils under 1.0 or lymphocytes under 0.5 ×10⁹/L, or hemoglobin under 80 g/L, hold; restart once back above.", "hcRinvoq"],
      ],
    },
    warn: ["Serious infections; lymphoma and other cancers, with lung cancer seen in older RA patients on another JAK inhibitor; blood clots; major cardiac events; death.", "hcRinvoq"],
    avoid: [
      ["Any active infection, even chronic or localized, or active TB: don't start.", "hcRinvoq"],
      ["Severe liver impairment (Child-Pugh C).", "hcRinvoq"],
      ["Past serious or opportunistic infection, chronic or recurring infections, TB exposure, or time in areas with endemic TB or fungi: weigh the risk first.", "hcRinvoq"],
      ["Hepatitis B or C: not studied in active infection, and hepatitis B has reactivated on it. If HBV DNA turns up, consult a liver specialist.", "hcRinvoq"],
      ["Raised clot risk: weigh first (past clot, clotting disorder, estrogen, smoking, obesity, older age, major surgery, immobility). Clot symptoms: stop it and assess promptly.", "hcRinvoq"],
      ["Care at 65 or older, in current or past smokers, and with other cardiac or cancer risk factors.", "hcRinvoq"],
      ["Care in Asian patients, who get more shingles.", "hcRinvoq"],
      ["Past cancer, other than treated non-melanoma skin cancer: weigh carefully. Care after non-melanoma skin cancer too, as it can return, more so at 30 mg.", "hcRinvoq"],
      ["Don't start if lymphocytes are under 0.5 or neutrophils under 1.0 ×10⁹/L, or hemoglobin under 80 g/L.", "hcRinvoq"],
      ["Don't combine with biologics, other JAK inhibitors or strong immunosuppressants (azathioprine, 6-MP, cyclosporine, tacrolimus).", "hcRinvoq"],
      ["Rifampin and other strong CYP3A4 inducers; St. John's wort; grapefruit.", "hcRinvoq"],
      ["Bowel perforation risk with diverticular disease, NSAIDs, steroids or opioids.", "hcRinvoq"],
      ["Live vaccines: none during treatment or just before.", "hcRinvoq"],
      ["Tablet shells can show up in stool or stoma output, mainly with short transit. If it keeps happening and the response is poor, consider another drug.", "hcRinvoq"],
    ],
    harm: [
      ["Cancer: lymphoma and other cancers; non-melanoma skin cancer, more at 30 mg and more than with anti-TNFs.", "hcRinvoq"],
      ["Clots: deep vein thrombosis, pulmonary embolism and arterial thrombosis.", "hcRinvoq"],
      ["Shingles; serious and opportunistic infections, including TB, cryptococcus and Pneumocystis.", "hcRinvoq"],
      ["Major cardiac events; GI perforation.", "hcRinvoq"],
      ["Serious allergic reactions, including anaphylaxis and angioedema: stop it.", "hcRinvoq"],
      ["Low blood counts; higher lipids, liver enzymes and CK.", "hcRinvoq"],
      ["Low blood sugar: reported with JAK inhibitors in people on diabetes drugs; the diabetes doses may need adjusting.", "hcRinvoq"],
    ],
    preg: [
      ["Avoid unless essential for the mother; stop at least 4 weeks before conception; don't breastfeed.", "gc25"],
      ["Label: not in pregnancy; contraception until 4 weeks after the last dose; no breastfeeding until 6 days after it.", "hcRinvoq"],
    ],
    before: {base: IBD_ADV, extra: [
      ["Lipids", "hcRinvoq"],
      ["Cardiac and clot risk review", "hcRinvoq"],
      ["Shingrix first if possible: zoster is more common on JAKs", "hcRinvoq naciz"],
    ]},
    monitor: [
      ["Neutrophils, lymphocytes and hemoglobin by week 12, then as needed for the patient.", "hcRinvoq"],
      ["Lipids at 12 weeks, then per lipid guidelines.", "hcRinvoq"],
      ["Liver tests in routine care; pause if drug liver injury is suspected.", "hcRinvoq"],
      ["Watch for infection, TB included, during and after treatment, even if the first TB test was negative. Test for TB during therapy as well.", "hcRinvoq"],
      ["Serious or opportunistic infection: hold it until controlled. Shingles: consider a pause until it clears.", "hcRinvoq"],
      ["Muscle pain or weakness: check CK. New belly pain: look for perforation.", "hcRinvoq"],
      ["New cancer, heart attack or stroke: weigh whether to continue.", "hcRinvoq"],
      ["Blue or green semen: mostly at 30 or 45 mg, cause unknown. Ask patients to report it.", "hcRinvoq"],
      ["Yearly skin check for non-melanoma skin cancer.", "acg25p"],
    ],
    differ: [["Crohn's: AGA calls it lower efficacy as a first advanced therapy, while ACG recommends it after anti-TNF failure.", "aga25cd acg25cd"]],
  },

  // ---- S1P modulators ----------------------------------------------------------------------
  {id: "ozanimod", cls: "s1p", n: "Ozanimod",
    brands: "Zeposia",
    dz: ["uc"], route: ["oral"], k: "zeposia s1p sphingosine",
    how: ["S1P receptor modulator; holds lymphocytes in the lymph nodes.", "hcZeposia"],
    use: [
      ["Moderate to severe UC; not approved for Crohn's.", "hcZeposia"],
      ["UC: higher efficacy if naive; lower after other advanced therapies.", "aga24uc"],
      ["Also approved for relapsing multiple sclerosis.", "hcZeposia"],
    ],
    dose: {
      ind: [["7-day starter pack: 0.23 mg on days 1 to 4, then 0.46 mg on days 5 to 7.", "hcZeposia"]],
      main: [["0.92 mg once daily from day 8.", "hcZeposia"]],
      up: [],
      down: [],
      adj: [
        ["Mild or moderate liver impairment: 0.92 mg every other day after the titration. Kidney impairment: no change.", "hcZeposia"],
        ["Missed doses: restart the titration after a miss in the first 2 weeks, a gap of more than 7 days in days 15 to 28, or more than 14 days after day 28.", "hcZeposia"],
      ],
    },
    avoid: [
      ["In the last 6 months: heart attack, unstable angina, stroke, TIA, or heart failure needing admission; any NYHA III or IV.", "hcZeposia"],
      ["Mobitz II or third-degree AV block, sick sinus or SA block, unless paced.", "hcZeposia"],
      ["The label also says not to use it with: ischemic heart disease, heart failure, past heart attack or cardiac arrest, cerebrovascular disease, uncontrolled hypertension or severe untreated sleep apnea. If considered anyway, cardiology first.", "hcZeposia"],
      ["Ask cardiology first: QTc over 450 ms (men) or 470 ms (women), recurrent syncope, symptomatic bradycardia, class Ia or III antiarrhythmics, or starting it on a drug that slows the heart.", "hcZeposia"],
      ["Immunocompromised, including from other immune-suppressing treatment.", "hcZeposia"],
      ["Severe active infection, hepatitis and TB included, until it resolves.", "hcZeposia"],
      ["65 or older: Health Canada has not authorized it for UC maintenance.", "hcZeposia"],
      ["MAO inhibitors, including linezolid and methylene blue; wait 3 months after stopping ozanimod before starting one.", "hcZeposia"],
      ["SSRIs, SNRIs, tricyclics, cyclobenzaprine, St. John's wort, and opioids such as tramadol, methadone and meperidine: not recommended (serotonin toxicity). If needed, watch closely.", "hcZeposia"],
      ["Gemfibrozil and rifampin: not recommended.", "hcZeposia"],
      ["Live vaccines: none during treatment or for 3 months after.", "hcZeposia"],
      ["Severe liver impairment: not recommended. Milder liver disease: care, as liver tests may rise more.", "hcZeposia"],
      ["Active cancer, except localized basal cell carcinoma of the skin.", "hcZeposia"],
      ["Pregnancy, or able to become pregnant without effective contraception.", "hcZeposia"],
    ],
    harm: [
      ["Heart: slower heart rate and AV conduction at the start.", "hcZeposia"],
      ["Liver: injury as early as 10 days after the first dose; acute liver failure needing a transplant has been reported. Stop it if significant injury is confirmed.", "hcZeposia"],
      ["Eyes: macular edema, more likely with diabetes or uveitis.", "hcZeposia"],
      ["Infections: shingles; PML; fatal cryptococcal meningitis with S1P modulators.", "hcZeposia"],
      ["Skin cancer: basal cell and squamous cell carcinoma, melanoma in situ.", "hcZeposia"],
      ["Blood pressure rises a little; foods very high in tyramine can cause severe hypertension.", "hcZeposia"],
      ["PRES has been reported: stop it if suspected.", "hcZeposia"],
      ["Lungs: small falls in FEV1 and FVC.", "hcZeposia"],
    ],
    preg: [
      ["Avoid unless essential for the mother; stop at least 3 months before conception; don't breastfeed.", "gc25"],
      ["Label: contraception until 3 months after stopping.", "hcZeposia"],
    ],
    before: {base: IBD_ADV, extra: [
      ["ECG for everyone", "hcZeposia"],
      ["CBC with lymphocyte count and liver tests from the last 6 months", "hcZeposia"],
      ["VZV antibodies if no confirmed chickenpox or vaccine; vaccinate and start 1 month later", "hcZeposia"],
      ["Eye exam first if diabetes, uveitis or retinal disease", "hcZeposia"],
      ["Negative pregnancy test", "hcZeposia"],
      ["Skin check; consider HPV vaccine; review heart-rate-lowering drugs", "hcZeposia"],
      ["First dose with 6 hours of monitoring if heart rate under 55, first-degree or Mobitz I block, or past heart attack or heart failure", "hcZeposia"],
    ]},
    monitor: [
      ["CBC periodically; lymphocytes confirmed under 0.2 ×10⁹/L: hold until above 0.5.", "hcZeposia"],
      ["Liver tests at months 1, 3, 6, 9 and 12, then regularly. Over 5 times normal on a repeat: hold until normal.", "hcZeposia"],
      ["Serious infection: consider holding it. Suspected PML or cryptococcal infection: hold it. Confirmed PML: stop.", "hcZeposia"],
      ["Blood pressure.", "hcZeposia"],
      ["Eye exam during treatment if at risk; any change in vision: look for macular edema.", "hcZeposia"],
      ["Yearly skin check. Sun protection; no UVB or PUVA.", "hcZeposia acg25p"],
      ["After stopping, lymphocytes recover in about a month (most within 3). Watch for infection for 3 months, and take care adding another immunosuppressant.", "hcZeposia"],
    ],
  },
  {id: "etrasimod", cls: "s1p", n: "Etrasimod",
    brands: "Velsipity",
    dz: ["uc"], route: ["oral"], k: "velsipity s1p sphingosine",
    how: ["S1P receptor modulator; holds lymphocytes in the lymph nodes.", "hcVelsipity"],
    use: [
      ["Moderate to severe UC (Canada 2024); not approved for Crohn's.", "hcVelsipity"],
      ["UC: higher efficacy if naive; lower after other advanced therapies.", "aga24uc"],
    ],
    dose: {
      ind: [["2 mg once daily from the first dose; no titration.", "hcVelsipity"]],
      main: [["2 mg once daily.", "hcVelsipity"]],
      up: [],
      down: [],
      adj: [
        ["Severe liver impairment: not recommended. Kidney or mild to moderate liver impairment: no change.", "hcVelsipity"],
        ["Missed doses: after 2 or more days in a row in week 1, or more than 7 in a row later, discuss how to restart.", "hcVelsipity"],
      ],
    },
    avoid: [
      ["In the last 6 months: heart attack, unstable angina, stroke, TIA, or heart failure needing admission; any NYHA III or IV.", "hcVelsipity"],
      ["Mobitz II or third-degree AV block, sick sinus or SA block, unless paced.", "hcVelsipity"],
      ["Ask cardiology first, rhythm: QTc at or over 450 ms (men) or 470 ms (women), QT-prolonging drugs, class Ia or III antiarrhythmics, resting rate under 50, symptomatic bradycardia, recurrent cardiac syncope, or Mobitz I block unless paced.", "hcVelsipity"],
      ["Ask cardiology first, heart and vessels: ischemic heart disease, heart failure, past cardiac arrest, a stroke over 6 months ago, uncontrolled hypertension or severe untreated sleep apnea.", "hcVelsipity"],
      ["Immunocompromised; any active infection, until it clears; active cancer.", "hcVelsipity"],
      ["Pregnant, breastfeeding, or able to become pregnant without effective contraception.", "hcVelsipity"],
      ["Fluconazole, or other drugs that block two of CYP2C8, 2C9 and 3A4; rifampin.", "hcVelsipity"],
    ],
    harm: [
      ["Heart: slower heart rate and AV conduction at the start.", "hcVelsipity"],
      ["Liver: raised transaminases; stop if significant injury is confirmed.", "hcVelsipity"],
      ["Eyes: macular edema, more likely with diabetes, uveitis or retinal disease. Stop it if confirmed.", "hcVelsipity"],
      ["Infections: serious herpes infections; PML; cryptococcal meningitis with S1P modulators.", "hcVelsipity"],
      ["Skin cancers with S1P modulators: check the skin at the start and periodically.", "hcVelsipity"],
      ["Blood pressure rises a little; lower FEV1 and FVC, so care in severe lung disease.", "hcVelsipity"],
      ["PRES has been reported with other S1P modulators: stop it if suspected.", "hcVelsipity"],
    ],
    preg: [
      ["Avoid unless essential for the mother; stop 1 to 2 weeks before conception; don't breastfeed.", "gc25"],
      ["Label: contraception until 7 days after stopping.", "hcVelsipity"],
    ],
    before: {base: IBD_ADV, extra: [
      ["ECG", "hcVelsipity"],
      ["CBC with lymphocyte count and liver tests from the last 6 months", "hcVelsipity"],
      ["Fundus exam including the macula, for everyone", "hcVelsipity"],
      ["Live vaccines at least 4 weeks before starting", "hcVelsipity"],
      ["Review heart-rate-lowering drugs; spirometry if severe lung disease", "hcVelsipity"],
      ["First dose with 4 hours of monitoring if heart rate under 50, first-degree or Mobitz I block, or past heart attack or heart failure", "hcVelsipity"],
    ]},
    monitor: [
      ["Blood pressure.", "hcVelsipity"],
      ["Eyes: fundus exam again from time to time, and with any change in vision.", "hcVelsipity"],
      ["Infection: watch until 5 weeks after the last dose. Serious infection: consider holding it. Suspected PML or cryptococcal infection: hold it. Confirmed PML: stop.", "hcVelsipity"],
      ["No live vaccines during treatment or for 2 weeks after.", "hcVelsipity"],
      ["Yearly skin check. Sun protection; no UVB or PUVA.", "acg25p hcVelsipity"],
    ],
  },
];

// Before any advanced therapy: the shared card.
const IBD_PREP = {
  positive: [
    ["Positive TB test: rule out active TB, then treat TB infection. A common rule is to start the biologic after at least 1 month of treatment.", "cts acr15"],
    ["Past TB without proof of full treatment: consider treating it before starting. Consider it too for strong risk factors despite a negative test.",
      "hcRemicade hcHumira hcSimponi hcStelara hcSkyrizi hcOmvoh hcTremfya hcXeljanz hcRinvoq"],
    ["HBsAg positive: entecavir or tenofovir before starting, continued at least 6 months after stopping; involve hepatology.", "casl aga25h"],
    ["Anti-HBc positive alone: check HBV DNA. Anti-TNF, thiopurine, methotrexate: low risk, monitor. Ustekinumab, IL-23, vedolizumab, JAK, or prednisone 10 mg or more for 4 weeks: moderate risk, prophylaxis suggested.", "aga25h"],
    ["Monitoring instead of prophylaxis: ALT and HBV DNA every 1 to 3 months.", "aga25h"],
    ["Not immune to varicella: 2 doses of the live vaccine, then start at least 4 weeks later.", "cag21l hcZeposia"],
    ["Not immune to hepatitis B: vaccinate, then check anti-HBs (over 10 IU/L is a response).", "cag21i"],
  ],
  vaccines: [
    ["Shingrix: 2 doses for every adult 18 or over who is or will be immunocompromised, ideally finished 14 days before starting.", "naciz"],
    ["Shingrix doses go 2 to 6 months apart, or 4 weeks apart if therapy is about to start.", "naciz"],
    ["Pneumococcal: one dose of Pneu-C-20 or Pneu-C-21, whatever came before. After Pneu-P-23, wait 8 weeks if therapy starts soon.", "nacip"],
    ["Influenza every year, inactivated only; no nasal spray on therapy.", "cag21i acg25p"],
    ["COVID-19 as NACI currently advises.", "acg25p"],
    ["Hepatitis B if not immune.", "cag21i"],
    ["HPV: 9 to 26 (strong for females, suggested for males); 27 to 45 case by case.", "cag21i"],
    ["Tdap once as an adult, then tetanus-diphtheria every 10 years.", "cag21i"],
    ["RSV: 75 or older, or 65 to 74 at higher risk; other adults at risk may choose it.", "nacir"],
    ["Live vaccines (MMR, varicella, yellow fever): at least 4 weeks before starting; not during, or for 3 months after stopping.", "cag21l"],
    ["Never delay urgent therapy to give vaccines.", "cag21l"],
  ],
  ongoing: [
    ["TB test again each year while exposure risk continues (travel, work, household contact).", "acr15"],
    ["Skin check every year: melanoma for everyone with IBD; non-melanoma skin cancer too on a thiopurine, methotrexate, JAK inhibitor or S1P modulator.", "acg25p"],
    ["Screen for depression and anxiety every year.", "acg25p"],
    ["Bone density if there are risk factors for osteoporosis, steroids among them.", "acg25p"],
  ],
  hospital: [
    ["Send TB and hepatitis B tests on admission so rescue therapy is not held up.", "prac"],
    ["Flexible sigmoidoscopy within 72 hours, ideally 24.", "acg25uc"],
    ["No response to IV steroids by day 3: infliximab or cyclosporine.", "acg25uc"],
  ],
  babies: [
    ["Inactivated vaccines on schedule.", "gc25"],
    ["Rotavirus on schedule, even after biologics in pregnancy.", "gc25 acg25p"],
    ["BCG: wait until 6 months of age or until the baby's drug level is undetectable.", "gc25"],
    ["After a thiopurine, JAK or S1P in pregnancy: other live vaccines from 1 month of age.", "gc25"],
    ["Labels are stricter. No live vaccines after birth for: infliximab 12 months, ustekinumab 6 months. After the mother's last dose: golimumab 6 months, adalimumab 5 months.", "hcRemicade hcStelara hcSimponi hcHumira"],
  ],
  differ: [
    ["Shingrix under 50: NACI 2025 strongly recommends it for anyone immunocompromised; CAG 2021 only suggested it.", "naciz cag21i"],
    ["Live vaccines for exposed babies: global consensus 2025 gives rotavirus on schedule; CAG 2021 made no recommendation; the infliximab label says wait 12 months.", "gc25 cag21l hcRemicade"],
  ],
};

// Patient situations: a lens on the list. r: drug id -> [verdict, reason, sources];
// verdicts are "ok", "care" and "avoid". Drugs not named are "not addressed".
const IBD_SITS = [
  {id: "preg", n: "Pregnancy", src: "gc25",
    sum: "Keep the mother in remission: most drugs continue. Stop methotrexate, JAK inhibitors and S1P modulators before conception. Follow every IBD pregnancy as high risk; low-dose aspirin is suggested by 12 to 16 weeks.",
    r: {
      mesalamine: ["ok", "Continue through pregnancy.", "gc25"],
      sulfasalazine: ["ok", "Continue, with a folate supplement.", "gc25 hcSalaz"],
      budesonide: ["care", "When needed.", "gc25"],
      steroids: ["care", "When needed.", "gc25"],
      thiopurines: ["ok", "Continue; watch liver tests for cholestasis.", "gc25"],
      mtx: ["avoid", "Contraindicated; stop 1 to 3 months before conception.", "gc25 hcMetoject"],
      cyclosporine: ["care", "Label: only if the benefit outweighs the risk.", "hcNeoral"],
      infliximab: ["ok", "Continue through pregnancy.", "gc25"],
      adalimumab: ["ok", "Continue through pregnancy.", "gc25"],
      golimumab: ["ok", "Continue through pregnancy.", "gc25"],
      certolizumab: ["ok", "Continue through pregnancy.", "gc25"],
      vedolizumab: ["ok", "Continue through pregnancy.", "gc25"],
      ustekinumab: ["ok", "Continue through pregnancy.", "gc25"],
      risankizumab: ["ok", "Continue through pregnancy.", "gc25"],
      mirikizumab: ["ok", "Continue through pregnancy.", "gc25"],
      guselkumab: ["ok", "Continue through pregnancy.", "gc25"],
      tofacitinib: ["avoid", "Avoid unless essential; stop 4 weeks before conception.", "gc25 hcXeljanz"],
      upadacitinib: ["avoid", "Avoid unless essential; stop 4 weeks before conception.", "gc25 hcRinvoq"],
      ozanimod: ["avoid", "Avoid unless essential; stop 3 months before conception.", "gc25 hcZeposia"],
      etrasimod: ["avoid", "Avoid unless essential; stop 1 to 2 weeks before conception.", "gc25 hcVelsipity"],
    }},
  {id: "bf", n: "Breastfeeding", src: "gc25 hcNeoral",
    sum: "Most IBD drugs are compatible with breastfeeding. JAK inhibitors, S1P modulators and methotrexate are not, and the cyclosporine label says no.",
    r: {
      mesalamine: ["ok", "Compatible.", "gc25"],
      sulfasalazine: ["ok", "Compatible; care with a premature or G6PD-deficient baby.", "gc25 hcSalaz"],
      budesonide: ["ok", "Compatible.", "gc25"],
      steroids: ["ok", "Compatible.", "gc25"],
      thiopurines: ["ok", "Compatible.", "gc25"],
      mtx: ["avoid", "Contraindicated in the label.", "hcMetoject"],
      cyclosporine: ["avoid", "The label says don't breastfeed.", "hcNeoral"],
      infliximab: ["ok", "Compatible.", "gc25"],
      adalimumab: ["ok", "Compatible.", "gc25"],
      golimumab: ["ok", "Compatible.", "gc25"],
      certolizumab: ["ok", "Compatible.", "gc25"],
      vedolizumab: ["ok", "Compatible.", "gc25"],
      ustekinumab: ["ok", "Compatible.", "gc25"],
      risankizumab: ["ok", "Compatible.", "gc25"],
      mirikizumab: ["ok", "Compatible.", "gc25"],
      guselkumab: ["ok", "Compatible.", "gc25"],
      tofacitinib: ["avoid", "Do not breastfeed.", "gc25 hcXeljanz"],
      upadacitinib: ["avoid", "Do not breastfeed.", "gc25 hcRinvoq"],
      ozanimod: ["avoid", "Do not breastfeed.", "gc25"],
      etrasimod: ["avoid", "Do not breastfeed.", "gc25 hcVelsipity"],
    }},
  {id: "old", n: "65 and over", src: "aga20old",
    sum: "Infections and cancers (lymphoma on thiopurines, skin cancers) rise with age. The labels add cautions of their own, above all for JAK and S1P drugs.",
    r: {
      mesalamine: ["care", "Blood levels can be twice as high: start low, and check the kidneys.", "hcMezavant hcPentasa"],
      thiopurines: ["care", "Lymphoma risk rises with age.", "aga20old"],
      mtx: ["care", "Consider a lower dose, and watch closely for early toxicity.", "hcMetoject"],
      cyclosporine: ["care", "Kidney function needs closer watching.", "hcNeoral"],
      infliximab: ["care", "Higher infection risk with anti-TNF.", "aga20old"],
      adalimumab: ["care", "Higher infection risk with anti-TNF.", "aga20old"],
      golimumab: ["care", "Higher infection risk with anti-TNF.", "aga20old"],
      certolizumab: ["care", "Higher infection risk with anti-TNF.", "aga20old"],
      vedolizumab: ["care", "Few trial patients over 65; interpret with care.", "hcEntyvio"],
      tofacitinib: ["care", "At 65 or older: more serious infections, cardiac events, clots, lung cancer, lymphoma and skin cancer.", "hcXeljanz"],
      upadacitinib: ["care", "15 mg is the only maintenance dose. More side effects, serious infections included; few data at 75 or older.", "hcRinvoq"],
      ozanimod: ["care", "Not authorized to maintain UC at 65 or older; if used, with care.", "hcZeposia"],
      etrasimod: ["care", "Few data at 65 or older; use with care.", "hcVelsipity"],
    }},
  {id: "hf", n: "Heart failure", src: "hcRemicade hcZeposia hcVelsipity",
    sum: "Anti-TNF drugs are contraindicated in moderate to severe heart failure and need caution in milder. S1P modulators are out in severe failure or after a recent admission; the ozanimod label says not to use it in any heart failure.",
    r: {
      infliximab: ["avoid", "Contraindicated in NYHA III or IV. Milder: caution, and no more than 5 mg/kg.", "hcRemicade"],
      adalimumab: ["avoid", "Contraindicated in NYHA III or IV. Milder: caution.", "hcHumira"],
      golimumab: ["avoid", "Contraindicated in NYHA III or IV. Milder: caution.", "hcSimponi"],
      certolizumab: ["avoid", "Contraindicated in moderate to severe heart failure. Milder: caution.", "hcCimzia"],
      ozanimod: ["avoid", "Contraindicated in NYHA III or IV, or after admission for heart failure in the last 6 months. Milder: the label says not to use it.", "hcZeposia"],
      etrasimod: ["avoid", "Contraindicated in NYHA III or IV, or after admission for heart failure in the last 6 months. Milder: ask cardiology first.", "hcVelsipity"],
      tofacitinib: ["care", "Slows the heart and lengthens PR; care with heart failure.", "hcXeljanz"],
      steroids: ["care", "Only if strictly necessary: they hold salt and water.", "hcPred"],
    }},
  {id: "ms", n: "MS or optic neuritis", src: "hcRemicade",
    sum: "Anti-TNF drugs can trigger or worsen demyelination.",
    r: {
      infliximab: ["avoid", "Demyelinating disease: the label urges caution.", "hcRemicade"],
      adalimumab: ["avoid", "Demyelinating disease: the label urges caution.", "hcHumira"],
      golimumab: ["avoid", "Demyelinating disease: the label urges caution.", "hcSimponi"],
      certolizumab: ["avoid", "Demyelinating disease: the label urges caution.", "hcCimzia"],
      ozanimod: ["ok", "Also approved for relapsing MS.", "hcZeposia"],
    }},
  {id: "fist", n: "Perianal fistula", src: "cag18",
    sum: "Anti-TNF has the best evidence, ideally with a thiopurine or methotrexate, plus antibiotics and a surgeon's view. Guselkumab now has a positive fistula trial (2026); upadacitinib has supporting data.",
    r: {
      infliximab: ["ok", "Labelled for fistulizing Crohn's; anti-TNF recommended.", "hcRemicade cag18"],
      adalimumab: ["ok", "Anti-TNF recommended.", "cag18"],
      thiopurines: ["ok", "As a partner to anti-TNF.", "cag18"],
      mtx: ["ok", "As a partner to anti-TNF.", "cag18"],
      ustekinumab: ["care", "Needs more evidence.", "cag18"],
      vedolizumab: ["care", "Needs more evidence.", "cag18"],
      guselkumab: ["care", "Phase 3 fistula trial (FUZION) positive at week 24: fistula remission 27 to 28% vs 10% on placebo. Conference data; not yet published or in a guideline.", "ddw26fz"],
      upadacitinib: ["care", "No fistula trial yet. In the phase 3 Crohn's trials, more draining perianal fistulas stopped draining on 45 mg than on placebo (45% vs 6%, small numbers).", "cgh25up"],
      certolizumab: ["avoid", "Not recommended.", "cag18"],
    }},
  {id: "joint", n: "Arthritis or spondylitis", src: "hcRinvoq",
    sum: "Several IBD drugs are also approved in Canada for inflammatory arthritis. Vedolizumab acts only in the gut.",
    r: {
      infliximab: ["ok", "Also approved for RA, psoriatic arthritis and ankylosing spondylitis.", "hcRemicade"],
      adalimumab: ["ok", "Also approved for RA, psoriatic arthritis and ankylosing spondylitis.", "hcHumira"],
      golimumab: ["ok", "Also approved for RA, psoriatic arthritis and axial spondyloarthritis.", "hcSimponi"],
      certolizumab: ["ok", "Approved for RA, psoriatic arthritis and axial spondyloarthritis.", "hcCimzia"],
      upadacitinib: ["ok", "Also approved for RA, psoriatic arthritis and axial spondyloarthritis.", "hcRinvoq"],
      tofacitinib: ["ok", "Also approved for RA, psoriatic arthritis and ankylosing spondylitis.", "hcXeljanz"],
      ustekinumab: ["ok", "Also approved for psoriatic arthritis (not axial disease).", "hcStelara"],
      risankizumab: ["ok", "Also approved for psoriatic arthritis.", "hcSkyrizi"],
      guselkumab: ["ok", "Also approved for psoriatic arthritis.", "hcTremfya"],
      sulfasalazine: ["ok", "EN-tabs are approved for RA; prominent arthritis favours it in mild UC.", "hcSalaz aga19"],
      vedolizumab: ["care", "Gut-selective: no effect expected on joints.", "hcEntyvio"],
    }},
  {id: "pso", n: "Psoriasis", src: "hcStelara",
    sum: "IL-12/23 and IL-23 drugs treat both. Anti-TNF drugs can also set off new psoriasis.",
    r: {
      ustekinumab: ["ok", "Also approved for psoriasis.", "hcStelara"],
      risankizumab: ["ok", "Also approved for psoriasis.", "hcSkyrizi"],
      guselkumab: ["ok", "Also approved for psoriasis.", "hcTremfya"],
      infliximab: ["care", "Approved for psoriasis, but can also cause new psoriasis.", "hcRemicade"],
      adalimumab: ["care", "Approved for psoriasis; anti-TNF can also cause new psoriasis.", "hcHumira hcRemicade"],
      golimumab: ["care", "Not approved for psoriasis, and can cause new psoriasis.", "hcSimponi"],
      certolizumab: ["care", "Approved for psoriasis, but can also cause new psoriasis.", "hcCimzia"],
    }},
  {id: "oral", n: "Pills only", src: "prac",
    sum: "Every oral option, for someone who won't do injections or infusions.",
    r: {
      mesalamine: ["ok", "Oral, with rectal forms.", "hcMezavant"],
      sulfasalazine: ["ok", "Oral.", "hcSalaz"],
      budesonide: ["ok", "Oral, for induction.", "hcEntocort"],
      steroids: ["ok", "Oral prednisone, for induction.", "cag15"],
      thiopurines: ["ok", "Oral.", "hcImuran"],
      mtx: ["care", "Tablets exist, but oral methotrexate is not recommended for Crohn's.", "aga25cd"],
      cyclosporine: ["care", "Oral after IV rescue, short term.", "ecco"],
      tofacitinib: ["ok", "Oral, UC only.", "hcXeljanz"],
      upadacitinib: ["ok", "Oral, UC and Crohn's.", "hcRinvoq"],
      ozanimod: ["ok", "Oral, UC only.", "hcZeposia"],
      etrasimod: ["ok", "Oral, UC only.", "hcVelsipity"],
    }},
];

// Not in Canada yet (checked against the Drug Product Database; pipeline news checked 2026-12-09).
const IBD_SOON = [
  ["Filgotinib (Jyseleca)", "JAK1 inhibitor approved for UC in Europe; not approved in Canada and not in the Drug Product Database."],
  ["Obefazimod", "Once-daily pill for UC that raises miR-124; positive phase 3 induction and maintenance trials (ABTECT); US filing planned for December 2026."],
  ["Icotrokinra (Icotyde)", "Oral IL-23 receptor-blocking peptide; approved for psoriasis in the US (March 2026), Europe, Japan and China, not in Canada. UC phase 3 (ICONIC-UC) under way; in Crohn's, phase 2b met its goal (December 2026) and phase 3 has begun."],
  ["Tulisokibart", "Anti-TL1A antibody, the first of its class to succeed in phase 3: UC induction trial (ATLAS-UC) positive in June 2026. UC maintenance and Crohn's (ARES-CD) results still to come."],
  ["Duvakitug", "Anti-TL1A antibody; phase 3 trials in UC and Crohn's under way."],
  ["Afimkibart", "Anti-TL1A antibody; phase 3 trials in UC and Crohn's under way."],
];

// ---- Helpers -------------------------------------------------------------------------------
const IBD_BY_ID = Object.fromEntries(IBD_DRUGS.map(d => [d.id, d]));
const IBD_CLASS_BY_ID = Object.fromEntries(IBD_CLASSES.map(c => [c.id, c]));

// Source keys on a line, in order.
// The footer's dates. watch is guides.json's ibd: the Sunday watch's last
// check of Health Canada's drug database (d) and each source it found a newer
// monograph for ({source key: monograph date}). A source updated here since
// then drops out by itself, so newer (the same shape) and waiting (their
// names) are only what still waits.
const ibdMono = k => IBD_SRC[k].t.replace(/ monograph$/, "");
function ibdChecked(watch) {
  const out = {reviewed: IBD_CHECKED, watched: null, newer: {}, waiting: []};
  if (!watch || !watch.d) return out;
  out.watched = watch.d;
  out.newer = Object.fromEntries(Object.entries(watch.pm || {}).filter(([k, d]) => IBD_SRC[k] && IBD_SRC[k].d < d));
  out.waiting = Object.keys(out.newer).map(ibdMono);
  return out;
}
function ibdKeys(line) { return String(line && line[1] || "").split(/\s+/).filter(Boolean); }
// Dose rows, in the order a card shows them. A biologic's or small molecule's
// dose is {ind, main, up, down, adj, lv}; lv, how to read a drug level, closes
// the Going up row. A line may end "off" when the use is off-label in Canada.
// The older drugs keep one list.
const IBD_DOSE_ROWS = [["ind", "Induction"], ["main", "Maintenance"], ["up", "Going up"], ["down", "Going down"], ["adj", "Adjust for"]];
function ibdDoseLines(d) {
  if (Array.isArray(d.dose)) return d.dose;
  return IBD_DOSE_ROWS.flatMap(([k]) => d.dose[k] || []).concat(d.dose.lv || []);
}
// A shared work-up line on a drug's card cites that drug's own Health Canada
// monograph, never another drug's (the hepatitis C line came from Omvoh's, the
// varicella line from Zeposia's); with none left it rests on usual practice.
function ibdBaseFor(d, id) {
  const line = IBD_BASE[id], own = new Set();
  [d.how].concat(d.use, ibdDoseLines(d), d.warn ? [d.warn] : [], d.avoid, d.harm, d.preg, d.monitor, d.differ || [], d.before.extra)
    .forEach(l => { for (const k of ibdKeys(l)) if (k.startsWith("hc")) own.add(k); });
  const keys = ibdKeys(line).filter(k => !k.startsWith("hc") || own.has(k));
  return [line[0], keys.join(" ") || "prac"];
}
// Every source a drug's card cites, in the order they first appear.
function ibdRefs(d) {
  const out = [];
  const add = line => { for (const k of ibdKeys(line)) if (!out.includes(k)) out.push(k); };
  [d.how].concat(d.use, ibdDoseLines(d), d.warn ? [d.warn] : [], d.avoid, d.harm, d.preg, d.monitor, d.differ || []).forEach(add);
  for (const id of d.before.base) add(ibdBaseFor(d, id));
  d.before.extra.forEach(add);
  return out;
}
// The full work-up for a drug: shared items first, then its own.
function ibdWorkup(d) {
  return d.before.base.map(id => ({id, line: ibdBaseFor(d, id), own: false}))
    .concat(d.before.extra.map((line, i) => ({id: d.id + "-" + i, line, own: true})));
}
// Plain text for a clinic note, one line per test.
function ibdWorkupText(d) {
  const items = (d ? ibdWorkup(d) : IBD_ADV.map(id => ({id, line: IBD_BASE[id], own: false})))
    .map(x => x.own ? x.line[0] : IBD_ORDER[x.id]);
  return (d ? "Before " + d.n.charAt(0).toLowerCase() + d.n.slice(1) : "Before advanced therapy") + ":\n" + items.map(s => "- " + s).join("\n");
}

// What a drug is found by: names first, then brands and class, then the card.
function ibdHay(d) {
  const lines = [d.how].concat(d.use, ibdDoseLines(d), d.avoid, d.harm, d.preg, d.monitor, d.differ || [], d.before.extra);
  return {
    name: searchHay(d.n),
    k: searchHay(d.brands + " " + d.k + " " + IBD_CLASS_BY_ID[d.cls].n),
    body: searchHay(lines.map(l => l[0]).join(" ") + " " + (d.warn ? d.warn[0] : "")),
  };
}
const IBD_HAY = Object.fromEntries(IBD_DRUGS.map(d => [d.id, ibdHay(d)]));
// Matches in names and brands count most (search.js does the matching).
const ibdScored = (drugs, q) => searchScored(drugs, q, d => [[IBD_HAY[d.id].name, 6], [IBD_HAY[d.id].k, 4], [IBD_HAY[d.id].body, 1]]);
const ibdSearch = (drugs, q) => ibdScored(drugs, q).map(x => x.item);
// The list for a chip: "all", "uc", "cd", or a class id.
function ibdFilter(drugs, chip) {
  if (!chip || chip === "all") return drugs.slice();
  if (chip === "uc" || chip === "cd") return drugs.filter(d => d.dz.includes(chip));
  return drugs.filter(d => d.cls === chip);
}
// A situation's verdicts, grouped: fits, care, avoid, then not addressed.
function ibdSituation(id, drugs) {
  const s = IBD_SITS.find(x => x.id === id);
  if (!s) return null;
  const groups = {ok: [], care: [], avoid: [], none: []};
  for (const d of drugs) {
    const r = s.r[d.id];
    if (r) groups[r[0]].push({d, why: r[1], src: r[2]});
    else groups.none.push({d});
  }
  return {s, groups};
}
