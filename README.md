<div align="center">

**English** · [Русский](README.ru.md) · [Español](README.es.md)

<br />

<img src="public/icon.svg" width="88" height="88" alt="WebBooks Logo" />

# WebBooks

**Self-hosted e-book library, built-in Web Reader, PWA, and native apps for Android (APK) and Windows (EXE) — zero external database required.**

Keep your entire e-book collection in a single portable folder on your home server, NAS, or VPS. Read seamlessly across desktop, browser PWA, Windows, and Android apps with automatic cross-device progress sync, 9 cohesive themes, 3D covers & page turns, share links, and full `.zip` backups.

<br />

<p>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk">
    <img src="https://img.shields.io/badge/Download_APK-WebBooks.apk-111111?style=for-the-badge&logo=android&logoColor=3DDC84" alt="Download Android APK" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks-Setup.exe">
    <img src="https://img.shields.io/badge/Download_Windows-WebBooks--Setup.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Download Windows Installer" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/releases">
    <img src="https://img.shields.io/badge/GitHub-Releases-24292F?style=for-the-badge&logo=github" alt="GitHub Releases" />
  </a>
  <a href="#web-version-installation-via-browser-pwa">
    <img src="https://img.shields.io/badge/Web_App-Install_via_Browser-059669?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Install Web App" />
  </a>
</p>

<p>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest">
    <img src="https://img.shields.io/github/v/release/martingrigorev/webbooks?style=flat-square&label=Latest%20Release&color=111111" alt="Latest Release" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml">
    <img src="https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml/badge.svg" alt="Build Android APK & Windows EXE" />
  </a>
  <img src="https://img.shields.io/badge/Formats-EPUB%20%C2%B7%20FB2%20%C2%B7%20MOBI%20%C2%B7%20AZW%20%C2%B7%20PDF-4B5563?style=flat-square" alt="Formats" />
  <img src="https://img.shields.io/badge/Docker-Compose_Ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Android-7.0%2B_(API_24%2B)-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android 7.0+" />
  <img src="https://img.shields.io/badge/Windows-10%2F11_(x64)-0078D4?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11 x64" />
  <img src="https://img.shields.io/badge/UI-EN%20%C2%B7%20RU%20%C2%B7%20ES-6366F1?style=flat-square" alt="Languages" />
</p>

