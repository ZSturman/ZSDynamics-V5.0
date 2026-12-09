/**
 * Grounded Memory's V1 learner, in the browser. A port of `world/recognition.py` and the iPhone's
 * `GroundedLearner` (Swift): category recognition from taught examples with self-calibrated
 * similarity, counterexamples, place context and "something new"; teaching that never edits earlier
 * evidence; and the test → teach → validate loop. Parity with the Python reference is checked by
 * tests/grounded-memory-learner.test.mjs on the same fixture the Swift port uses.
 */

export type Decision = "known" | "tentative" | "ambiguous" | "similar" | "novel";
export type Spread = { mean: number; sd: number };
export type Calibration = { instance: Spread; category: Spread; different: Spread };

export type Concept = { id: string; label: string; phrase?: string | null; domains: string[] };
export type Individual = { id: string; label: string; concepts: string[] };
export type Place = { id: string; label: string; kinds: string[] };
export type Example = { id: string; instance: string; features: number[]; encoder: string; place_id?: string | null; asset?: string | null; excluded?: boolean };
export type Assessment = { decision: Decision; top: string | null; second: string | null; probability: number };
export type Sighting = {
  id: string; observation_id: string; concepts: string[]; negative_for: string[];
  rejected_instance_id?: string | null; place_id?: string | null; bbox?: number[] | null; withdrawn?: boolean;
  features?: number[] | null; encoder?: string | null; scene?: number[] | null; scene_encoder?: string | null;
  basis?: string; entity_id?: string | null; asset?: string | null; before?: Assessment | null;
};
export type Memory = {
  concepts: Record<string, Concept>; individuals: Record<string, Individual>; places: Record<string, Place>;
  examples: Example[]; sightings: Sighting[];
};

export type Cue = { kind: string; value: string; label: string; phrase: string; logLR: number; seen: number; of: number; used: boolean };
export type Hypothesis = {
  conceptID: string; label: string; phrase: string; kinds: string; instanceID: string; sameIndividual: number;
  identityState: string; similarity: number; appearanceLogLR: number; words: string; individuals: number;
  nearestExample: string; nearestAsset: string | null; nearestPlace: string | null;
  counter: { similarity: number; logLR: number; taughtAs: string[] } | null;
  context: Cue[]; contextLogLR: number; firstHere: boolean; firstHereLabel: string | null;
  probability: number; byAppearance: number; score: number; appearanceScore: number;
};
export type Recognition = { decision: Decision; novel: number; hypotheses: Hypothesis[]; contraryContext: boolean; explanation: string; calibration: Calibration | null };
export type Region = { features: number[]; encoder: string; bbox?: number[] };
export type ViewContext = { placeID?: string | null; scene?: number[] | null; sceneEncoder?: string | null };
export type Policy = { name: string; known: number; knownMargin: number };

const PRIOR_WEIGHT = 6, MAX_PAIRS = 20000, INSTANCE_SHARE = 0.4, NEW_CONCENTRATION = 3, MIN_NEW = 0.15;
const APPEARANCE_RANGE: [number, number] = [-6, 8], COUNTER_TEMPERATURE = 0.05;
const CUE_LIMIT = Math.log(3), CONTEXT_LIMIT = Math.log(6), SCENE_MATCH = 0.65, SCENE_SOFTNESS = 0.05, SCENE_MAX_AREA = 0.35;
const SMOOTHING = 1, CONTRARY = -0.5, AMBIGUOUS = 0.2, AMBIGUOUS_GAP = 0.35, SIMILAR = 0.15;

/** Related kinds (jeans and trousers, a kettle and a mug) look more alike than unrelated ones: "something else" is a mixture,
 * measured with DINOv2-small on Grounded Memory's object-discovery development split (63% at 0.04 ± 0.06, 37% at 0.21 ± 0.13). */
const RELATED = { mean: 0.21, sd: 0.133 }, RELATED_SHARE = 0.37;
export const DINOV2: Calibration = { instance: { mean: 0.88, sd: 0.06 }, category: { mean: 0.2, sd: 0.2 }, different: { mean: 0.03, sd: 0.1 } };
export const POLICIES: Policy[] = [
  { name: "reference", known: 0.9, knownMargin: 0.5 },
  { name: "cautious", known: 0.95, knownMargin: 0.6 },
  { name: "eager", known: 0.8, knownMargin: 0.4 },
];

const clip = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; };
export function normalize(v: ArrayLike<number>): number[] { const n = Math.sqrt(dot(v, v)) + 1e-9; return Array.from(v, (x) => x / n); }
const logAddExp = (a: number, b: number) => { const m = Math.max(a, b); return m + Math.log1p(Math.exp(-Math.abs(a - b))); };

