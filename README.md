<div align="center">

**English** · [Русский](README.ru.md) · [Español](README.es.md)

<br />

<img src="public/icon.svg" width="84" height="84" alt="WebBooks Logo" />

# WebBooks

**Self-hosted e-book library, built-in Web Reader, PWA, and native Android APK — zero external database required.**

Store your entire collection in a single portable folder, read across desktop and mobile in 9 cohesive themes, install as a browser app or native Android APK, share books by link, and back up everything in one `.zip` archive.

<br />

<p>
  <a href="https://github.com/<your-username>/webbooks/releases/latest/download/WebBooks.apk">
    <img src="https://img.shields.io/badge/Download_APK-WebBooks.apk-111111?style=for-the-badge&logo=android&logoColor=3DDC84" alt="Download Android APK" />
  </a>
  <a href="https://github.com/<your-username>/webbooks/releases">
    <img src="https://img.shields.io/badge/GitHub-Releases-24292F?style=for-the-badge&logo=github" alt="GitHub Releases" />
  </a>
  <a href="#web-version-installation-via-browser-pwa">
    <img src="https://img.shields.io/badge/Web_App-Install_via_Browser-059669?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Install Web App" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Formats-EPUB%20%C2%B7%20FB2%20%C2%B7%20MOBI%20%C2%B7%20AZW%20%C2%B7%20PDF-4B5563?style=flat-square" alt="Formats" />
  <img src="https://img.shields.io/badge/Docker-Compose_Ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Android-7.0%2B_(API_24%2B)-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android 7.0+" />
  <img src="https://img.shields.io/badge/UI_Languages-EN%20%C2%B7%20RU%20%C2%B7%20ES-6366F1?style=flat-square" alt="Languages" />
</p>

