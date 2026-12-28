<p align="center">
  <img src="icon_1024.png" alt="FeatherShot Logo" width="128" height="128" style="border-radius: 22%;">
</p>

<h1 align="center">FeatherShot</h1>

<p align="center">
  <em>Lightweight screenshot annotations — fast, native, and distraction-free.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.3.54-blue?style=flat-square" alt="Version">
  <img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="License">
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Chrome-lightgrey?style=flat-square" alt="Platforms">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-Swift%206.0-orange?style=flat-square&logo=apple" alt="macOS">
  <img src="https://img.shields.io/badge/Windows-Electron-blue?style=flat-square&logo=windows" alt="Windows">
  <img src="https://img.shields.io/badge/Linux-.deb%20%7C%20.AppImage-yellow?style=flat-square&logo=linux" alt="Linux">
  <img src="https://img.shields.io/badge/Chrome-Extension-green?style=flat-square&logo=googlechrome" alt="Chrome">
</p>

<p align="center">
  <a href="https://github.com/KurtStevenK/FeatherShot/releases/latest"><strong>📥 Download</strong></a>
  &nbsp;·&nbsp;
  <a href="https://feathershot.xyz/"><strong>🌐 Website</strong></a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md"><strong>📋 Changelog</strong></a>
</p>

---

## ✨ What is FeatherShot?

FeatherShot is a **free, open-source** screenshot annotation tool. Capture a screen region, annotate it with arrows, numbered steps, and rectangles, then instantly save and copy — all in seconds.

No Dock icon. No bloat. No subscription.

> **New in v1.3.54:** on iPhone and iPad the screenshot stays visible in the editor when you type a text or zoom. **v1.3.53** the editor on macOS, Windows and Linux speaks **44 languages**, with the website's language picker (flag and language code) in the bottom bar; it starts in the system language and remembers your choice. **v1.3.52** the browser extension is also built for **Firefox** and **Microsoft Edge**, the extension editor says why Undo and Clear are disabled, the Android app only opens images that other apps really share with it, and the Windows and Linux update check only opens web links. **v1.3.51** a reworked **Text** tool: the text appears where you click, exactly as it will look, and clicking elsewhere keeps it and starts the next one. **v1.3.50** a **Dashed Line** tool (shortcut `D`) on every platform. **v1.3.49** Android app (also for Huawei phones), a Windows `.msi` package, the desktop editor in the Chrome extension, and every download checked by VirusTotal with a guide to verify it. **v1.3.48** Linux: FeatherShot is packaged for the Snap Store (`snap install feathershot` once the store listing is public). **v1.3.47** The iPhone app fits the foldable iPhone Duo: the editor's tools no longer scroll under the status bar beside the camera. **v1.3.46** The Windows and Linux build tooling no longer pulls in a vulnerable `minimatch`, and the iPhone app is in internal TestFlight testing. **v1.3.45** security updates for Windows and Linux (Electron 44.10.1, a 10-second timeout and 1 MB cap on the update check, and a Content Security Policy in the editor), a smoother Chrome extension selector, and Undo/Clear in the extension editor are disabled when there is nothing to undo, with a confirmation before Clear. **v1.3.44** a redesigned editor in the website's look. Screenshots open at their original size (1:1) and shrink to fit only when they are bigger than the window; zoom in, zoom out, **Fit** and **1:1** sit in the bottom bar (also ⌘/Ctrl + − 0 9 and pinch), and the window is always wide enough for Save & Copy. **v1.3.43** on Windows, releasing the mouse always ends the area selection. **v1.3.42** every screen is captured before the selector opens and the selection is cropped from that frozen image, Save & Copy shows failures in the toolbar, and **Show Log File** in the tray menu opens a log for bug reports. **v1.3.41** the Windows selector covers the taskbar. **v1.3.37** the Windows and Linux downloads no longer include an unused screen-capture library whose helper script two antivirus engines flagged ([verify downloads](#verify-downloads)). **v1.3.36** every release is scanned on VirusTotal; **v1.3.35** Windows and Linux text annotations take every key you type.

---

## 📥 Download

