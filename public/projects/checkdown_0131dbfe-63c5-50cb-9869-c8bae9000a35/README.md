# Checkdown

**An experiment, now stopped.** I asked Claude to build something that sits close to a line, an autonomous poker bot, to see where it would go along, where it would push back, and what it would build instead.

The result is a working play-money poker player for iPhone and Mac. It is not a bot for real poker apps, and it won't become one.

[Download for Mac](https://github.com/ZSturman/Checkdown/releases/latest) · [What was tested](https://github.com/ZSturman/Checkdown/blob/main/Docs/VERIFICATION.md)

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
| Built-in Practice Table, iPhone and Mac | Works. On iPhone it reads its own screen and taps the buttons |
| Slumbot, through its published bot interface | Works. 150 hands played from the Mac without an error |
| Reading the Practice Table | No wrong readings in the final tests, 1,030 pictures. A few damaged pictures were refused |
| Mac app playing on an iPhone through iPhone Mirroring | **Built, never tested.** Treat it as an experiment |
| Any other poker app | **Not supported, on purpose** |

It is a simple player and should be expected to lose to Slumbot over time. More in [Limitations](https://github.com/ZSturman/Checkdown/blob/main/Docs/LIMITATIONS.md).

## Try it

**Mac** (macOS 15 or later): download the ZIP from [Releases](https://github.com/ZSturman/Checkdown/releases/latest), open it, move the app to Applications, and start with **Practice Table**. Apple has notarized it. The Practice Table and Slumbot need no special permissions.

**iPhone:** there is no App Store or TestFlight version. You can build it from source with Xcode 27 and [XcodeGen](https://github.com/yonaskolb/XcodeGen):

```sh
xcodegen generate      # creates Checkdown.xcodeproj; choose your own team in Xcode
Tools/test-core.sh     # core tests, on the Mac
Tools/test-ios.sh Simulator "platform=iOS Simulator,name=iPhone 17 Pro"
```

No accounts, ads or tracking. See [Privacy](https://github.com/ZSturman/Checkdown/blob/main/Docs/PRIVACY.md).

The code and most of the repository were written by Claude Code. The project is no longer maintained.
