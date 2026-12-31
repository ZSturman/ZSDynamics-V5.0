# Trackables

A personal recorder for counts, choices, amounts and duration. Create a Trackable, record in a tap, or add typed fields and reusable answers. Review History, inspect descriptive charts, and export CSV or JSON.

Trackables is available for iPhone, iPad and Apple silicon Mac. The iPhone and iPad app includes widgets, and the Apple Watch companion can queue records offline. Optional Connected Apps summaries require approval in the source app.

## How it is built

- **One store, one way to write to it.** The app, widgets and shortcuts share a SwiftData store. Every change is validated, made under a lock between processes, and saved with a receipt, so a repeated tap or a retried shortcut counts once.
- **History keeps its meaning.** Each recording stores the question, answer and unit as they were. Editing a Trackable later doesn't change old recordings.
- **Private sync.** iPhone, iPad and Mac sync through the owner's private iCloud database using CKSyncEngine. The watch exchanges records with the iPhone and works offline.
- **Apple frameworks only.** SwiftUI, SwiftData, WidgetKit, App Intents and WatchConnectivity. There is no account, server or third-party package.

## Version 1.1.0 (in App Store review)

The App Store still has 1.0.2. These features arrive with 1.1.0:

- **Evening check-in.** One notification asks what happened that day, about when, and any details, such as what you ate or which medication you took. It can be answered inside the notification.
- **Today widget.** The same questions on the Home Screen, plus the day's recordings. Progress is shared with the app and the notification.
- **More ways to record.** Undo in widgets, Lock Screen widgets and a Control Center button.
- **Redesigned app.** Today, History and Explore replace the old screens, and each Trackable has its own icon and color.
