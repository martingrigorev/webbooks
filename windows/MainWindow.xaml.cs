using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace WebBooks;

public partial class MainWindow : Window
{
    private const string WebView2DownloadUrl = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

    // Native DWM attributes for Windows 10/11 frame blending
    private const int DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1 = 19;
    private const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
    private const int DWMWA_BORDER_COLOR = 34;
    private const int DWMWA_CAPTION_COLOR = 35;
    private const int DWMWA_TEXT_COLOR = 36;

    // Win32 messages & monitor flags for exact maximized work-area sizing
    private const int WM_GETMINMAXINFO = 0x0024;
    private const uint MONITOR_DEFAULTTONEAREST = 0x00000002;

    // Fallback observer injected into every loaded page so older servers also sync theme colors live
    private const string ThemeBridgeScript = """
        (function () {
          if (window.__webbooksDesktopThemeBridge) return;
          window.__webbooksDesktopThemeBridge = true;
          let lastSig = '';
          function sendTheme() {
            try {
              const bridge = window.chrome && window.chrome.webview;
              if (!bridge || typeof bridge.postMessage !== 'function') return;
              const root = document.documentElement;
              if (!root) return;
              const cs = getComputedStyle(root);
              const meta = document.querySelector('meta[name="theme-color"]');
              const metaColor = meta ? (meta.getAttribute('content') || '').trim() : '';
              const bg = cs.getPropertyValue('--t-bg').trim() || metaColor || cs.backgroundColor || '';
              const text = cs.getPropertyValue('--t-text').trim() || cs.color || '';
              const border = cs.getPropertyValue('--t-border').trim() || '';
              const isDark = root.classList.contains('dark') || (cs.colorScheme || '').includes('dark');
              if (!bg) return;
              const sig = bg + '|' + text + '|' + border + '|' + (isDark ? '1' : '0');
              if (sig === lastSig) return;
              lastSig = sig;
              bridge.postMessage(JSON.stringify({ type: 'theme', bg, text, border, isDark }));
            } catch {}
          }
          const schedule = () => requestAnimationFrame(sendTheme);
          document.addEventListener('DOMContentLoaded', () => {
            sendTheme();
            try {
              const obs = new MutationObserver(schedule);
              obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
              if (document.head) {
                obs.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['content'] });
              }
            } catch {}
          });
          window.addEventListener('load', schedule);
        })();
        """;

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

    private Color _currentBg;
    private Color _currentText;
    private Color _currentBorder;
    private bool _currentIsDark;

