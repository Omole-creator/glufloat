/**
 * Correct `gi` and `baseVerdict` where a measured glycaemic index contradicts
 * what the data says. Sources and reasoning live in docs/EVIDENCE.md; nothing
 * here is ever shown to a user.
 *
 * Asymmetry rule (see EVIDENCE.md §1): a food may be marked WORSE on a single
 * credible in-vivo measurement, but may only be marked BETTER on two
 * independent sources. Under-calling risk harms someone; over-calling it only
 * inconveniences them. Every change below is a tightening, except the few
 * marked LOOSENINGS, which each name two independent `sources`.
 *
 * GI bands are ISO 26642-2010: low <=55, medium 56-69, high >=70.
 *
 * Run FIRST, before frequency-numbers.mjs, which derives the weekly count from
 * `gi` and `baseVerdict`.
 *
 *   node scripts/evidence-gi.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "foods.json");

/**
 * id -> { gi, baseVerdict, logicNote, why }
 * `why` is the measurement, kept here so the next reader does not have to trust
 * the diff. It is a code comment, not user copy.
 */
const CORRECTIONS = {
  "unripe-plantain-porridge": {
    gi: "high",
    baseVerdict: "yellow",
    logicNote:
      "Unripe plantain with plenty of vegetables is a good Nigerian meal, but the plantain is still a starch. Keep to the size shown below.",
    why: "never measured in any study. Founder, 2026-11-07: kept high and yellow when boiled unripe plantain moved to low. Long cooking and mashing usually make a starch faster, so the boiled result is not carried over.",
  },
  "boiled-plantain-ripe": {
    gi: "high",
    why: "boiled plantain measured GI 96.5. Ripe is not gentler than unripe.",
  },
  boli: {
    gi: "high",
    logicNote:
      "Roasted plantain turns to sugar fast. Unripe boli with groundnut is the friendlier version, but keep to the size shown below.",
    why: "roasted plantain measured GI 92.0.",
  },
  "wheat-swallow": {
    gi: "high",
    logicNote:
      "Wheat swallow still turns to sugar fast, like semo or eba. Keep to one fist-size ball.",
    why: "wheat flour dough measured GI 97.4 (Nigerian J. Nutritional Sciences).",
  },
  "whole-wheat-bread": {
    gi: "high",
    why: "commercial finely-milled wholemeal bread measures GI 70-80, and Nigerian 'whole wheat' bread is finely milled. Lower values (61-65) exist for coarse stone-ground loaves we do not sell here. Conservative reading; see EVIDENCE.md.",
  },
  "tuwo-masara": {
    gi: "high",
    // The old line, "Corn-based. A touch friendlier than rice tuwo", cannot
    // stand next to a high band. Tuwo shinkafa measures 95.8 and this measures
    // 86.8, so it is lower, but 86.8 is not friendly to anyone.
    logicNote:
      "A corn swallow. It still pushes your sugar up fast, so keep to one fist-size ball (100g) and eat it with a green vegetable soup.",
    why: "tuwo masara measured GI 86.8. Was medium, which sat below tuwo shinkafa (95.8) and tuwo dawa (85.3) for no reason.",
  },
  // LOOSENINGS. Each carries `sources`, two independent measurements, which is
  // the only thing that lets the guard below mark a food better.
  "parboiled-rice": {
    gi: "medium",
    logicNote:
      "Most rice sold in bags in Nigeria is parboiled. Look at the bag. If it says parboiled, this is your rice. It pushes your sugar up a little more slowly than white rice. Keep to the size shown below, and add vegetables and fish, meat, or egg.",
    sources: [
      "pilot trial in healthy and T2D adults, GI 50-60 (PMC12155248, EVIDENCE.md section 2)",
      "international GI tables, parboiled/converted rice GI 38-55 (founder, 2026-10-24)",
    ],
    why: "founder, 2026-10-24: moved high -> medium on two sources, overriding the 2026-10-09 call to treat it like white rice. Half a cup kept; 3 times a week like the other medium rices. Caveat on record: the low figures are mostly for Western 'converted' rice, not measured on Nigerian bagged rice.",
  },
  acha: {
    gi: "medium",
    sources: [
      "Alegbejo et al. 2011, Zaria (J Pure Appl Microbiol 5(1):117-122): acha meal GI 49 in T2D, 35 in healthy subjects",
      "University of Nigeria, Nsukka study (dspace.unn.edu.ng): GI 50-66 (founder, 2026-10-24)",
    ],
    why: "two independent Nigerian measurements, both below the high band. Medium, not low: the top of the Nsukka range is 66, tuwo acha is cooked soft, and the Zaria authors warn the home serving gives a high load. Still in the 4-a-week swallow group.",
  },
  "boiled-plantain-unripe": {
    gi: "low",
    baseVerdict: "green",
    logicNote:
      "Boiled unripe plantain raises your sugar more slowly than most starches. Keep to the size shown below, and always eat it with vegetables and fish, meat, or egg. Choose the green one: ripe plantain raises your sugar faster.",
    // portionGuidance (three slices, 100g) is owned by clear-instructions.mjs, unchanged.
    sources: [
      "Bahado-Singh et al. 2006, Br J Nutr 96:476 (Jamaica): green plantain boiled, GI 39, n=10 healthy, glucose reference; the only boiled green plantain row in the 2021 International Tables that meets ISO 26642",
      "Oladele & Williamson 2016, Eur J Nutr 55:75-81: unripe plantain boiled 20 min, GI 44.9, n=10 healthy",
    ],
    why: "founder, 2026-11-07: moved high/yellow -> low/green after a fuller search (reports/Boiled unripe plantain glycaemic index.md). Contrary data on record: Ogundele & Sanusi 2022 (SW Nigeria) GI 89, cooking method and group size not confirmed; Alegbejo & Ameh 2012 (Zaria, the only study in people with type 2 diabetes) GI 68-69 with stew and meat. Green only at the card's size and with vegetables and fish, meat or egg; 4 times a week. The old note here (low figures are all flour) was wrong: 39 and 44.9 are whole boiled plantain.",
  },
  "tuwo-dawa": {
    gi: "high",
    why: "tuwo dawa (sorghum swallow) measured GI 85.3. Whole grain, but still high. Drops to 2 times a week under the high-GI rule.",
  },

  // ---- Co-founder dietitian's GI review, returned 2026-11-29 (root
  // G.IFoods.docx, docs/EVIDENCE.md section 23). Her review is one source; the
  // study she names is the other.
  "palm-wine": {
    gi: "low",
    // baseVerdict stays yellow and the frequency stays monthly: it is alcohol
    // (ALCOHOL in frequency-numbers.mjs). A low band never makes a drink daily
    // unless it is also green (canBeEveryday).
    logicNote:
      "Alcohol plus natural sugar. Both affect blood sugar. Bottled palm wine can have sugar added, so fresh is better.",
    sources: [
      "Glycemic Response of some Local Nigerian Drinks in Healthy Subjects: oil palm-wine GI 11 +/- 5",
      "co-founder dietitian's GI review, 2026-11-29: change medium to low",
    ],
    why: "the lowest of the Nigerian local drinks tested. She notes bottled raphia wine and sweetness may differ, hence the line about bottled wine.",
  },
  agbalumo: {
    gi: "low",
    baseVerdict: "green",
    logicNote: "Tart, with a little natural sugar. Keep to the size shown below.",
    sources: [
      "Starch composition, glycemic indices ... of African star apple fruit parts (Nigeria): estimated GI 13.6 to 29.1, pulp about 15.8",
      "co-founder dietitian's GI review, 2026-11-29: change medium to low",
    ],
    why: "estimated GI (not ISO human-tested), so the stored 2 a week is kept (stricter of rule and stored). Green like every other low-GI fruit in the data.",
  },
  pomegranate: {
    gi: "low",
    baseVerdict: "green",
    sources: [
      "Atkinson et al. 2021, International tables of GI and GL values (AJCN 114:1625): pomegranate in the low band",
      "co-founder dietitian's GI review, 2026-11-29: change medium to low",
    ],
    why: "her table row 175 says 'agree medium' but her summary and row 176 say low; the summary is taken.",
  },
  "passion-fruit": {
    gi: "low",
    baseVerdict: "green",
    sources: [
      "Atkinson et al. 2021, International tables of GI and GL values: passion fruit in the low band",
      "co-founder dietitian's GI review, 2026-11-29: change medium to low",
    ],
    why: "stored 2 a week kept (stricter of rule and stored).",
  },
  ebiripo: {
    gi: "medium",
    logicNote:
      "Grated cocoyam steamed in leaves. It is still a starch, so keep to the size shown below.",
    sources: [
      "Variations in nutrient composition and GI of standardized traditional cocoyam and corn-based dishes, Nsukka, Enugu State",
      "co-founder dietitian's GI review, 2026-11-29: high is not supported, use medium provisionally",
    ],
    why: "no direct GI for ebiripo. Provisional medium; becomes 3 a week under the medium-starch rule.",
  },
  "flavoured-milk": {
    gi: "medium",
    // Verdict stays red and the card stays "Never": the problem is the amount of
    // added sugar in a glass, not how fast it is absorbed. Still a sweet drink
    // (lib/sweetDrink.ts treats a red, non-alcohol drink as one).
    logicNote:
      "Chocolate and strawberry milk carry a lot of added sugar in liquid form, which pushes your sugar up.",
    sources: [
      "Atkinson et al. 2021 International tables: flavoured milks fall in the low to medium bands",
      "co-founder dietitian's GI review, 2026-11-29: change high to medium",
    ],
    why: "band only. Colour and frequency unchanged.",
  },
  sugarcane: {
    gi: "medium",
    logicNote: "You chew out pure sugar. It pushes your sugar up.",
    sources: [
      "ISO 26642 / Sydney GI tables: sucrose, the sugar in cane, GI 65 (medium)",
      "co-founder dietitian's GI review, 2026-11-29: change high to medium",
    ],
    why: "band only. Still role sugar, so the engine's sugar lock (red, nothing fixes it) is unchanged.",
  },
  "sugarcane-juice": {
    gi: "medium",
    logicNote:
      "Pressed cane juice is almost pure liquid sugar. One glass pushes your sugar up a lot.",
    sources: [
      "ISO 26642 / Sydney GI tables: sucrose GI 65 (medium)",
      "co-founder dietitian's GI review, 2026-11-29: change high to medium",
    ],
    why: "band only. Red and Never unchanged; still a sweet drink via lib/sweetDrink.ts.",
  },

  // No band change. Her review found no published GI for these, so the band is
  // a working one; the danger is the sugar or dates sellers add, so the card says
  // what to ask for (founder, 2026-11-29: "use our discretion ... put
  // appropriate instructions"). aadun and donkwa: specifics.mjs owns their note.
  "kunu-aya": {
    logicNote:
      "Sellers often add sugar or many dates, and both push your sugar up. Ask for it with no sugar. To make it sweet, blend in only one date. The whole tiger nut is better than the drink.",
  },
  "tiger-nut": {
    logicNote:
      "The whole nut is friendlier than the sweet drink. Buy plain tiger nuts. Some are sold soaked or coated in sugar, so do not buy those.",
  },
  kunu: {
    logicNote:
      "Grain drink. Sellers often add a lot of sugar, and the sweet kind pushes your sugar up fast. Ask for it with no sugar, and drink it thin, the way it is normally served. Millet kunu with no sugar is gentler.",
  },
  "kunun-gyada": {
    logicNote:
      "Rice cooked in groundnut milk. Sellers often add sugar, and the sweet kind pushes your sugar up fast. Ask for it with no sugar.",
  },
  "fura-da-nono": {
    logicNote:
      "Millet balls in fermented milk. Gentle without sugar. Many sellers add sugar, and the sweet kind pushes your sugar up fast. Ask for it with no sugar.",
  },
  "golden-melon": {
    // Fruit is never measured in a cup (house rule); the old note said one cup.
    logicNote: "Mostly water but still sweet. Keep to the size shown below.",
    why: "golden/sweet melon is honeydew-type melon: honeydew GI about 62 in the international tables (medium), so the medium band is kept on that, not left unverified.",
  },
};

