<div align="center">

**English** · [Русский](README.ru.md) · [Español](README.es.md)

# WebBooks

**Self-hosted e-book library and Progressive Web App (PWA) reader — zero external database required.**

Store your book collection in one portable folder, read in 9 cohesive themes across desktop and mobile, share books between users by link, and back up everything in a single `.zip` archive.

<p>
  <img src="./public/assets/aistudio/books-02_f208872d.png" alt="WebBooks — Coffee Theme" width="49%" />
  <img src="./public/assets/aistudio/books-01_37e1f4a8.png" alt="WebBooks — Dark Theme" width="49%" />
</p>

</div>

---

## Features

- **Supported Formats**: **EPUB**, **FB2**, **FB2.ZIP**, **MOBI**, **PRC**, **AZW**, and **PDF** with automatic cover and metadata extraction + **Open Library** metadata lookup.
- **Built-in Web Reader**: Whole-book progress tracking, single/two-page spread or continuous scroll, optional **3D Flipbook** page turns and **3D Book Covers**, fullscreen mode on desktop, customizable typography and margins (`>= 30px`).
- **9 Unified Themes**: **Light**, **Coffee**, **Sage**, **Green Apple**, **Dark**, **Monokai**, **Dracula**, **Nord**, **Midnight** (plus **E-Ink** mode in the reader).
- **Multi-User & Share Links**: Single Admin + Reader accounts with personal or shared admin shelves, plus direct share links for individual books, authors, series, or collections.
- **Full `.zip` Backup & Restore**: One-click export and restore of all books, covers, accounts, profiles, collections, and progress.
- **PWA-Ready**: Installable directly onto iOS, Android, and desktop home screens with localized **EN / RU / ES** UI.

---

## Docker Installation

1. Clone the repository and start the container:

```bash
git clone https://github.com/<your-username>/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Open `http://localhost:3025` in your browser and create the initial **admin** password on the setup screen.

All books, covers, and database data are persisted automatically in `./book` (`BOOKS_DATA_DIR=/book`).

### Optional Environment Variables

You can customize these inside `docker-compose.yml` or an `.env` file (see `.env.example`):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3025` | HTTP port inside the container |
| `BOOKS_DATA_DIR` | `/book` | Directory storing `books-db.json` and uploaded files |
| `SESSION_SECRET` | random per boot | Persistent secret so login sessions survive container restarts |
| `ADMIN_PASSWORD` | — | Optional preconfigured password for `admin` |

### Updating

```bash
git pull
docker compose up -d --build
```
