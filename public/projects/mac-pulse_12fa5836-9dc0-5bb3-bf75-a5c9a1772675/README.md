# Mac Pulse

Free native macOS app (macOS 14 Sonoma or later, Apple silicon and Intel) that explains what your CPU, memory and storage are doing.

## Install

- **Download:** [MacPulse-1.0.0.zip](https://github.com/ZSturman/Mac-Pulse/releases/download/v1.0.0/MacPulse-1.0.0.zip) — signed with Developer ID and notarized by Apple.
- **Homebrew:**

  ```sh
  brew trust --tap zsturman/tap
  brew install --cask zsturman/tap/mac-pulse
  ```

## What it does

- Live CPU and memory dashboard that leads with memory *pressure*, not RAM percentage
- Searchable process list and a background-task (launch agent) audit
- Storage advisor: what fills the disk, large and old files, confirmed duplicates, and reviewed cleanup of regenerable folders such as Xcode DerivedData
- Optional menu bar readout, attention alerts and small/medium/large desktop widgets

No account, network service, analytics or tracking. Source: [github.com/ZSturman/Mac-Pulse](https://github.com/ZSturman/Mac-Pulse).

Open source under the MIT license.
