# Idea Review

**Work in progress.** A native Mac app, interactive desktop widgets and an iPhone/iPad companion for
working through a folder of saved ideas and deciding what happens to each one.

## What it does

- **Review one idea at a time**, shown the way it was captured: a sticky note, a page with an outline,
  a photo wall, a link preview, a code listing, or a lone title that asks for a first thought.
- **Decide**: keep, snooze, move to another Workspace folder, merge duplicates, rename, edit the note,
  delete, or promote to a project, feature or milestone. Every file change is journaled and can be undone.
- **Score** with Better Workspace's 21 questions (keyboard-driven), set priority and a possible destination.
  Scores and metadata are read and written through Better Workspace's own service, so there is one source
  of truth, and a stale edit is refused rather than overwriting someone else's change.
- **Board and map**: every idea as a card that looks like its kind, and scored ideas plotted by value
  against ease (quick wins, big bets, easy extras, let go).
- **Widgets** on the Mac desktop and the iPhone/iPad home screen: review and decide, answer one scoring
  question per tap, and an overview. Layouts are designed per size and checked with long real-world text.
- **Phone companion** syncs through iCloud; the Mac performs every change, at most once, and the phone
  shows which decisions are waiting, done or refused.

## Status

Working on the Mac and in daily trial. Tested with unit tests, integration tests against the real
Better Workspace service code on isolated data, and screenshots of the installed widgets.
Phone sync and phone widgets are installed on devices but still being verified end to end.
Screenshots use sample data.

Built with SwiftUI, WidgetKit, App Intents, Swift Charts, QuickLook and LinkPresentation.
