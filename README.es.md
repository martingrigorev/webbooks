<div align="center">

[English](README.md) · [Русский](README.ru.md) · **Español**

<br />

<img src="public/icon.svg" width="84" height="84" alt="Logotipo de WebBooks" />

# WebBooks

**Biblioteca digital autohospedada, lector web integrado, PWA y APK nativo de Android — sin bases de datos externas.**

Guarda toda tu colección en una sola carpeta portátil, lee en ordenador y móvil con 9 temas unificados, instala la app desde el navegador o mediante APK en Android, comparte libros por enlace y respalda todo en un único `.zip`.

<br />

<p>
  <a href="https://github.com/<your-username>/webbooks/releases/latest/download/WebBooks.apk">
    <img src="https://img.shields.io/badge/Descargar_APK-WebBooks.apk-111111?style=for-the-badge&logo=android&logoColor=3DDC84" alt="Descargar APK de Android" />
  </a>
  <a href="https://github.com/<your-username>/webbooks/releases">
    <img src="https://img.shields.io/badge/GitHub-Releases-24292F?style=for-the-badge&logo=github" alt="Lanzamientos en GitHub" />
  </a>
  <a href="#instalación-de-la-versión-web-desde-el-navegador-pwa">
    <img src="https://img.shields.io/badge/App_Web-Instalar_desde_navegador-059669?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Instalar aplicación web" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Formatos-EPUB%20%C2%B7%20FB2%20%C2%B7%20MOBI%20%C2%B7%20AZW%20%C2%B7%20PDF-4B5563?style=flat-square" alt="Formatos" />
  <img src="https://img.shields.io/badge/Docker-Compose_Ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Android-7.0%2B_(API_24%2B)-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android 7.0+" />
  <img src="https://img.shields.io/badge/Idiomas-ES%20%C2%B7%20EN%20%C2%B7%20RU-6366F1?style=flat-square" alt="Idiomas" />
</p>

