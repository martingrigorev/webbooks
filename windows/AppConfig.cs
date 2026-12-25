using System.IO;
using System.Reflection;
using System.Text.Json;

namespace WebBooks;

public sealed class AppConfig
{
    public string? ServerUrl { get; set; }
    public double WindowWidth { get; set; } = 1280;
    public double WindowHeight { get; set; } = 820;
    public double? WindowLeft { get; set; }
    public double? WindowTop { get; set; }
    public bool IsMaximized { get; set; }
    public string? LastBgColor { get; set; }
    public string? LastTextColor { get; set; }
    public string? LastBorderColor { get; set; }
    public bool? LastIsDark { get; set; }

    public static string DataDirectory =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WebBooks");

    public static string ConfigFilePath => Path.Combine(DataDirectory, "config.json");

    public static string WebViewDataDirectory => Path.Combine(DataDirectory, "WebView2");

    public static string GetBuildMetadata(string key, string fallback = "")
    {
        var attrs = Assembly.GetExecutingAssembly().GetCustomAttributes<AssemblyMetadataAttribute>();
        foreach (var attr in attrs)
        {
            if (string.Equals(attr.Key, key, StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(attr.Value))
            {
                return attr.Value.Trim();
            }
        }
        return fallback;
    }

    public static AppConfig Load()
    {
        try
        {
            if (File.Exists(ConfigFilePath))
            {
                var json = File.ReadAllText(ConfigFilePath);
                var parsed = JsonSerializer.Deserialize<AppConfig>(json);
                if (parsed is not null)
                {
                    return parsed;
                }
            }
        }
        catch
        {
            // Fall back to default configuration if unreadable
        }
        return new AppConfig();
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(DataDirectory);
            var json = JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true });
            File.WriteAllText(ConfigFilePath, json);
        }
        catch
        {
            // Ignore write errors in restricted locations
        }
    }

    public static string? NormalizeServerUrl(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var trimmed = raw.Trim();
        if (!trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
            !trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            var isLocalHost =
                trimmed.StartsWith("localhost", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("127.", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("10.", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("192.168.", StringComparison.OrdinalIgnoreCase) ||
                System.Text.RegularExpressions.Regex.IsMatch(trimmed, @"^172\.(1[6-9]|2\d|3[01])\.");
            trimmed = (isLocalHost ? "http://" : "https://") + trimmed;
        }

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri))
        {
            return null;
        }

        if (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
        {
            return null;
        }

        if (string.IsNullOrWhiteSpace(uri.Host))
        {
            return null;
        }

        return uri.AbsoluteUri.TrimEnd('/');
    }
}