[Features](#features) · [Screenshots](#screenshots) · [Android APK](#android-apk-app) · [Browser / PWA Install](#web-version-installation-via-browser-pwa) · [Docker Setup](#docker-installation)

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
      <sub><b>Gray Dark</b> — AMOLED-friendly night mode</sub>
    </td>
  </tr>
</table>

---

## Features

- **7 E-Book Formats**: **EPUB**, **FB2**, **FB2.ZIP**, **MOBI**, **PRC**, **AZW**, and **PDF** with automatic cover and metadata extraction, plus **Open Library** metadata & cover import.
- **Built-in Web Reader**: Consistent whole-book page numbering regardless of font size or margins, single/two-page spread or vertical scroll, optional **3D Book Covers** and **3D Flipbook** page turns, desktop fullscreen, custom `.ttf` / `.otf` / `.woff2` font uploads, and **E-Ink** reader mode.
- **9 Cohesive Themes + UI Scaling**: **Paper**, **Coffee**, **Sage**, **Green Apple**, **Gray Dark**, **Monokai**, **Dracula**, **Nord**, and **Midnight** (plus **Auto (System)**) and configurable global interface font size (`13–20px`, independent from reader text).
- **Multi-User & Share Links**: Single **Admin** + **Reader** accounts with personal or shared admin libraries, reading profiles, collections, and shareable links for individual books, authors, series, or collections.
- **Optimized for NAS & Slow Networks**: Stripped snapshot catalog payload, on-demand chapter loading, gzip compression, and progressive card batching.
- **Zero External Database**: Everything lives in `./book` (`books-db.json` + uploaded files) with one-click full `.zip` backup and restore.

---

## Android APK App

Use the native Android client to keep your self-hosted library one tap away without browser address bars.

> **[Download Latest WebBooks.apk](https://github.com/<your-username>/webbooks/releases/latest/download/WebBooks.apk)** · **[Browse All Releases](https://github.com/<your-username>/webbooks/releases)**

### What the Android App Includes

- **Direct Server Connection**: Connect to any WebBooks instance over `https://` or local Wi-Fi/LAN `http://192.168.x.x:3026`.
- **Saved Session & Server Switcher**: Remembers your server URL and login cookies across launches. Long-press the app icon and tap **Change Server** anytime to switch servers.
- **Native System Integration**:
  - Automatically syncs Android status bar and navigation bar colors with your active WebBooks theme.
  - Supports uploading books, custom covers, fonts, and `.zip` backups directly from Android storage.
  - Saves downloaded books and full `.zip` backups straight to your device's **Downloads** folder.
  - Supports hardware **Back** navigation and preserves your exact reading position across screen rotations.

### How to Install the APK on Android

1. Download **`WebBooks.apk`** from the [latest GitHub Release](https://github.com/<your-username>/webbooks/releases/latest).
2. Open the `.apk` file on your Android phone or tablet (Android 7.0+ / API 24+).
3. When prompted, allow **Install unknown apps** for your browser or file manager.
4. Launch **WebBooks**, enter your server URL (for example `https://books.example.com` or `http://192.168.1.50:3026`), and sign in.

### Automated GitHub Releases & Custom APK Builds

Every push to `main`/`master`, tag `v*`, or manual run of **Actions → Build Android APK & Publish Release** builds a signed `WebBooks.apk` (+ `.sha256` checksum) and automatically publishes it to **GitHub Releases** (`latest` rolling release or versioned `v*` tag release).

- **Pre-fill server URL**: Enter `server_url` when running the workflow manually, or save repository variable `SERVER_URL` (and optional `APP_NAME`) under **Settings → Secrets and variables → Actions → Variables**.
- **Consistent app signing**: Add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` under **Repository Secrets** so updates install seamlessly over existing versions.

---

## Web Version Installation via Browser (PWA)

WebBooks works as an installable **Progressive Web App (PWA)** right from your browser—ideal for iOS/iPadOS, Android devices without sideloading, and Windows/macOS/Linux desktops. After your first login, WebBooks also offers a built-in **Create Shortcut** prompt.

<details open>
<summary><b>Android (Chrome / Edge / Brave / Yandex)</b></summary>

1. Open your WebBooks server URL in the mobile browser and sign in.
2. Tap **Create Shortcut** on the welcome banner, or open browser menu (**⋮**).
3. Select **Install app** or **Add to Home screen** and confirm.
4. Launch **WebBooks** from your home screen in a clean app window.

</details>

<details open>
<summary><b>iPhone & iPad (Safari)</b></summary>

1. Open your WebBooks server URL in **Safari** (HTTPS is recommended for full standalone window mode).
2. Tap the **Share** button (`↑` at the bottom or top toolbar).
3. Scroll down and tap **Add to Home Screen** → **Add**.

</details>

<details open>
<summary><b>Desktop — Windows / macOS / Linux (Chrome / Edge / Brave)</b></summary>

1. Open your WebBooks server URL in Chrome, Edge, or Brave.
2. Click the **Install** icon on the right side of the address bar, **or** open the browser menu (**⋮**) → **Cast, save, and share** → **Install page as app…** (or **Create shortcut…** with **Open as window** checked).
3. Pin **WebBooks** to your Desktop, Dock, or Taskbar.

</details>

---

## Docker Installation

1. Clone the repository and start the container:

```bash
git clone https://github.com/<your-username>/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Open `http://localhost:3026` in your browser and set the initial **admin** password on the setup screen.

All books, covers, fonts, and `books-db.json` are persisted on the host inside `./book` (`BOOKS_DATA_DIR=/book`).

### Environment Variables (Optional)

Configure inside `docker-compose.yml` or an `.env` file (see `.env.example`):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3026` | HTTP port inside the container |
| `BOOKS_DATA_DIR` | `/book` | Directory storing `books-db.json` and uploaded book files |
| `SESSION_SECRET` | random per boot | Persistent secret so login sessions survive container restarts |
| `ADMIN_PASSWORD` | — | Optional preconfigured password for `admin` |

### Updating & Full Backup

```bash
git pull
docker compose up -d --build
```

> Before major migrations or server moves, use **Settings → Export Full Backup (.zip)** to download a complete archive of all books, covers, accounts, profiles, collections, and reading progress.