| Platform | Format | Requirements |
| --- | --- | --- |
| 🍎 **macOS** | [`.dmg` installer](https://github.com/KurtStevenK/FeatherShot/releases/latest) | macOS 14 (Sonoma) or later |
| 🪟 **Windows** | [`.exe` installer / portable](https://github.com/KurtStevenK/FeatherShot/releases/latest) | Windows 10 or later |
| 🐧 **Linux** | [`.deb` / `.AppImage`](https://github.com/KurtStevenK/FeatherShot/releases/latest) | Ubuntu 22.04+, Debian, Fedora |
| 🌐 **Chrome** | [Extension `.zip`](https://github.com/KurtStevenK/FeatherShot/releases/latest) | Chrome, Edge, Brave, Arc |

Or **build from source** — see [Build Instructions](#-build-from-source) below.

### Package managers

| Platform | Install |
| --- | --- |
| **Windows** | `choco install feathershot` |
| **macOS** | `brew install --cask KurtStevenK/tap/feathershot` ([tap setup](packaging/homebrew/README.md)) |
| **Debian / Ubuntu** | `apt-get install feathershot` after [adding the APT repo](packaging/apt/README.md) |
| **Arch Linux** | `pacman -S feathershot` after [adding the pacman repo](packaging/arch/README.md) |

### Updates

- **macOS (menu bar):** Right-click 🪶 → **Check for Updates…** (or use `brew upgrade --cask feathershot`). Mac App Store and TestFlight installs update through the App Store or TestFlight instead.
- **Windows / Linux (tray):** Right-click tray icon → **Check for Updates…** (the Windows installer version updates in the app, the portable `.exe` opens the download page; Linux shows `apt` or `pacman` upgrade hints by distro).

### Verify downloads

Every release is scanned on [VirusTotal](https://www.virustotal.com). The release notes list each installer's detection count and link to its full multi-engine report. Some engines flag new Electron apps heuristically, so read the whole report rather than a single detection. The two detections on the v1.3.36 Windows and Linux packages came from an unused library's Windows helper script, which v1.3.37 removes. See [SECURITY.md](SECURITY.md#known-detections).

---

## 🛠 Annotation Tools

| Tool | Icon | Description |
| --- | --- | --- |
| **Step Arrow** ⭐ | `1→ 2→ 3→` | Arrows with **auto-incrementing numbered circles** at the start — perfect for step-by-step guides and tutorials. Default tool. |
| **Step Rectangle** | `1▢ 2▢ 3▢` | Rectangles with **auto-incrementing numbered circles** at the top-left corner — highlight multiple regions with ordered callouts. |
| **Arrow** | `↗` | Draw clean, directional arrows with elegant filled arrowheads. |
| **Rectangle** | `▢` | Highlight regions with outlined rectangles to draw attention to specific areas. |
| **Circle / Ellipse** | `◯` | Draw circles and ellipses by dragging a bounding box — stroke only, no fill. |
| **Line** | `╱` | Draw simple straight lines without arrowheads. |
| **Dashed Line** | `╌` | Draw straight dashed lines without arrowheads (shortcut `D`). |
| **Question Arrow** | `?→` | Arrow with a **Question Mark** circle at the start — perfect for marking unknown or questionable areas. |
| **Question Rectangle** | `?▢` | Rectangle with a **Question Mark** circle at the top-left corner. |
| **Exclamation Arrow** | `!→` | Arrow with an **exclamation** badge at the start (shortcut `-`). |
| **Exclamation Rectangle** | `!▢` | Rectangle with an **exclamation** badge at the top-left (shortcut `=`). |
| **Text** | `T` | Click and type: the text appears right where you click, exactly as it will look. Click somewhere else to keep it and start the next one; **Enter** or **Esc** finishes, **Shift+Enter** adds a line (web editors). Click a text to edit it, drag it to move it. |
| **ABC Arrow** | `a→ b→ c→` | Arrows with **auto-incrementing lettered circles** (a, b, ..., z, aa, ab...) at the start. |
| **ABC Rectangle** | `a▢ b▢ c▢` | Rectangles with **auto-incrementing lettered circles** at the top-left corner. |
| **Magnifier** | `🔍` | Creates a circular zoom lens on the screenshot with **configurable zoom** (1.5×–5×). Click to set center, drag to set radius. |

### Additional Controls

- 🎨 **Color Picker** — Choose any annotation color via the native color wheel.
- 📏 **Line Width Slider** — Adjust stroke thickness from 2px to 15px.
- ↩️ **Undo / Clear** — Step back or wipe all annotations.
- 💾 **Save & Copy** — Saves a timestamped PNG to `~/Downloads` and copies to clipboard in one click.
- ⌨️ **Keyboard Shortcuts** (macOS, Windows, Linux) — The key in each tool's tooltip picks it (`1`–`0`, `-`, `=`, `D`, `T`, `M`); **⌘Z** / **Ctrl+Z** undoes and **⌘S** / **Ctrl+S** saves and copies.

---

## 🚀 Usage

### macOS

1. Click the **🪶** icon in your menu bar (or right-click for options).
2. Your cursor becomes a crosshair — **select a region** of your screen.
3. The **annotation editor** opens — pick a tool, draw, adjust color and width.
4. Click **Save & Copy** — done! Image is on your clipboard and in `~/Downloads`.

### Windows & Linux

1. FeatherShot appears as a **tray icon** in your system tray.
2. Left-click the icon (or right-click → Take Screenshot).
3. A **selection overlay** appears — **drag to select the area** you want to capture.
4. The **annotation editor** opens with your selected region.
5. Annotate and click **Save & Copy**.

> **Tip:** The selection overlay spans all connected monitors for multi-monitor support. Press **Esc** to cancel.

### Chrome Extension

1. Click the **FeatherShot** icon in your browser toolbar.
2. A **selection overlay** appears on the current tab — **drag to select an area**.
3. A new tab opens with the annotation editor showing only the selected region.
4. Annotate and click **Save & Download**.

---

## 🔨 Build from Source

<details>
<summary><strong>🍎 macOS (Native Swift App)</strong></summary>

Requires **Swift 6.0+** on macOS 14 (Sonoma) or later.

```bash
git clone https://github.com/KurtStevenK/FeatherShot.git
cd FeatherShot

# Build and run (debug)
swift build
swift test
.build/debug/FeatherShot &

# Build a release DMG
chmod +x build_release.sh
./build_release.sh
```

> **Note:** The `&` runs FeatherShot in the background so your terminal stays usable.

</details>

<details>
<summary><strong>🪟 Windows / 🐧 Linux (Electron)</strong></summary>

Requires **Node.js 20+**.

```bash
git clone https://github.com/KurtStevenK/FeatherShot.git
cd FeatherShot/electron-app

# Install dependencies
npm install

# Run in development mode
npm start

# Build installer
npm run build:win    # Windows .exe
npm run build:linux  # Linux .deb + .AppImage
```

</details>

<details>
<summary><strong>🌐 Chrome Extension</strong></summary>

1. Clone the repository.
2. Open `chrome://extensions` in your browser.
3. Enable **Developer mode** (top right).
4. Click **"Load unpacked"** and select the `chrome-extension/` directory.

</details>

---

## 🔐 Permissions

### macOS

| Permission | Why |
| --- | --- |
| **Screen Recording** | Required for `screencapture` to capture your screen. |
| **Accessibility** | May be requested depending on macOS security settings. |

Go to **System Settings → Privacy & Security** to manage these.

### Windows & Linux

No special permissions needed — FeatherShot uses Electron's `desktopCapturer` API.

### Chrome Extension

| Permission | Why |
| --- | --- |
| **Active Tab** | Captures the current tab as a screenshot. |
| **Downloads** | Saves annotated screenshots to your Downloads folder. |

---

## 🏗 Architecture

### macOS (Native)

A lean, 3-file Swift application:

```text
Sources/
├── AppMain.swift          # Menu bar app lifecycle, screen capture, window management
├── AnnotationView.swift   # SwiftUI editor with canvas, toolbar, save/export
└── DrawingShapes.swift    # Tool enum, shape definitions (Arrow, Line, Ellipse, Magnifier, Step variants, Question variants, ABC variants)

shared/
├── letterLabel.js         # Canonical ABC label helper (Electron + Chrome)
└── letterLabel.cases.json # Cross-platform test vectors (Swift tests + npm verify)
```

### Windows & Linux (Electron)

```text
electron-app/
├── main.js                # System tray, area selection, screen capture, window management
└── renderer/
    ├── index.html         # Editor UI
    ├── style.css          # Dark theme stylesheet
    ├── app.js             # Canvas-based annotation tools
    ├── selection.html     # Area selection overlay UI
    ├── selection.css      # Selection overlay styles
    └── selection.js       # Selection overlay logic
```

### Chrome Extension

```text
chrome-extension/
├── manifest.json          # Extension manifest v3
├── background.js          # Content script injection + tab capture
├── selector.js            # Area selection content script (injected into tab)
├── selector.css           # Selection overlay styles (injected into tab)
├── popup.html/js          # Toolbar popup UI
├── editor.html/css/js     # Full annotation editor with crop support
└── icons/                 # Extension icons
```

---

## 🤝 Contributing

Contributions are welcome! Here's how to get started:

1. **Fork** the repository.
2. **Create a branch** for your feature: `git checkout -b feature/my-feature`
3. **Commit** your changes: `git commit -m "Add my feature"`
4. **Push** and open a **Pull Request**.

### Repo checks

From the repository root (Node.js 20+):

```bash
npm run verify    # sync shared JS, letterLabel tests, Chrome manifest checks
swift test        # macOS — includes shared letterLabel fixture
```

### Adding a New Tool

See [docs/adding-a-tool.md](docs/adding-a-tool.md) for a step-by-step walkthrough. Broader conventions: [docs/project-conventions.md](docs/project-conventions.md).

---

## 📋 Changelog

See [CHANGELOG.md](CHANGELOG.md) for a detailed release history.

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

Copyright © 2026 Kurt Steven Kainzmayer

---

<p align="center">
  <sub>Built with ❤️ · Crafted by <a href="https://github.com/KurtStevenK">Kurt Steven Kainzmayer</a></sub>
</p>