/** Complementary error function (W. J. Cody's rational approximations; |error| < 1e-15 relative). */
function erfc(x: number): number {
  const z = Math.abs(x);
  let r: number;
  if (z < 0.5) {
    const t = z * z;
    const p = [3.16112374387056560e00, 1.13864154151050156e02, 3.77485237685302021e02, 3.20937758913846947e03, 1.85777706184603153e-1];
    const q = [2.36012909523441209e01, 2.44024637934444173e02, 1.28261652607737228e03, 2.84423683343917062e03];
    const num = ((((p[4] * t + p[0]) * t + p[1]) * t + p[2]) * t + p[3]);
    const den = ((((t + q[0]) * t + q[1]) * t + q[2]) * t + q[3]);
    r = 1 - z * num / den;
  } else if (z < 4) {
    const p = [5.64188496988670089e-1, 8.88314979438837594e00, 6.61191906371416295e01, 2.98635138197400131e02, 8.81952221241769090e02, 1.71204761263407058e03, 2.05107837782607147e03, 1.23033935479799725e03, 2.15311535474403846e-8];
    const q = [1.57449261107098347e01, 1.17693950891312499e02, 5.37181101862009858e02, 1.62138957456669019e03, 3.29079923573345963e03, 4.36261909014324716e03, 3.43936767414372164e03, 1.23033935480374942e03];
    let num = p[8] * z, den = z;
    for (let i = 0; i < 7; i++) { num = (num + p[i]) * z; den = (den + q[i]) * z; }
    r = Math.exp(-z * z) * (num + p[7]) / (den + q[7]);
  } else {
    const p = [3.05326634961232344e-1, 3.60344899949804439e-1, 1.25781726111229246e-1, 1.60837851487422766e-2, 6.58749161529837803e-4, 1.63153871373020978e-2];
    const q = [2.56852019228982242e00, 1.87295284992346725e00, 5.27905102951428412e-1, 6.05183413124413191e-2, 2.33520497626869185e-3];
    const t = 1 / (z * z);
    let num = p[5] * t, den = t;
    for (let i = 0; i < 4; i++) { num = (num + p[i]) * t; den = (den + q[i]) * t; }
    const frac = t * (num + p[4]) / (den + q[4]);
    r = Math.exp(-z * z) * (1 / Math.sqrt(Math.PI) - frac) / z;
  }
  return x < 0 ? 2 - r : r;
}

const logPhi = (z: number) => Math.log(Math.max(0.5 * erfc(-z / Math.SQRT2), 1e-300));
const logBestOf = (x: number, n: number, mean: number, sd: number) => { const z = (x - mean) / sd; return Math.log(n) - 0.5 * z * z - Math.log(sd) + (n - 1) * logPhi(z); };

/** Log density and log CDF of similarity to a different kind: unrelated (learned) or related. */
function differentLog(x: number, d: Spread): [number, number] {
  const z1 = (x - d.mean) / d.sd, z2 = (x - RELATED.mean) / RELATED.sd;
  return [
    logAddExp(Math.log(1 - RELATED_SHARE) - 0.5 * z1 * z1 - Math.log(d.sd), Math.log(RELATED_SHARE) - 0.5 * z2 * z2 - Math.log(RELATED.sd)),
    logAddExp(Math.log(1 - RELATED_SHARE) + logPhi(z1), Math.log(RELATED_SHARE) + logPhi(z2)),
  ];
}
const logBestOfDifferent = (x: number, n: number, d: Spread) => { const [density, cdf] = differentLog(x, d); return Math.log(n) + density + (n - 1) * cdf; };

/** Evidence for a category from the nearest taught example and, with several individuals, the nearest of another one:
 * the top two of n comparisons, so a view that resembles one member but none of the others gains less. */
export function appearanceLogLR(s: number, c: Calibration, n = 1, individual = true, second: number | null = null): number {
  n = Math.max(1, n);
  const m = n - 1, pair = m >= 1 ? second : null;
  const ratio = (x: number, y: number | null) => {
    let same = Math.log(1 - INSTANCE_SHARE) + logBestOf(x, n, c.category.mean, c.category.sd);
    let different = logBestOfDifferent(x, n, c.different);
    let again: number | null = null;
    if (individual) { const z = (x - c.instance.mean) / c.instance.sd; again = Math.log(INSTANCE_SHARE) - 0.5 * z * z - Math.log(c.instance.sd); }
    if (y !== null) {
      const kind = logBestOf(y, m, c.category.mean, c.category.sd);
      same += kind - m * logPhi((x - c.category.mean) / c.category.sd);
      different += logBestOfDifferent(y, m, c.different) - m * differentLog(x, c.different)[1];
      if (again !== null) again += kind;
    }
    if (again !== null) same = logAddExp(same, again);
    return same - different;
  };
  const floor = (k: number) => c.different.mean + c.different.sd * (k === 1 ? 0 : Math.sqrt(2 * Math.log(k)) * 0.7);
  const x = Math.max(s, floor(n));
  let value: number;
  if (pair !== null) { const y = Math.min(Math.max(pair, floor(m)), x); value = ratio(x, y) - (x - s) / c.different.sd - (y - pair) / c.different.sd; }
  else value = ratio(x, null) - (x - s) / c.different.sd;
  return clip(value, APPEARANCE_RANGE[0], APPEARANCE_RANGE[1]);
}

export function individualShare(s: number, c: Calibration, n = 1): number {
  const z = (s - c.instance.mean) / c.instance.sd;
  const a = Math.log(INSTANCE_SHARE) - 0.5 * z * z - Math.log(c.instance.sd);
  const b = Math.log(1 - INSTANCE_SHARE) + logBestOf(s, Math.max(1, n), c.category.mean, c.category.sd);
  return 1 / (1 + Math.exp(Math.min(50, b - a)));
}

function resemblance(s: number, c: Calibration): string {
  if (s >= c.instance.mean - c.instance.sd) return "looks just like";
  if (s >= c.category.mean + 1.5 * c.category.sd) return "closely resembles";
  if (s >= c.category.mean + 0.5 * c.category.sd) return "resembles";
  return "slightly resembles";
}

const softmax = (xs: number[]) => { const m = Math.max(...xs); const e = xs.map((x) => Math.exp(x - m)); const t = e.reduce((a, b) => a + b, 0); return e.map((x) => x / t); };

