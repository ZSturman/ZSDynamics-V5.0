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

test("the guided demo names familiar photos and makes no confident errors, even when the teacher confirms everything", () => {
  const { learner, outcomes } = replay();
  const familiar = outcomes.filter((o) => o.known);
  const named = familiar.filter((o) => o.decision === "known" && o.right).length;
  const wrong = outcomes.filter((o) => o.decision === "known" && !o.right).length;
  console.log(`named ${named}/${familiar.length} familiar, ${wrong} confident errors`,
    outcomes.map((o) => `${o.id}:${o.decision}${o.right ? "" : "✗"}`).join(" "));
  // Before December 2026, confirming recognized photos made the first electric kettle (never taught) a
  // mug. Evidence now counts independent things, asks whether the whole category agrees, and allows for
  // related kinds; the cost is a few more questions (27 → 24 named).
  assert.equal(wrong, 0, `${wrong} confident errors`);
  assert.ok(named >= 22, `named ${named}`);

  const run = validate(learner.memory, learner.policy);
  assert.ok(run);
  // Confirming a photo that looks as alike as two views of one thing is reinforcement: a passed test, no new individual.
  const reinforced = learner.memory.sightings.filter((x) => x.basis === "confirmed").length;
  assert.ok(reinforced <= 3, `${reinforced} reinforced`);
  assert.equal(run.individuals, 36 - reinforced);
  assert.equal(learner.trials().length, 36);
  console.log("validation", JSON.stringify(run.results), run.reason);
});
