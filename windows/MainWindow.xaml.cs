using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace WebBooks;

public partial class MainWindow : Window
{
    private const string WebView2DownloadUrl = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

    private readonly AppConfig _config;
    private readonly UiStrings _strings;
    private readonly string _appDisplayName;
    private readonly string _defaultServerUrl;

    private bool _webViewReady;
    private bool _isFullscreen;
    private bool _hasConnectedServer;
    private WindowStyle _prevWindowStyle;
    private WindowState _prevWindowState;
    private ResizeMode _prevResizeMode;
    private DateTimeOffset _lastFocusSync = DateTimeOffset.MinValue;

    public MainWindow()
    {
        InitializeComponent();

        _config = AppConfig.Load();
        _strings = UiStrings.Current();
        _appDisplayName = AppConfig.GetBuildMetadata("AppDisplayName", "WebBooks");
        _defaultServerUrl = AppConfig.GetBuildMetadata("DefaultServerUrl", "");

        Title = _appDisplayName;
        ApplyStrings();
        ApplySystemThemeColors();
        RestoreWindowBounds();
    }

    private void ApplyStrings()
    {
        SetupTitleText.Text = _strings.SetupTitle;
        SetupDescText.Text = _strings.SetupDesc;
        SetupHintText.Text = _strings.SetupHint;
        ConnectButton.Content = _strings.Connect;
        CancelSetupButton.Content = _strings.Cancel;
        ShortcutsHintText.Text = _strings.ShortcutsHint;

        ErrorTitleText.Text = _strings.ErrorTitle;
        ErrorDescText.Text = _strings.ErrorDesc;
        ErrorChangeServerButton.Content = _strings.ChangeServer;
        RetryButton.Content = _strings.Retry;

        RuntimeTitleText.Text = _strings.MissingRuntimeTitle;
        RuntimeDescText.Text = _strings.MissingRuntimeDesc;
        DownloadRuntimeButton.Content = _strings.DownloadRuntime;
    }

    private bool IsSystemLightTheme()
    {
        try
        {
            var value = Registry.GetValue(
                @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                "AppsUseLightTheme",
                1);
            return value is int i && i == 1;
        }
        catch
        {
            return false;
        }
    }

    private void ApplySystemThemeColors()
    {
        var light = IsSystemLightTheme();

        var bg = BrushFromHex(light ? "#F4F3EF" : "#121212");
        var cardBg = BrushFromHex(light ? "#FFFFFF" : "#1C1C1E");
        var cardBorder = BrushFromHex(light ? "#E4E4E7" : "#2E2E32");
        var textPrimary = BrushFromHex(light ? "#18181B" : "#F5F5F7");
        var textMuted = BrushFromHex(light ? "#52525B" : "#A1A1AA");
        var inputBg = BrushFromHex(light ? "#FAFAFA" : "#121212");
        var inputBorder = BrushFromHex(light ? "#D4D4D8" : "#3F3F46");
        var primaryBtnBg = BrushFromHex(light ? "#18181B" : "#F5F5F7");
        var primaryBtnFg = BrushFromHex(light ? "#FFFFFF" : "#111111");

        RootGrid.Background = bg;
        SetupOverlay.Background = bg;
        ErrorOverlay.Background = bg;
        MissingRuntimeOverlay.Background = bg;

        SetupCard.Background = cardBg;
        SetupCard.BorderBrush = cardBorder;
        ErrorCard.Background = cardBg;
        ErrorCard.BorderBrush = cardBorder;
        RuntimeCard.Background = cardBg;
        RuntimeCard.BorderBrush = cardBorder;

        SetupTitleText.Foreground = textPrimary;
        SetupDescText.Foreground = textMuted;
        ErrorTitleText.Foreground = textPrimary;
        ErrorDescText.Foreground = textMuted;
        RuntimeTitleText.Foreground = textPrimary;
        RuntimeDescText.Foreground = textMuted;

        ServerUrlInput.Background = inputBg;
        ServerUrlInput.BorderBrush = inputBorder;
        ServerUrlInput.Foreground = textPrimary;
        ServerUrlInput.CaretBrush = textPrimary;

        CancelSetupButton.BorderBrush = inputBorder;
        CancelSetupButton.Foreground = textPrimary;
        ErrorChangeServerButton.BorderBrush = inputBorder;
        ErrorChangeServerButton.Foreground = textPrimary;

        ConnectButton.Background = primaryBtnBg;
        ConnectButton.Foreground = primaryBtnFg;
        RetryButton.Background = primaryBtnBg;
        RetryButton.Foreground = primaryBtnFg;
        DownloadRuntimeButton.Background = primaryBtnBg;
        DownloadRuntimeButton.Foreground = primaryBtnFg;
    }