// Naming (knowledge.py): the same words name the same category; quoted unless the teacher gave an article.
const pluralLooking = (s: string) => s.endsWith("s") && !s.endsWith("ss");
export function phrase(label: string, spoken?: string | null): string {
  if (spoken) return spoken;
  const name = label.trim();
  return /^(the|a|an|some)\s/i.test(name) || pluralLooking(name) ? name : `“${name}”`;
}
export function plural(word: string): string { return word.endsWith("s") ? word : word + (/(x|ch|sh)$/.test(word) ? "es" : "s"); }
export function kindsOf(label: string, said?: string | null): string {
  if (said && /^(a|an)$/i.test(said.split(" ")[0])) return plural(label);
  if (said || pluralLooking(label.trim())) return label;
  return `“${label.trim()}”`;
}
export function conceptName(label: string): { key: string; name: string } {
  const name = label.split(/\s+/).filter(Boolean).join(" ").replace(/^(a|an|the|some)\s+/i, "");
  const words = name.toLowerCase().split(" ");
  const last = words[words.length - 1] ?? "";
  if (last.length >= 4 && last.endsWith("s") && !last.endsWith("ss")) words[words.length - 1] = last.slice(0, -1);
  return { key: "concept:" + words.join(" "), name };
}
export function spokenWith(text: string, label: string): string | null {
  const m = new RegExp(`\\b(a|an|some)\\s+${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").exec(text);
  return m ? `${m[1].toLowerCase()} ${label}` : null;
}

type Bank = { rows: { id: string; instance: string; concepts: Set<string>; placeID: string | null; asset: string | null; taughtAs: string[] }[]; X: number[][]; members: Map<string, number[]> };

function makeBank(rows: Bank["rows"], features: number[][]): Bank {
  const members = new Map<string, number[]>();
  rows.forEach((r, i) => { for (const c of [...r.concepts].sort()) { if (!members.has(c)) members.set(c, []); members.get(c)!.push(i); } });
  return { rows, X: features.map(normalize), members };
}

/** What recognition may use, rebuilt whenever memory changes. */
export class Snapshot {
  memory: Memory;
  banks = new Map<string, Bank>();
  calibration = new Map<string, Calibration>();
  /** Per encoder and category: how alike that category's individuals are (mugs look more alike than toys). */
  kinds = new Map<string, Map<string, Spread>>();
  counters = new Map<string, Bank>();
  identity = new Map<string, Bank>();
  conceptCounts = new Map<string, number>();
  cueCounts = new Map<string, Map<string, number>>();
  cueTotals = new Map<string, number>();
  cueValues = new Map<string, Set<string>>();
  scenes: { concepts: Set<string>; scene: number[]; encoder: string }[] = [];
  total = 0;

  constructor(memory: Memory, priors: Record<string, Calibration> = {}) {
    this.memory = memory;
    const per = new Map<string, [Bank["rows"], number[][]]>();
    for (const x of memory.examples) {
      const ind = memory.individuals[x.instance];
      if (x.excluded || !x.features?.length || !ind) continue;
      if (!per.has(x.encoder)) per.set(x.encoder, [[], []]);
      per.get(x.encoder)![0].push({ id: x.id, instance: x.instance, concepts: new Set(ind.concepts), placeID: x.place_id ?? null, asset: x.asset ?? null, taughtAs: [] });
      per.get(x.encoder)![1].push(x.features);
    }
    for (const [enc, [rows, f]] of per) {
      if (new Set(f.map((v) => v.length)).size !== 1) continue;
      const bank = makeBank(rows, f);
      this.banks.set(enc, bank);
      const cal = calibrate(bank, priors[enc] ?? DINOV2);
      this.calibration.set(enc, cal);
      this.kinds.set(enc, kindSpreads(bank, cal));
    }
    const counterRows = new Map<string, [Bank["rows"], number[][]]>();
    const identityRows = new Map<string, [Bank["rows"], number[][]]>();
    const push = (m: typeof counterRows, k: string, r: Bank["rows"][number], f: number[]) => { if (!m.has(k)) m.set(k, [[], []]); m.get(k)![0].push(r); m.get(k)![1].push(f); };
    for (const s of memory.sightings) {
      if (s.withdrawn) continue;
      if (s.rejected_instance_id && s.features && s.encoder) push(identityRows, s.encoder + "\u0001" + s.rejected_instance_id, { id: s.id, instance: s.id, concepts: new Set(), placeID: null, asset: s.asset ?? null, taughtAs: [] }, s.features);
      if (s.negative_for.length && s.features && s.encoder) push(counterRows, s.encoder, { id: s.id, instance: s.id, concepts: new Set(s.negative_for), placeID: null, asset: s.asset ?? null, taughtAs: [...new Set(s.concepts)].sort() }, s.features);
      // A confirmation that repeated a taught view is a passed test, not evidence about where things are.
      if (!s.concepts.length || s.basis === "confirmed") continue;
      const expanded = new Set(s.concepts);
      this.total += 1;
      for (const c of expanded) this.conceptCounts.set(c, (this.conceptCounts.get(c) ?? 0) + 1);
      const cues: [string, string][] = [];
      if (s.place_id) { cues.push(["place", s.place_id]); for (const k of this.placeConcepts(s.place_id)) cues.push(["kind", k]); }
      for (const [kind, value] of cues) {
        const key = kind + "\u0001" + value;
        this.cueTotals.set(key, (this.cueTotals.get(key) ?? 0) + 1);
        if (!this.cueValues.has(kind)) this.cueValues.set(kind, new Set());
        this.cueValues.get(kind)!.add(value);
        if (!this.cueCounts.has(key)) this.cueCounts.set(key, new Map());
        for (const c of expanded) this.cueCounts.get(key)!.set(c, (this.cueCounts.get(key)!.get(c) ?? 0) + 1);
      }
      if (s.scene && s.scene_encoder && s.bbox && s.bbox.length === 4 && s.bbox[2] * s.bbox[3] < SCENE_MAX_AREA) this.scenes.push({ concepts: expanded, scene: normalize(s.scene), encoder: s.scene_encoder });
    }
    for (const [k, [r, f]] of counterRows) if (new Set(f.map((v) => v.length)).size === 1) this.counters.set(k, makeBank(r, f));
    for (const [k, [r, f]] of identityRows) if (new Set(f.map((v) => v.length)).size === 1) this.identity.set(k, makeBank(r, f));
  }

  calibrationFor(encoder: string, concept: string): Calibration | undefined {
    const c = this.calibration.get(encoder), k = this.kinds.get(encoder)?.get(concept);
    return c && k ? { ...c, category: k } : c;
  }

  label(id: string): string { const m = this.memory; return m.concepts[id]?.label ?? m.places[id]?.label ?? m.individuals[id]?.label ?? id; }
  phraseOf(id: string): string { return phrase(this.label(id), this.memory.concepts[id]?.phrase); }
  placeConcepts(id?: string | null): Set<string> { return new Set(id ? this.memory.places[id]?.kinds ?? [] : []); }

  cue(concept: string, kind: string, value: string): Cue {
    const key = kind + "\u0001" + value;
    const nC = this.conceptCounts.get(concept) ?? 0, nNot = this.total - nC;
    const hits = this.cueCounts.get(key)?.get(concept) ?? 0, hitsNot = (this.cueTotals.get(key) ?? 0) - hits;
    const values = new Set([...(this.cueValues.get(kind) ?? []), value]).size;
    let p = (hits + SMOOTHING) / (nC + SMOOTHING * values), q = (hitsNot + SMOOTHING) / (nNot + SMOOTHING * values);
    if (!hits && !hitsNot) { p = 1; q = 1; }
    const label = this.label(value);
    return { kind, value, label, phrase: kind === "kind" ? this.phraseOf(value) : label, logLR: clip(Math.log(p / q), -CUE_LIMIT, CUE_LIMIT), seen: hits, of: nC, used: false };
  }

  sceneCue(concept: string, scene: number[], encoder?: string | null): Cue | null {
    const v = normalize(scene);
    let mine = 0, theirs = 0, nMine = 0, nTheirs = 0;
    for (const e of this.scenes) {
      if (e.encoder !== encoder || e.scene.length !== v.length) continue;
      const match = 1 / (1 + Math.exp(-(dot(v, e.scene) - SCENE_MATCH) / SCENE_SOFTNESS));
      if (e.concepts.has(concept)) { mine += match; nMine++; } else { theirs += match; nTheirs++; }
    }
    if (mine + theirs < 0.5) return null;
    const ratio = ((mine + SMOOTHING) / (nMine + 2 * SMOOTHING)) / ((theirs + SMOOTHING) / (nTheirs + 2 * SMOOTHING));
    return { kind: "scene", value: "surroundings", label: "these surroundings", phrase: "these surroundings", logLR: clip(Math.log(ratio), -CUE_LIMIT, CUE_LIMIT), seen: mine, of: nMine, used: false };
  }
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Similarities with the independent things behind them: each pair of individuals (or each individual, for its own views)
 * counts once however many views of it were taught, and the evidence weighs as many observations as independent things. */
class Samples {
  values: number[] = []; units: string[] = []; independent = new Set<string>();
  add(value: number, unit: string, things: string[]) { this.values.push(value); this.units.push(unit); for (const t of things) this.independent.add(t); }
  shrink(prior: Spread): Spread {
    const counts = new Map<string, number>();
    for (const u of this.units) counts.set(u, (counts.get(u) ?? 0) + 1);
    const w = this.units.map((u) => 1 / counts.get(u)!), total = w.reduce((a, b) => a + b, 0);
    const weight = Math.min(this.values.length, this.independent.size);
    const sampleMean = this.values.length ? this.values.reduce((a, x, i) => a + w[i] * x, 0) / total : 0;
    const mu = (PRIOR_WEIGHT * prior.mean + weight * sampleMean) / (PRIOR_WEIGHT + weight);
    const spread = this.values.length ? this.values.reduce((a, x, i) => a + w[i] * (x - mu) ** 2, 0) / total : 0;
    const variance = (PRIOR_WEIGHT * (prior.sd ** 2 + (prior.mean - mu) ** 2) + weight * spread) / (PRIOR_WEIGHT + weight);
    return { mean: mu, sd: Math.max(0.03, Math.sqrt(variance)) };
  }
}

function calibrate(bank: Bank, prior: Calibration): Calibration {
  const n = bank.rows.length;
  const samples = { instance: new Samples(), category: new Samples(), different: new Samples() };
  const kindKeys = bank.rows.map((r) => [...r.concepts].sort().join("+"));
  if (n > 1) {
    let pairs: [number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
    if (pairs.length > MAX_PAIRS) { const step = pairs.length / MAX_PAIRS; pairs = Array.from({ length: MAX_PAIRS }, (_, k) => pairs[Math.floor(k * step)]); }
    for (const [a, b] of pairs) {
      const value = dot(bank.X[a], bank.X[b]);
      const ra = bank.rows[a], rb = bank.rows[b];
      if (ra.instance === rb.instance) samples.instance.add(value, ra.instance, [ra.instance]);
      else if ([...ra.concepts].some((c) => rb.concepts.has(c))) samples.category.add(value, pairKey(ra.instance, rb.instance), [ra.instance, rb.instance]);
      else samples.different.add(value, pairKey(ra.instance, rb.instance), [pairKey(kindKeys[a], kindKeys[b])]);
    }
  }
  const out: Calibration = { instance: samples.instance.shrink(prior.instance), category: samples.category.shrink(prior.category), different: samples.different.shrink(prior.different) };
  out.category.mean = Math.min(out.category.mean, out.instance.mean - 0.05);
  out.different.mean = Math.min(out.different.mean, out.category.mean - 0.02);
  return out;
}

/** Each category's own spread of similarity between its individuals, shrunk toward the pooled one. */
function kindSpreads(bank: Bank, pooled: Calibration): Map<string, Spread> {
  const out = new Map<string, Spread>();
  for (const [c, mask] of bank.members) {
    const x = new Samples();
    mask.forEach((a, k) => { for (const b of mask.slice(k + 1)) { const ia = bank.rows[a].instance, ib = bank.rows[b].instance; if (ia !== ib) x.add(dot(bank.X[a], bank.X[b]), pairKey(ia, ib), [ia, ib]); } });
    if (!x.values.length) continue;
    const s = x.shrink(pooled.category);
    out.set(c, { mean: Math.max(Math.min(s.mean, pooled.instance.mean - 0.05), pooled.different.mean + 0.02), sd: s.sd });
  }
  return out;
}

/** Candidate categories for a region, with the evidence behind each. Never writes memory. */
export function recognize(snap: Snapshot, region: Region, context: ViewContext = {}, policy: Policy = POLICIES[0]): Recognition {
  const empty: Recognition = { decision: "novel", novel: 1, hypotheses: [], contraryContext: false, explanation: "I haven't been taught anything that looks like this yet.", calibration: null };
  const bank = snap.banks.get(region.encoder), cal = snap.calibration.get(region.encoder);
  if (!bank || !cal || !region.features.length || region.features.length !== bank.X[0].length) return empty;
  const candidates = [...bank.members.keys()].filter((c) => { const d = snap.memory.concepts[c]?.domains ?? []; return !d.includes("place") || d.includes("object"); });
  if (!candidates.length) return empty;
  const f = normalize(region.features);
  const sims = bank.X.map((x) => dot(x, f));
  const counters = snap.counters.get(region.encoder);
  const counterSims = counters && counters.X[0].length === f.length ? counters.X.map((x) => dot(x, f)) : null;
  const bbox = region.bbox?.length === 4 ? region.bbox : [0, 0, 1, 1];
  const surroundings = bbox[2] * bbox[3] < SCENE_MAX_AREA;
  const place = context.placeID ?? null;
  const placeConcepts = [...snap.placeConcepts(place)].sort();
  const sameView = cal.instance.mean - 2 * cal.instance.sd;
  const hs: Hypothesis[] = [];
  for (const c of candidates) {
    const mask = bank.members.get(c)!;
    let i1 = mask[0];
    for (const i of mask) if (sims[i] > sims[i1]) i1 = i;
    const s1 = sims[i1], nearest = bank.rows[i1];
    const members = new Set(mask.map((i) => bank.rows[i].instance)).size;
    // The nearest view of another individual of the category: whether the category agrees.
    let s2: number | null = null;
    for (const i of mask) if (bank.rows[i].instance !== nearest.instance && (s2 === null || sims[i] > s2)) s2 = sims[i];
    const appearance = appearanceLogLR(s1, snap.calibrationFor(region.encoder, c) ?? cal, members, true, s2);
    const floor = cal.category.mean + 0.5 * cal.category.sd;
    const individuals = new Set(mask.filter((i) => sims[i] >= floor).map((i) => bank.rows[i].instance)).size;
    const share = individualShare(s1, cal, members);
    const matches: string[] = [];
    if (share >= 0.5) {
      for (const index of [i1, ...mask.filter((i) => sims[i] >= sameView)]) {
        const inst = bank.rows[index].instance;
        if (matches.includes(inst)) continue;
        const rejected = snap.identity.get(region.encoder + "\u0001" + inst);
        if (rejected && rejected.X[0].length === f.length && rejected.X.some((x) => dot(x, f) >= sameView)) continue;
        matches.push(inst);
      }
    }
    const identityState = share >= 0.5 ? (!matches.includes(nearest.instance) ? "rejected" : matches.length > 1 ? "ambiguous" : "candidate") : "unknown";
    let counter: Hypothesis["counter"] = null;
    const against = counters?.members.get(c);
    if (counters && counterSims && against?.length) {
      let j = against[0];
      for (const i of against) if (counterSims[i] > counterSims[j]) j = i;
      const sn = counterSims[j];
      const elsewhere = counters.rows[j].taughtAs.filter((t) => candidates.includes(t));
      const informative = sn >= sameView || !elsewhere.length;
      counter = { similarity: sn, logLR: informative ? -Math.min(5, logAddExp(0, (sn - s1) / COUNTER_TEMPERATURE)) : 0, taughtAs: counters.rows[j].taughtAs.map((t) => snap.label(t)) };
    }
    const where: Cue[] = [];
    if (place) { where.push(snap.cue(c, "place", place)); for (const k of placeConcepts) where.push(snap.cue(c, "kind", k)); }
    if (surroundings && context.scene && snap.scenes.length) { const t = snap.sceneCue(c, context.scene, context.sceneEncoder); if (t) where.push(t); }
    const firstHere = !!place && (snap.conceptCounts.get(c) ?? 0) > 0 && !where.some((t) => (t.kind === "place" || t.kind === "kind") && t.seen > 0);
    const ownName = place ? conceptName(snap.label(place)).key : null;
    const here = where.find((t) => t.kind === "kind" && t.value !== ownName)?.phrase ?? (place ? snap.label(place) : null);
    let strongest = -1;
    where.forEach((t, i) => { if (strongest < 0 || Math.abs(t.logLR) > Math.abs(where[strongest].logLR)) strongest = i; });
    where.forEach((t, i) => { t.used = i === strongest; });
    const contextLogLR = clip(strongest >= 0 ? where[strongest].logLR : 0, -CONTEXT_LIMIT, CONTEXT_LIMIT);
    hs.push({
      conceptID: c, label: snap.label(c), phrase: snap.phraseOf(c), kinds: kindsOf(snap.label(c), snap.memory.concepts[c]?.phrase),
      instanceID: nearest.instance, sameIndividual: share, identityState, similarity: s1, appearanceLogLR: appearance,
      words: resemblance(s1, cal), individuals, nearestExample: nearest.id, nearestAsset: nearest.asset,
      nearestPlace: nearest.placeID ? snap.label(nearest.placeID) : null, counter,
      context: where.filter((t) => Math.abs(t.logLR) > 1e-6), contextLogLR, firstHere, firstHereLabel: firstHere ? here : null,
      probability: 0, byAppearance: 0, score: 0, appearanceScore: 0,
    });
  }
  const totalIndividuals = new Set(bank.rows.map((r) => r.instance)).size;
  const pNew = Math.max(MIN_NEW, NEW_CONCENTRATION / (totalIndividuals + NEW_CONCENTRATION));
  const prior = Math.log((1 - pNew) / hs.length);
  for (const h of hs) {
    const counter = h.counter?.logLR ?? 0;
    h.score = prior + h.appearanceLogLR + counter + h.contextLogLR;
    h.appearanceScore = prior + h.appearanceLogLR + counter;
  }
  const post = softmax([...hs.map((h) => h.score), Math.log(pNew)]);
  const byApp = softmax([...hs.map((h) => h.appearanceScore), Math.log(pNew)]);
  hs.forEach((h, i) => { h.probability = post[i]; h.byAppearance = byApp[i]; });
  const ordered = hs.map((h, i) => [h, i] as const).sort((a, b) => b[0].probability - a[0].probability || a[1] - b[1]).map(([h]) => h);
  const novel = post[post.length - 1];
  const top = ordered[0], second = ordered[1];
  const p2 = second?.probability ?? 0;
  let appTop = 0;
  ordered.forEach((h, i) => { if (h.byAppearance > ordered[appTop].byAppearance) appTop = i; });
  const confident = top.probability >= policy.known && top.probability - p2 >= policy.knownMargin && top.similarity >= cal.category.mean;
  let decision: Decision;
  if (second && Math.min(top.probability, p2) >= AMBIGUOUS && novel < 0.6 && top.probability - p2 < AMBIGUOUS_GAP) decision = "ambiguous";
  else if (novel >= top.probability) decision = top.probability >= SIMILAR ? "similar" : "novel";
  else if (confident) decision = "known";
  else if (second && p2 >= AMBIGUOUS && top.probability - p2 < AMBIGUOUS_GAP) decision = "ambiguous";
  else decision = "tentative";
  const conflict = appTop !== 0 && Math.min(ordered[appTop].probability, top.probability) >= SIMILAR && decision !== "known";
  if (conflict) decision = "ambiguous";
  const contrary = (top.contextLogLR <= CONTRARY || top.firstHere) && top.similarity < sameView;
  if (decision === "known" && contrary) decision = "tentative";
  const result: Recognition = { decision, novel, hypotheses: ordered.slice(0, 4), contraryContext: contrary, explanation: "", calibration: cal };
  result.explanation = explain(result, conflict ? ordered[appTop] : null);
  return result;
}

function explain(r: Recognition, rival: Hypothesis | null): string {
  const top = r.hypotheses[0];
  if (!top) return "I haven't been taught anything that looks like this yet.";
  const many = top.kinds;
  if (r.decision === "novel") return `It doesn't look like anything you've shown me. The closest is ${top.phrase}, which it only ${top.words.replace("looks just like", "resembles")}.`;
  let s: string[] = [];
  if (top.individuals >= 2) s.push(`It ${top.words} ${top.individuals} of the ${many} you've shown me.`);
  else if (top.nearestPlace) s.push(`It ${top.words} the ${top.label} you showed me in ${top.nearestPlace}.`);
  else s.push(`It ${top.words} the ${top.label} you showed me.`);
  for (const t of top.context.filter((t) => t.used)) {
    const where = t.kind === "scene" ? "surroundings like these" : t.phrase;
    if (t.kind === "scene") s.push(t.logLR > 0 ? `These surroundings look like where I've seen ${many} before.` : `These surroundings don't look like where I've seen ${many}.`);
    else if (t.logLR > 0) s.push(`I've seen ${many} in ${where} before.`);
    else if (t.seen === 0 && t.of) s.push(`I've never seen ${many} in ${where}, where I have seen other things.`);
  }
  s = s.slice(0, 3);
  if (r.contraryContext && top.firstHere && top.firstHereLabel) s.push(`I haven't seen ${many} in ${top.firstHereLabel} before, so I'm checking.`);
  if (top.counter && top.counter.logLR < -0.5) s.push(`But something very like it was ${top.counter.taughtAs.join(" or ") || "something else"}, not ${top.phrase}, when you corrected me.`);
  const hs = r.hypotheses;
  if (rival) s.push(`Its appearance is closer to ${rival.phrase}, but where it is suggests ${top.phrase}.`);
  else if (r.decision === "ambiguous" && hs.length > 1) s.push(`It could also be ${hs[1].phrase}.`);
  else if (r.decision === "similar") s.push("It also looks different enough that it might be something else.");
  const lead = { known: `This is ${top.phrase}.`, tentative: `I think this may be ${top.phrase}.`, ambiguous: hs.length > 1 ? `I'm not sure whether this is ${top.phrase} or ${hs[1].phrase}.` : `I'm not sure this is ${top.phrase}.`, similar: `This might be the same kind of thing as ${top.phrase}.`, novel: "" }[r.decision];
  return [lead, ...s].join(" ");
}

// ---- Teaching and the loop -------------------------------------------------------------------

export type Question = { mode: "name" | "confirm" | "choose" | "sameKind" | "identity"; text: string; proposed: string[] };
export function questionFor(r: Recognition): Question | null {
  const hs = r.hypotheses;
  switch (r.decision) {
    case "known": return null;
    case "novel": return { mode: "name", text: "What is this?", proposed: [] };
    case "similar": return { mode: "sameKind", text: `Is this the same kind of thing as ${hs[0].phrase}?`, proposed: [hs[0].conceptID] };
    default:
      if (r.decision === "ambiguous" && hs.length > 1) return { mode: "choose", text: `Is this ${hs[0].phrase} or ${hs[1].phrase}?`, proposed: [hs[0].conceptID, hs[1].conceptID] };
      return { mode: "confirm", text: `Is this ${hs[0].phrase}?`, proposed: [hs[0].conceptID] };
  }
}

export type View = { id: string; features: number[]; encoder: string; bbox: number[]; placeID: string | null; asset: string | null; scene?: number[] | null };
export type Outcome = "namedCorrectly" | "confidentError" | "askedRightFirst" | "askedRightSecond" | "askedWithoutIt" | "newAndAsked";

export function judge(decision: Decision, top: string | null, second: string | null, truth: string, known: boolean): Outcome {
  if (!known) return decision === "known" ? "confidentError" : "newAndAsked";
  if (decision === "known") return top === truth ? "namedCorrectly" : "confidentError";
  if (top === truth) return "askedRightFirst";
  if (second === truth) return "askedRightSecond";
  return "askedWithoutIt";
}

let counter = 0;
const uid = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Memory plus the deployed policy. Teaching appends; nothing earlier is edited. */
export class Learner {
  memory: Memory = { concepts: {}, individuals: {}, places: {}, examples: [], sightings: [] };
  policy: Policy = POLICIES[0];
  priors: Record<string, Calibration>;
  private cached: Snapshot | null = null;
  constructor(priors: Record<string, Calibration> = {}) { this.priors = priors; }

  get snapshot(): Snapshot { return (this.cached ??= new Snapshot(this.memory, this.priors)); }
  recognize(v: View): Recognition { return recognize(this.snapshot, { features: v.features, encoder: v.encoder, bbox: v.bbox }, { placeID: v.placeID, scene: v.scene, sceneEncoder: v.encoder }, this.policy); }

  place(label: string, kind?: string): Place {
    const existing = Object.values(this.memory.places).find((p) => p.label.toLowerCase() === label.toLowerCase());
    if (existing) return existing;
    const own = conceptName(label), ids = [own.key];
    this.concept(own.key, own.name, "place", null);
    if (kind) { const k = conceptName(kind); this.concept(k.key, k.name, "place", spokenWith(kind, k.name)); ids.push(k.key); }
    const p = { id: uid(), label: label.trim(), kinds: ids };
    this.memory.places[p.id] = p;
    this.cached = null;
    return p;
  }

  private concept(id: string, label: string, domain: string, said: string | null) {
    const c = this.memory.concepts[id] ?? { id, label, phrase: said, domains: [] };
    if (!c.domains.includes(domain)) c.domains.push(domain);
    c.phrase ??= said;
    this.memory.concepts[id] = c;
  }

  /** A name (possibly correcting what was proposed). `before` is what the learner thought.
   * Agreeing with a view that looks just like one already taught of that category (as alike as two views of one thing)
   * is reinforcement, not new information: it is kept as a passed test, with no new example or individual. */
  teach(v: View, text: string, before: Recognition, q: Question | null, chosen?: string): Sighting {
    const label = chosen ? this.memory.concepts[chosen].label : text.replace(/^(no|yes)\b[\s,.—–-]*/i, "").replace(/^(it'?s|it is|that'?s|this is)\s+/i, "").replace(/[.!?]+$/, "").trim();
    const named = conceptName(label);
    const assessment = { decision: before.decision, top: before.hypotheses[0]?.conceptID ?? null, second: before.hypotheses[1]?.conceptID ?? null, probability: before.hypotheses[0]?.probability ?? 0 };
    const top = before.hypotheses[0], cal = before.calibration;
    if (top && cal && top.conceptID === named.key && (q === null || q.mode === "confirm") && top.similarity >= cal.instance.mean - 2 * cal.instance.sd
      && this.memory.individuals[top.instanceID]?.concepts.includes(named.key)) {
      const s: Sighting = { id: uid(), observation_id: v.id, concepts: [named.key], negative_for: [], place_id: v.placeID, bbox: v.bbox, features: v.features, encoder: v.encoder,
        basis: "confirmed", entity_id: top.instanceID, asset: v.asset, before: assessment };
      this.memory.sightings.push(s);
      return s;
    }
    this.concept(named.key, named.name, "object", chosen ? null : spokenWith(text, named.name));
    const ind: Individual = { id: uid(), label: named.name, concepts: [named.key] };
    this.memory.individuals[ind.id] = ind;
    this.memory.examples.push({ id: uid(), instance: ind.id, features: v.features, encoder: v.encoder, place_id: v.placeID, asset: v.asset });
    const s: Sighting = {
      id: uid(), observation_id: v.id, concepts: [named.key], negative_for: (q?.proposed ?? []).filter((c) => c !== named.key),
      place_id: v.placeID, bbox: v.bbox, features: v.features, encoder: v.encoder, scene: v.scene ?? null, scene_encoder: v.scene ? v.encoder : null,
      basis: "taught", entity_id: ind.id, asset: v.asset, before: assessment,
    };
    this.memory.sightings.push(s);
    this.cached = null;
    return s;
  }

  /** Test half of every teaching: what was thought before each reply, judged by the reply. */
  trials(): { outcome: Outcome; familiar: boolean; asset: string | null }[] {
    const seen = new Set<string>(); const out: { outcome: Outcome; familiar: boolean; asset: string | null }[] = [];
    for (const s of this.memory.sightings) {
      if ((s.basis !== "taught" && s.basis !== "confirmed") || !s.before || !s.concepts.length) continue;
      const truth = s.concepts[0], known = seen.has(truth);
      out.push({ outcome: judge(s.before.decision, s.before.top, s.before.second, truth, known), familiar: known, asset: s.asset ?? null });
      seen.add(truth);
    }
    return out;
  }
}

export type Tally = Record<Outcome, number>;
const emptyTally = (): Tally => ({ namedCorrectly: 0, confidentError: 0, askedRightFirst: 0, askedRightSecond: 0, askedWithoutIt: 0, newAndAsked: 0 });

/** Leave-individuals-out validation of every candidate policy, and the regression gate. */
export function validate(memory: Memory, deployed: Policy, priors: Record<string, Calibration> = {}, folds = 5) {
  const taught = memory.sightings.filter((s) => !s.withdrawn && s.basis === "taught" && s.features && s.entity_id);
  const individuals = [...new Set(taught.map((s) => s.entity_id!))].sort();
  const kinds = new Set(taught.flatMap((s) => s.concepts));
  if (taught.length < 12 || kinds.size < 2 || individuals.length < 3) return null;
  const k = Math.min(folds, individuals.length);
  const fold = new Map(individuals.map((id, i) => [id, i % k]));
  const results: Record<string, Tally> = Object.fromEntries(POLICIES.map((p) => [p.name, emptyTally()]));
  for (let f = 0; f < k; f++) {
    const out = new Set(individuals.filter((id) => fold.get(id) === f));
    const held = new Set(taught.filter((s) => out.has(s.entity_id!)).map((s) => s.observation_id));
    const train: Memory = {
      ...memory, examples: memory.examples.filter((x) => !out.has(x.instance) && !x.excluded),
      sightings: memory.sightings.filter((s) => !held.has(s.observation_id)),
      individuals: Object.fromEntries(Object.entries(memory.individuals).filter(([id]) => !out.has(id))),
    };
    const trained = new Set(Object.values(train.individuals).flatMap((i) => i.concepts));
    const snap = new Snapshot(train, priors);
    for (const s of taught) {
      if (!out.has(s.entity_id!)) continue;
      for (const p of POLICIES) {
        const r = recognize(snap, { features: s.features!, encoder: s.encoder!, bbox: s.bbox ?? undefined }, { placeID: s.place_id, scene: s.scene, sceneEncoder: s.scene_encoder }, p);
        results[p.name][judge(r.decision, r.hypotheses[0]?.conceptID ?? null, r.hypotheses[1]?.conceptID ?? null, s.concepts[0], trained.has(s.concepts[0]))] += 1;
      }
    }
  }
  let best = deployed.name, reason = `Kept ${deployed.name}: no candidate named more held-out views without adding confident errors.`;
  for (const p of POLICIES) {
    if (p.name === best) continue;
    const t = results[p.name], b = results[best];
    const fewer = t.confidentError < b.confidentError && t.namedCorrectly + 2 >= b.namedCorrectly;
    const more = t.confidentError <= b.confidentError && t.namedCorrectly >= b.namedCorrectly + 2;
    if (fewer || more) {
      reason = fewer ? `${p.name} made ${t.confidentError} confident errors on held-out individuals versus ${b.confidentError} for ${best}.`
        : `${p.name} named ${t.namedCorrectly} held-out views correctly versus ${b.namedCorrectly} for ${best}, with no more confident errors.`;
      best = p.name;
    }
  }
  return { views: taught.length, individuals: individuals.length, kinds: kinds.size, folds: k, results, chosen: best, reason };
}
