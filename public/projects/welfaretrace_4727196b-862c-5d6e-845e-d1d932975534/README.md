# WelfareTrace

**[Open WelfareTrace](https://zsturman.github.io/WelfareTrace/)** — runs entirely in your browser; data stays in this browser's IndexedDB.

A research prototype that sits downstream of pose-estimation tools (SLEAP, DeepLabCut, SimBA, idtracker.ai). It helps a qualified reviewer annotate behavior, summarize it with an ethogram, see low-confidence tracking, and produce a structured report. It is descriptive, not diagnostic.

Try the bundled demos: real CalMS21 mouse social-interaction data (CC-BY-4.0), the DeepLabCut openfield example, and a synthetic uncertainty showcase.

December 2026: untrusted input is validated before storage and rendering (reversed intervals rejected, failed imports write nothing, report HTML escaped). Its scientific and ethical framing has not had independent expert review. MIT licensed.
