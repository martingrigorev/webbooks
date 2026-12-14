<div align="center">

[English](README.md) · [Русский](README.ru.md) · **Español**

# WebBooks

**Biblioteca digital autohospedada y lector web PWA — sin bases de datos externas.**

Guarda toda tu colección en una carpeta portable, lee con 9 temas unificados en ordenador o móvil, comparte libros por enlace con otros usuarios y crea respaldos completos en un único archivo `.zip`.

<p>
  <img src="./public/assets/aistudio/books-02_f208872d.png" alt="WebBooks — Tema Café" width="49%" />
  <img src="./public/assets/aistudio/books-01_37e1f4a8.png" alt="WebBooks — Tema Oscuro" width="49%" />
</p>

</div>

---

## Funciones principales

- **Formatos compatibles**: **EPUB**, **FB2**, **FB2.ZIP**, **MOBI**, **PRC**, **AZW** y **PDF** con extracción automática de portadas y metadatos + búsqueda en **Open Library**.
- **Lector web integrado**: progreso global del libro completo, vista de 1 o 2 páginas o desplazamiento vertical, efecto opcional de **portadas 3D** y **Flipbook 3D**, pantalla completa en escritorio y márgenes configurables (`>= 30px`).
- **9 temas unificados**: **Claro**, **Café**, **Salvia**, **Manzana verde**, **Oscuro**, **Monokai**, **Dracula**, **Nord**, **Midnight** (además del modo **E-Ink** en el lector).
- **Multiusuario y enlaces compartidos**: administrador único y lectores con biblioteca compartida o personal, además de enlaces directos para compartir libros, autores, series o colecciones.
- **Copia de seguridad completa en `.zip`**: exporta y restaura libros, portadas, cuentas, colecciones y progreso en un solo archivo.
- **Instalable como PWA**: acceso directo desde la pantalla de inicio en iOS, Android y escritorio en **ES / EN / RU**.

---

## Instalación con Docker

1. Clona el repositorio y levanta el contenedor:

```bash
git clone https://github.com/<your-username>/webbooks.git
cd webbooks
docker compose up -d --build
```

2. Abre `http://localhost:3026` en tu navegador y crea la contraseña inicial de **admin** en el primer inicio.

Todos los libros, portadas y la base de datos se guardan automáticamente en `./book` (`BOOKS_DATA_DIR=/book`).

### Variables de entorno (opcionales)

Se configuran en `docker-compose.yml` o en un archivo `.env` (ver `.env.example`):

| Variable | Valor por defecto | Descripción |
| :--- | :--- | :--- |
| `PORT` | `3026` | Puerto HTTP dentro del contenedor |
| `BOOKS_DATA_DIR` | `/book` | Carpeta donde se guardan `books-db.json` y los archivos |
| `SESSION_SECRET` | aleatorio | Secreto persistente para mantener las sesiones tras reiniciar |
| `ADMIN_PASSWORD` | — | Contraseña inicial opcional para `admin` |

### Actualización

```bash
git pull
docker compose up -d --build
```

---

## Compilación de APK Android en GitHub

El repositorio incluye el proyecto Android (`android/`) y el flujo `.github/workflows/build-apk.yml`:

- Al hacer push a `main`/`master`, crear un tag `v*` o ejecutar **Actions → Build Android APK → Run workflow**, se compila y firma automáticamente `WebBooks.apk` (disponible en **Artifacts** y en **Releases** para tags `v*`).
- En el primer inicio, la app pedirá la URL de tu servidor WebBooks (HTTPS o red local `http://...`), o puedes definir `server_url` al lanzar el workflow manualmente.
- Opcionalmente puedes añadir los secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD` para firmar con tu propio keystore.

