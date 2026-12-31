# Mac Pulse

Free native macOS app (macOS 14 Sonoma or later, Apple silicon and Intel) that explains what your CPU, memory and storage are doing.

## Install

- **Download:** [MacPulse-1.0.4.zip](https://github.com/ZSturman/Mac-Pulse/releases/download/v1.0.4/MacPulse-1.0.4.zip) — signed with Developer ID and notarized by Apple.
- **Homebrew:**

  ```sh
  brew trust --tap zsturman/tap
  brew install --cask zsturman/tap/mac-pulse
  ```

## What it does

- Live CPU and memory dashboard that leads with memory *pressure*, not RAM percentage
- Searchable process list and a background-task (launch agent) audit
- Storage advisor: what fills the disk, large and old files, duplicates confirmed by comparing file contents on your Mac, and reviewed cleanup of rebuildable folders such as Xcode DerivedData. Folders move to the Trash. A few cleanup commands delete permanently; they start unticked and ask again
- Optional menu bar readout, attention alerts and small/medium/large desktop widgets

## Good to know

- Scans read file sizes and dates. To confirm duplicates, they also read the contents of same-size files of 20 MB or more in your own folders. Nothing is uploaded.
- Tested on a Mac with Apple silicon and macOS 27, and on virtual machines running macOS 15 (Apple silicon and Intel) and macOS 26 (Apple silicon, with only basic checks on Intel). It's built to run on macOS 14, but that hasn't been tested, and neither has a real Intel Mac.
- Other apps have similar names, including the paid MacPulse on Setapp. This is a separate project and isn't affiliated with them.
- It doesn't show fans, temperatures, network, GPU or battery.

No account, network service, analytics or tracking. Source: [github.com/ZSturman/Mac-Pulse](https://github.com/ZSturman/Mac-Pulse).

Open source under the MIT license.