    public MainWindow()
    {
        InitializeComponent();

        _config = AppConfig.Load();
        _strings = UiStrings.Current();
        _appDisplayName = AppConfig.GetBuildMetadata("AppDisplayName", "WebBooks");
        _defaultServerUrl = AppConfig.GetBuildMetadata("DefaultServerUrl", "");

        Title = _appDisplayName;
        TitleBarText.Text = _appDisplayName;
        ApplyStrings();
        ApplyInitialTheme();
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

        TitleRefreshButton.ToolTip = _strings.Reload;
        TitleFullscreenButton.ToolTip = _strings.Fullscreen;
        TitleServerButton.ToolTip = _strings.ChangeServer;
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

    private void ApplyInitialTheme()
    {
        if (TryParseCssColor(_config.LastBgColor, out var savedBg))
        {
            var isDark = _config.LastIsDark ?? IsColorDark(savedBg);
            var text = TryParseCssColor(_config.LastTextColor, out var parsedText)
                ? parsedText
                : ColorFromHex(isDark ? "#F5F5F7" : "#18181B");
            var border = TryParseCssColor(_config.LastBorderColor, out var parsedBorder)
                ? BlendColor(savedBg, parsedBorder)
                : DeriveBorderColor(savedBg, isDark);
            ApplyTheme(savedBg, text, border, isDark, persist: false);
            return;
        }

        var light = IsSystemLightTheme();
        var bg = ColorFromHex(light ? "#FAFAFA" : "#121212");
        var fg = ColorFromHex(light ? "#18181B" : "#F5F5F7");
        var bd = DeriveBorderColor(bg, !light);
        ApplyTheme(bg, fg, bd, !light, persist: false);
    }

    private void ApplyTheme(Color bg, Color text, Color border, bool isDark, bool persist)
    {
        _currentBg = Color.FromRgb(bg.R, bg.G, bg.B);
        _currentText = Color.FromRgb(text.R, text.G, text.B);
        _currentBorder = Color.FromRgb(border.R, border.G, border.B);
        _currentIsDark = isDark;

        var bgBrush = new SolidColorBrush(_currentBg);
        var textBrush = new SolidColorBrush(_currentText);
        var borderBrush = new SolidColorBrush(_currentBorder);
        var cardBg = new SolidColorBrush(ShiftColor(_currentBg, isDark ? 12 : 8));
        var inputBg = new SolidColorBrush(ShiftColor(_currentBg, isDark ? -6 : -4));
        var mutedText = new SolidColorBrush(LerpColor(_currentText, _currentBg, 0.42));

        var hoverColor = isDark
            ? Color.FromArgb(0x22, 0xFF, 0xFF, 0xFF)
            : Color.FromArgb(0x16, 0x00, 0x00, 0x00);
        var pressedColor = isDark
            ? Color.FromArgb(0x36, 0xFF, 0xFF, 0xFF)
            : Color.FromArgb(0x28, 0x00, 0x00, 0x00);

        Resources["TitleBarForegroundBrush"] = textBrush;
        Resources["TitleBarHoverBrush"] = new SolidColorBrush(hoverColor);
        Resources["TitleBarPressedBrush"] = new SolidColorBrush(pressedColor);

        // Seamless window backdrop, outer border & custom title bar
        Background = bgBrush;
        OuterFrameBorder.Background = bgBrush;
        OuterFrameBorder.BorderBrush = WindowState == WindowState.Maximized || _isFullscreen
            ? bgBrush
            : borderBrush;

        RootGrid.Background = bgBrush;
        TitleBarBorder.Background = bgBrush;
        TitleBarHairline.Fill = new SolidColorBrush(LerpColor(_currentBg, _currentBorder, 0.65));

        TitleBarText.Foreground = textBrush;

        // Setup, Error & Missing Runtime overlays follow the exact same theme
        SetupOverlay.Background = bgBrush;
        ErrorOverlay.Background = bgBrush;
        MissingRuntimeOverlay.Background = bgBrush;

        SetupCard.Background = cardBg;
        SetupCard.BorderBrush = borderBrush;
        ErrorCard.Background = cardBg;
        ErrorCard.BorderBrush = borderBrush;
        RuntimeCard.Background = cardBg;
        RuntimeCard.BorderBrush = borderBrush;

        SetupTitleText.Foreground = textBrush;
        SetupDescText.Foreground = mutedText;
        SetupHintText.Foreground = mutedText;
        ShortcutsHintText.Foreground = mutedText;
        ErrorTitleText.Foreground = textBrush;
        ErrorDescText.Foreground = mutedText;
        ErrorUrlText.Foreground = mutedText;
        RuntimeTitleText.Foreground = textBrush;
        RuntimeDescText.Foreground = mutedText;

        ServerUrlInput.Background = inputBg;
        ServerUrlInput.BorderBrush = borderBrush;
        ServerUrlInput.Foreground = textBrush;
        ServerUrlInput.CaretBrush = textBrush;

        CancelSetupButton.BorderBrush = borderBrush;
        CancelSetupButton.Foreground = textBrush;
        ErrorChangeServerButton.BorderBrush = borderBrush;
        ErrorChangeServerButton.Foreground = textBrush;

        ConnectButton.Background = textBrush;
        ConnectButton.Foreground = bgBrush;
        RetryButton.Background = textBrush;
        RetryButton.Foreground = bgBrush;
        DownloadRuntimeButton.Background = textBrush;
        DownloadRuntimeButton.Foreground = bgBrush;

        // Match WebView2 background to avoid white flashes on resize or load
        try
        {
            Browser.DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, _currentBg.R, _currentBg.G, _currentBg.B);
        }
        catch
        {
            // Safe ignore before control handle exists
        }

        ApplyNativeDwmTheme();

        if (persist)
        {
            _config.LastBgColor = ToHex(_currentBg);
            _config.LastTextColor = ToHex(_currentText);
            _config.LastBorderColor = ToHex(_currentBorder);
            _config.LastIsDark = _currentIsDark;
            _config.Save();
        }
    }