[Funciones](#funciones-principales) · [Capturas](#capturas-de-pantalla) · [App Android APK](#aplicación-android-apk) · [Versión Web / Navegador](#instalación-de-la-versión-web-desde-el-navegador-pwa) · [Docker](#instalación-con-docker)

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
- **Lector web integrado**: numeración continua de páginas en todo el libro (sin variar al cambiar el tamaño de fuente o márgenes), vista de 1 o 2 páginas o desplazamiento vertical, efecto opcional de **portadas 3D** y **Flipbook 3D**, pantalla completa en escritorio, carga de fuentes personalizadas (`.ttf`, `.otf`, `.woff2`), márgenes (`>= 30px`) y modo **E-Ink**.
- **9 temas unificados y tamaño de texto**: **Papel**, **Café**, **Salvia**, **Manzana verde**, **Gris Oscuro**, **Monokai**, **Dracula**, **Nord** y **Midnight** (más **Automático**) junto con ajuste de fuente global de la interfaz (`13–20px`).
- **Multiusuario y enlaces compartidos**: administrador único y lectores con biblioteca personal o compartida, perfiles de lectura, colecciones y enlaces para compartir libros, autores, series o colecciones.
- **Optimizado para hardware modesto y redes lentas**: carga ligera del catálogo, descarga de capítulos bajo demanda, compresión gzip y renderizado progresivo.
- **Sin base de datos externa**: todo se almacena en `./book` (`books-db.json` y archivos) con copia de seguridad y restauración completa en `.zip`.

---

## Aplicación Android APK

Instala el cliente nativo de Android para acceder a tu biblioteca autohospedada en un toque y sin barras del navegador.

> **[Descargar último WebBooks.apk](https://github.com/<your-username>/webbooks/releases/latest/download/WebBooks.apk)** · **[Ver todos los Releases](https://github.com/<your-username>/webbooks/releases)**

### Características del APK

- **Conexión directa a tu servidor**: compatible con dominios `https://` y direcciones locales Wi-Fi/LAN como `http://192.168.1.x:3026`.
- **Sesión persistente y cambio de servidor**: guarda la URL del servidor y la sesión durante 30 días. Mantén pulsado el icono de la app y toca **Cambiar servidor** cuando necesites cambiarlo.
- **Integración nativa con Android**:
  - Adapta automáticamente los colores de la barra de estado y navegación al tema activo de WebBooks.
  - Permite subir libros, portadas, fuentes y copias `.zip` desde el almacenamiento del dispositivo.
  - Guarda los libros descargados y respaldos `.zip` directamente en la carpeta **Descargas (Downloads)**.
  - Navegación con el botón físico/gesto **Atrás** y conservación exacta de la posición de lectura al girar la pantalla.

### Cómo instalar el APK en Android

1. Descarga **`WebBooks.apk`** desde la sección [Último Release en GitHub](https://github.com/<your-username>/webbooks/releases/latest).
2. Abre el archivo `.apk` en tu móvil o tablet (Android 7.0+ / API 24+).
3. Si el sistema lo solicita, permite **Instalar aplicaciones desconocidas** para tu navegador o gestor de archivos.
4. Inicia **WebBooks**, introduce la dirección de tu servidor (por ejemplo `https://books.example.com` o `http://192.168.1.50:3026`) e inicia sesión.

### Compilación automática en GitHub Releases

Cada push a `main`/`master`, etiqueta `v*` o ejecución manual de **Actions → Build Android APK & Publish Release** compila un `WebBooks.apk` firmado (junto a su suma `.sha256`) y lo publica automáticamente en **GitHub Releases**.

- **URL preconfigurada**: indica `server_url` al lanzar el flujo manualmente o guarda `SERVER_URL` (y opcionalmente `APP_NAME`) en **Settings → Secrets and variables → Actions → Variables**.
- **Firma constante para actualizaciones**: configura `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD` en **Secrets**.

---

## Instalación de la versión web desde el navegador (PWA)

WebBooks funciona como una **Progressive Web App (PWA)** instalable directamente desde el navegador en iOS, Android y ordenador. Al iniciar sesión por primera vez, WebBooks también muestra un aviso para crear el acceso directo.

<details open>
<summary><b>Android (Chrome / Edge / Brave)</b></summary>

1. Abre la URL de tu servidor WebBooks en el navegador móvil e inicia sesión.
2. Toca **Crear acceso directo** en el aviso inicial o abre el menú del navegador (**⋮**).
3. Selecciona **Instalar aplicación** o **Añadir a la pantalla de inicio**.

</details>

<details open>
<summary><b>iPhone e iPad (Safari)</b></summary>

1. Abre tu servidor WebBooks en **Safari** (se recomienda `https://` para el modo ventana completa).
2. Toca el botón **Compartir** (`↑`).
3. Elige **Añadir a la pantalla de inicio** → **Añadir**.

</details>

<details open>
<summary><b>Escritorio — Windows / macOS / Linux (Chrome / Edge / Brave)</b></summary>

1. Abre tu servidor WebBooks en Chrome, Edge o Brave.
2. Haz clic en el icono **Instalar** de la barra de direcciones, **o** abre el menú (**⋮**) → **Transmitir, guardar y compartir** → **Instalar página como aplicación…** / **Crear acceso directo…** (marca **Abrir como ventana**).

</details>

---

## Instalación con Docker

1. Clona el repositorio y levanta el contenedor:

```bash
git clone https://github.com/<your-username>/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Abre `http://localhost:3026` en tu navegador y crea la contraseña inicial de **admin**.

Todos los libros, portadas, fuentes y `books-db.json` se guardan automáticamente en `./book` (`BOOKS_DATA_DIR=/book`).

### Variables de entorno (opcionales)

Se configuran en `docker-compose.yml` o en `.env` (ver `.env.example`):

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

> Antes de actualizar o migrar, usa **Ajustes → Exportar copia completa (.zip)** para descargar un respaldo íntegro con libros, portadas, usuarios, perfiles, colecciones y progreso.