/**
 * Her review's two lists that carry no band change (docs/EVIDENCE.md section
 * 23). Written to `giEvidence`, internal only.
 *
 * NOT_APPLICABLE is her "GI not applicable" list, but only where a serving has
 * 5g of carbohydrate or less. Her template also put meat pie, burger, egg roll,
 * fish roll, baba dudu, native rice, boiled water yam, star fruit, garden egg
 * and a few mixed dishes there, which do carry starch or sugar; those keep their
 * band.
 */
const UNVERIFIED = new Set([
  "aadun", "achicha", "bush-mango", "alkaki", "cashew-fruit", "cassava-chips",
  "donkwa", "fura-da-nono", "gizdodo", "hog-plum", "kunun-gyada", "milo-bournvita",
  "pito", "scotch-egg", "tamarind", "kunu-aya", "velvet-tamarind",
]);
const NOT_APPLICABLE = new Set([
  "asun", "bacon", "beef", "beef-regular", "butter", "chicken", "coconut-oil",
  "corned-beef", "cow-leg", "cow-tail", "crab", "curry-powder", "dambu-nama",
  "eggs", "fish", "fried-chicken-fish", "fried-egg", "gizzard", "goat-meat",
  "grasscutter", "vegetable-oil", "isi-ewu", "kidney", "kilishi", "liver",
  "local-spices", "mayonnaise", "local-gin", "olive-oil", "palm-oil", "parsley",
  "peanut-butter", "periwinkle", "pomo", "pork", "prawns-crayfish", "quail-eggs",
  "rabbit", "ram-meat", "salt", "sardine", "scrambled-egg", "seasoning-cube",
  "shaki", "smoked-fish", "snail", "stockfish", "suya", "thyme", "turkey",
]);

