<div align="center">

[English](README.md) · [Русский](README.ru.md) · **Español**

<br />

<img src="public/icon.svg" width="88" height="88" alt="Logotipo de WebBooks" />

# WebBooks

**Biblioteca digital autohospedada, lector web integrado, PWA y apps nativas para Android (APK) y Windows (EXE) — sin bases de datos externas.**

Guarda toda tu colección en una carpeta portable en tu servidor, NAS o VPS. Lee en ordenador, navegador (PWA), app Windows y app Android con sincronización automática de progreso entre dispositivos, 9 temas unificados, portadas y paso de página 3D, enlaces compartidos y respaldos completos en `.zip`.

<br />

<p>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk">
    <img src="https://img.shields.io/badge/Descargar_APK-WebBooks.apk-111111?style=for-the-badge&logo=android&logoColor=3DDC84" alt="Descargar APK de Android" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks-Setup.exe">
    <img src="https://img.shields.io/badge/Descargar_Windows-WebBooks--Setup.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Descargar instalador de Windows" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/releases">
    <img src="https://img.shields.io/badge/GitHub-Releases-24292F?style=for-the-badge&logo=github" alt="Lanzamientos en GitHub" />
  </a>
  <a href="#instalación-de-la-versión-web-desde-el-navegador-pwa">
    <img src="https://img.shields.io/badge/App_Web-Instalar_desde_navegador-059669?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Instalar aplicación web" />
  </a>
</p>

<p>
  <a href="https://github.com/martingrigorev/webbooks/releases/latest">
    <img src="https://img.shields.io/github/v/release/martingrigorev/webbooks?style=flat-square&label=Último%20Release&color=111111" alt="Último Release" />
  </a>
  <a href="https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml">
    <img src="https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml/badge.svg" alt="Compilación Android APK y Windows EXE" />
  </a>
  <img src="https://img.shields.io/badge/Formatos-EPUB%20%C2%B7%20FB2%20%C2%B7%20MOBI%20%C2%B7%20AZW%20%C2%B7%20PDF-4B5563?style=flat-square" alt="Formatos" />
  <img src="https://img.shields.io/badge/Docker-Compose_Ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Android-7.0%2B_(API_24%2B)-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android 7.0+" />
  <img src="https://img.shields.io/badge/Windows-10%2F11_(x64)-0078D4?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11 x64" />
  <img src="https://img.shields.io/badge/Idiomas-ES%20%C2%B7%20EN%20%C2%B7%20RU-6366F1?style=flat-square" alt="Idiomas" />
</p>

