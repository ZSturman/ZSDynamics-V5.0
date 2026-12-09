"use client";

import { useDemoAnalytics } from "@/lib/use-demo-analytics";
import {
  Learner, POLICIES, conceptName, questionFor, validate,
  type Decision, type Question, type Recognition, type View,
} from "@/lib/grounded-memory/learner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Sample = { id: string; truth: string; box: number[]; artist: string; license: string; licenseUrl: string; page: string; features: number[] };
type Samples = { encoder: string; taught: string[]; untaught: string[]; samples: Sample[] };
type Current = { view: View; recognition: Recognition; question: Question | null; image: string; box: number[]; sample?: Sample };
type Run = NonNullable<ReturnType<typeof validate>>;

const BASE = "/grounded-memory/demo";
const MODEL = "onnx-community/dinov2-small-ONNX";
const TRANSFORMERS = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5";

const badge: Record<Decision, [string, string]> = {
  known: ["Recognized", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  tentative: ["Checking", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
  ambiguous: ["Two possibilities", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
  similar: ["Looks similar", "bg-violet-500/15 text-violet-700 dark:text-violet-300"],
  novel: ["New to me", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
};

const outcomeLabels = {
  namedCorrectly: "Named correctly without asking",
  askedRightFirst: "Asked, with the right kind first",
  askedRightSecond: "Asked, with the right kind second",
  askedWithoutIt: "Asked, right kind not offered",
  confidentError: "Named wrongly without asking",
  newAndAsked: "Something new, and it asked",
} as const;

/** DINOv2-small in the browser (the same quantized model the sample features came from). */
type Encoder = (canvas: HTMLCanvasElement) => Promise<number[]>;
async function loadEncoder(onProgress: (text: string) => void): Promise<Encoder> {
  const t = await import(/* webpackIgnore: true */ TRANSFORMERS);
  const seen: Record<string, number> = {};
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === "progress" && p.file && p.total) {
      seen[p.file] = (p.loaded ?? 0) / p.total;
      const values = Object.values(seen);
      onProgress(`Downloading the model… ${Math.round((100 * values.reduce((a, b) => a + b, 0)) / values.length)}%`);
    }
  };
  const processor = await t.AutoProcessor.from_pretrained(MODEL, { progress_callback });
  const model = await t.AutoModel.from_pretrained(MODEL, { dtype: "q8", progress_callback });
  return async (canvas) => {
    const image = await t.RawImage.fromCanvas(canvas);
    const hidden = (await model(await processor(image))).last_hidden_state;
    const cls = Array.from(hidden.data.slice(0, hidden.dims[2]) as Float32Array);
    const n = Math.hypot(...cls);
    return cls.map((v) => v / n);
  };
}

/** Crop a normalized box with the 8% margin the iPhone app uses. */
function cropCanvas(source: HTMLCanvasElement | HTMLImageElement, box: number[]): HTMLCanvasElement {
  const W = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const H = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const [x, y, w, h] = box, pad = 0.08;
  const L = Math.max(0, x - w * pad), T = Math.max(0, y - h * pad), R = Math.min(1, x + w * (1 + pad)), B = Math.min(1, y + h * (1 + pad));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round((R - L) * W));
  c.height = Math.max(1, Math.round((B - T) * H));
  c.getContext("2d")!.drawImage(source, L * W, T * H, (R - L) * W, (B - T) * H, 0, 0, c.width, c.height);
  return c;
}

export function GroundedMemoryDemo() {
  const demo = useDemoAnalytics("grounded-memory");
  const learner = useRef(new Learner());
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  const [data, setData] = useState<Samples | null>(null);
  const [next, setNext] = useState(0);
  const [current, setCurrent] = useState<Current | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [auto, setAuto] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [encoder, setEncoder] = useState<Encoder | null>(null);
  const [modelState, setModelState] = useState("");
  const [busy, setBusy] = useState(false);
  const thumbs = useRef(new Map<string, string>());
  const sinceValidation = useRef(0);
  const video = useRef<HTMLVideoElement>(null);
  const [cameraOn, setCameraOn] = useState(false);

  useEffect(() => {
    fetch(`${BASE}/samples.json`).then((r) => r.json()).then(setData).catch(() => setNotice("The sample photos could not be loaded."));
  }, []);

  const kinds = useMemo(() => (data ? [...data.taught, ...data.untaught] : []), [data]);

  const assess = useCallback((view: View, image: string, box: number[], sample?: Sample) => {
    const recognition = learner.current.recognize(view);
    setCurrent({ view, recognition, question: questionFor(recognition), image, box, sample });
    setNaming(false);
    setName("");
  }, []);

  const showSample = useCallback((index: number) => {
    if (!data || index >= data.samples.length) return;
    const s = data.samples[index];
    thumbs.current.set(s.id, `${BASE}/photos/${s.id}.webp`);
    assess({ id: `${s.id}-${index}`, features: s.features, encoder: data.encoder, bbox: s.box, placeID: null, asset: s.id }, `${BASE}/photos/${s.id}.webp`, s.box, s);
    setNext(index + 1);
  }, [assess, data]);

  useEffect(() => { if (data && !current && next === 0) showSample(0); }, [data, current, next, showSample]);

  const runValidation = useCallback(() => {
    const run = validate(learner.current.memory, learner.current.policy);
    sinceValidation.current = 0;
    if (!run) { setNotice("Validation needs at least 12 taught views of 2 kinds."); return; }
    setRuns((r) => [...r, run]);
    const chosen = POLICIES.find((p) => p.name === run.chosen)!;
    if (chosen.name !== learner.current.policy.name) learner.current.policy = chosen;
    demo.complete();
    bump();
  }, [demo]);

  /** The teacher's reply. Every reply is scored against what the learner said first. */
  const reply = useCallback((answer: string, chosen?: string) => {
    if (!current) return;
    demo.start();
    const label = answer.trim();
    if (!label && !chosen) return;
    const sighting = learner.current.teach(current.view, label, current.recognition, current.question, chosen);
    if (current.view.asset && !thumbs.current.has(current.view.asset)) thumbs.current.set(current.view.asset, current.image);
    const taught = chosen ? learner.current.memory.concepts[chosen].label : conceptName(label).name;
    const wrong = sighting.negative_for.map((c) => learner.current.memory.concepts[c]?.label).filter(Boolean);
    setNotice(sighting.basis === "confirmed"
      ? `Confirmed: ${taught}. It looks just like one I'd already been taught, so it counts as a passed test, not a new example.`
      : wrong.length ? `Corrected: ${taught}, not ${wrong.join(" or ")}. Kept as a counterexample; nothing earlier was changed.`
      : !current.question ? `Confirmed: ${taught}, added as a new example (it looks different enough from the ones I had).`
      : `Taught: ${taught}.`);
    sinceValidation.current += 1;
    if (sinceValidation.current >= 5 && learner.current.memory.sightings.length >= 12) runValidation();
    setCurrent(null);
    bump();
  }, [current, demo, runValidation]);

  const skip = () => { setCurrent(null); setNotice("Nothing was learned from that one."); };

  // A scripted teacher for "Play the rest": answers from the answer key with the same buttons.
  const answerFromKey = useCallback(() => {
    if (!current?.sample) return;
    const truth = conceptName(current.sample.truth).key;
    const q = current.question;
    if (q?.mode === "choose" && q.proposed.includes(truth)) reply("", truth);
    else reply(current.sample.truth);
  }, [current, reply]);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => {
      if (current?.sample) answerFromKey();
      else if (data && next < data.samples.length) showSample(next);
      else setAuto(false);
    }, current ? 900 : 350);
    return () => clearTimeout(timer);
  }, [auto, current, next, data, answerFromKey, showSample]);

  // ---- your own things ------------------------------------------------------------------------

  const ensureEncoder = async () => {
    if (encoder) return encoder;
    setModelState("Loading the model…");
    try {
      const e = await loadEncoder(setModelState);
      setEncoder(() => e);
      setModelState("Model ready. It runs in this tab; your photos are not uploaded.");
      return e;
    } catch {
      setModelState("The model could not be loaded in this browser. The sample photos still work.");
      return null;
    }
  };

  const measure = async (source: HTMLCanvasElement | HTMLImageElement, image: string, box = [0.2, 0.2, 0.6, 0.6]) => {
    const e = await ensureEncoder();
    if (!e || !data) return;
    setBusy(true);
    try {
      const features = await e(cropCanvas(source, box));
      const id = `yours-${Date.now()}`;
      thumbs.current.set(id, image);
      setNotice("");
      assess({ id, features, encoder: data.encoder, bbox: box, placeID: null, asset: id }, image, box);
      setAuto(false);
    } finally { setBusy(false); }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    await measure(img, url);
  };

  const startCamera = async () => {
    await ensureEncoder();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (video.current) { video.current.srcObject = stream; await video.current.play(); setCameraOn(true); }
    } catch { setModelState("Camera access was not available. Choose a photo instead."); }
  };

  const capture = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    await measure(c, c.toDataURL("image/jpeg", 0.8));
  };

  useEffect(() => () => {
    const stream = video.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
  }, []);

  // ---- derived ------------------------------------------------------------------------------

  const trials = learner.current.trials();
  const tally = trials.reduce((t, x) => ({ ...t, [x.outcome]: (t[x.outcome] ?? 0) + 1 }), {} as Record<string, number>);
  const familiar = trials.filter((t) => t.familiar);
  const curve = familiar.map((_, i) => {
    const w = familiar.slice(Math.max(0, i - 5), i + 1);
    return {
      first: w.filter((t) => t.outcome === "namedCorrectly" || t.outcome === "askedRightFirst").length / w.length,
      named: w.filter((t) => t.outcome === "namedCorrectly").length / w.length,
      error: familiar[i].outcome === "confidentError",
    };
  });
  const categories = Object.values(learner.current.memory.concepts).filter((c) => c.domains.includes("object")).map((c) => {
    const inds = Object.values(learner.current.memory.individuals).filter((i) => i.concepts.includes(c.id));
    const ids = new Set(inds.map((i) => i.id));
    const examples = learner.current.memory.examples.filter((x) => ids.has(x.instance));
    const confirmations = learner.current.memory.sightings.filter((x) => x.basis === "confirmed" && x.concepts.includes(c.id)).length;
    return { id: c.id, label: c.label, count: examples.length, confirmations, thumb: examples.at(-1)?.asset ?? null };
  }).filter((c) => c.count > 0);
  const lastRun = runs.at(-1);

  const r = current?.recognition;
  const q = current?.question;
  const hs = r?.hypotheses ?? [];
  const headline = q?.text ?? (hs[0] ? `This is ${hs[0].phrase}.` : "");

  return <div className="space-y-8">
    <section className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" aria-label="Teach the learner">
      <div className="space-y-3">
        {current ? <figure className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.image} alt={current.sample ? `Sample photo ${current.sample.id}` : "Your photo"} className="block w-full" />
            <div className="pointer-events-none absolute rounded-md border-2 border-primary" style={{ left: `${current.box[0] * 100}%`, top: `${current.box[1] * 100}%`, width: `${current.box[2] * 100}%`, height: `${current.box[3] * 100}%` }} />
          </div>
          {current.sample && <figcaption className="text-xs text-muted-foreground">
            Photo: {current.sample.artist}, <a className="underline" href={current.sample.licenseUrl}>{current.sample.license}</a>, via <a className="underline" href={current.sample.page}>Wikimedia Commons</a>. Resized.
          </figcaption>}
        </figure> : <div className="flex aspect-[4/3] items-center justify-center rounded-2xl border bg-muted text-sm text-muted-foreground">
          {data && next < data.samples.length ? <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" onClick={() => showSample(next)}>Next photo ({next + 1} of {data.samples.length})</button>
            : data ? "All sample photos shown. Try your own below." : "Loading sample photos…"}
        </div>}
        <div className="flex flex-wrap gap-2 text-sm">
          <button className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={!data || (next >= (data?.samples.length ?? 0) && !current)} onClick={() => { demo.start(); setAuto((a) => !a); }}>{auto ? "Pause" : "Play the rest with the answer key"}</button>
          <button className="rounded-lg border px-3 py-2" onClick={() => { learner.current = new Learner(); setRuns([]); setCurrent(null); setNext(0); setAuto(false); setNotice("Memory cleared."); demo.reset(); bump(); }}>Start over</button>
        </div>
      </div>

      <div className="space-y-4">
        {r && current ? <div className="space-y-3 rounded-2xl border bg-card p-5" aria-live="polite">
          <div className="flex items-center justify-between">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge[r.decision][1]}`}>{badge[r.decision][0]}</span>
            {hs[0] && <span className="text-xs tabular-nums text-muted-foreground">{Math.round(hs[0].probability * 100)}%</span>}
          </div>
          <h2 className="text-xl font-semibold">{headline}</h2>
          <p className="text-sm text-muted-foreground">{r.explanation.startsWith(headline) ? r.explanation.slice(headline.length).trim() : r.explanation}</p>
          {current.sample && <p className="text-xs text-muted-foreground">Answer key: {current.sample.truth}{data?.untaught.includes(current.sample.truth) ? " (one of the kinds the trial never teaches first)" : ""}</p>}
          <details className="text-sm">
            <summary className="cursor-pointer text-primary">How it weighed the evidence</summary>
            <div className="mt-2 space-y-2">
              {hs.map((h) => <div key={h.conceptID}>
                <div className="flex justify-between"><span className="font-medium">{h.label}</span><span className="tabular-nums">{Math.round(h.probability * 100)}%</span></div>
                <div className="h-1.5 rounded bg-muted"><div className="h-1.5 rounded bg-primary" style={{ width: `${h.probability * 100}%` }} /></div>
                <p className="text-xs text-muted-foreground">similarity {h.similarity.toFixed(2)} ({h.words}) · appearance {h.appearanceLogLR >= 0 ? "+" : ""}{h.appearanceLogLR.toFixed(1)}{h.counter && h.counter.logLR < -0.01 ? ` · counterexample ${h.counter.logLR.toFixed(1)}` : ""}</p>
              </div>)}
              <p className="text-xs text-muted-foreground">Something new: {Math.round(r.novel * 100)}%. Probabilities show how the evidence balances, not calibrated certainty.</p>
            </div>
          </details>
          {naming || q?.mode === "name" ? <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); reply(name); }}>
            <label htmlFor="gm-name" className="text-sm">{naming ? "What is it, then?" : "Its name"}</label>
            <div className="flex gap-2">
              <input id="gm-name" list="gm-kinds" className="min-w-0 flex-1 rounded-lg border bg-background p-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. a stapler" maxLength={60} autoComplete="off" />
              <datalist id="gm-kinds">{kinds.map((k) => <option key={k} value={k} />)}</datalist>
              <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-40" disabled={!name.trim()}>Teach</button>
            </div>
          </form> : <div className="flex flex-wrap gap-2">
            {q?.mode === "choose" ? <>
              {hs.slice(0, 2).map((h) => <button key={h.conceptID} className="rounded-lg border px-4 py-2" onClick={() => reply("", h.conceptID)}>{h.label}</button>)}
              <button className="rounded-lg border px-4 py-2" onClick={() => setNaming(true)}>Neither</button>
            </> : q ? <>
              <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" onClick={() => reply("", hs[0].conceptID)}>Yes</button>
              <button className="rounded-lg border px-4 py-2" onClick={() => setNaming(true)}>No</button>
            </> : <>
              <button className="rounded-lg border px-4 py-2" onClick={() => reply("", hs[0].conceptID)}>That&apos;s right</button>
              <button className="rounded-lg border px-4 py-2" onClick={() => setNaming(true)}>That&apos;s wrong</button>
            </>}
          </div>}
          <button className="text-sm underline" onClick={skip}>Not sure</button>
        </div> : <div className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">Show it a photo. It answers before you do, so every reply is also a test.</div>}
        <p role="status" className="text-sm">{notice}</p>
      </div>
    </section>

    <section className="space-y-3 rounded-2xl border bg-card p-5" aria-label="Teach it your own things">
      <h2 className="text-xl font-semibold">Teach it your own things</h2>
      <p className="text-sm text-muted-foreground">Loads DINOv2-small (24 MB, quantized) into this tab, the same encoder as the sample features. Photos stay in your browser. The centre of the frame is what it looks at. Memory is shared with the samples above, so you can teach it mugs from the samples and then show it yours.</p>
      <div className="flex flex-wrap gap-2 text-sm">
        <button className="rounded-lg border px-3 py-2" onClick={startCamera} disabled={busy}>Use camera</button>
        <label className="cursor-pointer rounded-lg border px-3 py-2">Choose a photo<input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} /></label>
        {cameraOn && <button className="rounded-lg bg-primary px-3 py-2 text-primary-foreground disabled:opacity-40" onClick={capture} disabled={busy}>{busy ? "Looking…" : "Capture"}</button>}
      </div>
      <div className={cameraOn ? "relative max-w-sm overflow-hidden rounded-xl border" : "hidden"}>
        <video ref={video} playsInline muted className="block w-full" />
        <div className="pointer-events-none absolute inset-[20%] rounded-md border-2 border-dashed border-white/90" />
      </div>
      {modelState && <p className="text-sm" role="status">{modelState}</p>}
    </section>

    <section className="space-y-4 rounded-2xl border bg-card p-5" aria-label="The learning loop">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">Test → teach → validate</h2>
        <button className="rounded-lg border px-3 py-2 text-sm" onClick={runValidation}>Validate now</button>
      </div>
      <p className="text-sm text-muted-foreground">Before each reply, the learner&apos;s answer is recorded and then scored by what you say. Every 5 teachings (once there are 12), it re-tests itself on held-out individuals and changes how sure it must be only if that names more without new confident mistakes.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <svg viewBox="0 0 300 120" className="w-full" role="img" aria-label={`Learning curve over ${familiar.length} views of kinds it had been taught`}>
            <line x1="0" y1="110" x2="300" y2="110" className="stroke-border" />
            <line x1="0" y1="10" x2="300" y2="10" className="stroke-border" strokeDasharray="3 3" />
            {curve.length > 1 && (["first", "named"] as const).map((k) => <polyline key={k} fill="none" strokeWidth="2.5" className={k === "first" ? "stroke-sky-500" : "stroke-emerald-500"}
              points={curve.map((p, i) => `${(i / (curve.length - 1)) * 300},${110 - p[k] * 100}`).join(" ")} />)}
            {curve.map((p, i) => p.error ? <text key={i} x={curve.length > 1 ? (i / (curve.length - 1)) * 300 : 0} y="118" className="fill-red-500 text-[10px]" textAnchor="middle">✕</text> : null)}
          </svg>
          <p className="flex flex-wrap gap-3 text-xs text-muted-foreground"><span className="text-sky-600 dark:text-sky-400">— first guess right</span><span className="text-emerald-600 dark:text-emerald-400">— named without asking</span><span className="text-red-500">✕ named wrongly</span></p>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          {(Object.keys(outcomeLabels) as (keyof typeof outcomeLabels)[]).map((k) => <div key={k} className="contents"><dt>{outcomeLabels[k]}</dt><dd className={`text-right tabular-nums ${k === "confidentError" && tally[k] ? "text-red-500" : ""}`}>{tally[k] ?? 0}</dd></div>)}
        </dl>
      </div>
      {lastRun && <div className="space-y-2 text-sm">
        <h3 className="font-medium">Held-out validation · {lastRun.views} views of {lastRun.individuals} individuals in {lastRun.kinds} kinds, {lastRun.folds} folds</h3>
        <div className="overflow-x-auto"><table className="w-full text-left tabular-nums">
          <thead><tr className="text-muted-foreground"><th className="pr-4 font-normal">Policy</th><th className="pr-4 font-normal">Named correctly</th><th className="pr-4 font-normal">Named wrongly</th><th className="font-normal">Asked, right first</th></tr></thead>
          <tbody>{POLICIES.map((p) => <tr key={p.name}><td className="pr-4">{p.name}{p.name === learner.current.policy.name ? " (deployed)" : ""}</td><td className="pr-4">{lastRun.results[p.name].namedCorrectly}</td><td className="pr-4">{lastRun.results[p.name].confidentError}</td><td>{lastRun.results[p.name].askedRightFirst}</td></tr>)}</tbody>
        </table></div>
        <p>{lastRun.reason}</p>
      </div>}
    </section>

    <section className="space-y-3" aria-label="What it knows">
      <h2 className="text-xl font-semibold">What it knows</h2>
      {categories.length ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {categories.map((c) => <li key={c.id} className="flex items-center gap-3 rounded-xl border p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.thumb && thumbs.current.get(c.thumb) ? <img src={thumbs.current.get(c.thumb)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <span className="h-12 w-12 shrink-0 rounded-lg bg-muted" />}
          <span className="min-w-0"><span className="block truncate font-medium">{c.label}</span><span className="text-xs text-muted-foreground">{c.count} example{c.count === 1 ? "" : "s"}{c.confirmations ? ` · ${c.confirmations} confirmed` : ""}</span></span>
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">Nothing yet. Nothing about these objects is built in.</p>}
    </section>
  </div>;
}