const foods = JSON.parse(readFileSync(FILE, "utf8"));
const byId = new Map(foods.map((f) => [f.id, f]));

const RANK = { low: 0, medium: 1, high: 2 };
const VERDICT_RANK = { green: 2, yellow: 1, red: 0 };

const changed = [];
for (const [id, c] of Object.entries(CORRECTIONS)) {
  const f = byId.get(id);
  if (!f) {
    console.error(`no such food: ${id}`);
    process.exit(1);
  }
  // Guard the asymmetry rule in code, not just in prose.
  const twoSources = Array.isArray(c.sources) && c.sources.length >= 2;
  if (c.gi && RANK[c.gi] < RANK[f.gi] && !twoSources) {
    console.error(`${id}: would loosen gi ${f.gi} -> ${c.gi}. Needs two sources; see EVIDENCE.md.`);
    process.exit(1);
  }
  if (c.baseVerdict && VERDICT_RANK[c.baseVerdict] > VERDICT_RANK[f.baseVerdict] && !twoSources) {
    console.error(`${id}: would loosen verdict ${f.baseVerdict} -> ${c.baseVerdict}.`);
    process.exit(1);
  }

  // Not `portionGuidance`: clear-instructions.mjs owns that field and runs last.
  for (const key of ["gi", "baseVerdict", "logicNote"]) {
    if (c[key] && f[key] !== c[key]) {
      changed.push(`${id}.${key}: ${f[key]} -> ${c[key]}`);
      f[key] = c[key];
    }
  }
}

