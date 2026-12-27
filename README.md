# Game Space

A small Windows desktop launcher for your PC games: add the games you already have as `.exe` files, see them as a cover grid, and launch any of them with one click. No store account, no internet connection, no background service — your library lives in one JSON file on your PC.

![Game Space](docs/screenshot.png)

## What's new

v0.2.1 gives every game tile a proper backdrop: a soft blurred glow of the game's own icon, and a richer gradient tile with light blooms when there is no icon.

v0.2.0 brought warm gradients, bigger covers, a new app icon, and a **Continue playing** section.
Your local library, search, favourites, and one-click launch work as before. Get the Windows x64 installer from [Releases](https://github.com/ali206S207/game-space/releases).

## Run it

On Windows, install [Node.js](https://nodejs.org/) 22.12 or newer (the locked Electron version requires it), then from the unzipped `game-space` folder:

```bash
npm ci
npm start
```

## Build a Windows installer

```bash
npm run dist
```

The installer is written to `release/` (NSIS setup `.exe`, x64). `npm run dist:dir` builds an unpacked folder instead.

A `v*` tag pushed to GitHub runs the `Windows build` workflow, which builds the installer on `windows-latest` and attaches it to the matching GitHub Release. The installer isn't code-signed, so Windows SmartScreen may show a warning — choose **More info → Run anyway**.

## What it does

- **Add games from your PC** — "Add game" opens a file picker for `.exe`, `.lnk` or `.url`; you can also drag a game file onto the window. The name comes from the file and can be edited.
- **Covers** — Windows' own icon for the `.exe` is used as a cover automatically; you can pick your own image (PNG, JPG, WebP) in the edit dialog. Without either, the card gets a coloured tile with the game's initials.
- **Launch** — one click on Play. The game starts in its own folder (the folder containing the `.exe`), so games that load assets relative to their working directory keep working. Optional extra launch arguments are passed through.
- **Library views** — All games, Favourites (star on each card) and Recently played (sorted by last play time), plus search by name.
- **Edit / remove** — click a card to rename it, change its arguments or cover, mark it as a favourite, or remove it from the library. Removing never deletes the game files on your PC.
- **Where data lives** — `%APPDATA%\Game Space\library.json` (Electron's user-data folder on your machine). Covers are stored inside that file, so the library can be copied or backed up as one file.

## Project layout

```
main.js            Electron main process: window, IPC handlers, launching games
preload.js         Safe bridge (contextBridge) between the page and main
src/store.js       Library storage: JSON file, add/update/remove, validation
renderer/          The UI — index.html, styles.css, app.js (plain JS, no framework)
renderer/fonts/    Bundled Fraunces and Plus Jakarta Sans (OFL)
assets/            App icon (PNG and ICO) and four sample covers (assets/covers/)
docs/screenshot.png  A view of the app
test/store.test.js Unit tests for the library store (node --test)
```

## Tests

```bash
npm test
```

The store tests run in plain Node with no dependencies.

## Keyboard

- `Ctrl+F` — focus search
- `Enter` — save in the edit dialog
- `Esc` — close the edit dialog
