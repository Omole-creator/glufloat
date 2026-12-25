# Evidence base — internal only

**This file is never shown to users.** No route renders it and no card cites it.
It exists so a dietitian can sign off on what the app tells people, and so the
next person to touch `data/foods.json` knows which numbers rest on measurement
and which rest on judgement.

Last reviewed: 2026-07-11. Reviewed by: _(pending dietitian sign-off)_

**Top three questions for the dietitian**, in order: (1) is `parboiled-rice`
medium or high — see §3; (2) confirm the weekly counts in §1, which are still a
house rule; (3) set a gram anchor for cooked pasta — see the end of §4.

---

## 0. A note on the July 2026 research synthesis

A research document on the glycaemic index of Nigerian foods was supplied by the
founder in July 2026 and is the source of the changes marked *(2026-07)* below.

**It is a secondary AI-generated synthesis. Its bracketed citations are not
resolvable from the text, so nothing in it is a primary source.** It was
therefore used **only to tighten, never to loosen** — see the asymmetry rule in
§1, and the six refusals in §3. Where it conflicts with a paper we read in full,
the paper wins. It repeats, in particular, the plantain flour-versus-boiled
mix-up this file already documents.

Its genuinely new and useful contributions were the **mixed-meal measurements**
(§2) and an independent route to the **weekly frequency numbers** (§1).

---

## 1. The decision rule (this is the thing to sign)

No diabetes guideline anywhere — ADA included — publishes a "times per week"
number for an individual food. Guidelines recommend eating *patterns* and
carbohydrate amounts per meal. So the weekly count on each card is **not** a
research finding. It is a house rule, derived deterministically from measured
glycaemic index and the food's role, and it needs professional sign-off rather
than a citation.

**It does, however, now have outside convergence (2026-07).** Reasoning from a
different starting point — a 21-meal week (3 meals × 7 days), allocated so that
low-GI food dominates — the synthesis lands on **high GI ≤ 2 meals a week,
medium GI 3–5, low GI the majority**. That is what `capFor()` already produces
(high 2, medium/low 3, legume 4, daily for sugar-free green food). Two unrelated
routes reaching the same numbers is worth recording, and it means our "2 times a
week" for eba is not arbitrary. **This is convergence, not a citation.** It does
not remove the need for sign-off.

The rule, in full (`scripts/frequency-numbers.mjs`):

| Condition | Answer |
|---|---|
| Portion says "None at all", no fallback amount | Never |
| Glucose / Lucozade | Never, except to treat a low sugar |
| `role: sugar`, or `baseVerdict: red`, or alcohol | About 1 time a month |
| Sugar-free and starch-free green food (veg, green soup, plain protein, healthy fat, plain low-GI drink) | Every day |
| Salt, seasoning cube (no sugar, no starch; the limit is the amount, not the day) | Every day |
| Legume | 4 times a week |
| Dairy | green 4, yellow 3 |
| Any drink not covered above | 2 times a week |
| Fruit | high GI 2, otherwise 3 |
| Everything else (starch, grain, tuber) | high GI 2, otherwise 3 |

**Asymmetry rule, deliberate.** Evidence that a food is *worse* than we thought
is acted on from a single credible in-vivo measurement. Evidence that a food is
*better* than we thought requires two independent sources. Under-calling risk
harms a person with diabetes; over-calling it only inconveniences them.

**"Every day" still never applies to a food carrying sugar or starch.** The salt
and seasoning-cube exception is narrow and keyed on `role: condiment` with
`gi: low` and `carbLoad: low`. It is not a loosening of the sugar/starch gate.

---

## 2. Glycaemic index — measured values

