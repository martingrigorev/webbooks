<div align="center">

[English](README.md) · **Русский** · [Español](README.es.md)

<br />

<img src="public/icon.svg" width="88" height="88" alt="Логотип WebBooks" />

# WebBooks

**Автономная веб-библиотека, встроенная читалка, PWA и нативные приложения для Android (APK) и Windows (EXE) — без внешних баз данных.**

Храните всю библиотеку электронных книг в одной папке на домашнем сервере, NAS или VPS. Читайте на компьютере, в браузере (PWA), в Windows- и Android-приложении с автоматической синхронизацией прогресса между устройствами, 9 едиными темами, 3D-обложками и полным бэкапом в один `.zip`-архив.

<br />

<p>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk">
    <img src="https://img.shields.io/badge/Скачать_APK-WebBooks.apk-111111?style=for-the-badge&logo=android&logoColor=3DDC84" alt="Скачать Android APK" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks-Setup.exe">
    <img src="https://img.shields.io/badge/Скачать_Windows-WebBooks--Setup.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Скачать установщик Windows" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/releases">
    <img src="https://img.shields.io/badge/GitHub-Релизы-24292F?style=for-the-badge&logo=github" alt="Релизы на GitHub" />
  </a>
  <a href="#установка-веб-версии-через-браузер-pwa">
    <img src="https://img.shields.io/badge/Веб--версия-Установить_через_браузер-059669?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Установить веб-приложение" />
  </a>
</p>

<p>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest">
    <img src="https://img.shields.io/github/v/release/martingrigorev/webbooks?style=flat-square&label=Последний%20релиз&color=111111" alt="Последний релиз" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/martingrigorev/webbooks/build-apk.yml?style=flat-square&label=Сборка%20APK%20%26%20EXE" alt="Сборка Android APK и Windows EXE" />
  </a>
  <img src="https://img.shields.io/badge/Форматы-EPUB%20%C2%B7%20FB2%20%C2%B7%20MOBI%20%C2%B7%20AZW%20%C2%B7%20PDF-4B5563?style=flat-square" alt="Форматы" />
  <img src="https://img.shields.io/badge/Docker-Compose_Ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Android-7.0%2B_(API_24%2B)-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android 7.0+" />
  <img src="https://img.shields.io/badge/Windows-10%2F11_(x64)-0078D4?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11 x64" />
  <img src="https://img.shields.io/badge/Языки-RU%20%C2%B7%20EN%20%C2%B7%20ES-6366F1?style=flat-square" alt="Языки" />
</p>