for (const id of [...UNVERIFIED, ...NOT_APPLICABLE]) {
  if (!byId.has(id)) {
    console.error(`giEvidence: no such food: ${id}`);
    process.exit(1);
  }
}
for (const f of foods) {
  const want = UNVERIFIED.has(f.id) ? "unverified" : NOT_APPLICABLE.has(f.id) ? "not_applicable" : undefined;
  if (want === "not_applicable" && (f.carbG ?? 0) > 5) {
    console.error(`${f.id}: ${f.carbG}g carbs a serving, a GI does apply.`);
    process.exit(1);
  }
  if (f.giEvidence !== want) {
    changed.push(`${f.id}.giEvidence: ${f.giEvidence} -> ${want}`);
    // Insert after `gi` so the key order of every other field is untouched.
    if (want) {
      const entries = Object.entries(f).filter(([k]) => k !== "giEvidence");
      const i = entries.findIndex(([k]) => k === "gi");
      entries.splice(i + 1, 0, ["giEvidence", want]);
      for (const k of Object.keys(f)) delete f[k];
      Object.assign(f, Object.fromEntries(entries));
    } else delete f.giEvidence;
  }
}

writeFileSync(FILE, JSON.stringify(foods, null, 2) + "\n");
console.log(`${changed.length} evidence correction(s):`);
changed.forEach((c) => console.log("  " + c));