    private static SolidColorBrush BrushFromHex(string hex)
    {
        return new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
    }

    private void RestoreWindowBounds()
    {
        if (_config.WindowWidth >= 420 && _config.WindowHeight >= 480)
        {
            Width = _config.WindowWidth;
            Height = _config.WindowHeight;
        }

        if (_config.WindowLeft.HasValue && _config.WindowTop.HasValue)
        {
            var left = _config.WindowLeft.Value;
            var top = _config.WindowTop.Value;
            if (left >= SystemParameters.VirtualScreenLeft - 200 &&
                top >= SystemParameters.VirtualScreenTop - 100 &&
                left < SystemParameters.VirtualScreenLeft + SystemParameters.VirtualScreenWidth - 100 &&
                top < SystemParameters.VirtualScreenTop + SystemParameters.VirtualScreenHeight - 100)
            {
                WindowStartupLocation = WindowStartupLocation.Manual;
                Left = left;
                Top = top;
            }
        }

        if (_config.IsMaximized)
        {
            WindowState = WindowState.Maximized;
        }
    }

    private async void Window_Loaded(object sender, RoutedEventArgs e)
    {
        try
        {
            _ = CoreWebView2Environment.GetAvailableBrowserVersionString();
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ShowMissingRuntimeOverlay();
            return;
        }
        catch
        {
            ShowMissingRuntimeOverlay();
            return;
        }

        var args = Environment.GetCommandLineArgs();
        var forceSetup = args.Any(a => string.Equals(a, "--change-server", StringComparison.OrdinalIgnoreCase));

        var initialUrl = AppConfig.NormalizeServerUrl(_config.ServerUrl)
                         ?? AppConfig.NormalizeServerUrl(_defaultServerUrl);

        if (forceSetup || string.IsNullOrWhiteSpace(initialUrl))
        {
            ShowSetupOverlay(initialUrl ?? "", allowCancel: !string.IsNullOrWhiteSpace(initialUrl));
            return;
        }

        _config.ServerUrl = initialUrl;
        _config.Save();
        await NavigateToServerAsync(initialUrl);
    }

    private async Task<bool> EnsureWebViewInitializedAsync()
    {
        if (_webViewReady)
        {
            return true;
        }

        try
        {
            Directory.CreateDirectory(AppConfig.WebViewDataDirectory);
            var env = await CoreWebView2Environment.CreateAsync(null, AppConfig.WebViewDataDirectory);
            await Browser.EnsureCoreWebView2Async(env);

            var settings = Browser.CoreWebView2.Settings;
            settings.IsStatusBarEnabled = false;
            settings.AreDefaultContextMenusEnabled = true;
            settings.AreDevToolsEnabled = false;
            settings.IsZoomControlEnabled = true;
            settings.IsSwipeNavigationEnabled = false;

            Browser.CoreWebView2.NavigationCompleted += CoreWebView2_NavigationCompleted;
            Browser.CoreWebView2.NewWindowRequested += CoreWebView2_NewWindowRequested;
            Browser.CoreWebView2.ContextMenuRequested += CoreWebView2_ContextMenuRequested;
            Browser.CoreWebView2.DocumentTitleChanged += CoreWebView2_DocumentTitleChanged;

            _webViewReady = true;
            return true;
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ShowMissingRuntimeOverlay();
            return false;
        }
        catch
        {
            ShowErrorOverlay(_config.ServerUrl ?? "");
            return false;
        }
    }

    private async Task NavigateToServerAsync(string url)
    {
        SetupOverlay.Visibility = Visibility.Collapsed;
        ErrorOverlay.Visibility = Visibility.Collapsed;
        MissingRuntimeOverlay.Visibility = Visibility.Collapsed;
        Browser.Visibility = Visibility.Visible;

        if (!await EnsureWebViewInitializedAsync())
        {
            return;
        }

        Browser.CoreWebView2.Navigate(url);
    }

    private void CoreWebView2_NavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (e.IsSuccess || e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled)
        {
            if (e.IsSuccess)
            {
                _hasConnectedServer = true;
                Browser.Visibility = Visibility.Visible;
                ErrorOverlay.Visibility = Visibility.Collapsed;
            }
            return;
        }

