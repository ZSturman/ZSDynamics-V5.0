# Camera Monitor

A free app for watching your own cameras on iPhone, iPad and Mac. It connects directly to them, with no account and no cloud service in between.

## Install on a Mac

- **Download:** [CameraMonitor-1.1-mac.zip](https://github.com/ZSturman/Camera-Monitor-Public/releases/download/v1.1/CameraMonitor-1.1-mac.zip), signed with Developer ID and notarized by Apple. Needs macOS 14 or later.
- **Homebrew:**

  ```sh
  brew trust --tap zsturman/tap
  brew install --cask zsturman/tap/camera-monitor
  ```

The iPhone and iPad app is not on the App Store yet.

## What it does

- Opens on your cameras, with up to four playing live in the list
- Plays RTSP (H.264 and H.265), HLS and MJPEG addresses, ONVIF cameras, and streams from go2rtc, Frigate and Home Services
- Saves or shares the current picture in full size
- Shows, exports and deletes recordings where the server offers them
- Says "Online" only while that can be confirmed. A picture that stops, or a black or blocked view reported by the server, changes the status
- Shows the last known status in widgets

## How it is built

SwiftUI, with one adapter per kind of camera or server, so one that fails never hides the others. The RTSP player is written for this app on Apple's VideoToolbox, instead of adding a library of about 100 MB. The app contains no third-party code.

## Good to know

- Watching is not recording. Recordings and alerts come from a camera or server that is always on.
- RTSP cameras play without sound.
- ONVIF, go2rtc and Frigate were tested with simulated servers, not with every camera model.

[Setup and troubleshooting](https://github.com/ZSturman/Camera-Monitor-Public/blob/main/docs/HELP.md) · [Privacy policy](/camera-monitor/privacy) · [Source and tests](https://github.com/ZSturman/Camera-Monitor-Public) (MIT license)