[Features](#features) · [Screenshots](#screenshots) · [Android APK](#android-apk-app) · [Windows EXE](#windows-desktop-app) · [Browser / PWA Install](#web-version-installation-via-browser-pwa) · [Docker Setup](#docker-installation) · [Releases](https://github.com/martingrigorev/webbooks/releases)

</div>

---

## Screenshots

### Desktop Library

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-coffee.png" alt="WebBooks Desktop — Coffee Theme" width="100%" />
      <br />
      <sub><b>Coffee Theme</b> — warm paper library view</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-dark.png" alt="WebBooks Desktop — Gray Dark Theme" width="100%" />
      <br />
      <sub><b>Gray Dark Theme</b> — low-glare desktop reading hub</sub>
    </td>
  </tr>
</table>

### Mobile & Android App

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-light.jpg" alt="WebBooks Mobile — Paper Light Theme" width="230" />
      <br />
      <sub><b>Paper Light</b> — clean daylight shelf</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-dracula.jpg" alt="WebBooks Mobile — Dracula Theme" width="230" />
      <br />
      <sub><b>Dracula</b> — high-contrast purple accent</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-dark.jpg" alt="WebBooks Mobile — Gray Dark Theme" width="230" />
      <br />
      <sub><b>Gray Dark</b> — comfortable night mode</sub>
    </td>
  </tr>
</table>

---

## Features

- **7 E-Book Formats**: **EPUB**, **FB2**, **FB2.ZIP**, **MOBI**, **PRC**, **AZW**, and **PDF** with automatic cover/metadata extraction plus **Open Library** metadata and cover lookup.
- **Cross-Device Progress Sync**: Automatically syncs reading progress when returning to the app, switching tabs, or reconnecting—plus a header **Refresh** button and **pull-to-refresh** swipe down in both Android APK and mobile browsers (even updating an open reader).
- **Built-in Web Reader**: Consistent whole-book page numbering independent of font size or margins (with bottom-of-sheet numbering on mobile), single/two-page spread or vertical scroll, optional **3D Book Covers** and **3D Flipbook** turns, desktop fullscreen, custom `.ttf` / `.otf` / `.woff2` fonts, `>= 30px` margins, and **E-Ink** mode.
- **9 Cohesive Themes + UI Font Size**: **Paper**, **Coffee**, **Sage**, **Green Apple**, **Gray Dark**, **Monokai**, **Dracula**, **Nord**, and **Midnight** (plus **Auto (System)**), paired with an independent global interface font scale (`13–20px`).
- **Multi-User & Share Links**: Single **Admin** + **Reader** accounts with shared or personal shelves, reading profiles, collections, and direct share links for books, authors, series, or collections.
- **Fast on Low-End Hardware & Slow Links**: Stripped catalog snapshots, on-demand chapter loading, gzip compression, and progressive batch rendering.
- **Zero External Database**: Portable `./book` storage (`books-db.json` + uploaded files) with one-click full `.zip` backup and restore.

---

## Android APK App

The native Android client wraps your self-hosted WebBooks instance in a clean distraction-free app with native system integration and automatic cross-device sync triggers.

> **[Download Latest WebBooks.apk](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk)** · **[All GitHub Releases](https://github.com/martingrigorev/webbooks/releases)** · **[Build Workflows](https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml)**

### What the Android App Includes

- **Flexible Server Connection**: Connect to any WebBooks server via `https://` domain or local Wi-Fi/LAN `http://192.168.x.x:3026`.
- **Saved Session & Server Switcher**: Remembers your server URL and 30-day login session. Long-press the app icon and tap **Change Server** anytime to switch servers.
- **Instant & Automatic Sync**:
  - Syncs automatically when returning to the app (`onResume`), switching apps, or restoring network connectivity.
  - Supports **pull-to-refresh** (swipe down at the top of the library) and the **Refresh** button in the app header without interrupting the reader.
- **Native System Integration**:
  - Dynamically matches Android status bar and navigation bar colors to your active WebBooks theme.
  - Uploads books, covers, fonts, and `.zip` backups from Android storage and saves downloaded books or `.zip` exports straight to **Downloads**.
  - Hardware **Back** navigation inside the library and reader, plus full state retention on screen rotation.

### How to Install the APK on Android

1. Download **`WebBooks.apk`** directly from the [latest GitHub Release](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk) (or pick a specific version from [Releases](https://github.com/martingrigorev/webbooks/releases)).
2. Open the `.apk` file on your Android device (Android 7.0+ / API 24+).
3. Allow **Install unknown apps** for your browser or file manager if prompted.
4. Launch **WebBooks**, enter your server URL (e.g. `https://books.example.com` or `http://192.168.1.50:3026`), and sign in.

### Automated Versioned GitHub Releases

Every push to `main`/`master`, `v*` tag, or manual run in **[Actions → Build Apps (Android & Windows) & Auto-Release](https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml)** automatically increments the version (`v1.0.1`, `v1.0.2`, …), builds signed **`WebBooks.apk`**, installer **`WebBooks-Setup.exe`**, and portable **`WebBooks.exe`** (with `.sha256` checksums) in parallel, and publishes them together in one release under **[GitHub Releases](https://github.com/martingrigorev/webbooks/releases)**.

- **Optional preconfigured server**: set repository variable `SERVER_URL` (and optional `APP_NAME`) under **Settings → Secrets and variables → Actions → Variables**, or pass `server_url` on manual workflow run — applied to both Android and Windows builds.
- **Consistent signing key for in-place updates**: add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` to **Repository Secrets**.

---

## Windows Desktop App

Native desktop client for **Windows 10/11 (x64)** powered by Microsoft Edge WebView2 — available as both an **installer** and a **portable EXE**.

> **[Download Installer WebBooks-Setup.exe](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks-Setup.exe)** · **[Portable WebBooks.exe](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.exe)** · **[All GitHub Releases](https://github.com/martingrigorev/webbooks/releases)**

- **Installer (`WebBooks-Setup.exe`)**: multilingual wizard (EN / RU / ES), per-user install without requiring admin rights, Start Menu & optional Desktop shortcuts, clean uninstall, and seamless in-place upgrades.
- **Portable (`WebBooks.exe`)**: self-contained single `.NET 8` binary (uses the built-in Windows Edge WebView2 Runtime).
- **Persistent state**: saves your server URL, login session, and window size/position inside `%LOCALAPPDATA%\WebBooks`.
- **Auto-sync & shortcuts**: triggers sync on window focus; `F5` / `Ctrl+R` reload, `F11` fullscreen, `Ctrl+Shift+S` change server, `Alt+←/→` back/forward (also available in the right-click context menu).
- **File uploads & downloads**: upload books, covers, and backups from disk, and download books or `.zip` exports straight to your Downloads folder.

---

## Web Version Installation via Browser (PWA)

Prefer not to sideload an APK or reading on iOS / Desktop? WebBooks works as an installable **Progressive Web App (PWA)** directly from your browser and automatically offers a **Create Shortcut** prompt on first login.

<details open>
<summary><b>Android (Chrome / Edge / Brave / Yandex)</b></summary>

1. Open your WebBooks server URL in the mobile browser and sign in.
2. Tap **Create Shortcut** on the welcome banner, or open the browser menu (**⋮**).
3. Choose **Install app** or **Add to Home screen** and confirm.
4. Open **WebBooks** from your home screen in a clean standalone window.

</details>

<details open>
<summary><b>iPhone & iPad (Safari)</b></summary>

1. Open your WebBooks server URL in **Safari** (`https://` is recommended for standalone fullscreen mode).
2. Tap **Share** (`↑` in the Safari toolbar).
3. Tap **Add to Home Screen** → **Add**.

</details>

<details open>
<summary><b>Desktop — Windows / macOS / Linux (Chrome / Edge / Brave)</b></summary>

1. Open your WebBooks URL in Chrome, Edge, or Brave.
2. Click the **Install** icon in the address bar, **or** open **⋮** → **Cast, save, and share** → **Install page as app…** / **Create shortcut…** (check **Open as window**).
3. Launch **WebBooks** from your Desktop, Dock, or Start Menu.

</details>

---

## Docker Installation

1. Clone the repository and start the container:

```bash
git clone https://github.com/martingrigorev/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Open `http://localhost:3026` in your browser and create the initial **admin** password on the setup screen.

All books, covers, fonts, and `books-db.json` are persisted on the host inside `./book` (`BOOKS_DATA_DIR=/book`).

### Environment Variables (Optional)

Configure in `docker-compose.yml` or `.env` (template in `.env.example`):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3026` | HTTP port inside the container |
| `BOOKS_DATA_DIR` | `/book` | Directory storing `books-db.json` and uploaded files |
| `SESSION_SECRET` | random per boot | Persistent secret so sessions survive container restarts |
| `ADMIN_PASSWORD` | — | Optional preconfigured password for `admin` |

### Updating & Full `.zip` Backup

```bash
git pull
docker compose up -d --build
```

> Use **Settings → Export Full Backup (.zip)** anytime to download a complete archive of your books, covers, accounts, profiles, collections, and reading progress.

---

<div align="center">

[Report a Bug](https://github.com/martingrigorev/webbooks/issues/new?template=bug_report.yml) · [Request a Feature](https://github.com/martingrigorev/webbooks/issues/new?template=feature_request.yml) · [All Releases](https://github.com/martingrigorev/webbooks/releases)

</div>
