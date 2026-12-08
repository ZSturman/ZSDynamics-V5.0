// Builds the Grounded Memory demo's sample photos and their DINOv2 features (the same quantized web
// model the page loads), so the guided demo needs no model download. Run from a directory with
// `npm i @huggingface/transformers@3.7.5`:
//   node build-samples.mjs <Grounded Memory repo> <portfolio public dir>
import { AutoModel, AutoProcessor, RawImage, env } from "@huggingface/transformers";
import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [repo, pub] = process.argv.slice(2);
env.cacheDir = "./cache";
const MODEL = "onnx-community/dinov2-small-ONNX";
const manifest = JSON.parse(readFileSync(join(repo, "docs/TEST_IMAGES.json"), "utf8"));
const c = manifest.scenarios.categories;
const longest = Math.max(...Object.values(c.order).map((v) => v.length));
const order = [];
for (let i = 0; i < longest; i++) for (const k of c.taught) if (c.order[k][i]) order.push(c.order[k][i]);
for (let i = 0; i < longest; i++) for (const k of c.untaught) if (c.order[k][i]) order.push(c.order[k][i]);
const processor = await AutoProcessor.from_pretrained(MODEL);
const model = await AutoModel.from_pretrained(MODEL, { dtype: "q8" });
const out = join(pub, "grounded-memory/demo");
mkdirSync(join(out, "photos"), { recursive: true });
const samples = [];
for (const id of order) {
  const m = manifest.images[id];
  const file = join(repo, "build/test-images", m.file);
  const img = sharp(file).rotate();
  const { width, height } = await img.metadata();
  const [x, y, w, h] = m.teacher.box;
  const pad = 0.08;
  const L = Math.max(0, x - w * pad), T = Math.max(0, y - h * pad), R = Math.min(1, x + w * (1 + pad)), B = Math.min(1, y + h * (1 + pad));
  const crop = await sharp(file).rotate().extract({ left: Math.round(L * width), top: Math.round(T * height), width: Math.round((R - L) * width), height: Math.round((B - T) * height) }).png().toBuffer();
  const raw = await RawImage.fromBlob(new Blob([crop]));
  const hidden = (await model(await processor(raw))).last_hidden_state;
  const cls = Array.from(hidden.data.slice(0, hidden.dims[2]));
  const n = Math.hypot(...cls);
  await sharp(file).rotate().resize({ width: 640, height: 640, fit: "inside" }).webp({ quality: 78 }).toFile(join(out, "photos", `${id}.webp`));
  // Commons sometimes repeats the author's name ("Unknown authorUnknown author").
  const half = m.artist.length / 2;
  const artist = Number.isInteger(half) && m.artist.slice(0, half) === m.artist.slice(half) ? m.artist.slice(0, half) : m.artist;
  samples.push({ id, truth: m.teacher.object, box: m.teacher.box, artist, license: m.license, licenseUrl: m.license_url, page: m.page,
    features: cls.map((v) => Math.round((v / n) * 1e5) / 1e5) });
  process.stdout.write(".");
}
writeFileSync(join(out, "samples.json"), JSON.stringify({ encoder: `${MODEL}:q8`, taught: c.taught, untaught: c.untaught, samples }));
console.log("\nwrote", samples.length, "samples");