[Возможности](#возможности) · [Скриншоты](#скриншоты) · [Приложение Android APK](#приложение-android-apk) · [Приложение Windows EXE](#приложение-windows-exe) · [Веб-версия / Браузер](#установка-веб-версии-через-браузер-pwa) · [Установка Docker](#установка-через-docker) · [Релизы](https://github.com/martingrigorev/webbooks/releases)

</div>

---

## Скриншоты

### Интерфейс на компьютере

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-coffee.png" alt="WebBooks на ПК — Кофейная тема" width="100%" />
      <br />
      <sub><b>Кофейная тема</b> — тёплый бумажный режим библиотеки</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-dark.png" alt="WebBooks на ПК — Тёмная тема" width="100%" />
      <br />
      <sub><b>Серая тёмная тема</b> — комфортный тёмный режим без бликов</sub>
    </td>
  </tr>
</table>

### Мобильная версия и Android-приложение

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-light.jpg" alt="WebBooks на смартфоне — Светлая тема" width="230" />
      <br />
      <sub><b>Бумага (светлая)</b> — чёткая дневная полка</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-dracula.jpg" alt="WebBooks на смартфоне — Тема Dracula" width="230" />
      <br />
      <sub><b>Dracula</b> — контрастная тёмная палитра</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-dark.jpg" alt="WebBooks на смартфоне — Серая тёмная тема" width="230" />
      <br />
      <sub><b>Серая тёмная</b> — для чтения вечером и ночью</sub>
    </td>
  </tr>
</table>

---

## Возможности

- **7 форматов книг**: **EPUB**, **FB2**, **FB2.ZIP**, **MOBI**, **PRC**, **AZW** и **PDF** с автоматическим разбором обложек и метаданных + поиск описаний и обложек через **Open Library**.
- **Синхронизация между устройствами**: прогресс чтения автоматически подтягивается с сервера при возврате в приложение, смене вкладки и восстановлении сети, а также по кнопке обновления в шапке или свайпом вниз (включая обновление позиции прямо в открытой читалке).
- **Встроенная читалка**: сквозная нумерация страниц по всей книге независимо от размера шрифта и отступов (на смартфоне нумерация выводится внизу листа), 1 или 2 страницы на экране, вертикальный скролл, опциональные **3D-обложки** и **3D-листание (Flipbook)**, полноэкранный режим на ПК, загрузка своих шрифтов (`.ttf`, `.otf`, `.woff2`), отступы (`>= 30px`) и режим **E-Ink**.
- **9 единых тем и масштаб интерфейса**: **Бумага**, **Кофейная**, **Шалфей**, **Зелёное яблоко**, **Серая тёмная**, **Monokai**, **Dracula**, **Nord**, **Midnight** (+ режим **Авто**) и отдельная настройка размера шрифта интерфейса (`13–20px`).
- **Пользователи и ссылки «Поделиться»**: один **Администратор** и аккаунты **Читателей** с общей или личной библиотекой, профилями чтения, коллекциями и обменом книгами, авторами, сериями и подборками по ссылке.
- **Быстрая работа на слабом железе и медленном интернете**: облегчённый снимок каталога, подгрузка глав по требованию, gzip-сжатие и порционный рендер карточек.
- **Без внешних баз данных**: всё хранится в `./book` (`books-db.json` и файлы книг), с полным экспортом и восстановлением в один `.zip`-архив.

---

## Приложение Android APK

Нативный Android-клиент открывает вашу библиотеку в отдельном приложении без адресной строки браузера, синхронизирует прогресс с сервером и подстраивается под системную тему.

> **[Скачать актуальный WebBooks.apk](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk)** · **[Все релизы на GitHub](https://github.com/martingrigorev/webbooks/releases)** · **[Сборки в Actions](https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml)**

### Что умеет Android-приложение

- **Подключение к вашему серверу**: работает как с внешним доменом по `https://`, так и в локальной домашней сети / NAS вида `http://192.168.1.x:3026`.
- **Память адреса и переключение сервера**: запоминает URL и 30-дневную сессию входа. Чтобы сменить сервер, зажмите иконку приложения и выберите **Сменить сервер**.
- **Автоматическая и ручная синхронизация**:
  - Автоматически обновляет прогресс чтения при открытии/возврате в приложение, переключении окон и восстановлении интернета.
  - Поддерживает нативный **свайп вниз (Pull-to-Refresh)** и **кнопку обновления в шапке** (внутри читалки свайп обновления отключён, чтобы не мешать листанию).
- **Интеграция с Android**:
  - Автоматически перекрашивает системную строку состояния и панель навигации в цвета активной темы WebBooks.
  - Позволяет загружать книги, обложки, шрифты и `.zip`-бэкапы прямо из памяти телефона, а скачанные книги и архивы сохраняет в **Загрузки (Downloads)**.
  - Поддерживает аппаратную кнопку **Назад** и сохраняет точную позицию чтения при повороте экрана.

### Как установить APK на Android

1. Скачайте **`WebBooks.apk`** напрямую из [последнего релиза](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk) или выберите нужную версию в разделе [Releases](https://github.com/martingrigorev/webbooks/releases).
2. Откройте `.apk`-файл на смартфоне или планшете (Android 7.0+ / API 24+).
3. Если система запросит разрешение, включите **установку из неизвестных источников** для браузера или файлового менеджера.
4. Запустите **WebBooks**, введите адрес вашего сервера (например `https://books.example.com` или `http://192.168.1.50:3026`) и войдите в аккаунт.

### Авторелизы и версионирование на GitHub

При каждом пуше в `main`/`master`, теге `v*` или ручном запуске **[Actions → Build Apps (Android & Windows) & Auto-Release](https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml)** автоматически создаётся новая инкрементальная версия (`v1.0.1`, `v1.0.2`, …), параллельно собираются подписанный **`WebBooks.apk`**, установщик **`WebBooks-Setup.exe`** и портативный **`WebBooks.exe`** (вместе с файлами `.sha256`), и все файлы сразу публикуются в одном релизе в разделе **[Releases](https://github.com/martingrigorev/webbooks/releases)**.

- **Адрес сервера по умолчанию**: укажите `server_url` при ручном запуске workflow или сохраните переменную `SERVER_URL` (и опционально `APP_NAME`) в **Settings → Secrets and variables → Actions → Variables** — адрес автоматически вошьётся и в APK, и в Windows-клиент.
- **Единый ключ подписи для обновлений**: добавьте секреты `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` в **Repository Secrets**, чтобы новые релизы ставились поверх старой версии.

---

## Приложение Windows EXE

Настольный клиент для **Windows 10/11 (x64)** на базе Microsoft Edge WebView2 — доступен в виде **установщика** и **портативной версии**.

> **[Скачать установщик WebBooks-Setup.exe](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks-Setup.exe)** · **[Портативный WebBooks.exe](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.exe)** · **[Все релизы на GitHub](https://github.com/martingrigorev/webbooks/releases)**

- **Установщик (`WebBooks-Setup.exe`)**: мультиязычный мастер (RU / EN / ES), установка без обязательных прав администратора, ярлык в меню «Пуск» и на рабочем столе (по желанию), чистое удаление и обновление поверх старой версии.
- **Портативный (`WebBooks.exe`)**: один автономный `.exe`-файл без установки (`.NET 8` уже встроен внутрь, нужен только стандартный Microsoft Edge WebView2 Runtime, предустановленный в Windows 10/11).
- **Память сессии и окна**: сохраняет адрес сервера, вход, положение и размер окна в `%LOCALAPPDATA%\WebBooks`.
- **Автосинхронизация и удобные клавиши**: обновляет прогресс при возврате фокуса в окно; `F5` / `Ctrl+R` — обновить, `F11` — полный экран, `Ctrl+Shift+S` — сменить сервер, `Alt+←/→` — назад/вперёд (также доступно в контекстном меню по правому клику).
- **Файлы и загрузки**: загрузка книг/обложек/бэкапов с ПК и сохранение скачанных файлов в стандартную папку **Загрузки**.

---

## Установка веб-версии через браузер (PWA)

WebBooks работает как полноценное веб-приложение (PWA), которое устанавливается за пару нажатий из браузера на смартфон, планшет или компьютер. После первого входа WebBooks сам предложит создать ярлык.

<details open>
<summary><b>Android (Chrome / Яндекс Браузер / Edge / Brave)</b></summary>

1. Откройте адрес вашего сервера WebBooks в мобильном браузере и войдите.
2. Нажмите **Создать ярлык** на приветственном баннере или откройте меню браузера (**⋮**).
3. Выберите **Установить приложение** или **Добавить на главный экран**.
4. Приложение **WebBooks** появится среди установленных программ и будет открываться без рамок браузера.

</details>

<details open>
<summary><b>iPhone и iPad (Safari)</b></summary>

1. Откройте адрес вашего сервера WebBooks в **Safari** (для полноэкранного режима без панели Safari рекомендуется `https://`).
2. Нажмите кнопку **Поделиться** (`↑` на панели Safari).
3. Нажмите **На экран «Домой»** → **Добавить**.

</details>

<details open>
<summary><b>Компьютер — Windows / macOS / Linux (Chrome / Edge / Brave / Яндекс)</b></summary>

1. Откройте ваш сервер WebBooks в браузере.
2. Нажмите значок **Установить** в правой части адресной строки **или** откройте меню (**⋮**) → **Сохранить и поделиться** / **Приложения** → **Установить приложение WebBooks** / **Создать ярлык…** (поставьте галочку **Открывать в отдельном окне**).
3. Закрепите **WebBooks** на рабочем столе, панели задач или в Dock.

</details>

---

## Установка через Docker

1. Склонируйте репозиторий и запустите контейнер:

```bash
git clone https://github.com/martingrigorev/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Откройте `http://localhost:3026` в браузере и задайте пароль администратора (`admin`) на экране первого запуска.

Все книги, обложки, шрифты и база данных `books-db.json` сохраняются на хосте в папке `./book` (`BOOKS_DATA_DIR=/book`).

### Переменные окружения (опционально)

Настраиваются в `docker-compose.yml` или `.env` (шаблон — `.env.example`):

| Переменная | По умолчанию | Описание |
| :--- | :--- | :--- |
| `PORT` | `3026` | Порт сервера внутри контейнера |
| `BOOKS_DATA_DIR` | `/book` | Папка хранения `books-db.json` и файлов книг |
| `SESSION_SECRET` | случайный | Секрет подписи сессий (чтобы не разлогинивало после перезапуска) |
| `ADMIN_PASSWORD` | — | Предварительный пароль для `admin` вместо экрана первичной настройки |

### Обновление и полный `.zip`-бэкап

```bash
git pull
docker compose up -d --build
```

> В любой момент через **Настройки → Экспорт полной резервной копии (.zip)** можно выгрузить архив со всеми книгами, обложками, пользователями, профилями, коллекциями и прогрессом чтения.

---

<div align="center">

[Сообщить об ошибке](https://github.com/martingrigorev/webbooks/issues/new?template=bug_report.yml) · [Предложить идею](https://github.com/martingrigorev/webbooks/issues/new?template=feature_request.yml) · [Все релизы](https://github.com/martingrigorev/webbooks/releases)

</div>
