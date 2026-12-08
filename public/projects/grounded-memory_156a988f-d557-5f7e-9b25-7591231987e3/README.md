# Grounded Memory

[Try the learner in your browser](/grounded-memory/demo) · [Public source and tests](https://github.com/ZSturman/grounded-memory-public)

What should a machine do when it sees something it was never taught? Grounded Memory is a research prototype for a future robot that learns by observing, asking and revising. Nothing about particular objects or places is built in. A person names things; the learner recognizes them again with stated uncertainty, asks when it is unsure, and keeps every correction as evidence rather than overwriting what it was told.

## On the iPhone, with no server

The iPhone app now runs the learner entirely on the phone. DINOv2-small, the Mac learner's image encoder, is converted to Core ML and runs on the Neural Engine. Apple Vision outlines objects in a photo; you tap one and answer at most one question: *What is this?*, *Is this a stapler?*, *Is this a mug or an electric kettle?* A paired Mac remains available for the full world console with audio, video replay and place learning.

## Training, testing and validation in one loop

1. **Test.** Before you answer, the learner's guess is recorded, so every teaching is also an out-of-sample measurement. The Loop tab plots how often the first guess was right and how often it named something without asking, and marks every confident mistake.
2. **Teach.** Your reply becomes evidence: an example, where it was seen, and for a correction a counterexample. Earlier evidence is never edited. A teaching can be withdrawn without being deleted.
3. **Validate.** Every five teachings, the learner rebuilds itself without some of the individual things you taught and checks whether it recognizes them. Three confidence policies are compared. A different one is deployed only if it names more held-out views without adding confident errors.

## Evidence

- The Python, Swift and TypeScript versions of the recognizer agree on all 56 probe views of a shared test fixture, to five decimal places.
- On 36 freely licensed photos (staplers, mugs and claw hammers taught as they appear, then scissors, electric kettles and padlocks never taught first), the iPhone learner named 29 of 30 familiar photos without asking, made no confident errors and asked about each new kind. The Mac reference named 28.
- An automated test drove the real app through a 12-photo session on the iPhone simulator, from the first *What is this?* to held-out validation. Two defects found this way are fixed. On the simulator, Core ML returned blank features, which are now refused. Taps on photos without outlines were also ignored.

The [browser demo](/grounded-memory/demo) runs the same recognizer on the same photos. You act as the teacher, or let the answer key play.
