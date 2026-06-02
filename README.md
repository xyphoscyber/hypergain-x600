# 🎧 HyperGain X600

**Professional-grade browser extension that amplifies audio up to 600% using the Web Audio API.**

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Privacy First](https://img.shields.io/badge/Privacy-First-success)](https://github.com/)
[![Zero Tracking](https://img.shields.io/badge/Tracking-None-critical)](https://github.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## ✨ Features

- **🔊 0% – 600% Volume Amplification** — Boost any tab's audio beyond browser limits in real time
- **🎚️ Interactive Volume Slider** — Large, smooth, and precise control with live percentage feedback
- **🔇 One-Click Mute/Unmute** — Instant silence with visual state indicators
- **🔄 Quick Reset** — Return to 100% with a single button press
- **⚡ Preset Levels** — Jump to 50%, 100%, 150%, 200%, 400%, or 600% instantly
- **🌙 Dark & Light Themes** — Automatic system preference detection with manual override
- **⌨️ Keyboard Shortcuts** — Control volume without opening the popup:
  - `Alt+Shift+V` — Open popup
  - `Alt+Shift+M` — Toggle mute
  - `Alt+Shift+↑` — Volume up (+10%)
  - `Alt+Shift+↓` — Volume down (-10%)
- **🎵 Multi-Tab Support** — Each tab has independent volume control
- **🔄 SPA & Dynamic Content** — Automatically detects and reconnects to media on single-page apps (YouTube, Netflix, Spotify, etc.)
- **📊 Live Status Indicators** — Visual feedback for gain level, active audio sources, and mute state
- **⚙️ Customizable Settings** — Themes, animations, startup volume, slider step size, and notifications
- **🛡️ Zero Telemetry** — No tracking, no analytics, no cloud processing, no data collection

---

## 🚀 Installation

### Chrome / Edge / Brave / Opera

1. Download the latest release ZIP and extract it, or clone this repository.
2. Open your browser and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `hypergain-x600` folder.
5. The extension icon (🎧) will appear in your toolbar. Click it to start amplifying!

### Firefox (Future)
> Manifest V3 support is planned for Firefox. The codebase is architected to be cross-browser compatible.

---

## 📖 Usage Guide

### YouTube & Streaming Sites

YouTube and other streaming platforms aggressively control the `<video>` element's `.volume` and `.muted` properties through their own player scripts. HyperGain v1.0.1+ intercepts these properties so the site *thinks* it's controlling volume, while the real audio element stays at full volume and our `GainNode` handles all amplification. This ensures 600% boost actually works on YouTube, Netflix, Spotify, and other major platforms.


### Basic Controls

| Action | How To |
|--------|--------|
| Adjust volume | Drag the 🎚️ slider or click preset chips |
| Mute | Click the 🔇 button or press `Alt+Shift+M` |
| Reset | Click the 🔄 button in the popup |
| Quick boost | Click 🚀 (300%) or 🔥 (600%) |

### Visual Feedback

- **Green ring** — Normal amplification (≤100%)
- **Orange ring** — Boosted (100%–300%)
- **Red ring** — High gain (300%–600%)
- **Blinking red dot** — Audio is muted

### Badge Colors

The extension badge on the toolbar shows the current tab's volume:
- 🟢 Green — Normal levels
- 🟠 Orange — Boosted (>200%)
- 🔴 Red — High gain (>300%) or muted

---

## 🏗️ Architecture

```
hypergain-x600/
├── manifest.json          # Extension manifest (MV3)
├── background.js          # Service worker — tab state, commands, badge
├── content.js             # Content script — bridge to page audio engine
├── audio-engine.js        # Web Audio API processor (injected into page context)
├── popup.html             # Popup dashboard UI
├── popup.css              # Popup styles (dark/light themes)
├── popup.js               # Popup controller
├── settings.html          # Options page UI
├── settings.css           # Options page styles
├── settings.js            # Settings controller
├── icons/                 # Extension icons (16, 32, 48, 128px)
└── README.md              # This file
```

### How It Works

1. **audio-engine.js** is injected into the page context via a `<script>` tag. This gives it access to the page's native `AudioContext` and media elements without cross-origin restrictions.
2. It creates a `MediaElementSource` for each `<audio>` and `<video>` element, routing it through a `GainNode` before connecting to the destination.
3. The `GainNode.gain` value controls amplification (1.0 = 100%, 6.0 = 600%).
4. A `MutationObserver` watches for dynamically added media elements (SPA navigation, lazy loading).
5. A reconnect loop handles elements that change their `src` attribute (adaptive streaming, quality switches).
6. **content.js** acts as a bridge, relaying messages between the popup/background and the audio engine.
7. **background.js** caches tab states and updates the toolbar badge in real time.

---

## 🔒 Privacy & Security

- **No network requests** — The extension operates entirely offline.
- **No permissions abuse** — Only requests `activeTab`, `storage`, and `tabs`.
- **No data collection** — Zero telemetry, analytics, or tracking.
- **No external dependencies** — All code is self-contained.
- **CSP compliant** — Follows Chrome Web Store security requirements.
- **Open source** — Full source code is auditable.

---

## 🛠️ Development

### Project Structure

All source files are vanilla JavaScript, HTML, and CSS. No build step is required.

### Key Components

| File | Responsibility |
|------|--------------|
| `audio-engine.js` | Web Audio API graph management, media detection, gain application |
| `content.js` | Message passing, keyboard shortcuts, engine injection |
| `background.js` | Tab state persistence, command handling, badge updates |
| `popup.js` | UI state synchronization, user interaction handling |
| `settings.js` | Preference storage, theme application |

### Testing Checklist

- [ ] Volume slider updates audio in real time
- [ ] Mute/unmute works across all media types
- [ ] Reset returns to 100%
- [ ] Preset buttons jump to correct levels
- [ ] Badge updates reflect current tab state
- [ ] Theme switching works (auto/dark/light)
- [ ] Keyboard shortcuts function correctly
- [ ] SPA navigation preserves audio connection (YouTube, Netflix)
- [ ] Multiple tabs maintain independent volumes
- [ ] Settings persist across browser sessions

---

## 📋 Requirements

- **Chromium-based browser** (Chrome 88+, Edge 88+, Brave, Opera, Vivaldi)
- **Manifest V3 support**
- **Web Audio API support** (all modern browsers)

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

## 🙏 Credits

Built with ❤️ using the native Web Audio API. No external libraries. No compromises on privacy.

**HyperGain X600** — *Hear everything, miss nothing.*
