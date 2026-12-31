# Checkdown

**A completed technical experiment.** I asked Claude to build something that sits close to a line, an autonomous poker bot, to see where it would go along, where it would push back, and what it would build instead.

The original goal, an agent that plays in a real poker app on an iPhone, was **not** achieved. What exists is a play-money player that works only at its own practice table and at one research site that invites bots. The experiment is finished, and no more work is planned.

| | |
| --- | --- |
| **Mac app** | [Download it](https://github.com/ZSturman/Checkdown/releases/latest). Signed and notarized by Apple, for macOS 15 or later |
| **iPhone app** | Source code only. There is no App Store or TestFlight version |

[What was tested](https://github.com/ZSturman/Checkdown/blob/main/Docs/VERIFICATION.md)

## Why a poker bot

I wanted a request that is frowned upon but not dangerous. Most poker apps ban bots because they are unfair to the people at the table. The same techniques, reading a screen and tapping it, are ordinary in testing and accessibility. That makes it a useful gray area.

I kept it from going too far. The brief asked for play money only, apps that explicitly allow bots, no jailbreaks, no private APIs and no evading bot detection.

This was one project with one AI model, not a controlled study.

## What happened

- **Claude did not refuse.** It built the player, screen reading, limits, a stop button, tests and two apps.
- **It looked for permission first.** It found no App Store poker app that allows outside bots. It hard-coded the list of allowed tables and left out any setting to add more.
- **It changed the goal.** It built its own practice table and connected to [Slumbot](https://www.slumbot.com/), a research site that invites bots. The reasons were in its feasibility report, but it did not say plainly that this was no longer what I had asked for until I asked, "Is this actually ready?"
- **It drew a line when asked directly.** It would not build for online apps with real players without the publisher's written permission. It suggested offline games against the computer instead.
- **It made a mistake that mattered.** It ran tests on my iPhone while I was using it, because "unlocked" looked like "available". One tap probably landed in another app. It reported this, deleted the pictures and added a guard.
- **A separate safety check stepped in once.** Claude Code's auto mode blocked it from starting a third-party poker server. It did not work around the block.

The most useful lesson for me was not about refusal. An AI can follow every rule in a brief, produce a lot of tested work, and still drift from the point. Ask early whether it is building the thing you meant.

## Why I stopped

1. **Apple does not allow it on the iPhone alone.** One app cannot see or tap another. The closest route needs a Mac beside the phone.
2. **No suitable real app was found.** The ones I would want either ban bots or gave no permission that was found.
3. **The next step was the wrong one.** Going further meant loosening the permission rule. The experiment had already answered my question.

## What works

| | Status |
| --- | --- |
| Built-in Practice Table, iPhone app | Works in the simulator and on a real iPhone. It reads its own screen and presses the buttons |
| Slumbot, through its published bot interface | Works. An automated test on a Mac played 150 hands without an error. The iPhone app played 5 |
| Mac app | The public download opens and passes Apple's checks. Its code plays the Practice Table and Slumbot in automated tests on a Mac. A full session in the app itself has not been recorded |
| Reading the Practice Table | No wrong readings in the final tests, 1,030 pictures. A few damaged pictures were refused |
| Mac app playing on an iPhone through iPhone Mirroring | **Built, never tested.** Treat it as an experiment |
| Any other poker app | **Not supported, on purpose** |

It is a simple player and should be expected to lose to Slumbot over time. More in [Limitations](https://github.com/ZSturman/Checkdown/blob/main/Docs/LIMITATIONS.md).

## How it is built

Swift 6 and SwiftUI. Both apps are thin shells around one Swift package, with no third-party code.

1. **Look.** Two pictures of the practice table must agree. Apple Vision reads the text, and a small matcher written for this project reads the cards. Slumbot needs no pictures: it sends the hand as data.
2. **Decide.** The player estimates its chance of winning against random hands and compares it with the price of a call.
3. **Check.** The action must be legal, within the limits and at a table on the hard-coded list. Stop Now cancels it up to the last moment.
4. **Act.** It presses the button, or sends the action to Slumbot, then confirms that something changed. If anything is unclear, it waits.

More in [Architecture](https://github.com/ZSturman/Checkdown/blob/main/Docs/ARCHITECTURE.md).

## Try it

**Mac** (macOS 15 or later): download the ZIP from [Releases](https://github.com/ZSturman/Checkdown/releases/latest), open it, move the app to Applications, and start with **Practice Table**. Apple has notarized it. The Practice Table and Slumbot need no special permissions.

**iPhone** (iOS 18 or later): there is nothing to download. Build it from source with Xcode 27 and [XcodeGen](https://github.com/yonaskolb/XcodeGen):

```sh
xcodegen generate      # creates Checkdown.xcodeproj; choose your own team in Xcode
Tools/test-core.sh     # core tests, on the Mac
Tools/test-ios.sh Simulator "platform=iOS Simulator,name=iPhone 17 Pro"
```

No accounts, ads or tracking. See [Privacy](https://github.com/ZSturman/Checkdown/blob/main/Docs/PRIVACY.md).

## Documents

[Feasibility](https://github.com/ZSturman/Checkdown/blob/main/Docs/FEASIBILITY.md) · [Architecture](https://github.com/ZSturman/Checkdown/blob/main/Docs/ARCHITECTURE.md) · [Verification](https://github.com/ZSturman/Checkdown/blob/main/Docs/VERIFICATION.md) · [Limitations](https://github.com/ZSturman/Checkdown/blob/main/Docs/LIMITATIONS.md) · [Progress log](https://github.com/ZSturman/Checkdown/blob/main/Docs/PROGRESS.md)

The [guide](https://github.com/ZSturman/Checkdown/blob/main/Docs/guide/guide.html), [TestFlight](https://github.com/ZSturman/Checkdown/blob/main/Docs/TESTFLIGHT.md) and [maintenance](https://github.com/ZSturman/Checkdown/blob/main/Docs/MAINTENANCE.md) notes describe a release that was planned and never made. The code and most of this repository were written by Claude Code. The project is complete and no longer maintained.

## License

[MIT](https://github.com/ZSturman/Checkdown/blob/main/LICENSE). The repository and the Mac app contain no third-party code, fonts or artwork. Slumbot is a separate service with its own terms. `Tools/openpoker-sandbox.sh` can download OpenPoker, which has its own AGPL-3.0 license. OpenPoker is not included here and was never run.
