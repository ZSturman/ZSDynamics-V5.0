# Files & Backups

A free app for the files on your own drives. Browse them and move files to and from your iPhone, iPad or Mac, with no account and no cloud service in between.

## Install on a Mac

- **Download:** [FilesBackups-1.1-mac.zip](https://github.com/ZSturman/Files-and-Backups-Public/releases/download/v1.1/FilesBackups-1.1-mac.zip), signed with Developer ID and notarized by Apple. Needs macOS 14 or later.
- **Homebrew:**

  ```sh
  brew trust --tap zsturman/tap
  brew install --cask zsturman/tap/files-and-backups
  ```

The iPhone and iPad app is not on the App Store yet.

## What it does

- Opens folders and USB drives, shared drives (SMB), SFTP, secure WebDAV, and Home Services
- Continues transfers after a lost connection or a restart
- Checks every upload before it gets its final name, and never overwrites a file
- Copies new photos, videos and chosen folders from an iPhone or iPad to your own drive when you open the app
- Shows every backup on one page: when it last worked, when it runs next, and what to do if it did not
- Shows which files have no second copy
- On a Mac, creates scheduled backups and restores earlier versions with the separate, free [backup helper](https://github.com/ZSturman/Files-and-Backups-Public/blob/main/docs/MAC_COMPANION.md), which is installed from source

## How it is built

SwiftUI over one storage interface with an adapter for each protocol. Every transfer is a saved state machine: copy, upload under a temporary name, compare SHA-256, then rename. Tests stop and restart real Samba, SFTP and WebDAV servers in the middle of a transfer.

## Good to know

- Copying photos is not a full device backup. Messages, apps and settings need iCloud Backup or a Finder backup.
- One disk is one copy. Keep a second one.
- Before iOS 26, transfers pause when you leave the app.

[Setup and troubleshooting](https://github.com/ZSturman/Files-and-Backups-Public/blob/main/docs/HELP.md) · [Privacy policy](/files-backups/privacy) · [Source and tests](https://github.com/ZSturman/Files-and-Backups-Public) (MIT license)