    private void ApplyNativeDwmTheme()
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        if (hwnd == IntPtr.Zero)
        {
            return;
        }

        try
        {
            var darkVal = _currentIsDark ? 1 : 0;
            _ = DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ref darkVal, sizeof(int));
            _ = DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1, ref darkVal, sizeof(int));

            var captionRef = ToColorRef(_currentBg);
            var textRef = ToColorRef(_currentText);
            var borderRef = ToColorRef(_currentBorder);
            _ = DwmSetWindowAttribute(hwnd, DWMWA_CAPTION_COLOR, ref captionRef, sizeof(int));
            _ = DwmSetWindowAttribute(hwnd, DWMWA_TEXT_COLOR, ref textRef, sizeof(int));
            _ = DwmSetWindowAttribute(hwnd, DWMWA_BORDER_COLOR, ref borderRef, sizeof(int));
        }
        catch
        {
            // Ignore unsupported DWM attributes on older Windows builds
        }
    }

    private void Window_SourceInitialized(object? sender, EventArgs e)
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        if (hwnd != IntPtr.Zero)
        {
            var source = HwndSource.FromHwnd(hwnd);
            source?.AddHook(WindowProc);
            ApplyNativeDwmTheme();
        }
    }

    private IntPtr WindowProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (msg == WM_GETMINMAXINFO && !_isFullscreen)
        {
            var monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            if (monitor != IntPtr.Zero)
            {
                var info = new MONITORINFO { cbSize = Marshal.SizeOf<MONITORINFO>() };
                if (GetMonitorInfo(monitor, ref info))
                {
                    var mmi = Marshal.PtrToStructure<MINMAXINFO>(lParam);
                    var work = info.rcWork;
                    var mon = info.rcMonitor;
                    mmi.ptMaxPosition.x = Math.Abs(work.left - mon.left);
                    mmi.ptMaxPosition.y = Math.Abs(work.top - mon.top);
                    mmi.ptMaxSize.x = Math.Abs(work.right - work.left);
                    mmi.ptMaxSize.y = Math.Abs(work.bottom - work.top);
                    Marshal.StructureToPtr(mmi, lParam, true);
                    handled = true;
                }
            }
        }
        return IntPtr.Zero;
    }

    private void Window_StateChanged(object? sender, EventArgs e)
    {
        UpdateChromeForWindowState();
    }

    private void UpdateChromeForWindowState()
    {
        if (_isFullscreen)
        {
            TitleBarBorder.Visibility = Visibility.Collapsed;
            OuterFrameBorder.BorderThickness = new Thickness(0);
            TitleFullscreenButton.Content = "\uE73F";
            return;
        }

        TitleBarBorder.Visibility = Visibility.Visible;
        TitleFullscreenButton.Content = "\uE740";

        if (WindowState == WindowState.Maximized)
        {
            MaxRestoreButton.Content = "\uE923";
            OuterFrameBorder.BorderThickness = new Thickness(0);
        }
        else
        {
            MaxRestoreButton.Content = "\uE922";
            OuterFrameBorder.BorderThickness = new Thickness(1);
            OuterFrameBorder.BorderBrush = new SolidColorBrush(_currentBorder);
        }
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
        UpdateChromeForWindowState();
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

            Browser.DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, _currentBg.R, _currentBg.G, _currentBg.B);

            Browser.CoreWebView2.NavigationCompleted += CoreWebView2_NavigationCompleted;
            Browser.CoreWebView2.NewWindowRequested += CoreWebView2_NewWindowRequested;
            Browser.CoreWebView2.ContextMenuRequested += CoreWebView2_ContextMenuRequested;
            Browser.CoreWebView2.DocumentTitleChanged += CoreWebView2_DocumentTitleChanged;
            Browser.CoreWebView2.WebMessageReceived += CoreWebView2_WebMessageReceived;

            await Browser.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(ThemeBridgeScript);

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

    private void CoreWebView2_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        string? raw = null;
        try
        {
            raw = e.TryGetWebMessageAsString();
        }
        catch
        {
            return;
        }

        if (string.IsNullOrWhiteSpace(raw))
        {
            return;
        }

        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp) || typeProp.GetString() != "theme")
            {
                return;
            }

            var bgStr = root.TryGetProperty("bg", out var bgProp) ? bgProp.GetString() : null;
            if (!TryParseCssColor(bgStr, out var bg))
            {
                return;
            }

            var isDark = root.TryGetProperty("isDark", out var darkProp) &&
                         (darkProp.ValueKind == JsonValueKind.True || darkProp.ValueKind == JsonValueKind.False)
                ? darkProp.GetBoolean()
                : IsColorDark(bg);

            var textStr = root.TryGetProperty("text", out var textProp) ? textProp.GetString() : null;
            var text = TryParseCssColor(textStr, out var parsedText)
                ? parsedText
                : ColorFromHex(isDark ? "#F5F5F7" : "#18181B");

            var borderStr = root.TryGetProperty("border", out var borderProp) ? borderProp.GetString() : null;
            var border = TryParseCssColor(borderStr, out var parsedBorder)
                ? BlendColor(bg, parsedBorder)
                : DeriveBorderColor(bg, isDark);

            Dispatcher.BeginInvoke(() => ApplyTheme(bg, text, border, isDark, persist: true));
        }
        catch
        {
            // Ignore malformed messages from page scripts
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
        var resolved = string.IsNullOrWhiteSpace(docTitle) ? _appDisplayName : docTitle;
        Title = resolved;
        TitleBarText.Text = resolved;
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

    // Custom title bar buttons
    private void TitleRefreshButton_Click(object sender, RoutedEventArgs e)
    {
        if (_webViewReady)
        {
            Browser.CoreWebView2.Reload();
        }
    }

    private void TitleFullscreenButton_Click(object sender, RoutedEventArgs e)
    {
        ToggleFullscreen();
    }

    private void TitleServerButton_Click(object sender, RoutedEventArgs e)
    {
        ShowSetupOverlay(_config.ServerUrl ?? "", allowCancel: _hasConnectedServer);
    }

    private void MinimizeButton_Click(object sender, RoutedEventArgs e)
    {
        WindowState = WindowState.Minimized;
    }

    private void MaxRestoreButton_Click(object sender, RoutedEventArgs e)
    {
        if (_isFullscreen)
        {
            ToggleFullscreen();
            return;
        }
        WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
    }

    private void CloseButton_Click(object sender, RoutedEventArgs e)
    {
        Close();
    }

    private void ToggleFullscreen()
    {
        if (!_isFullscreen)
        {
            _prevWindowStyle = WindowStyle;
            _prevWindowState = WindowState;
            _prevResizeMode = ResizeMode;

            _isFullscreen = true;
            if (WindowState == WindowState.Maximized)
            {
                WindowState = WindowState.Normal;
            }
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            WindowState = WindowState.Maximized;
        }
        else
        {
            _isFullscreen = false;
            WindowStyle = _prevWindowStyle;
            ResizeMode = _prevResizeMode;
            WindowState = _prevWindowState;
        }
        UpdateChromeForWindowState();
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

    // Color parsing & blending helpers
    private static bool TryParseCssColor(string? raw, out Color color)
    {
        color = default;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return false;
        }

        var s = raw.Trim();
        if (s.StartsWith('#'))
        {
            var hex = s[1..];
            if (hex.Length == 3)
            {
                hex = $"{hex[0]}{hex[0]}{hex[1]}{hex[1]}{hex[2]}{hex[2]}";
            }
            if (hex.Length == 6 &&
                byte.TryParse(hex[..2], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var r) &&
                byte.TryParse(hex[2..4], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var g) &&
                byte.TryParse(hex[4..6], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var b))
            {
                color = Color.FromRgb(r, g, b);
                return true;
            }
            if (hex.Length == 8 &&
                byte.TryParse(hex[..2], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var r8) &&
                byte.TryParse(hex[2..4], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var g8) &&
                byte.TryParse(hex[4..6], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var b8) &&
                byte.TryParse(hex[6..8], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var a8))
            {
                color = Color.FromArgb(a8, r8, g8, b8);
                return true;
            }
            return false;
        }

        if (s.StartsWith("rgb", StringComparison.OrdinalIgnoreCase))
        {
            var open = s.IndexOf('(');
            var close = s.IndexOf(')');
            if (open >= 0 && close > open)
            {
                var parts = s[(open + 1)..close]
                    .Split(new[] { ',', '/', ' ' }, StringSplitOptions.RemoveEmptyEntries);
                if (parts.Length >= 3 &&
                    double.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out var rd) &&
                    double.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out var gd) &&
                    double.TryParse(parts[2], NumberStyles.Float, CultureInfo.InvariantCulture, out var bd))
                {
                    byte a = 255;
                    if (parts.Length >= 4 &&
                        double.TryParse(parts[3], NumberStyles.Float, CultureInfo.InvariantCulture, out var ad))
                    {
                        a = ClampByte(ad <= 1.0 ? ad * 255.0 : ad);
                    }
                    color = Color.FromArgb(a, ClampByte(rd), ClampByte(gd), ClampByte(bd));
                    return true;
                }
            }
        }

        return false;
    }

    private static byte ClampByte(double value) => (byte)Math.Max(0, Math.Min(255, Math.Round(value)));

    private static Color ColorFromHex(string hex) => (Color)ColorConverter.ConvertFromString(hex);

    private static string ToHex(Color c) => $"#{c.R:X2}{c.G:X2}{c.B:X2}";

    private static int ToColorRef(Color c) => (c.B << 16) | (c.G << 8) | c.R;

    private static bool IsColorDark(Color c) => (0.299 * c.R + 0.587 * c.G + 0.114 * c.B) < 135.0;

    private static Color BlendColor(Color backdrop, Color overlay)
    {
        if (overlay.A >= 255) return Color.FromRgb(overlay.R, overlay.G, overlay.B);
        var a = overlay.A / 255.0;
        var r = backdrop.R * (1 - a) + overlay.R * a;
        var g = backdrop.G * (1 - a) + overlay.G * a;
        var b = backdrop.B * (1 - a) + overlay.B * a;
        return Color.FromRgb(ClampByte(r), ClampByte(g), ClampByte(b));
    }

    private static Color LerpColor(Color from, Color to, double t)
    {
        return Color.FromRgb(
            ClampByte(from.R + (to.R - from.R) * t),
            ClampByte(from.G + (to.G - from.G) * t),
            ClampByte(from.B + (to.B - from.B) * t));
    }

    private static Color ShiftColor(Color c, int delta)
    {
        return Color.FromRgb(
            ClampByte(c.R + delta),
            ClampByte(c.G + delta),
            ClampByte(c.B + delta));
    }

    private static Color DeriveBorderColor(Color bg, bool isDark)
    {
        return ShiftColor(bg, isDark ? 24 : -22);
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    [DllImport("user32.dll")]
    private static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT
    {
        public int x;
        public int y;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MINMAXINFO
    {
        public POINT ptReserved;
        public POINT ptMaxSize;
        public POINT ptMaxPosition;
        public POINT ptMinTrackSize;
        public POINT ptMaxTrackSize;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT
    {
        public int left;
        public int top;
        public int right;
        public int bottom;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    private struct MONITORINFO
    {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public int dwFlags;
    }
}