[Funciones](#funciones-principales) · [Capturas](#capturas-de-pantalla) · [App Android APK](#aplicación-android-apk) · [App Windows EXE](#aplicación-windows-exe) · [Versión Web / Navegador](#instalación-de-la-versión-web-desde-el-navegador-pwa) · [Docker](#instalación-con-docker) · [Releases](https://github.com/martingrigorev/webbooks/releases)

</div>

---

## Capturas de pantalla

### Versión de escritorio

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-coffee.png" alt="WebBooks Escritorio — Tema Café" width="100%" />
      <br />
      <sub><b>Tema Café</b> — tonos cálidos de papel para lectura cómoda</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-dark.png" alt="WebBooks Escritorio — Tema Gris Oscuro" width="100%" />
      <br />
      <sub><b>Tema Gris Oscuro</b> — biblioteca nocturna sin reflejos</sub>
    </td>
  </tr>
</table>

### Versión móvil y app Android

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-light.jpg" alt="WebBooks Móvil — Tema Papel" width="230" />
      <br />
      <sub><b>Papel (claro)</b> — estantería diurna limpia</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-dracula.jpg" alt="WebBooks Móvil — Tema Dracula" width="230" />
      <br />
      <sub><b>Dracula</b> — alto contraste con acento violeta</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/mobile-dark.jpg" alt="WebBooks Móvil — Tema Gris Oscuro" width="230" />
      <br />
      <sub><b>Gris Oscuro</b> — ideal para lectura nocturna</sub>
    </td>
  </tr>
</table>

---

## Funciones principales

- **7 formatos compatibles**: **EPUB**, **FB2**, **FB2.ZIP**, **MOBI**, **PRC**, **AZW** y **PDF** con extracción automática de portadas y metadatos + búsqueda en **Open Library**.
- **Sincronización entre dispositivos**: actualiza automáticamente el progreso al volver a la app, cambiar de pestaña o recuperar la red, además de un botón de **Actualizar** en la cabecera y gesto de **deslizar hacia abajo** (incluso con el lector abierto).
- **Lector web integrado**: numeración continua de páginas en todo el libro (con numeración en la parte inferior en móvil), vista de 1 o 2 páginas o desplazamiento vertical, efecto opcional de **portadas 3D** y **Flipbook 3D**, pantalla completa, carga de fuentes (`.ttf`, `.otf`, `.woff2`), márgenes (`>= 30px`) y modo **E-Ink**.
- **9 temas unificados y tamaño de interfaz**: **Papel**, **Café**, **Salvia**, **Manzana verde**, **Gris Oscuro**, **Monokai**, **Dracula**, **Nord** y **Midnight** (más **Automático**) junto a un ajuste global de fuente de la interfaz (`13–20px`).
- **Multiusuario y enlaces compartidos**: administrador único y lectores con biblioteca personal o compartida, perfiles de lectura, colecciones y enlaces para compartir libros, autores, series o colecciones.
- **Rápido en hardware modesto y redes lentas**: carga ligera del catálogo, capítulos bajo demanda, compresión gzip y renderizado por lotes.
- **Sin base de datos externa**: todo vive en `./book` (`books-db.json` y archivos) con respaldo y restauración completa en `.zip`.

---

## Aplicación Android APK

El cliente nativo de Android abre tu servidor WebBooks en una app sin barras de navegador, con sincronización automática e integración del sistema.

> **[Descargar último WebBooks.apk](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk)** · **[Todos los Releases](https://github.com/martingrigorev/webbooks/releases)** · **[Compilaciones en Actions](https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml)**

### Características del APK

- **Conexión directa a tu servidor**: compatible con dominios `https://` y direcciones locales Wi-Fi/LAN como `http://192.168.1.x:3026`.
- **Sesión persistente y cambio de servidor**: guarda tu servidor y sesión durante 30 días. Mantén pulsado el icono de la app y toca **Cambiar servidor** cuando necesites cambiarlo.
- **Sincronización automática y manual**:
  - Se sincroniza al volver a la aplicación (`onResume`) o recuperar la conexión.
  - Incluye gesto **deslizar hacia abajo (Pull-to-Refresh)** y botón de actualización en la cabecera.
- **Integración nativa con Android**:
  - Adapta los colores de la barra de estado y navegación al tema activo de WebBooks.
  - Permite subir libros, portadas, fuentes y copias `.zip` desde el dispositivo y guarda descargas directamente en **Descargas**.
  - Navegación con **Atrás** y conservación de lectura al girar la pantalla.

### Cómo instalar el APK en Android

1. Descarga **`WebBooks.apk`** desde el [último Release en GitHub](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.apk) o elige una versión en [Releases](https://github.com/martingrigorev/webbooks/releases).
2. Abre el archivo `.apk` en tu móvil o tablet (Android 7.0+ / API 24+).
3. Si el sistema lo solicita, habilita **Instalar aplicaciones desconocidas** para tu navegador o gestor de archivos.
4. Abre **WebBooks**, introduce la URL de tu servidor (por ejemplo `https://books.example.com` o `http://192.168.1.50:3026`) e inicia sesión.

### Versiones y Releases automáticos en GitHub

Cada push a `main`/`master`, etiqueta `v*` o ejecución en **[Actions → Build Apps (Android & Windows) & Auto-Release](https://github.com/martingrigorev/webbooks/actions/workflows/build-apk.yml)** incrementa automáticamente la versión (`v1.0.1`, `v1.0.2`, …), compila en paralelo un **`WebBooks.apk`** firmado, el instalador **`WebBooks-Setup.exe`** y el ejecutable portable **`WebBooks.exe`** (+ sumas `.sha256`), y los publica juntos en un solo release en **[GitHub Releases](https://github.com/martingrigorev/webbooks/releases)**.

- **URL preconfigurada**: indica `server_url` en la ejecución manual o guarda `SERVER_URL` (y opcionalmente `APP_NAME`) en **Settings → Secrets and variables → Actions → Variables** (aplica a Android y Windows).
- **Firma constante para actualizaciones**: configura `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD` en **Secrets**.

---

## Aplicación Windows EXE

Cliente de escritorio para **Windows 10/11 (x64)** basado en Microsoft Edge WebView2 — disponible como **instalador** y versión **portable**.

> **[Descargar instalador WebBooks-Setup.exe](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks-Setup.exe)** · **[Portable WebBooks.exe](https://github.com/martingrigorev/webbooks/releases/latest/download/WebBooks.exe)** · **[Todos los Releases](https://github.com/martingrigorev/webbooks/releases)**

- **Instalador (`WebBooks-Setup.exe`)**: asistente multilingüe (ES / EN / RU), instalación sin permisos de administrador obligatorios, accesos directos en Menú Inicio y Escritorio (opcional), desinstalación limpia y actualización automática sobre la versión anterior.
- **Portable (`WebBooks.exe`)**: archivo `.exe` único sin instalación (`.NET 8` integrado; usa el runtime Edge WebView2 de Windows).
- **Sesión y ventana persistentes**: guarda servidor, sesión y tamaño/posición de ventana en `%LOCALAPPDATA%\WebBooks`.
- **Sincronización y atajos**: sincroniza al recuperar el foco; `F5` / `Ctrl+R` recargar, `F11` pantalla completa, `Ctrl+Shift+S` cambiar servidor, `Alt+←/→` atrás/adelante (también en el menú contextual).
- **Subidas y descargas**: sube libros, portadas y copias `.zip`, y guarda descargas en tu carpeta **Descargas**.

---

## Instalación de la versión web desde el navegador (PWA)

WebBooks puede instalarse como **Progressive Web App (PWA)** directamente desde el navegador en iOS, Android y ordenador. Al iniciar sesión por primera vez, también muestra un aviso para crear el acceso directo.

<details open>
<summary><b>Android (Chrome / Edge / Brave)</b></summary>

1. Abre tu servidor WebBooks en el navegador móvil e inicia sesión.
2. Toca **Crear acceso directo** o abre el menú del navegador (**⋮**).
3. Pulsa **Instalar aplicación** o **Añadir a la pantalla de inicio**.

</details>

<details open>
<summary><b>iPhone e iPad (Safari)</b></summary>

1. Abre tu servidor WebBooks en **Safari** (se recomienda `https://` para pantalla completa).
2. Toca el botón **Compartir** (`↑`).
3. Selecciona **Añadir a la pantalla de inicio** → **Añadir**.

</details>

<details open>
<summary><b>Escritorio — Windows / macOS / Linux (Chrome / Edge / Brave)</b></summary>

1. Abre tu servidor WebBooks en Chrome, Edge o Brave.
2. Haz clic en el icono **Instalar** de la barra de direcciones, **o** abre **⋮** → **Transmitir, guardar y compartir** → **Instalar página como aplicación…** / **Crear acceso directo…** (marca **Abrir como ventana**).

</details>

---

## Instalación con Docker

1. Clona el repositorio y levanta el contenedor:

```bash
git clone https://github.com/martingrigorev/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Abre `http://localhost:3026` en tu navegador y crea la contraseña inicial de **admin**.

Todos los libros, portadas, fuentes y `books-db.json` se guardan automáticamente en `./book` (`BOOKS_DATA_DIR=/book`).

### Variables de entorno (opcionales)

Se configuran en `docker-compose.yml` o `.env` (ver `.env.example`):

| Variable | Valor por defecto | Descripción |
| :--- | :--- | :--- |
| `PORT` | `3026` | Puerto HTTP dentro del contenedor |
| `BOOKS_DATA_DIR` | `/book` | Carpeta donde se guardan `books-db.json` y los archivos |
| `SESSION_SECRET` | aleatorio | Secreto persistente para mantener las sesiones tras reiniciar |
| `ADMIN_PASSWORD` | — | Contraseña inicial opcional para `admin` |

### Actualización y copia de seguridad

```bash
git pull
docker compose up -d --build
```

> Usa **Ajustes → Exportar copia completa (.zip)** cuando quieras descargar un respaldo íntegro con libros, portadas, usuarios, perfiles, colecciones y progreso.

---

<div align="center">

[Reportar un error](https://github.com/martingrigorev/webbooks/issues/new?template=bug_report.yml) · [Sugerir una función](https://github.com/martingrigorev/webbooks/issues/new?template=feature_request.yml) · [Todos los Releases](https://github.com/martingrigorev/webbooks/releases)

</div>
