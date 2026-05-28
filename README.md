# KeyUpDown Macro — Stream Deck Plugin

A Stream Deck plugin that sends **different keyboard shortcuts on key press (keyDown) and key release (keyUp)**. Designed for the Stream Deck Pedal, which exposes both events, but works with any Stream Deck key.

The standard Stream Deck software only supports one action per key press. This plugin fills that gap.

**Platform:** Windows 10+ only (uses `SendInput` via PowerShell).

---

## Features

- Assign an independent shortcut to **↓ press** and **↑ release**
- Enable/disable each direction independently
- Optional custom label displayed on the key
- No native addons — keyboard simulation runs through a persistent PowerShell process
- Supports modifiers + keys: `Ctrl+Shift+F5`, `Alt+Tab`, `F13`, etc.

---

## Supported shortcut syntax

Shortcuts are written as `Modifier+Key`, separated by `+`:

| Example | Result |
|---|---|
| `Ctrl+C` | Copy |
| `Ctrl+Shift+S` | Save As |
| `Alt+F4` | Close window |
| `F13` | F13 key (useful for OBS bindings) |
| `Ctrl+Alt+Delete` | — |

Supported modifiers: `Ctrl`, `Shift`, `Alt`  
Supported keys: `A–Z`, `0–9`, `F1–F20`, `Enter`, `Esc`, `Tab`, `Space`, `Backspace`, `Delete`, `Insert`, `Home`, `End`, `PageUp`, `PageDown`, `Up`, `Down`, `Left`, `Right`

---

## Prerequisites

- [Node.js](https://nodejs.org) v20+
- [Stream Deck software](https://www.elgato.com/downloads) v7.1+
- Elgato CLI (to link/pack the plugin):

```
npm install -g @elgato/cli
```

---

## Install dependencies

```
npm install
```

---

## Development

### Build once

```
npm run build
```

Bundles TypeScript with Rollup → `com.keyupdown.macro.sdPlugin/bin/plugin.js`, then copies UI and icon assets into the plugin folder.

### Watch mode

```
npm run watch
```

Rebuilds on every file change and automatically restarts the plugin in the Stream Deck app.

### Link to Stream Deck

Run once to register the plugin from this folder (no need to install from the store):

```
npm run link
```

To remove it:

```
npm run unlink
```

---

## Project structure

```
src/
  plugin.ts                  Entry point
  actions/
    key-macro.ts             Action — handles onKeyDown / onKeyUp
  keyboard.ts                PowerShell-based keyboard sender

ui/
  inspector.html             Property Inspector (shortcut recorder UI)
  inspector.js

imgs/
  plugin/icon.svg
  actions/key-macro/action.svg
  actions/key-macro/state.svg

scripts/
  copy-assets.mjs            Copies ui/ and imgs/ into the plugin folder after build
  watch.mjs

com.keyupdown.macro.sdPlugin/
  manifest.json              Plugin manifest (UUID, actions, OS requirements)
  bin/plugin.js              Compiled bundle (generated — not committed)
  ui/                        (generated — not committed)
  imgs/                      (generated — not committed)
```

---

## Packaging for distribution

```
npm run pack
```

Runs `build` then produces a `.streamDeckPlugin` file ready to distribute or install by double-clicking.

---

## How keyboard simulation works

A persistent PowerShell process is started when the plugin loads. It compiles a small C# class (`KS`) that calls the Windows `SendInput` API directly. Each keypress sends a batch of `INPUT` structs (key-down then key-up for each key in the chord) in a single call.

The process is reused for every subsequent shortcut — no new shell is spawned per keypress, keeping latency minimal.
