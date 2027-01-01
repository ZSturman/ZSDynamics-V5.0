# Home Services

A small private server for a Raspberry Pi or another Linux computer, and two apps that work with or without it.

| Part | What it does | Get it |
| --- | --- | --- |
| Camera Monitor | Watch your own cameras on iPhone, iPad and Mac | [Mac download](https://github.com/ZSturman/Camera-Monitor-Public/releases/latest) |
| Files & Backups | Move files to and from your own drives and servers | [Mac download](https://github.com/ZSturman/Files-and-Backups-Public/releases/latest) |
| Home Services 0.5.10 | Optional server for both apps | [Install guide](https://github.com/ZSturman/Home-Services-Public/blob/main/docs/INSTALL.md) |

## The problem

A Mac sleeps and leaves the house. Cameras, backups and a phone still need something at home that is always on, and that does not send private files through a company's cloud.

## What the server does

- Keeps uploads safe: they resume after a lost connection, are checked by SHA-256, and deleted files stay in a Trash for 7 days
- Checks before every write that the right disk is mounted. With another disk, or none, it writes nothing
- Shows the history of an existing restic backup and restores files into a new folder
- Records cameras, keeps motion longer, and reports a black, blocked or frozen picture
- Gives every device its own limited token, which can be revoked at any time

## One place to see it all

On my own setup, a Mac app and its widgets watch the server. The first line says whether everything works. Below it are the problems, each with the next step, and then backups, services, devices and recent activity. Buttons open the matching page in Files & Backups or Camera Monitor. This app is made for my setup and is not released.

## How it is built

Python and FastAPI behind a versioned API contract. The gateway and each worker run as separate systemd services, so a failed restore cannot stop a camera recording. State is in SQLite. The apps are SwiftUI and share no code with the server, only the contract and its generated examples.

## Tested

The server has 220 automated tests; those that need a live server run separately. The install guide was followed from start to finish on a clean Debian 13 system. It runs every day on a Raspberry Pi 5.

## Good to know

Setup needs a terminal, and there is no web page to manage it. It must stay in a private network, such as Tailscale, and refuses public addresses. One disk is one copy: keep a second backup.

Open source under the MIT license: [source and tests](https://github.com/ZSturman/Home-Services-Public).
