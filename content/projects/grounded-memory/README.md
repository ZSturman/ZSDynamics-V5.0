# Grounded Memory

[Try the learner in your browser](/grounded-memory/demo) · [Public source and tests](https://github.com/ZSturman/grounded-memory-public)

What should a machine do when it sees something it was never taught? Grounded Memory is a research prototype for a future robot that learns by observing, asking and revising. Nothing about particular objects or places is built in. A person names things; the learner recognizes them again with stated uncertainty, asks when it is unsure, and keeps every correction as evidence rather than overwriting what it was told.

## On the iPhone, with no server

The iPhone app now runs the learner entirely on the phone. DINOv2-small, the Mac learner's image encoder, is converted to Core ML and runs on the Neural Engine. Apple Vision outlines objects in a photo; you tap one and answer at most one question: *What is this?*, *Is this a stapler?*, *Is this a mug or an electric kettle?* A paired Mac remains available for the full world console with audio, video replay and place learning.

## Training, testing and validation in one loop

1. **Test.** Before you answer, the learner's guess is recorded, so every teaching is also an out-of-sample measurement. The Loop tab plots how often the first guess was right and how often it named something without asking, and marks every confident mistake.
2. **Teach.** Your reply becomes evidence: an example, where it was seen, and for a correction a counterexample. Earlier evidence is never edited. A teaching can be withdrawn without being deleted.
3. **Validate.** Every five teachings, the learner rebuilds itself without some of the individual things you taught and checks whether it recognizes them. Three confidence policies are compared. A different one is deployed only if it names more held-out views without adding confident errors.

## Status: work in progress

| | |
|---|---|
| **Implemented and tested** | On-device recognition, teaching, corrections, withdrawal and the test → teach → validate loop; persistence across restarts; the browser demo. Checked by unit tests, a parity fixture shared by the Python, Swift and TypeScript versions, real-photo trials and an automated run of the iPhone app on the simulator. |
| **Experimental** | How the learner decides something is new. It is measured on a few dozen licensed photos, not calibrated; on cluttered scenes with fine-grained labels it still names things wrongly (see below). |
| **Verified on a physical iPhone** | On an iPhone 16 Pro Max, run from the Mac with the licensed trial photos: the same outcome as the Mac for all 36 photos, Apple Vision outlines, a never-taught kettle asked about rather than named, a correction, an undo, and memory intact after relaunch. About 53 ms per view; Core ML plans the model on the Neural Engine. |
| **Not yet verified** | Taking photos with the iPhone camera, Live mode, and tapping through the interface on the phone itself (tested only on the simulator). |

## What changed in December 2026: reinforcing versus learning something new

Confirming what the learner had recognized used to be stored as one more example every time. Repeated confirmations then outweighed everything else it had been taught, and a never-taught electric kettle was named a mug. Now:

- **A confirmation that repeats what memory already holds is a passed test, not an example.** If the view looks as alike as two views of one object, nothing is added. Saying "That's right" 25 times to the same mug changes no other recognition. Stored as examples, the same replies cut correct namings from 25 to 8.
- **Evidence counts independent things.** The learner measures how alike things are from pairs of individuals and pairs of kinds, not from every photo, so many views of one thing cannot sharpen its sense of what a kind looks like.
- **The whole category must agree.** A view that resembles one taught mug but none of the others gains less than one that resembles all of them.
- **"Something else" includes related kinds.** Similarity to a different kind is a mixture of unrelated and related kinds (a kettle and a mug), measured on a separate development photo set rather than tuned on the trial photos.

## Evidence

- The Python, Swift and TypeScript versions agree on all 56 probe views of a shared test fixture, to five decimal places.
- **Never-taught kinds** (scissors, kettles and padlocks shown after 24 photos of staplers, mugs and hammers, with the teacher confirming what was recognized): no wrong namings under any of 12 conditions (lighting, tilt, mirroring, framing, background), against 27 before.
- **Teaching as photos arrive** (36 photos): no confident errors with either kind of teacher. The cost is more questions: 23–25 of 30 familiar photos are named without asking, against 27–29 before.
- **Look-alike rolls** (paper towels and toilet paper in their places): 9 of 23 named, none wrongly.
- **Corrections** do not degrade other kinds. On held-out photos, named correctly went from 14 to 18 after the learner's mistakes were corrected; kinds that were never corrected were unchanged. A teacher's own mistake can be withdrawn, which restores every recognition exactly.
- **Independent check** (24 cluttered Open Images scenes, 145 objects of 63 labels, never used for design): wrong namings of new kinds fell from 15 to 12. It still made 23 confident errors, mostly overlapping or fine-grained labels: a dress as clothing, coffee as tea, shorts as trousers. That is the main open problem.
- **On a physical iPhone 16 Pro Max**: the categories trial gave the same outcome for all 36 photos as on the Mac, whether the teacher only answered or also confirmed. Features per view took about 53 ms, recognition 0.2 ms, and the app used 65 MB after launch. The checks used the trial photos, not the camera.
- **Far away**: with an object only 40 pixels across, it named 2 of 18 new individuals and none wrongly; it asks instead, and the app now suggests a closer photo.
- **The app on the iPhone simulator**: an automated test teaches 12 photos, validates, undoes a mistaken teaching, and relaunches the app to check memory survived. On this Mac, DINOv2 features take about 10 ms per crop and recognition under 1 ms against 5,000 examples.

The [browser demo](/grounded-memory/demo) runs the same recognizer on the same photos. You act as the teacher, or let the answer key play: it names 24 of 30 familiar photos and none wrongly, even confirming everything.