GI bands are the ISO 26642-2010 thresholds: **low ≤55, medium 56–69, high ≥70**
([international tables, Atkinson et al.](https://ajcn.nutrition.org/article/S0002-9165(22)00494-4/fulltext)).

### Nigerian staples, measured in vivo

| Food | Measured GI | Source | Confidence |
|---|---|---|---|
| Fufu / akpu | 97.0 (diabetics), 94.8 (healthy) | [Makurdi dough-staples study](https://wjmbs.com.ng/index.php/wjmbs/article/view/41) | High |
| Garri / eba | 84.1 (diabetics), 80.6 (healthy) | Makurdi, as above | High |
| Pounded yam | 81.0 (diabetics), 80.8 (healthy) | Makurdi, as above | High |
| Amala (yam flour) | 69.3 (diabetics), 71.6 (healthy) | Makurdi, as above | Medium |
| Amala / agidi / eba, general | 82–99 | [GI compendium of non-western foods](https://www.nature.com/articles/s41387-020-00145-w) | High |
| Jollof rice | 98.9 | [Nigerian J. Nutritional Sciences](https://www.ajol.info/index.php/njns/article/view/216815) | Medium |
| Wheat flour dough (swallow) | 97.4 | Nigerian J. Nutr. Sci., as above | Medium |
| Pineapple | 94.9 | Nigerian J. Nutr. Sci., as above | Medium |
| Banana | 99.3 | Nigerian J. Nutr. Sci., as above | Low (see §3) |
| Boiled yam | 94 single food, 84 with fried egg | [SW Nigeria, n=80 healthy adults](https://www.sciencepublishinggroup.com/article/10.11648/10069896) | High (paper read, not just abstract) |
| Unripe plantain, **boiled** | 89 single food, 88 with stew | SW Nigeria, n=80, as above | High |
| Unripe plantain **flour** meal (plantain amala) | **52.80** | [Unripe plantain / red banana flour meals, n=12 healthy](https://bio-research.com.ng/index.php/home/article/view/259) | Medium (n=12) |
| Unripe red banana flour meal | 54.96 | as above | Medium |
| Plantain: boiled 96.5, roasted 92.0, fried 88.8 | | Nigerian staples study | Medium |
| Nigerian staples generally (tuwo, abacha, rice, plantain) | 75–97 | [ScienceDirect overview](https://pubmed.ncbi.nlm.nih.gov/36584553/) | High |

### The pairing mechanic is supported by measurement

The whole product rests on "add soup and meat and it slows the sugar". The SW
Nigeria study (n=80) measured exactly this, and the effect is real and large:

| Meal | GI alone | GI paired |
|---|---|---|
| Boiled yam | 94 | **84** with fried egg |
| Unripe plantain | 89 | 88 with stew |
| Boiled rice | 93 | lower in every mixed meal |
| Ogi (pap) | 92 | lower in every mixed meal |

"The GI of boiled-rice (93) and ogi (92) as single foods were significantly
higher than when eaten as mixed meals." Note the size of the effect varies by
what is added: a protein (egg) moved yam 10 points; a stew moved plantain 1.
The app should not promise that any pairing rescues any starch.

**Nigerian mixed meals, as actually eaten (2026-07).** These are the numbers that
most directly support the product, because they are the real plate, not a lab
single food:

| Meal | The swallow alone | Eaten with the soup |
|---|---|---|
| Eba + efo-egusi | 99 | **74** |
| Amala + efo riro | 97 | **75** |
| Fufu + okra or ewedu | ~92 | **78–80** |
| Boiled rice, in a mixed meal | 93 | **74–78** |

The soup moves a swallow by roughly 20 GI points. That is large, it is measured,
and it is the whole mechanic. **But every one of those meals is still high GI
(≥70).** So the soup is a real improvement and not a rescue, which is exactly why
the engine also requires a small size before it will show green.

**The warning case, and it matters.** *Beans porridge + soaked garri* measures
**96**, although beans alone is 40–56 (low). A low-GI food does not protect a
plate; the worst thing on the plate sets it. `verdictEngine.ts` already catches
this one: soaked garri is a high-GI **drink**, so the sweet-drink override hard-
locks the meal RED and returns early. Verified by driving the engine, not by
reading it.

### Legumes — low, and this is well supported

| Food | Measured GI | Source | Confidence |
|---|---|---|---|
| African yam bean | 17 ± 6 | [Boiled legumes eaten in Nigeria](https://www.researchgate.net/publication/286364768_Glycemic_response_of_some_boiled_legumes_commonly_eaten_in_nigeria) | High |
| Brown cowpea (beans) | 29 ± 9 | as above | High |
| White cowpea | 30–41 | as above | High |

Confirms `cooked-beans`, `moi-moi`, `akara`, `african-yam-bean` as low GI.

### Rice

Parboiled rice GI **50–60**, consistently lower than white rice
([pilot trial in healthy and T2D adults](https://pmc.ncbi.nlm.nih.gov/articles/PMC12155248/)).
Supports `parboiled-rice: gi medium` and its 3×/week versus white rice's 2×.

---

## 3. Where sources conflict, and how it was resolved

**Banana.** Nigerian study measures 99.3. International tables put banana near
**51**. That is not a small disagreement, it spans the entire scale, and the
Nigerian figure would make a banana redder than white bread. Almost certainly a
methodological artefact (small n, reference food, ripeness). **Resolution: keep
`gi: medium`.** Do not act on the outlier. This is why single-study values are
not applied blindly.

**Pineapple.** Nigerian 94.9 vs international ~59. App already says `high`.
Kept, because tightening on one credible source is allowed by the asymmetry rule.

**Amala (yam flour).** Makurdi measures 69.3, which is *medium*. The compendium
puts amala in the 82–99 band. Two sources, one says medium, one says high.
**Resolution: keep `gi: high`** (the conservative reading). The earlier
suspicion that the app was wrong here did not survive cross-checking.

**Sweet potato.** Boiled sweet potato measures **41–50** (low) in Jamaican
cultivars. That would be a *loosening*, and the asymmetry rule requires two
independent sources; there is no Nigerian in-vivo measurement. **Resolution:
keep `gi: medium`.** Revisit if a second source appears.

> **SUPERSEDED 2026-11-07, see §21.** Boiled unripe plantain is now low/green.
> The claim below that the low figures are all flour was wrong: two careful
> human studies measured whole boiled green plantain at 39 and 44.9.

**Plantain: the form is the food.** A first reading suggested the literature
contradicted itself — boiled unripe plantain at 89, yet "unripe plantain flour
GI 52.8, recommended for diabetic Nigerians". It does not contradict. They are
different foods:

- **Boiled** unripe plantain: **89** (n=80 healthy, paper read in full). High.
- Unripe plantain **flour** dough, i.e. plantain amala: **52.80** (n=12). Low.

Drying plantain into flour changes its starch. So `boiled-plantain-unripe:
gi high` stands on strong evidence, and the 52.8 figure never applied to it.
Beware secondary summaries that say "unripe plantain is low GI" without naming
the preparation; a boiled finger and a ball of plantain amala are not the same
food.

**Do not cite these for plantain.** [PMC5156628](https://pmc.ncbi.nlm.nih.gov/articles/PMC5156628/)
is a **rat** study on plantain-soybean-cassava blends, and the Springer
"blood glucose lowering" paper is also in rats. Neither supports a human GI
claim. They surface high in searches for plantain GI.

**Unresolved: roasted plantain.** The Nigerian staples overview puts roasted
plantain at **92** (high). A 60-subject study of processed unripe plantain
meals reports roasted as having the **lowest** GI of the preparations tested.
The full text is paywalled and the number could not be read. **Resolution: keep
`boli: gi high`**, the conservative reading, and flag it. This is the single
open question a dietitian should settle.

**`amala-plantain` (plantain flour swallow) stays `gi: medium`.** One verified
direct measurement (52.80) says low. That is a *loosening*, and the asymmetry
rule requires two independent sources; the second candidate is paywalled and
unverified. Medium already sits between the two readings. Revisit when the
60-subject paper can be read.

### Refused loosenings from the 2026-07 synthesis

The synthesis asks for six foods to be marked **safer** than the app says. **All
six are refused**, on the asymmetry rule: making a food look better needs two
independent sources, and a secondary summary is not one. They are listed here so
that the next person does not "discover" them and quietly apply them.

| Food | Synthesis says | We keep | Why we hold |
|---|---|---|---|
| `boiled-plantain-unripe` | GI ~45, low | **high** (low since 2026-11-07, §21) | We measured 89 (n=80, **full paper read**). The 45–52 band is plantain **FLOUR** (amala), a different food. Drying changes the starch. This is the single most repeated error about plantain. |
| `boiled-plantain-ripe` | ~54 | **high** | Same study: 96.5. Ripe is not gentler than unripe. |
| `sweet-potato` | 41, low | **medium** | Already refused above. Still no Nigerian in-vivo measurement. Needs a genuine second source. |
| `brown-rice`, `ofada-rice` | ~50, low | **medium** | One secondary source. They do gain: both now say 3 times a week (§4), so the better swap finally reads better than white rice. |
| `agbalumo` | 28, low | **medium** | One secondary source. |
| `cashew-fruit` | 31.6, low | **medium** | One secondary source. |

**`parboiled-rice` is the reverse case, and it is the top open question.** The
synthesis calls it **high**; we hold **medium** on a measured pilot trial in
healthy and T2D adults (GI 50–60). The synthesis supplies no counter-*number*,
only a general classification, and parboiled is the rice most Nigerians actually
eat: marking it high would drop it to 2 a week and seed staple meals RED. **Held
at medium. This is the first thing to put in front of the dietitian.**

**Settled 2026-10-09: high, treated exactly like white rice.** The co-founder
dietitian's call, agreed by the founder: half a cup (90g), 2 times a week. A
tightening, so one source is enough under the asymmetry rule. The display name
is now "Parboiled Rice (most bagged rice)", because people eat it daily without
knowing the word. Its blue-card plate moved from the steady plates to the
right-size plates, next to white rice. Owners: `evidence-gi.mjs` (gi,
logicNote), `clear-instructions.mjs` (size), `portion-icons.mjs` (icon),
`plain-words.mjs` (name).

**Reopened 2026-10-24: medium again, on two sources.** The founder moved it back
to medium (3 times a week, half a cup kept): the pilot trial above (GI 50-60) and
international tables for parboiled/converted rice (GI 38-55). That passes the
two-source rule for a loosening. Caveat on record: the low figures are mostly for
Western "converted" rice; Nigerian bagged rice has not been measured. Owner:
`evidence-gi.mjs` (its LOOSENINGS block, which must name two `sources`).

**Acha, 2026-10-24: high -> medium, on two Nigerian sources.** Alegbejo et al.
2011, Zaria (J Pure Appl Microbiol 5(1):117-122): acha meal GI 49 in type 2
diabetes, 35 in healthy subjects. A University of Nigeria, Nsukka study
(dspace.unn.edu.ng, supplied by the founder): GI 50-66. Medium, not low: the top
of the Nsukka range is 66, tuwo acha is cooked soft, and the Zaria authors warn
the home serving gives a high load. Still one of the 4-a-week swallows.

Also noted, not acted on: palm wine measures **11** (we say medium; the frequency
is pinned to monthly by the alcohol rule regardless, so the band is not doing any
work), and plain popcorn's literature spans **55–89**, which straddles two bands.
Both left as they are.

---

## 4. Corrections applied to `data/foods.json`

Applied by `scripts/evidence-gi.mjs`. Each is a **tightening**, per the
asymmetry rule.

| Food | Was | Now | Why |
|---|---|---|---|
| `boiled-plantain-unripe` | gi low, green | gi high, yellow | Measured 89 boiled. "Low GI / green" was not defensible. |
| `unripe-plantain-porridge` | gi low, green | gi high, yellow | Same plantain base. |
| `boiled-plantain-ripe` | gi medium | gi high | Boiled plantain 96.5; ripe is not gentler than unripe. |
| `boli` (roasted plantain) | gi medium | gi high | Roasted plantain 92.0. |
| `wheat-swallow` | gi medium | gi high | Wheat flour dough 97.4. |
| `whole-wheat-bread` | gi medium | gi high | Commercial finely-milled wholemeal bread measures 70–80, and that is what is sold here. Coarse stone-ground loaves measure 61–65, but nobody in Lagos is buying those. Conservative reading of a genuinely mixed literature (59–80). |

Deliberately **not** changed: `amala-plantain` (plantain-flour amala has no
direct measurement; the 82–99 band is for yam-flour amala), `sweet-potato`,
`banana`, and every food with no in-vivo Nigerian data.

**Frequency inconsistency fixed.** `garri-eba` (GI 84), `amala-yam` and `lafun`
said "3 times a week" while `pounded-yam` (GI 81) and `white-rice` said "2".
That was legacy prose ("a few times a week"), not evidence.

Frequency is now `stricter(rule, stored)`. Deriving from the rule **alone** was
tried and rejected: the rule sees only `role`, `gi` and `carbLoad`, so it made
cow leg, cow tail, kidney and canned sardine into *daily* foods (they are green,
sugar-free proteins) and moved bacon and processed sausage from 2 to 3 times a
week. The stored number carried dietitian judgement about organ meat, saturated
fat, salt and processing that the rule cannot see. Taking the stricter of the
two keeps that judgement, and still fixes the eba/pounded-yam inconsistency.

Net effect: **11 foods tightened, 0 loosened**, plus the two condiments below.

### 2026-07 corrections

**Two GI tightenings**, the only two the synthesis supports in the direction the
asymmetry rule permits:

| Food | Was | Now | Why |
|---|---|---|---|
| `tuwo-masara` | gi medium | gi **high** | Measured **86.8**. Its old description ("a touch friendlier than rice tuwo") could not stand next to that, and was rewritten. |
| `tuwo-dawa` | gi medium | gi **high** | Measured **85.3**. Whole grain, but still high. Drops 3 → 2 a week on its own. |

Both now seed a meal RED, as every high-GI non-green starch does. Tuwo masara +
efo riro + fish moved from GREEN to YELLOW, and reaches green only at a small
size. That is correct: 86.8 is not a friendly number.

**The medium-GI band was incoherent, and it is now fixed.** `capFor()` said a
medium-GI starch may be eaten 3 times a week, but **23 of the 28 medium-GI
starches said 2**, because `stricter(rule, stored)` preserved whatever legacy
prose was stored. The visible damage: **brown rice and ofada, the better swaps,
were capped HARDER than parboiled rice** — the card was telling people to eat
less of the healthier rice. This is the eba-versus-pounded-yam bug again.

`derive()` in `frequency-numbers.mjs` now takes **the rule alone for
`role: "starch"`**, and keeps `stricter(rule, stored)` for every other role.
The scoping is the whole point and must not be widened: on a starch, `gi` and
`carbLoad` are the only things that decide, so the stored number was only prose.
On a **protein or dairy** the stored number carries dietitian judgement the rule
is blind to — organ meat, saturated fat, salt, processing — which is why cow leg,
kidney, sardine, bacon and sausage must keep it.

Effect: **22 medium-GI starches move 2 → 3 a week** (sweet potato, brown rice,
ofada, basmati, cocoyam, water yam, ikokore, achicha, ekpang nkukwo, sweet potato
porridge, spaghetti, macaroni, abacha, gizdodo, popcorn, boiled and roasted and
tinned corn, aadun, golden morn, amala plantain-flour, potato salad), and
tuwo dawa moves **3 → 2**. No high-GI starch moved. **No meat, dairy, fruit,
legume or drink moved at all.** A new assertion in the script bounds the
exception: a high-GI starch may never say more than 2 a week, and a red one never
a weekly number at all.

**A gram-anchor bug, found while checking the above.** `130g` is the cooked-BEANS
anchor. It had been pasted onto rice, where the anchor is `90g` for half a cup:

- `parboiled-rice` said *half a cup, cooked (about 130g)* — 40g more than white
  rice for the same words. It is medium GI, the same band as brown, ofada and
  basmati, so it now takes the same size they do: *three-quarters of a cup
  (120g)*, and its `portionIcon` moved from `half-cup` to `three-quarter-cup`.
- `ofe-akwu` told people to eat it with *half a cup of white rice (about 130g)*,
  while the White Rice card itself says **90g**. Corrected to 90g.
- `native-rice` said *half a cup (about 130g)* in its pairing while its own
  portion field said **90g**. It was contradicting itself. Corrected to 90g.

Still open: `spaghetti` and `macaroni` say *half a cup, cooked (about 130g)*.
Half a cup of cooked pasta is nearer **70–80g**; 130g is closer to a full cup.
Left alone because no house anchor for pasta exists to correct it against.
**A dietitian should set the pasta anchor.**

| Food | Was | Now |
|---|---|---|
| Eba, amala (yam flour), lafun | 3×/wk | 2×/wk (GI 84, 82–99) |
| Boiled unripe plantain, unripe plantain porridge | 3×/wk | 2×/wk (GI 89) |
| Watermelon | 3×/wk | 2×/wk (high GI) |
| Oats | 4×/wk | 3×/wk (still a starch) |
| Pomelo, baobab, star fruit, mulberry | 4×/wk | 3×/wk (fruit rule) |
| Salt, seasoning cube | 3×/wk | Every day, with the amount capped |

Salt at "3 times a week" was never true; people cook with it daily. WHO caps the
**amount** (<5 g/day), which the portion field carries. Both are sugar-free and
starch-free, so the sugar/starch gate does not apply. `frequency-numbers.mjs`
asserts both really are `role: condiment`, `gi: low`, `carbLoad: low` before
allowing it.

### Knock-on effect worth knowing

Marking boiled ripe plantain as high GI means the verdict engine now seeds a
meal containing it at RED (any high-GI, non-green starch does). So
"beans + ripe plantain" moved from YELLOW to RED. That follows from the measured
value (96.5) and matches how eba and dodo already behave, but it is a visible
product change and the dietitian should be asked to confirm it.

---

## 5. Safety claims — comorbid conditions

| Claim in app | Evidence | Confidence |
|---|---|---|
| Star fruit is dangerous in kidney disease | Caramboxin is renally cleared; in severe CKD a single fruit can cause seizures, coma, death. Oxalate causes acute tubular necrosis. ([Brazilian J. Nephrology](https://www.bjnephrology.org/en/article/why-eating-star-fruit-is-prohibited-for-patients-with-chronic-kidney-disease/), [mechanisms review](https://www.sciencedirect.com/science/article/abs/pii/S0041010120303925)) | High. If anything the app **understates** this. |
| Salt harms heart and kidneys even when sugar is fine | WHO recommends <5 g salt/day. | High |
| Alcohol: never on an empty stomach, eat first | Alcohol inhibits gluconeogenesis; hypoglycaemia can strike up to **24 hours** later, especially on insulin or secretagogues. ADA: ≤1 drink/day women, ≤2 men. ([ADA](https://diabetes.org/health-wellness/alcohol-and-diabetes)) | High |
| Red/organ meat caution for BP, cholesterol, kidney | ADA advises minimising red meat and ultra-processed food. | Medium |
| Juicing removes fibre and raises sugar faster | Guideline-consistent (whole fruit preferred over juice). | High |

**Gap closed.** The alcohol cards said "no more than once a month" but never
warned about **delayed hypoglycaemia up to 24 hours later**, which is the thing
that actually harms people on insulin or secretagogues. Beer, pito, palm wine
and local gin now carry an `alcohol` health note (`scripts/health-notes.mjs`):
*"Alcohol can drop your sugar dangerously low, even a whole day after you drink.
This is worse if you take insulin or sugar-lowering tablets. Never drink on an
empty stomach. Eat first, and check your sugar before you sleep."*

---

## 6. Food and medicine: the risk the app was missing

Everything above asks "will this raise my sugar". Our users are also **on
tablets**, and some of these foods change what a tablet does. Searched PubMed
directly (E-utilities) rather than by web summary.

### Acted on: grapefruit and pomelo

Grapefruit blocks the gut enzyme (CYP3A4) that breaks down many common tablets,
so the drug builds up in the blood. Quantified in humans: **a daily glass of
grapefruit juice raises simvastatin and lovastatin blood levels by about 260%
when taken together, and atorvastatin by about 80% whenever taken**
([Lee, Morris & Wald, *Am J Med* 2016, PMID 26299317](https://pubmed.ncbi.nlm.nih.gov/26299317/)).
It does the same to calcium-channel blockers used for blood pressure (87 PubMed
hits). People with diabetes very often take a statin, a blood-pressure tablet,
or both.

**Pomelo (shaddock) does the same thing.** It is the parent species of
grapefruit and carries the same furanocoumarins (26 PubMed hits for pomelo ×
CYP3A4 / drug interaction).

The app had both as green fruit with **no warning at all**. Both now carry a
`citrus` health note. Confidence: **High** — human, quantified, replicated.

**Sweet orange and tangerine do not do this** and must never be added to
`CITRUS_IDS`. Only furanocoumarin citrus.

### The systematic sweep

Every food was checked, at the level the literature exists at. **230 of the 327
foods** were queried directly against PubMed (E-utilities), twice each — once for
food-drug interaction, once for glycaemic index. That is 460 queries. The
remaining **97 are composite dishes** (egusi soup, meat pie, chin chin, jollof).
No study exists on a dish; studies exist on its ingredients, and every ingredient
is in the query map (`scripts/` sweep, kept out of the repo as it is one-off).

Result: **168 of 230 foods have some GI literature; 62 have none at all** and
never will (suya, moi moi, akara, pap, most proteins). Those keep dietitian
judgement, as section 7 says.

### Checked, and the answer was NO — which is the useful part

Raw hit counts are not evidence. Garlic returns 604 PubMed hits for
"drug interaction OR warfarin", ginger 249, turmeric 3,052. It would have been
easy, and wrong, to warn on all three.

A **systematic review of randomised controlled trials** of herb-warfarin
interaction settles it:
*"Ginseng, ginger, garlic, and cranberry had no significant effect on the PK
parameters"*, and *"ginger, garlic, aged garlic ... did not significantly alter
the PD parameters"*
([PLoS One 2017, PMID 28797065](https://pubmed.ncbi.nlm.nih.gov/28797065/)).

So **garlic and ginger carry no warning**, and the app keeps telling people to
use them as much as they like in cooking. Turmeric's literature is nearly all in
vitro or at supplement doses; a pinch of curry powder is not a supplement.
**No card changed.** Warning people off garlic, ginger and curry would have been
a real harm dressed up as caution.

### Found, deliberately NOT acted on

**Okra and metformin.** One study reports that the water-soluble fraction of
okra reduces metformin absorption, and concludes okra "should not be taken
concurrently with metformin"
([Khatun et al., *ISRN Pharm* 2011, PMID 22389848](https://pubmed.ncbi.nlm.nih.gov/22389848/)).
**It is a rat study, and it is the only one.** Okra soup is a staple, the app
correctly calls it one of the best things a Nigerian with diabetes can eat, and
a warning here could push people off a genuinely good food. Adding a medical
instruction ("separate your metformin from your okra") on the strength of one
rodent experiment is not something this app should do on its own.
**Confidence: Low. For the dietitian to decide.** A separate 2023 human RCT
(PMID 37507536) found okra pods *helped* glycaemic control as an adjuvant.

**Bitter leaf, bitter kola, hibiscus (zobo).** Each has a real literature on
lowering blood glucose or blood pressure (35, 18 and 96 PubMed hits). If they
genuinely lower glucose, they could stack with medication and cause a hypo. None
is well enough established in humans at food-portion doses to put a warning on a
card. **Open questions, listed here so they are not forgotten.**

**Nigerian soup leaves.** The sweep added the soup ingredients the first pass
missed. Uziza (*Piper guineense*, 131 hits), scent leaf (*Ocimum gratissimum*,
85), oha (*Pterocarpus*, 37) and utazi (*Gongronema latifolium*, 19) all have a
blood-glucose literature. Same reasoning as above: plausible, not established at
the amount that goes in a pot of soup. Ogbono (*Irvingia*, 8), ewedu
(*Corchorus*, 5) and afang (*Gnetum*, 1) are thin. **Open.**

**Method note, learned the hard way.** Never guess a PMID. Twice while doing this
an invented ID returned a real paper on an unrelated subject (chamomile, then
lorazepam in children with malaria), which would have been cited as evidence for
a food claim. Always `esearch` first, then `efetch` the ID it returns. And check
the species: several top hits for plantain and okra GI are **rat** studies.

---

## 7. What has no evidence, and never will

Roughly 260 of the 327 foods have no published GI value for their Nigerian
preparation, and no trial will ever be run on gizdodo, abacha or most soups.
For those, `gi` and `carbLoad` are dietitian judgement from composition. That is
legitimate and it is what a clinic would do, but **it is judgement, not
measurement**, and this file is the place that says so.

Source tiers used throughout: peer-reviewed in-vivo measurement > compendium /
systematic review > guideline body > secondary summary. No card cites a source,
by design — the evidence lives here.

---

## 8. The dietitian review, returned 2026-07-12

The 12-question pack (`Glufloat-Dietitian-Review.docx` at the repo root) came
back marked up. **It is NOT signed.** Name, registration number, signature and
the Approved box are all blank; only a date. So this is clinical input, and the
frequency rule in section 1 **still does not have sign-off**. Founder's
instruction: nothing on the website may say so.

### Acted on

- **Salt and seasoning (Q1).** She called the row vague and gave the real
  number: **under 5g of salt a day, about one level teaspoon**, which is the WHO
  figure. Seasoning cubes to be replaced with **onions, turmeric, garlic and
  local spices**. The old warning said "use only a pinch"; a pinch and 5g cannot
  both be the number, so the number won. Applied in `NOTES.salt`
  (`health-notes.mjs`) and `DIETICIAN_*` (`clear-instructions.mjs`).
  - This also exposed a live bug: salt and the seasoning cube are **yellow**
    condiments, so `canBeEveryday()` in `lib/frequency.ts` returned false and the
    card was rendering **"About 2 times a week"** for salt, which means nothing.
    `DAILY_BUT_LIMITED` now mirrors the set in `frequency-numbers.mjs`.
- **Okra and metformin (Q5).** She asked for a *gentle* warning. See below for
  why it is not a red one.
- **Ogbono (Q6).** The only plant of the eight she wanted flagged, and her reason
  was **fat, not blood sugar** — correct, ogbono is an oilseed. It already
  carried the palm-oil note, which blamed the oil alone; it now names the seed.
- **Beans with ripe plantain (Q7).** She rejected RED and said **YELLOW, keep the
  plantain small**. Implemented as a legume bonus in `verdictEngine.ts`, gated so
  beans can never rescue a starch that is already red: **beans with dodo stays
  red**, because frying is what makes dodo red, and her instruction was about
  boiled plantain. The `beans-and-plantain` card was already yellow and already
  said "keep the plantain small"; only the meal builder was wrong.

### Checked, and the answer was NO — which is the useful part

- **Seven of the eight plants need no warning.** She declined uziza, scent leaf,
  zobo/hibiscus, oha, bitter leaf, utazi and bitter kola. That is a considered
  rejection of the whole "these plants drop blood sugar on their own" premise,
  from someone who sees patients, and it is worth as much as the one she did
  flag. Do not re-litigate it without new evidence.
- **Okra is not dangerous, and the note must not say it is.** The only evidence
  pointing that way is a **rat** study (Khatun, ISRN Pharmacology, 2011); the 2023
  RCT in people found okra *improved* control. Okra is a green staple. A red box
  under a green headline would tell people to stop eating one of the best foods on
  the list, which is false and is the more likely way to do harm. Hence the new
  `medicineNote` field: a calm grey box that says *when to take the tablet*, never
  *avoid the food*. **Do not move this into `healthNote`.**
- Garlic, ginger and curry powder (Q12): no warning needed at cooking amounts.
  Grapefruit (Q9) and the strictness rule (Q2): she approved neither and rejected
  neither — see below.

### Left as they were

Boli (Q3, "I do not know, leave it"), plantain amala (Q4, medium and twice a week
is right), the alcohol warning (Q10, correct as written), and all six existing
comorbidity warnings (Q11, "All correct").

### Still open — go back to her

1. **The signature**, plus name and registration number.
2. **Q9, grapefruit: no mark at all.** The warning is live and well-evidenced
   (section 6), but she has not confirmed it.
3. **Q2, the strictness rule: no box ticked**, and "No" typed on the *"what should
   it say instead"* line, which could mean either thing.
4. **She struck through the two evidence notes at the back** with no comment. One
   of them is why **banana is not a red food** (99 in one Nigerian study vs about
   51 internationally, and we kept the middle). If that strike means she disagrees,
   banana changes. Do not guess it.

---

## 9. Extras card: safe single-sitting serving sizes

**Not a research finding on its own — a house bound, same footing as the
weekly-frequency numbers in §1, pending dietitian sign-off.** It answers a
narrower question than glycaemic index: not "does this food raise sugar"
(every food below is already low-GI and green) but "how much of it is
still a sensible, safe amount to eat in one sitting." The pool was 8 foods
when this table was first written; it is 6 today (`lib/nextMeal.ts`'s
`READY_TO_EAT_EXTRAS`) — see the removal note further down the table for
why suya and dambu nama were taken out again. `lib/nextMeal.ts`'s
`EXTRA_CANDIDATES` scales each food continuously up to the `maxGrams` ceiling
below, so it can land exactly on a person's remaining calorie gap without
ever repeating the same food twice in one recommendation (direct
instruction, 2026-08-31: "do not be scared to increase the quantity ... just
ensure you do your research and be sure it is safe").

**Four rules govern which foods may be a candidate at all, all added
2026-09-01 after live QA:**
1. **Ready to eat as is, with no cooking step at snack time.** `fried-egg`
   (needs frying) and `egusi-seed` (normally cooked into soup, or actively
   roasted — not sold ready-to-eat the way nuts are) were both removed:
   "all snacks must be something that must be consumed without cooking."
2. **Genuinely edible alone, with nothing added** — narrower than #1. Dry
   chia or flax is a soak-in-liquid or stir-into-food ingredient, not
   something eaten by the spoonful on its own: "is [it] eatable by man [if
   not cooked]? If no, do not include it."
3. **One specific, single, real food — never a blended category.**
   `mixed-nuts` ("Mixed Nuts") and `seeds` ("Seeds (pumpkin, sunflower,
   flax, chia)") were removed for this reason (and #2), on direct
   instruction: "is there any nut called mixed nuts?" / "what does mixed
   seeds mean? ... be specific with names of snacks." Both were real foods
   in the data (not invented), just not specific enough, or not eaten
   alone, as a snack.
4. **Easy to find in a Nigerian market, and cheap** ("only include snack
   that is edible, easy to find in the nigerian market and economically
   friendly"). `almond` was removed here — real and edible, but an imported
   supermarket item next to the others, which are all cheap, everyday
   market/roadside foods.

The pool was then widened past its first 6 survivors, same day ("are these
the only 7 snacks you could come up with? ... find more edible and
enjoyable snacks"), adding `dambu-nama` and `bitter-kola` (both clear all 4
rules above). Rejected and why, so this isn't re-litigated later:
`groundnut`/`plain-yogurt`/`soy-milk`/`avocado` are real no-cook snacks
already used in a breakfast plate (`lib/nextMeal.ts`'s `BREAKFAST`), so the
"never both a meal and an extra" rule excludes them; `ube` (African pear)
needs its own softening/heating step like `egusi-seed`; `kola-nut` and
every green fruit in the data (apple, guava, avocado, etc.) carry their own
weekly cap, not "every day", so using them here would contradict their own
card; `sesame-seed` is, by its own pairing text, stirred into soups rather
than eaten alone.

| Food | Base serving | Safe ceiling used | Basis |
|---|---|---|---|
| Walnut (Nigerian, asala/ukpa), cashew nut, tiger nut | ~30g | 60g (about 2oz) | Standard nut serving guidance is 1oz (28g); up to 1-2oz per sitting is the commonly cited safe range for calorie/fat load, not glycaemic risk (nuts are low-GI). [Cleveland Clinic](https://health.clevelandclinic.org/a-diet-tip-for-people-with-type-2-diabetes-eat-more-nuts), [Virta Health](https://www.virtahealth.com/blog/best-nuts-and-seeds-for-diabetes). |
| Peanut butter | 1 tbsp (15g) | 3 tbsp (45g), widened from 2 tbsp 2026-09-08 | 2 tbsp is the commonly cited nut-butter serving alongside whole nuts; 3 tbsp (45g, ~282kcal) is a normal, commonly-used peanut butter serving size elsewhere in general nutrition guidance, and stays well inside a single sensible snack. Widened as the one candidate with genuine headroom, found while investigating why a person's calorie target barely changed their recommended food between a normal-weight and an obese profile (see CLAUDE.md's "Portion/calorie review" section). |
| Coconut | ~40g (2-3 pieces) | 60g (1.5x base, not 2x) | Higher in saturated fat than the other nuts here, so kept to a smaller multiple. |
| Bitter kola (orogbo) | 2 seeds (~15g, estimated — the food's own `portionGuidance` gives no gram figure) | ~22g (about 3 seeds) | Kept to a smaller multiple than the nuts above: it is chewed for a mild stimulant effect (kolanin/caffeine-like alkaloids), not a bulk snack, so scaling it up aggressively would not be sensible even though its own frequency is "every day." |

**The walnut/cashew/tiger-nut ceiling was checked, not just left alone,
2026-09-08, and found already well-supported — do not raise it without new
evidence.** A behavioural serving-size study (cited via the same search that
found no stronger source) puts the median real-world "large handful" at
about 61g — this row's existing 60g ceiling already sits right at that
figure. The ADA's own diabetes exchange list is, if anything, far SMALLER
(10 peanuts, 6 cashews/almonds, or 4 pecan halves per "fat exchange" unit,
meant to be combined in small multiples, not served as one big snack), so
this pool's ceiling is already generous relative to the strictest clinical
framework. Coconut and bitter kola were checked too and left alone on
purpose: both are already capped below the nut ceiling for their OWN
unrelated safety reasons (coconut's saturated fat, bitter kola's stimulant
content), not because of a calorie limit, so raising them would contradict
their own stated reasoning rather than extend it.

**Suya and Dambu Nama were removed from the candidate pool on 2026-09-06,
after they were added by this table above.** A reviewing dietitian flagged
that both are processed meat, carrying their own cardiovascular/type-2-
diabetes risk independent of blood sugar ("suya is a highly processed meat
... you cannot recommend suya for somebody that is having diabetes") — see
CLAUDE.md's "Processed meat was removed entirely from the extras pool" note
and the fifth bar above `READY_TO_EAT_EXTRAS` in `lib/nextMeal.ts`. Their two
rows are kept below, struck through, as a record of why they were considered
and then removed — not because the sizing research was wrong, but because
the food category itself is no longer offered here. Do not re-add either
without addressing the processed-meat concern first.

| ~~Suya (grilled meat)~~ | ~~1 stick / ~7 pieces (90g)~~ | ~~2 sticks / ~180g~~ | ~~"One or two sticks... is safer than large trays" for a diabetic; a standard serving is already cited as ~100g/3 skewers, so 90-180g sits inside normal real-world suya portions.~~ [Addy's Diabetes Health Store](https://addysdiabeteshealthstore.com/can-diabetics-eat-suya/) — **removed 2026-09-06, processed meat.** |
| ~~Dambu Nama (dried shredded beef)~~ | ~~~60g (a palm-size handful, the food's own portion)~~ | ~~120g (2x base)~~ | ~~Same reasoning as suya — a real, everyday-safe meat, doubled to a still-realistic second helping.~~ **Removed 2026-09-06, processed meat.** |

**What this does not change**: the verdict, GI, `baseVerdict`, and the food's
own canonical `portionGuidance` (the size shown on its own card everywhere
else in the app) are untouched. This table only governs how far the EXTRAS
card may scale a food when it is being offered as an add-on snack, never how
the food is described anywhere else.

**Added 2026-10-07: garden egg and cucumber.** Founder asked for more snack
choices. Both are eaten raw and alone in Nigeria, cheap everywhere, green with
"You can eat this every day" on their own cards, and in no meal plate, so they
pass all five bars. Ceiling is twice each card's own amount (6 garden eggs,
180g; 2 cucumbers, 300g): both are almost all water with about 5g of starch a
serving, so the limit is fullness, not sugar. For a kidney_disease profile
they stay at the card's own amount, because each serving carries about 200mg
of potassium. They give little energy (about 23 kcal a serving), so the
engine mostly picks them as the second item beside a nut. Nothing else in
the food list passes all five bars today (checked every green food).

**Added 2026-10-07, same day: apple and guava, on the founder's word.** They
break bar 5 (their cards say "About 3 times a week", not every day), so each
carries `weeklyLimit: 3`: once the person has logged that fruit 3 times in the
last 7 days, from any screen, the snack card stops offering it. Never scaled
past the card's own one small fruit (fruit is sugar). Timing line: with the
meal or just after, not on an empty stomach.

### 2026-10-11: the caps are now DAILY, and nuts share one total

The per-sitting ceilings above let one person eat 60g of walnuts with dinner
and 60g of cashews at bedtime, about three hours apart: 120g of nuts in an
evening. Each extra's `maxGrams` is now the most of it in a whole day
(counting what was eaten today and what is on today's cards), and all nuts
and nut butter, groundnut on a breakfast plate included, share one daily
total of **60g** (`NUT_DAILY_MAX_G`, `lib/nextMeal.ts`). About 30g a day is
the common guidance; 60g is the top of what the nut-feeding trials used. A
house rule, same footing as section 8, pending dietitian sign-off.

Cost, accepted by the founder: a target above about 2,700kcal can no longer be
met with safe food. Targets are now worked out the clinic way
(`clinicalTarget`, `lib/tdee.ts`: adjusted weight at BMI 30+, no gain or muscle
surplus unless BMI is under 18.5 or 25), which keeps most people under it.

**Widened 2026-12-02 (founder: "more options than just nuts").** Groundnut,
plain yogurt and avocado, kept out until now because they sit on breakfast
plates, are now extras too, but never at a meal whose own plate already has
them. Same base and ceiling as the blue card's bigger serving (§11): groundnut
30g to 60g inside the shared daily nut total, yogurt 150g to 300g (4 a week,
its card), avocado half to whole (3 a week, its card). Kidney disease keeps
groundnut and yogurt at the base serving. The day's leading food now comes
first, alone or with one second food, within the same calorie margin as
before; the calorie tests, including the full-day walks, pass unchanged.

## 10. Main-plate protein scaling: how far a serving may safely grow

**Not a research finding on its own — a house bound, same footing as §9,
pending dietitian sign-off.** Prompted by a direct founder question
2026-09-08: rather than closing a person's calorie gap through many small
extras, can the MAIN plate itself carry more of it, by giving a bigger
protein serving? The honest answer has a real ceiling, same shape as §9's:
this app's own base protein servings already sit at 14-28g protein (fish
22g, chicken 27.9g, turkey 26.1g, snail 14.4g, prawns/crayfish 21.6g — all
close to the commonly-cited 20-25g-per-meal target), and multiple sources
caution that eating more than about 75g of protein in one sitting can cause
a mild, DELAYED rise in blood sugar 3-5 hours later through gluconeogenesis
— protein does not spike glucose the way a starch does, but a genuinely
large amount still measurably raises it later. [Splenda](https://www.splenda.com/blog/the-importance-of-protein-for-people-with-diabetes/),
[DiabetesTeam](https://www.diabetesteam.com/resources/best-protein-for-diabetes-nutrition-and-blood-sugar/).
So "drastically" increasing a protein serving is not what the research
supports — a modest, bounded increase is.

**`MAIN_PROTEIN_MAX_MULTIPLIER = 1.75`** (`lib/nextMeal.ts`'s
`scaleMainProtein()`) keeps every candidate below comfortably under the 75g
ceiling even at its own highest-protein food (chicken: 27.9g base → ~48.8g
scaled), while still adding a real, worthwhile amount: fish +150kcal
(100g→175g), chicken +111kcal (90g→157g), turkey +115kcal, snail +61kcal,
prawns/crayfish +67kcal. Base grams are each food's own real
`portionGuidance` anchor already shown on its card (`data/foods.json`), not
a separate invented figure.

**Only 5 foods are candidates, and the set is deliberately the exact same
one `CONDITION_EXCLUDED_PROTEIN_IDS` already computes** (every
`SOUP_PROTEINS` entry with NO `healthNote`): fish, chicken, turkey, snail,
prawns/crayfish. Beef, goat meat, pomo, shaki, stockfish and smoked fish are
never candidates — scaling a protein that already carries its own salt/fat/
cardiovascular caution would compound an existing concern, not just add
calories. Eggs are a real, common main-plate protein too but are
deliberately excluded: the card's own `portionGuidance` ("One to two eggs")
has no single clean gram anchor to scale from, and guessing one would be
exactly the kind of invented number this codebase's history has already
been burned by (see `PortionMini`'s own note in
`components/PortionVisual.tsx`).

**Never scaled at all for a `kidney_disease` profile** — protein is a real,
tight daily budget for kidney disease (`lib/tdee.ts`'s `proteinCapG`, NKF
KDOQI guidance, as tight as 30-40g for a small person's WHOLE day), and a
single bigger main-plate serving must never quietly eat into it, same
reasoning `guardedCandidate()` already applies to extras.

**What this does not change**: the verdict, GI, `baseVerdict`, and the
food's own `portionGuidance` shown on its card everywhere else in the app
are untouched — this is a separate, additive note shown only on
`components/TodaysMeal.tsx`'s blue card when a real calorie target calls
for it, never a change to the food's own canonical size.

**Correction, 2026-09-08 (a later session, direct question: "how will they
know what 158g or 90g look like if they don't have a weighing scale?").**
The instruction above only ever stated a bare gram number — no household
anchor at all, which is the exact "no vague sizes... give the real number
OR a household measure" rule this app enforces everywhere else, being
broken by this one feature. Fixed by having `scaleMainProtein()` describe
the scaled amount in the SAME countable real-world unit already on that
food's own card (a whole piece of fish, a whole snail, a whole prawn —
never a fraction of one), which in turn required re-deriving
`MAIN_PROTEIN_MAX_MULTIPLIER`: **1.75x no longer holds — it is 2x (a full
doubling) now.** Rounding a continuous 1.75x target UP to the next whole
unit silently overshot 1.75x itself for the coarser-grained foods (2
pieces of fish is 200g, already past 175g); rounding DOWN instead would
have meant fish could never scale at all (its only other option is 1
piece, no change). Re-checked directly against each food's own real
`proteinG`, not assumed: even a full double keeps protein at 44.0g (fish),
55.8g (chicken, the highest of the 5), 52.2g (turkey), 28.8g (snail),
43.2g (prawns/crayfish) — every one still comfortably under the 75g
effect threshold this whole section is built on. A full double also
happens to land exactly on one more of whatever whole unit that food's own
card already uses, so no separate rounding rule was needed once this was
corrected — the safe ceiling and the nameable household amount are now the
same number. The `+150kcal`/`+111kcal`/etc. figures above are superseded —
real numbers at 2x: fish +200kcal (100g→200g, 2 pieces), chicken +149kcal
(90g→180g, 4 medium pieces), turkey +153kcal (90g→180g, 4 pieces), snail
+81kcal (90g→180g, 6 snails), prawns/crayfish +89kcal (90g→180g, 20
prawns).

## 11. Breakfast side scaling: groundnut, avocado, plain yogurt, soy milk

**Same footing as §9/§10 — a house bound, pending dietitian sign-off.**
Built 2026-09-08 (later the same day as §10), direct follow-up to the same
founder question: §10's protein scaler only applies to a plate that
actually contains fish, chicken, turkey, snail or prawns/crayfish — but
most `BREAKFAST` plates in `lib/nextMeal.ts` have none of those (only
`beans-porridge` + `fish` does). Breakfast has the tightest real ceiling of
the three meals (`MEAL_MAX_CALORIES.breakfast`, 425kcal) and the least room
to close a calorie gap from the plate itself, so it is exactly where a
second, independent lever matters most.

**The candidates were not invented — §9 already named them.** §9's own
"considered and rejected" note says `groundnut`, `avocado`, `plain-yogurt`
and `soy-milk` are real no-cook snacks that were kept OUT of the extras pool
specifically *because* they are already used as the second item on a
`BREAKFAST` plate ("never both a meal and an extra"). That reasoning points
straight at the fix: scale them as part of the meal they already belong to,
the same way §10 scales a lunch/dinner soup plate's protein.

**Sizing checked against the ADA diabetes exchange list** (fetched live,
2026-09-07 — see the exchange-list source cited in §9's own verification
note), not guessed:

| Food | Base (already on the card) | Safe ceiling used | Basis |
|---|---|---|---|
| Groundnut | 30g (~20 nuts) | 60g (~40 nuts) | The ADA's fat-exchange serving is 20 small peanuts — the app's own 30g base already equals exactly ONE exchange. 60g matches the same 60g/"1-2oz" ceiling §9 already set for walnut/cashew/tiger-nut, on the same reasoning. |
| Avocado | 75g (half a medium fruit) | 150g (a whole medium fruit) | The 75g base already exceeds a single ADA fat exchange (1/8 medium fruit). A whole fruit is an ordinary single-sitting real-world amount, not an invented figure. |
| Plain yogurt | 150g | 300g (~1.25 cups) | The ADA classifies a whole cup (240g/8oz) as one milk exchange. 300g is a modest step past that cup, not a large one. |
| Soy milk | 250ml | 375ml (1.5x, not 2x) | A full doubling to 500ml is a lot of one beverage in a single sitting. 1.5x mirrors why coconut in §9 got a smaller multiple (1.5x, not 2x) than the nuts — for the same reason: a more modest, more realistic top-up. |

All four carry negligible sodium in their own base serving (groundnut 5mg,
avocado 5mg, plain yogurt 69mg, soy milk 113mg — `data/foods.json`,
`table`-grounded for groundnut and avocado), so unlike soup (§12 below),
scaling any of these does not meaningfully move a person's daily sodium
budget.

**Kidney disease**: plain yogurt (5.3g protein/base) and soy milk (7g/base)
both sit at or above `PROTEIN_CAP_THRESHOLD_G` (3g, the same threshold
`guardedCandidate()` already uses for extras) — capped at exactly their base
serving for a `kidney_disease` profile, same reasoning §10 applies to the
main proteins. Groundnut (7.8g/base) is capped the same way. Avocado
(1.5g/base) is the one side that still scales freely for that profile.

**Composes with §10, never double-counts.** `lib/nextMeal.ts`'s
`planForDay()` calls `scaleMainSide()` against the RESIDUAL gap left after
`scaleMainProtein()` — in practice the two never both find a match on the
same real plate today (the 5 scalable proteins and the 4 scalable sides
never appear together in one `BREAKFAST`/`LUNCH`/`DINNER` entry, confirmed
directly against the lists), but the composition is correct either way.

**What this does not change**: same as §10 — the verdict, GI, `baseVerdict`
and the food's own canonical `portionGuidance` are untouched; this is an
additive note on `components/TodaysMeal.tsx`'s blue card only.

## 12. Soup scaling: researched, and explicitly rejected

**A parallel idea to §10/§11 that real sodium data rules out — recorded here
so it is not re-litigated later**, matching this file's own "considered and
rejected" convention (see §9's groundnut/avocado/soy-milk/yogurt note, and
the suya/dambu-nama removal note above).

Checked directly against `data/foods.json` for all 22 soups in
`lib/nextMeal.ts`'s `SWALLOW_SOUPS`: every one of them, `healthNote` or not,
already carries 300-850mg of sodium and 14-28g of fat in a single normal
serving. This holds even for soups with **no** `healthNote` today — e.g.
`efo-riro` (800mg sodium, 20g fat) and `afang-soup` (850mg sodium, 26.8g
fat) sit as high or higher than several soups that DO carry one
(`banga-soup` 350mg, `groundnut-soup` 330mg).

Cross-checked against real clinical guidance (AHA, Mayo Clinic, and
Healthline, fetched live 2026-09-08): the strict recommended sodium ceiling
for someone with hypertension, diabetes, or kidney disease is **1,500mg for
the entire day** (2,300mg for the general population). A single soup
serving at 700-850mg is already 47-57% of the STRICT daily limit from one
dish. Scaling any soup up further — even a modest multiple, the same idea
§10/§11 apply to protein and breakfast sides — would push a single food past
roughly half a day's entire safe sodium allowance. This is a real safety
reason to reject the idea outright, not a style preference, and it is why no
`scaleMainSoup()` exists in `lib/nextMeal.ts`.

**A separate, related finding, flagged here but deliberately NOT fixed as
part of this work**: the fact that `efo-riro`, `edikang-ikong`, `afang-soup`,
`okra-soup` and `vegetable-soup` carry sodium/fat figures equal to or higher
than soups that DO carry a `healthNote` looks like the same kind of
`health-notes.mjs` coverage gap this codebase has hit before (see CLAUDE.md's
`coconut` and `banga-rice` incidents). Worth a dietitian/founder look on its
own, separately from calorie scaling — `health-notes.mjs` has its own
diff-before-running discipline documented in CLAUDE.md, and this should go
through that process, not be silently patched here.

Sources: [Healthline, "Daily Salt Intake: How Much Sodium Should You Have?"](https://www.healthline.com/nutrition/sodium-per-day),
[URMC, "Watching Salt When You Have Diabetes"](https://www.urmc.rochester.edu/encyclopedia/content?contenttypeid=85&contentid=P00352),
[Mayo Clinic, "Sodium: How to tame your salt habit"](https://www.mayoclinic.org/healthy-lifestyle/nutrition-and-healthy-eating/in-depth/sodium/art-20045479).

## 13. The daily calorie target: floors and older adults (2026-10-12)

Decided by Claude acting as senior dietitian, approved by the founder.

| Rule | Source |
|---|---|
| Lowest target 1,200kcal for women, 1,500kcal for men (men used to share 1,200) | Bottom of the weight-loss ranges in the AHA/ACC/TOS 2013 obesity guideline (1,200-1,500 women, 1,500-1,800 men). Below these, a clinician should supervise. |
| Age 65+: "lose weight" takes no food away unless BMI is 30 or more; when it applies it is the usual 500kcal cut | ESPEN guideline on clinical nutrition and hydration in geriatrics (Volkert et al., Clin Nutr 2019): weight-reducing diets only for obese older persons with weight-related health problems, with exercise. Cutting food at that age costs muscle. |
| Any age, BMI under 18.5: "lose weight" takes no food away | Underweight; weight loss is not indicated. |

The method, unchanged: Mifflin-St Jeor; BMI 30+ uses adjusted weight (Devine
ideal + 40% of the excess); "gain weight" adds 400kcal only under BMI 18.5,
"build muscle" 250kcal only under BMI 25.

Measured after this change (96,000 simulated days, `scripts/calorie-ranking-test.ts`
holds the guard): without kidney disease, every target up to 2,500kcal ends
within 100kcal, and up to 2,700kcal 99.9% of days land within 10%. With kidney
disease the extras stay at their normal size (body-building food limit), so
targets above about 2,200kcal end short on purpose.

## 14. Swallows: 4 a week, and oat swallow held to its card (2026-10-12)

**Co-founder dietitian's call, decided point by point by the founder.** The
traditional swallows (eba, pounded yam, amala, fufu, cocoyam fufu, lafun,
semovita, wheat swallow, tuwo shinkafa/masara/dawa, acha, Delta starch) go from
"About 2 times a week" (plantain amala and cocoyam fufu: 3) to **"About 4 times
a week"**, as ONE shared count: four different swallows or the same one four
times both use up the week. Always one fist-size ball, with a named vegetable
soup and fish or chicken.

**Why this is defensible, and its limits.** The soup and the fish slow the
swallow down, and the fist-size ball (100g, 23 to 30g carbohydrate) keeps the
load of one sitting moderate. But every swallow plate still raises sugar fast
even with the soup (§2), so the size is non-negotiable, and the 7-of-21 cap on
fast/medium-sugar meals (two-thirds of the week slow) is unchanged. Variety and
familiar food were the dietitian's main argument: a plan built on one swallow
(oat swallow, served 7 to 9 times a week before this) is a plan people stop
following.

**Asymmetry rule, stated plainly.** This marks foods as better (2 to 4) on one
source, the co-founder dietitian, which the rule above normally does not allow.
The founder decided it, like the other weekly counts it is a house rule awaiting
signed dietitian sign-off (§8), and it rests on the size and the soup, not on any
new GI measurement.

**Oat swallow is now held to its own card's 3 a week** (and beans and ukwa to
their 4) on the blue card. Before, its card said 3 while it sat on 44 lunch and
dinner plates. Swallows may now be at dinner (the low-GI-dinner rule's one
exception). "Try this instead" on a swallow offers only slower swallows (oat
swallow, plantain amala, cocoyam fufu), in turn; never tuwo for eba, which would
be a sideways move.


## 15. Soups counted from a standard recipe, without the meat (2026-10-24)

Co-founder dietitian, reviewing the swap table: soup cards "seem to include
different meat or fish amounts", and "GluFloat needs a standardized recipe and
serving definition... ingredients, cooking yield and the distribution of
ingredients in the finished dish." Where a portion cannot be measured
reliably, the app must not pretend to a precise equivalent.

Done in `scripts/soup-recipes.mjs`: one home pot per soup (ingredient grams,
yield in ml), numbers per 100ml worked out from an ingredient table (USDA,
WAFCT 2019). The meat and fish pieces are left out (founder: the plate counts
its own fish or meat once; no exceptions, native and pepper soup included).
Crayfish, bits of stockfish, iru/ogiri, seasoning and salt stay. Salt, cube and
crayfish scale with the pot's yield (cooks salt to taste). `nutritionSource` is
`"recipe"`. Before, the egusi card held 40g of body-building food per serving
while efo riro held 12.5g; most soups now hold 3.5-15g.

Known: efo riro, edikang ikong, editan and vegetable soup carry 21-27g fat per
250ml (palm oil in a standard pot) and still carry no `healthNote`.

**Lean beef** corrected the same day: 190 kcal, 29g protein, 8g fat per 100g
cooked lean (was 250/26/17, regular beef). **Fish** is counted as Titus or
mackerel (the numbers were already oily fish) and shown under that name.

## 16. Beans do not make a fast starch green, even at the right size (2026-10-26)

Ruled by Claude as senior dietitian, approved by the founder, when "Check a
meal" started scoring swallows, rice, yam and bread at their card's size
(the same size the blue card serves).

**The rule.** At the right size, a plate turns green only with a green helper
that is NOT beans: a green vegetable or soup, green fish, meat, egg or milk,
or a green nut. Beans and moi moi keep their own lift (`+0.5`, §8 Q7),
but they cannot also unlock the right-size step.

**Why.**
- Favour's own answer (Q7, §8): beans with ripe plantain is **yellow, keep the
  plantain small**, which is yellow even at the small size.
- What moves a swallow is measured: the soup, about 20 GI points (eba +
  efo-egusi 99 to 74), and an egg, 10 (yam 94 to 84). For beans with a fast
  starch the only measured plate is the warning case, beans porridge + soaked
  garri at **96**. The asymmetry rule (§0) needs two sources to mark a food
  better, and there are none.
- Beans + white rice green would contradict the rice-and-beans card (yellow),
  which is the same food cooked in one pot.

**What moved.** Yellow at the right size: beans + boiled ripe plantain, beans
+ white rice, whole wheat bread + beans, pap + moi moi, custard + moi moi, eko
+ moi moi, akara + pap. **Pap, custard and eko with moi moi left the blue card**
(breakfast 33 to 30 plates); their swaps stay in the swap table, unused. Still
green: wheat bread + egg + moi moi (the egg), and any of the above with a green
soup or vegetable added.

---

## 17. Pupuru (added 2026-11-06, founder's request)

Fermented, smoke-dried cassava, from the Ikale and Ilaje people of Ondo State. Also
called Ikale fufu, cassava poundo and ikwurikwu (Adejuyitan 2018 confirms
ikwurikwu). **Kpukpuru is the same food as ikwurikwu**, on the founder's word
(2026-11-06), so the same findings apply. "Poundo" alone still goes to Pounded Yam.

**Sugar speed: high, confidence low on the number, high on the class.**

| Source | Finding | Weight |
|---|---|---|
| [Abiola et al., EC Nutrition 16.3 (2021)](https://ecronicon.net/assets/ecnu/pdf/ECNU-16-00915.pdf) | GI "86%" | **Rats, 4 per group**, 2g of food against 2g glucose, not matched for available carbohydrate. Fasting levels differed (90 against 62 mg/dL). Not a human GI. |
| [Moringa pupuru, J Food Meas Charact (2025)](https://link.springer.com/article/10.1007/s11694-025-03441-0) | Plain control 65.27, estimated | **In vitro.** Seen in a search snippet only; the page was login-blocked. Not used. |

The 86 is NOT counted as an in-vivo human measurement, for the same reason the rat
papers in §3 were not. `high` rests on its nearest human-measured relatives: fufu
97, eba 84. The 65 is not a loosening: it is in vitro, and the asymmetry rule needs
two independent sources. A real human study would settle this.

**Composition.** Abiola's "cooked meal" table shows 11.34% moisture, which cannot be
cooked swallow, so it is read as the dry flour: carbohydrate 80.67, protein 5.34,
fat 0.65, fibre 1.67. [Adejuyitan et al., Haya Saudi J Life Sci 3.6 (2018)](https://saudijournals.com/media/articles/SJLS-36-481-488.pdf),
four cassava varieties, dry: moisture 8.74-9.79, protein 1.52-1.70, fibre 1.27-2.03,
carbohydrate 84.16-86.94. **Adejuyitan's lower protein was used**: four varieties
against one sample, and in line with other cassava products.

**The 2016 Nigeria Food Composition Table has its own flour row, and it wins**
(02_03_10, "Pupuru flour 100%"): 366.99 kcal, water 5.90, protein 1.85, fat 1.19,
carbohydrate 85.32, fibre 3.80. That is the founder's 367. It has no cooked row.

**Cooked, per 100g ball:** 150 kcal, the middle of the founder's 130-170, which means
about 41% of the table's flour. Carbohydrate 35g, protein 0.8g, fat 0.5g, fibre 1.6g.
Potassium and sodium are estimates from lafun. This cooked figure is derived, not
measured; cooked fufu in the same table is 142 kcal.

### Eba and fufu re-checked against the table, 2026-11-06

Read directly from `food.pdf.pdf`, rows 02_03_06 and 02_03_03 (the rows the header
of `food-composition.mjs` calls ambiguous extract cleanly once the spaced text is
joined).

| Food | Table per 100g | Was | Now |
|---|---|---|---|
| Eba | 98.74 kcal, water 76.42, protein 0.68, fat 0.10, carbohydrate 22.94, fibre 1.70 | 98 kcal, 23g carbs, protein 1.6, fat 0.5, fibre 1.2 | calories and carbs were right; protein, fat, fibre now match |
| Fufu | 142.45 kcal, water 70.04, protein 0.52, fat 0.08, carbohydrate 34.74, fibre 0.36 | 106 kcal, 25g carbs | 142 kcal, 34.7g carbs, now `table` |

**Not taken from the table:** its potassium and sodium for these two. Eba's sodium
319.85 and potassium 332.05 sit oddly against dry garri, and fufu's potassium 0.57 is
not believable. The earlier estimates stay.

Recomputing the swaps with these numbers dropped eba and fufu as a pair, because
the two no longer meet the co-founder dietitian's "equivalent" limits.

**Plates:** egusi, bitterleaf and okra soup, with fish or chicken. Served this way in
Ondo ([First Daily, 2025](https://firstdaily.ng/?p=144007)). Shares the swallows'
4 a week. **No swaps, and none are needed** (founder, 2026-11-06).

## 18. Whole-table check, 2026-11-06 (founder: "correct lafun if wrong and others")

All 281 rows of `food.pdf.pdf` were parsed and paired by hand with our foods, cooked
with cooked and raw with raw. A food changed only if (1) the row is the same food in
the same state, (2) the row is sound: its parts add up to about 100g and its energy
agrees with them, and (3) the gap is real: 15% or more, and at least 30 kcal or 3g
carbohydrate per 100g. Potassium and sodium were not changed.

**Corrected (kcal / carbs per 100g, was then now):** lafun 110/26 to 100/24.4;
tuwo shinkafa 110/25 to 90/19.5; amala 120/28 to 89/20.5; pounded yam 130/30 to
109/22.2; fried yam 220/30 to 277/53.8; roasted yam 125/29 to 188/38.4; water yam
108/25 to 128/27.9; cocoyam 112/26 to 132/28.9; sweet potato 90/21 to 118/25.5;
boiled corn 96/21 to 136/24.7; brown rice 123/26 to 141/29.5; fried rice 175/27 to
173/32.6; wheat bread 247/41 to 282/51.8; dodo 250/37 to 292/48; moi moi 170/14 to
108/15.7; kola nut 300/55 to 147/32; bitter kola 320/60 to 204/35.6; sugarcane 269/70
to 90/16.4; agbalumo 67/15 to 107/9.6.

**Left, on purpose:** boiled ripe plantain (row 81 kcal, parts add to only 92g);
pawpaw (parts add to 105g, energy does not fit); periwinkle (row is dried; ours is
boiled); pito (6g fat is not believable); okpa, fio-fio, ekuru (row is a different
dish or does not fit); tiger nut (row is dry, 4.7% water); boiled egg (195 against
the well-established 155; two good sources disagree, and no carbs are involved);
palm wine (fresh sap against fermented). Vegetables and fruit with small gaps stay.

The bands in `food-composition-bands.mjs` were widened for three measured facts:
tuber to 290 (fried yam), corn to 140, nut down to 140 (fresh kola and bitter kola).

## 19. Oat swallow and the nut cap (2026-11-06, founder and co-founder dietitian)

The co-founder dietitian did not like nearly every plate on "Try another meal" being
oat swallow: it made Glufloat look as if it only recommends one food.

- **At most one oat swallow card a day**, for everyone. Once shown at a meal it is not
  offered at another, and once pressed past it does not come back that day.
- **Variety comes from its soup and protein**, which can be changed on the card, only
  to foods the blue card already serves with oat swallow, under the same health rules.
- **7 a week for a daily target of 2,000kcal or more; 3 for everyone else.** The card
  says "About 1 time a day" for the first group and 3 a week for the rest, on the
  founder's word. "3-7 times a week" was considered and refused: a range breaks the
  "one number" rule of 2026-10-08. Awaiting the co-founder dietitian's sign-off.
- **The daily nut cap rose from 60g to 90g** on the founder's word, after a test.
  **Sugar:** nuts carry little starch and do not push sugar up. A meta-analysis of 12
  trials ([PLOS ONE 2014, PubMed 25076495](https://pubmed.ncbi.nlm.nih.gov/25076495/),
  median 56g a day) found HbA1c and fasting sugar slightly lower; another found no
  change in either. A 75g-a-day trial in type 2 diabetes was retracted over its
  statistical model and reanalysed in Diabetologia in 2018, which still
  reported lower HbA1c; that reanalysis was read only in a press release. **No trial
  found tested 90g**, so it sits a little past the evidence. **Other risks:** energy
  (90g is about 540kcal), which is why it applies only when the day's target needs
  it and is a ceiling, never the aim; kidney disease, where nuts stay at their
  card size; salted nuts for high blood pressure; and nut allergy. No systematic
  safety review was found. **Signed off by the co-founder dietitian (founder, 2026-11-06).**

**Days within 10% of the target, 10-day sweep, 1,080 profiles, no condition:**

| Target | Before | After |
|---|---|---|
| Under 2,000 | 99% | 99.5% |
| 2,000-2,399 | 86% | 99.1% |
| 2,400-2,799 | 64% | 87% |
| 2,800-3,199 | 48% | 58.5% |
| 3,200-3,599 | 17% | 34% |
| 3,600+ | 0% | 4% |

High blood pressure is about the same. **Kidney disease stays lower** (82% at
2,000-2,399, 50% at 2,400-2,799, 13% at 2,800-3,199): protein-bearing foods cannot
scale past their card size there, on purpose.

**Who has a target of 2,400kcal or more?** Of 1,080 simulated profiles, 343: 137 normal
weight, 113 overweight, 93 obese; 253 very or extra active. So it is mostly active
people, not obese ones, because adjusted weight keeps obese targets down. Among real
users on 2026-11-06, the 3 with full details were all under 2,000kcal.

## 20. Nut allergy (2026-11-06, founder)

Asked in My details after health conditions, on every plan, and once on Today for
anybody who has not answered. It is the person's own answer, never a diagnosis.
"Not sure" counts as every nut. Foods leave the blue card, extras, snacks, soup and
protein changes and swaps as a hard rule, through the left-out foods list. Search
still shows them with a warning. The food list is `FOODS_WITH` in `lib/nutAllergy.ts`;
`scripts/nut-allergy-test.ts` fails on a new food with a nut in its name that is not
listed. Okpa is under groundnut (Bambara groundnut, a close relative) and vegetable
oil too, because the card is "Groundnut Oil / Vegetable Oil": both are caution, not
proof. Packaged foods that may hold traces (biscuits, cakes) are not covered: the app
cannot know what is in a packet.


## 21. Boiled unripe plantain moved to low and green (2026-11-07, founder)

A fuller search (root `reports/Boiled unripe plantain glycaemic index.md`, notes
in `research_notes/`) found the 89 is one of five or six human results, and the
others are lower. Human studies of **whole boiled** unripe plantain:

| Study | GI | Notes |
|---|---|---|
| Bahado-Singh et al. 2006, Br J Nutr 96:476, Jamaica | **39** | boiled 10 min, n=10 healthy, glucose ref; the only boiled green plantain row meeting ISO 26642 in the 2021 International Tables |
| Oladele & Williamson 2016, Eur J Nutr 55:75-81, UK | **44.9** | boiled 20 min, n=10 healthy, white bread ref ÷ 1.4 |
| Ghana mixed meal (2021 tables) | 40 healthy, 41 T2D | with fish and sauce |
| Ogbuji et al. 2013, EJBMSR, Nigeria | 44 | weak journal, abstract only |
| Alegbejo & Ameh 2012, Zaria | **68-69** | the only study in Nigerians with type 2 diabetes; with stew and meat |
| Ogundele & Sanusi 2022, SW Nigeria | **89** (88 with stew) | cooking method and plantain group size not confirmed from what could be read; "n=80" is the whole study |

Also: roasted green plantain 88-89 (Côte d'Ivoire, Kouamé 2017) supports `boli`
staying high; boiled ripe 66 (Jamaica) and the unverified "boiled 96.5" leave
`boiled-plantain-ripe` high/yellow. The 96.5 / 92.0 / 88.8 figures could not be
traced to a readable primary paper; do not quote them.

**Founder's decisions:** `boiled-plantain-unripe` gi low, baseVerdict green,
about 4 times a week, green only at the card's size (three slices, 100g) and with
vegetables and fish, meat or egg (the card says so). This is a LOOSENING on two
independent sources (Jamaica 39, UK 44.9), as the asymmetry rule requires; it is
in `scripts/evidence-gi.mjs` with both named. Claude's note on record: the one
study in people with diabetes says medium (68-69), so medium was the more
cautious reading; the founder chose low. `unripe-plantain-porridge` stays
high/yellow (never measured; long cooking and mashing usually make starch
faster). `boiled-plantain-ripe` stays high/yellow.

**In the app:** its two blue-card plates (lunch with efo riro and fish,
breakfast with garden egg sauce and eggs) stay where they are in the plate lists
but are no longer Glufloat-size: scored at the normal size, no 2-a-week size
group, not one of the 7 fast-sugar meals, held to 4 a week by `LOW_WEEKLY_LIMIT`
in `lib/nextMeal.ts`. Plantain with a soft drink or with white rice still scores
red.

## 22. Red meat and suya (2026-11-19, co-founder dietitian approved)

**Suya is not processed meat.** Processed meat (WHO/IARC Group 1) is meat
cured, salted, smoked or fermented to keep it: sausage, corned beef, bacon.
Suya is fresh beef, grilled, so it is red meat (Group 2A). The 2026-09-06 note
that removed it from the extras called it "processed"; the decision stands, the
reason was wrong. It stays out of the extras for salt (432mg sodium a stick
against 59mg for plain beef, from the yaji and seasoning cubes), red meat, and
open-flame charring (heterocyclic amines and PAHs form on burnt meat).

**Red meat is no longer "every day".** WCRF and most national guidance keep red
meat to about 3 servings (350 to 500g cooked) a week. `RED_MEAT_LIMIT` in
`scripts/frequency-numbers.mjs`: beef, goat meat and regular-cut beef 3 a week;
suya and asun 2 (salty and charred); dambu nama 1 (dried, salted, the closest to
processed meat). This makes foods stricter, so one credible source is enough
under the asymmetry rule. The weekly numbers are a house rule, signed off by
the co-founder dietitian. "About 1 time a week." is now a sixth allowed
frequency sentence.

The blue card keeps to it: once beef and goat meat together have been eaten 3
times in 7 days, they leave every person's plates (`RED_MEAT_WEEKLY_LIMIT`,
`excludedProteinsFor` in `lib/nextMeal.ts`), not only for high blood pressure or
cholesterol.

**Suya has its own warning** (`NOTES.suya`, health-notes.mjs): less yaji, no
extra seasoning cube, cut off burnt parts, chicken suya or grilled fish for high
blood pressure, cholesterol or kidney problems, and yaji contains groundnut.

**Nut allergy gap closed.** Yaji is made with ground kuli kuli and kilishi is
coated in groundnut paste; both were missing from the groundnut list in
`lib/nutAllergy.ts`, so a person with a groundnut allergy could be shown them
with no warning. Added 2026-11-19.

## 23. The dietitian's GI review of 257 foods (2026-11-29)

We sent her the 257 foods with no published GI for the Nigerian preparation
(root `Glufloat-Foods-Without-Published-GI.docx`, 2026-11-26). Her answers are
the root `G.IFoods.docx`. Bands follow ISO 26642 (low <=55, medium 56-69, high
>=70). Founder, 2026-11-29: apply what she said, and use our own judgement
where there is no published proof, with clear instructions on the card.

**Band changes** (all in `scripts/evidence-gi.mjs`, each with her review plus
the study she named as the two sources):

| Food | Was | Now | Evidence |
|---|---|---|---|
| Palm wine | medium | low | Nigerian local-drinks study: oil palm wine GI 11 +/- 5 |
| African star apple (agbalumo) | medium/yellow | low/green | Nigerian fruit study, estimated GI 13.6-29.1 (pulp about 15.8). Estimated, not ISO human-tested, so the stored 2 a week is kept |
| Pomegranate | medium/yellow | low/green | International tables 2021 |
| Passion fruit | medium/yellow | low/green | International tables 2021 |
| Ebiripo | high | medium (provisional) | No direct GI; Nsukka cocoyam-dish study does not support high. Now 3 a week |
| Flavoured milk | high | medium | Flavoured milks low to medium in the tables |
| Sugarcane, sugarcane juice | high | medium | Sucrose reference GI 65 |

**What did NOT change, on purpose:**
- Palm wine stays yellow and once a month (alcohol). Flavoured milk, sugarcane
  and cane juice stay red and "Never"/monthly: a glass of added sugar is a
  problem of AMOUNT, not of absorption speed. Sugarcane is `role: sugar`, so
  the engine's sugar lock is untouched. Because "sweet drink" used to mean "a
  high-GI drink", it now means "a high-GI drink, or any red drink that is not
  alcohol" (`lib/sweetDrink.ts`), so the engine, frequency and follow-up line
  behave exactly as before for these two drinks.
- Her "retain high" list (eko/agidi, pupuru, soaked garri, masa, unripe
  plantain porridge, roasted yam, yam porridge, boiled cassava) was already
  high. Kunu was already medium.
- Pomegranate: her table row says "agree medium" but her summary says low; the
  summary was taken.

**No published GI (her "unverified" list, 19 foods).** A food still needs a
working band for the engine, so each keeps its band and is marked
`giEvidence: "unverified"` (internal). Two exceptions: ebiripo got her
provisional medium, and golden melon is honeydew-type sweet melon (honeydew
about 62 in the international tables, medium), so its medium stands on that
and it gained the search words "honeydew" and "honeydew melon". Where the risk
is sugar or dates that sellers add, the card now says what to ask for: kunu
aya (often made with sugar or many dates; to sweeten, one date only, matching
the dietitian's 2026-10-12 kunu rule), whole tiger nut (buy plain, not soaked
or coated in sugar), kunu (no sugar, drunk thin as normally served: her ask
that the recipe state sugar and dilution), kunun gyada, fura da nono, aadun
and donkwa (owned by `specifics.mjs`), and bottled palm wine.

**"GI not applicable" (50 foods).** Meat, fish, eggs, oils, spices, salt and
alcohol with no sugar: `giEvidence: "not_applicable"`. No card shows a GI, so
nothing on screen changes; the band stays "low" in the data because the engine
reads it. Her template also listed meat pie, burger, egg roll, fish roll, baba
dudu, native rice, boiled water yam, star fruit, garden egg, garden egg sauce,
egg sauce, nkwobi, ugba and native soup; these carry more than 5g of starch or
sugar a serving, so a GI does apply and they keep their bands.
`evidence-gi.mjs` refuses "not applicable" on any food over 5g a serving.

## 24. When the extras are eaten, and no bedtime snack (2026-12-05, co-founder dietitian approved)

Founder asked whether the extras must be eaten with the meal; Claude answered
as senior dietitian, the founder accepted, and Favour approved it the same day.
This also signs off the old "30 minutes before the meal" nut timing, which had
never been reviewed.

- **Nuts, garden egg, cucumber:** any time before the next meal. They barely
  raise sugar on their own. Eaten before a meal they soften its rise a little
  (nut preload and vegetables-first studies, modest effect), so that stays as
  a tip, not a rule.
- **Apple, guava:** with the meal or just after it, never on an empty stomach.
  Fruit is sugar and raises it faster alone. Not relaxed.
- **Plain yogurt, avocado:** with the meal or between meals.
- **Dinner's extras stay with dinner, and there is no bedtime snack.** Late
  eating raises the next morning's fasting sugar. People on insulin or
  glibenclamide who may need a bedtime snack to avoid a night-time low are
  left to their doctor; the app does not suggest one.
- **A running 2-hour sugar test holds the snack** until the 2-hour mark, so
  the second test shows the meal, not the snack.
- Calorie cost of dropping the bedtime snack: none up to 3,200kcal; about
  20kcal more short at 3,500kcal; about 90kcal more for kidney disease at
  3,000kcal.

## 24. Carb check for insulin users, 2026-12-08 (founder: "check yourself")

Founder's worry: some patients take insulin, and not every doctor or hospital can count
carbs, so the card's number may be all they have. The Nigeria table (2016) had already
been checked row by row on 2026-11-06 (§18). This pass took the foods the blue card
serves most, plus the everyday staples, against the **FAO/INFOODS West Africa table
(WAFCT 2019)**, downloaded from FAO on 2026-12-08. Same rule as §18: change only with
the same food in the same state and a real gap. A scan of all 345 foods also looked for
a dry-food figure used on a cooked serving.

**Corrected:**
- **Indomie**: the serving is half a cup of COOKED noodles (130g), but it used the
  dry-noodle row (60g carbs/100g), so the card said 78g carbs and 567kcal. Now WAFCT
  01_103 (boiled): 32.9g carbs, 260kcal. About 2.4 times too high before.
- **Ewedu**: 7g carbs/100g was about double. Now 3.4 (WAFCT 04_107, jute mallow leaves
  boiled): 8.5g a serving, was 17.5g.

**Agree (within a few grams):** tuwo masara (WAFCT Nigerian stiff maize porridge
25.4-27.7), white and brown rice, ofada (red native rice 29.4), boiled plantain ripe and
unripe, eggs, bambara/okpa, soy milk, the swallows already grounded in §18.

**Left, on purpose (small gaps or no matching row):** plain yogurt (4.7 against WAFCT's
7.1: two good sources disagree, 2.4g/100g); jollof rice (no Nigerian jollof row; WAFCT's
jollof dishes are other grains); tomato stew and pepper sauces (about 3g a serving
higher than WAFCT's Burkina tomato sauces); oat swallow, custard, eko, akara, semovita
(no row).

**Glucose/Lucozade, corrected the same day on the founder's figure** (Lucozade Energy,
8.9g carbs and 37kcal per 100ml): it was stored as glucose powder (70g/100g) on a card
that says to drink 100ml, so the card said 70g. Now 8.9g. 100ml gave about 9g, below
the usual 15g to treat a low sugar, so the card now says **about three-quarters of a
cup (170ml)**, 15.1g (founder, 2026-12-08). Written in clear-instructions.mjs (owner)
and specifics.mjs so a pipeline run keeps it.

## 25. The day's snacks, and green pear (2026-12-25)

Founder: snacks get their own row under dinner ("Eat anytime"), always closing the day's
calorie target, with more common snacks.

- **Green pear added**: low, green, one small one (120g), 3 a week. Published values for
  raw pear sit around 33 to 42 (international tables), the same band and size as apple.
  Not a Nigerian measurement.
- **Agbalumo** joined the snacks at its card's size and 2 a week (it was already green, §23).
- **Orange was asked for and left out**: its card is yellow. The founder's own rule the same
  day: a snack must be like the others and not raise sugar fast. Every snack is green and low.
- **Also left out**: grapefruit (clashes with several common medicines, statins and some
  blood pressure tablets among them) and ube (has to be softened first).
- **Rules** (planDaySnacks): each food once a day, within its own one-sitting amount; nuts
  90g a day in all, nuts on plates counted; at most 2 fruits; kidney disease keeps
  body-building foods at one usual serving; at most 5 snacks in a day, 4 from lunch, 2 from
  dinner; nothing after dinner; fruit "with a meal or just after it".
- **Why spread through the day**: the same safe amounts, but not all beside one meal. House
  judgement; Favour has seen the timings (2026-12-05), not this layout.
- **Measured, 10 days in a row, about 5,700 days, no kidney disease**, days within 10% of
  target: under 2,400kcal 99.4 to 100%, 2,400-2,799 98.7%, 2,800-3,199 80.6%, 3,200+ 48.5%.
  With kidney disease: 99% under 2,000, 88.9% at 2,000-2,399, 60% at 2,400-2,799. The rest
  end short on purpose: safe food runs out first. Run scripts/day-snacks-test.ts.
