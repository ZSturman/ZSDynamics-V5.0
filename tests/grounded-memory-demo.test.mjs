import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { Learner, conceptName, questionFor, validate } from "../lib/grounded-memory/learner.ts";

const data = JSON.parse(readFileSync(new URL("../public/grounded-memory/demo/samples.json", import.meta.url)));

/** A teacher who answers every question and confirms what was recognized ("That's right"). */
function replay() {
  const learner = new Learner();
  const outcomes = [];
  for (const s of data.samples) {
    const view = { id: s.id, features: s.features, encoder: data.encoder, bbox: s.box, placeID: null, asset: s.id };
    const r = learner.recognize(view);
    const q = questionFor(r);
    const truth = conceptName(s.truth).key;
    const known = Object.values(learner.memory.individuals).some((i) => i.concepts.includes(truth));
    outcomes.push({ id: s.id, decision: r.decision, top: r.hypotheses[0]?.label, known, right: r.hypotheses[0]?.conceptID === truth });
    learner.teach(view, s.truth, r, q, q?.mode === "choose" && q.proposed.includes(truth) ? truth : undefined);
  }
  return { learner, outcomes };
}

test("the guided demo names familiar photos and errs only on a never-taught kind", () => {
  const { learner, outcomes } = replay();
  const familiar = outcomes.filter((o) => o.known);
  const named = familiar.filter((o) => o.decision === "known" && o.right).length;
  const wrong = outcomes.filter((o) => o.decision === "known" && !o.right).length;
  console.log(`named ${named}/${familiar.length} familiar, ${wrong} confident errors`,
    outcomes.map((o) => `${o.id}:${o.decision}${o.right ? "" : "✗"}`).join(" "));
  // Confirming recognized photos adds examples and shrinks the "something new" prior: the first
  // electric kettle (never taught) is then called a mug. Kept visible in the demo, not hidden.
  assert.ok(wrong <= 1, `${wrong} confident errors`);
  assert.ok(outcomes.filter((o) => o.decision === "known" && !o.right).every((o) => !o.known), "errors only on never-taught kinds");
  assert.ok(named >= 25, `named ${named}`);

  const run = validate(learner.memory, learner.policy);
  assert.ok(run);
  assert.equal(run.individuals, 36);
  console.log("validation", JSON.stringify(run.results), run.reason);
});
