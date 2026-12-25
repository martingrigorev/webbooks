using System.Globalization;

namespace WebBooks;

public sealed class UiStrings
{
    public string SetupTitle { get; init; } = "";
    public string SetupDesc { get; init; } = "";
    public string SetupHint { get; init; } = "";
    public string Connect { get; init; } = "";
    public string Cancel { get; init; } = "";
    public string InvalidUrl { get; init; } = "";
    public string ErrorTitle { get; init; } = "";
    public string ErrorDesc { get; init; } = "";
    public string Retry { get; init; } = "";
    public string ChangeServer { get; init; } = "";
    public string Reload { get; init; } = "";
    public string Fullscreen { get; init; } = "";
    public string ShortcutsHint { get; init; } = "";
    public string MissingRuntimeTitle { get; init; } = "";
    public string MissingRuntimeDesc { get; init; } = "";
    public string DownloadRuntime { get; init; } = "";

    public static UiStrings Current()
    {
        var lang = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName.ToLowerInvariant();
        if (lang == "ru")
        {
            return new UiStrings
            {
                SetupTitle = "Подключение к серверу",
                SetupDesc = "Укажите адрес вашего сервера WebBooks (HTTPS или локальный адрес в сети).",
                SetupHint = "Например: https://books.example.com или http://192.168.1.50:3026",
                Connect = "Подключиться",
                Cancel = "Отмена",
                InvalidUrl = "Введите корректный адрес сервера (http:// или https://)",
                ErrorTitle = "Нет подключения к серверу",
                ErrorDesc = "Проверьте интернет-соединение или адрес сервера.",
                Retry = "Повторить",
                ChangeServer = "Сменить сервер",
                Reload = "Обновить (F5)",
                Fullscreen = "Полный экран (F11)",
                ShortcutsHint = "Горячие клавиши: F5 — обновить · F11 — полный экран · Ctrl+Shift+S — сменить сервер",
                MissingRuntimeTitle = "Требуется Microsoft Edge WebView2",
                MissingRuntimeDesc = "Для работы настольного клиента WebBooks установите компонент Microsoft Edge WebView2 Runtime и перезапустите приложение.",
                DownloadRuntime = "Скачать WebView2 Runtime",
            };
        }

        if (lang == "es")
        {
            return new UiStrings
            {
                SetupTitle = "Conectar al servidor",
                SetupDesc = "Introduce la dirección de tu servidor WebBooks (HTTPS o red local).",
                SetupHint = "Ejemplo: https://books.example.com o http://192.168.1.50:3026",
                Connect = "Conectar",
                Cancel = "Cancelar",
                InvalidUrl = "Introduce una URL de servidor válida (http:// o https://)",
                ErrorTitle = "No se puede conectar",
                ErrorDesc = "Comprueba tu conexión a internet o la dirección del servidor.",
                Retry = "Reintentar",
                ChangeServer = "Cambiar servidor",
                Reload = "Recargar (F5)",
                Fullscreen = "Pantalla completa (F11)",
                ShortcutsHint = "Atajos: F5 — recargar · F11 — pantalla completa · Ctrl+Shift+S — cambiar servidor",
                MissingRuntimeTitle = "Se requiere Microsoft Edge WebView2",
                MissingRuntimeDesc = "Instala Microsoft Edge WebView2 Runtime para ejecutar WebBooks en Windows y reinicia la aplicación.",
                DownloadRuntime = "Descargar WebView2 Runtime",
            };
        }

        return new UiStrings
        {
            SetupTitle = "Connect to Server",
            SetupDesc = "Enter the address of your self-hosted WebBooks server (HTTPS or local network URL).",
            SetupHint = "Example: https://books.example.com or http://192.168.1.50:3026",
            Connect = "Connect",
            Cancel = "Cancel",
            InvalidUrl = "Please enter a valid server URL (http:// or https://)",
            ErrorTitle = "Unable to connect",
            ErrorDesc = "Check your internet connection or verify the server address.",
            Retry = "Retry",
            ChangeServer = "Change Server",
            Reload = "Reload (F5)",
            Fullscreen = "Toggle Fullscreen (F11)",
            ShortcutsHint = "Shortcuts: F5 — reload · F11 — fullscreen · Ctrl+Shift+S — change server",
            MissingRuntimeTitle = "Microsoft Edge WebView2 Required",
            MissingRuntimeDesc = "Please install the Microsoft Edge WebView2 Runtime to run WebBooks on Windows, then relaunch the app.",
            DownloadRuntime = "Download WebView2 Runtime",
        };
    }
}