        ShowErrorOverlay(_config.ServerUrl ?? "");
    }

    private void CoreWebView2_NewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var targetUri))
        {
            return;
        }

        if (targetUri.Scheme != Uri.UriSchemeHttp && targetUri.Scheme != Uri.UriSchemeHttps)
        {
            return;
        }

        var isSameOrigin = false;
        if (Uri.TryCreate(_config.ServerUrl, UriKind.Absolute, out var serverUri))
        {
            isSameOrigin = string.Equals(serverUri.Host, targetUri.Host, StringComparison.OrdinalIgnoreCase)
                           && serverUri.Port == targetUri.Port;
        }

        e.Handled = true;
        if (isSameOrigin)
        {
            Browser.CoreWebView2.Navigate(targetUri.AbsoluteUri);
        }
        else
        {
            OpenExternalUrl(targetUri.AbsoluteUri);
        }
    }

    private void CoreWebView2_ContextMenuRequested(object? sender, CoreWebView2ContextMenuRequestedEventArgs e)
    {
        var env = Browser.CoreWebView2.Environment;
        e.MenuItems.Add(env.CreateContextMenuItem("", null, CoreWebView2ContextMenuItemKind.Separator));

        var reloadItem = env.CreateContextMenuItem(_strings.Reload, null, CoreWebView2ContextMenuItemKind.Command);
        reloadItem.CustomItemSelected += (_, _) => Dispatcher.BeginInvoke(() =>
        {
            if (_webViewReady)
            {
                Browser.CoreWebView2.Reload();
            }
        });
        e.MenuItems.Add(reloadItem);

        var fsItem = env.CreateContextMenuItem(_strings.Fullscreen, null, CoreWebView2ContextMenuItemKind.Command);
        fsItem.CustomItemSelected += (_, _) => Dispatcher.BeginInvoke(ToggleFullscreen);
        e.MenuItems.Add(fsItem);

        var serverItem = env.CreateContextMenuItem(_strings.ChangeServer, null, CoreWebView2ContextMenuItemKind.Command);
        serverItem.CustomItemSelected += (_, _) => Dispatcher.BeginInvoke(() =>
            ShowSetupOverlay(_config.ServerUrl ?? "", allowCancel: _hasConnectedServer));
        e.MenuItems.Add(serverItem);
    }

    private void CoreWebView2_DocumentTitleChanged(object? sender, object e)
    {
        var docTitle = Browser.CoreWebView2.DocumentTitle;
        Title = string.IsNullOrWhiteSpace(docTitle) ? _appDisplayName : docTitle;
    }

    private void ShowSetupOverlay(string prefillUrl, bool allowCancel)
    {
        ErrorOverlay.Visibility = Visibility.Collapsed;
        MissingRuntimeOverlay.Visibility = Visibility.Collapsed;
        Browser.Visibility = Visibility.Collapsed;
        SetupOverlay.Visibility = Visibility.Visible;
        SetupErrorText.Visibility = Visibility.Collapsed;
        CancelSetupButton.Visibility = allowCancel ? Visibility.Visible : Visibility.Collapsed;

        ServerUrlInput.Text = prefillUrl;
        ServerUrlInput.Focus();
        ServerUrlInput.SelectAll();
    }

    private void ShowErrorOverlay(string url)
    {
        SetupOverlay.Visibility = Visibility.Collapsed;
        MissingRuntimeOverlay.Visibility = Visibility.Collapsed;
        Browser.Visibility = Visibility.Collapsed;
        ErrorOverlay.Visibility = Visibility.Visible;
        ErrorUrlText.Text = url;
    }

    private void ShowMissingRuntimeOverlay()
    {
        SetupOverlay.Visibility = Visibility.Collapsed;
        ErrorOverlay.Visibility = Visibility.Collapsed;
        Browser.Visibility = Visibility.Collapsed;
        MissingRuntimeOverlay.Visibility = Visibility.Visible;
    }

    private async Task SubmitServerUrlAsync()
    {
        var normalized = AppConfig.NormalizeServerUrl(ServerUrlInput.Text);
        if (normalized is null)
        {
            SetupErrorText.Text = _strings.InvalidUrl;
            SetupErrorText.Visibility = Visibility.Visible;
            return;
        }

        SetupErrorText.Visibility = Visibility.Collapsed;
        _config.ServerUrl = normalized;
        _config.Save();
        await NavigateToServerAsync(normalized);
    }

    private async void ConnectButton_Click(object sender, RoutedEventArgs e)
    {
        await SubmitServerUrlAsync();
    }

    private void CancelSetupButton_Click(object sender, RoutedEventArgs e)
    {
        SetupOverlay.Visibility = Visibility.Collapsed;
        Browser.Visibility = Visibility.Visible;
    }

    private async void ServerUrlInput_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            e.Handled = true;
            await SubmitServerUrlAsync();
        }
        else if (e.Key == Key.Escape && CancelSetupButton.Visibility == Visibility.Visible)
        {
            e.Handled = true;
            CancelSetupButton_Click(sender, e);
        }
    }

    private async void RetryButton_Click(object sender, RoutedEventArgs e)
    {
        var url = AppConfig.NormalizeServerUrl(_config.ServerUrl);
        if (url is null)
        {
            ShowSetupOverlay("", allowCancel: false);
            return;
        }
        await NavigateToServerAsync(url);
    }

    private void ErrorChangeServerButton_Click(object sender, RoutedEventArgs e)
    {
        ShowSetupOverlay(_config.ServerUrl ?? "", allowCancel: false);
    }

    private void DownloadRuntimeButton_Click(object sender, RoutedEventArgs e)
    {
        OpenExternalUrl(WebView2DownloadUrl);
    }

    private void ToggleFullscreen()
    {
        if (!_isFullscreen)
        {
            _prevWindowStyle = WindowStyle;
            _prevWindowState = WindowState;
            _prevResizeMode = ResizeMode;

            if (WindowState == WindowState.Maximized)
            {
                WindowState = WindowState.Normal;
            }
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            WindowState = WindowState.Maximized;
            _isFullscreen = true;
        }
        else
        {
            WindowStyle = _prevWindowStyle;
            ResizeMode = _prevResizeMode;
            WindowState = _prevWindowState;
            _isFullscreen = false;
        }
    }

    private void Window_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.F11)
        {
            e.Handled = true;
            ToggleFullscreen();
            return;
        }

        if (e.Key == Key.Escape && _isFullscreen)
        {
            e.Handled = true;
            ToggleFullscreen();
            return;
        }

        var mods = Keyboard.Modifiers;
        if (mods == (ModifierKeys.Control | ModifierKeys.Shift) && e.Key == Key.S)
        {
            e.Handled = true;
            ShowSetupOverlay(_config.ServerUrl ?? "", allowCancel: _hasConnectedServer);
            return;
        }

        if (!_webViewReady || SetupOverlay.Visibility == Visibility.Visible)
        {
            return;
        }

        if (e.Key == Key.F5 || (mods == ModifierKeys.Control && e.Key == Key.R))
        {
            e.Handled = true;
            Browser.CoreWebView2.Reload();
            return;
        }

        if (e.Key == Key.System && e.SystemKey == Key.Left && Browser.CoreWebView2.CanGoBack)
        {
            e.Handled = true;
            Browser.CoreWebView2.GoBack();
            return;
        }

        if (e.Key == Key.System && e.SystemKey == Key.Right && Browser.CoreWebView2.CanGoForward)
        {
            e.Handled = true;
            Browser.CoreWebView2.GoForward();
        }
    }

    private async void Window_Activated(object? sender, EventArgs e)
    {
        if (!_webViewReady || !_hasConnectedServer || Browser.Visibility != Visibility.Visible)
        {
            return;
        }

        var now = DateTimeOffset.UtcNow;
        if (now - _lastFocusSync < TimeSpan.FromSeconds(5))
        {
            return;
        }
        _lastFocusSync = now;

        try
        {
            await Browser.CoreWebView2.ExecuteScriptAsync("window.dispatchEvent(new Event('focus'));");
        }
        catch
        {
            // Ignore transient script errors during navigation
        }
    }

    private void Window_Closing(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        if (_isFullscreen)
        {
            _config.IsMaximized = _prevWindowState == WindowState.Maximized;
        }
        else
        {
            _config.IsMaximized = WindowState == WindowState.Maximized;
            var bounds = WindowState == WindowState.Normal ? new Rect(Left, Top, Width, Height) : RestoreBounds;
            if (bounds.Width >= 420 && bounds.Height >= 480)
            {
                _config.WindowWidth = bounds.Width;
                _config.WindowHeight = bounds.Height;
                _config.WindowLeft = bounds.Left;
                _config.WindowTop = bounds.Top;
            }
        }
        _config.Save();
    }

    private static void OpenExternalUrl(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = url,
                UseShellExecute = true,
            });
        }
        catch
        {
            // Ignore failed browser launch
        }
    }
}
