package com.webbooks.app

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.URI

class MainActivity : AppCompatActivity() {

    companion object {
        private const val PREFS_NAME = "webbooks_prefs"
        private const val KEY_SERVER_URL = "server_url"
        private const val ACTION_CHANGE_SERVER = "com.webbooks.app.CHANGE_SERVER"
    }

    private lateinit var rootContainer: FrameLayout
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var loadingProgress: ProgressBar
    private lateinit var setupContainer: ScrollView
    private lateinit var serverUrlInput: EditText
    private lateinit var setupError: TextView
    private lateinit var connectButton: Button
    private lateinit var cancelSetupButton: Button
    private lateinit var errorContainer: LinearLayout
    private lateinit var errorMessage: TextView
    private lateinit var retryButton: Button
    private lateinit var changeServerButton: Button

    private val mainHandler = Handler(Looper.getMainLooper())
    private val stopSpinnerRunnable = Runnable { swipeRefresh.isRefreshing = false }
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var isActivityResumed = false
    private var hasLoadedPage = false
    private var pullRefreshAllowedFromWeb = true
    private var activeServerUrl: String? = null
    private var activeHost: String? = null
    private var hasMainFrameError = false
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            if (callback == null) return@registerForActivityResult

            if (result.resultCode != RESULT_OK || result.data == null) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }

            val data = result.data!!
            val uris = mutableListOf<Uri>()
            val clipData = data.clipData
            if (clipData != null && clipData.itemCount > 0) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i)?.uri?.let { uris.add(it) }
                }
            } else {
                data.data?.let { uris.add(it) }
            }
            callback.onReceiveValue(if (uris.isNotEmpty()) uris.toTypedArray() else null)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        rootContainer = findViewById(R.id.rootContainer)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        webView = findViewById(R.id.webView)
        loadingProgress = findViewById(R.id.loadingProgress)
        setupContainer = findViewById(R.id.setupContainer)
        serverUrlInput = findViewById(R.id.serverUrlInput)
        setupError = findViewById(R.id.setupError)
        connectButton = findViewById(R.id.connectButton)
        cancelSetupButton = findViewById(R.id.cancelSetupButton)
        errorContainer = findViewById(R.id.errorContainer)
        errorMessage = findViewById(R.id.errorMessage)
        retryButton = findViewById(R.id.retryButton)
        changeServerButton = findViewById(R.id.changeServerButton)

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        configureSwipeRefresh()
        configureWebView()
        bindUiListeners()
        registerBackHandler()
        registerNetworkSyncObserver()

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        var savedUrl = prefs.getString(KEY_SERVER_URL, null)?.trim().orEmpty()
        if (savedUrl.isEmpty() && BuildConfig.DEFAULT_SERVER_URL.isNotBlank()) {
            savedUrl = normalizeServerUrl(BuildConfig.DEFAULT_SERVER_URL).orEmpty()
            if (savedUrl.isNotEmpty()) {
                prefs.edit().putString(KEY_SERVER_URL, savedUrl).apply()
            }
        }

        if (savedUrl.isNotEmpty()) {
            activeServerUrl = savedUrl
            activeHost = extractHost(savedUrl)
        }

        if (intent?.action == ACTION_CHANGE_SERVER || savedUrl.isEmpty()) {
            showSetup(allowCancel = savedUrl.isNotEmpty(), prefill = savedUrl)
        } else {
            loadConfiguredServer(savedUrl)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action == ACTION_CHANGE_SERVER) {
            showSetup(allowCancel = !activeServerUrl.isNullOrBlank(), prefill = activeServerUrl.orEmpty())
        }
    }

    override fun onResume() {
        super.onResume()
        isActivityResumed = true
        webView.onResume()
        if (hasLoadedPage && swipeRefresh.visibility == View.VISIBLE && !hasMainFrameError) {
            triggerWebSync(force = true, silent = true, reloadIfMissing = false)
        }
    }

    override fun onPause() {
        isActivityResumed = false
        webView.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(stopSpinnerRunnable)
        networkCallback?.let { cb ->
            try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                cm.unregisterNetworkCallback(cb)
            } catch (_: Exception) {
            }
        }
        networkCallback = null
        super.onDestroy()
    }

    private fun configureSwipeRefresh() {
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            !pullRefreshAllowedFromWeb || webView.scrollY > 0
        }
        swipeRefresh.setOnRefreshListener {
            triggerWebSync(force = true, silent = false, reloadIfMissing = true)
        }
    }

    private fun registerNetworkSyncObserver() {
        try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val cb = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    mainHandler.post {
                        if (isActivityResumed && hasLoadedPage && swipeRefresh.visibility == View.VISIBLE && !hasMainFrameError) {
                            triggerWebSync(force = true, silent = true, reloadIfMissing = false)
                        }
                    }
                }
            }
            cm.registerDefaultNetworkCallback(cb)
            networkCallback = cb
        } catch (_: Exception) {
        }
    }

    private fun triggerWebSync(force: Boolean, silent: Boolean, reloadIfMissing: Boolean) {
        if (reloadIfMissing) {
            mainHandler.removeCallbacks(stopSpinnerRunnable)
            mainHandler.postDelayed(stopSpinnerRunnable, 6000L)
        }
        val js = "(function(){ if (window.__wbTriggerSync) { window.__wbTriggerSync($force, $silent); return 'synced'; } return 'missing'; })()"
        webView.evaluateJavascript(js) { result ->
            if (reloadIfMissing && (result == "\"missing\"" || result == "null" || result.isNullOrBlank())) {
                hasMainFrameError = false
                webView.reload()
            }
        }
    }

    private fun registerBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (setupContainer.visibility == View.VISIBLE && !activeServerUrl.isNullOrBlank()) {
                    showWebView()
                    return
                }
                if (swipeRefresh.visibility == View.VISIBLE && webView.canGoBack()) {
                    webView.goBack()
                    return
                }
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })
    }

    private fun bindUiListeners() {
        connectButton.setOnClickListener { submitServerUrl() }
        serverUrlInput.setOnEditorActionListener { _, actionId, event ->
            val isEnter = actionId == EditorInfo.IME_ACTION_GO ||
                actionId == EditorInfo.IME_ACTION_DONE ||
                (event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            if (isEnter) {
                submitServerUrl()
                true
            } else {
                false
            }
        }
        cancelSetupButton.setOnClickListener {
            if (!activeServerUrl.isNullOrBlank()) {
                showWebView()
            }
        }
        retryButton.setOnClickListener {
            val target = activeServerUrl
            if (target.isNullOrBlank()) {
                showSetup(allowCancel = false, prefill = "")
            } else {
                loadConfiguredServer(target)
            }
        }
        changeServerButton.setOnClickListener {
            showSetup(allowCancel = !activeServerUrl.isNullOrBlank(), prefill = activeServerUrl.orEmpty())
        }
    }

    private fun submitServerUrl() {
        val raw = serverUrlInput.text?.toString().orEmpty()
        val normalized = normalizeServerUrl(raw)
        if (normalized == null) {
            setupError.text = getString(R.string.setup_invalid_url)
            setupError.visibility = View.VISIBLE
            return
        }
        setupError.visibility = View.GONE
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SERVER_URL, normalized)
            .apply()
        activeServerUrl = normalized
        activeHost = extractHost(normalized)
        loadConfiguredServer(normalized)
    }

    private fun showSetup(allowCancel: Boolean, prefill: String) {
        setupError.visibility = View.GONE
        serverUrlInput.setText(prefill)
        serverUrlInput.setSelection(prefill.length)
        cancelSetupButton.visibility = if (allowCancel) View.VISIBLE else View.GONE
        swipeRefresh.isRefreshing = false
        swipeRefresh.visibility = View.GONE
        errorContainer.visibility = View.GONE
        loadingProgress.visibility = View.GONE
        setupContainer.visibility = View.VISIBLE
    }

    private fun showWebView() {
        setupContainer.visibility = View.GONE
        errorContainer.visibility = View.GONE
        swipeRefresh.visibility = View.VISIBLE
        swipeRefresh.isEnabled = pullRefreshAllowedFromWeb
    }

    private fun showError(detail: String?) {
        setupContainer.visibility = View.GONE
        swipeRefresh.isRefreshing = false
        swipeRefresh.visibility = View.GONE
        loadingProgress.visibility = View.GONE
        errorMessage.text = if (!detail.isNullOrBlank()) {
            "${getString(R.string.error_desc)}\n($detail)"
        } else {
            getString(R.string.error_desc)
        }
        errorContainer.visibility = View.VISIBLE
    }

    private fun loadConfiguredServer(url: String) {
        hasMainFrameError = false
        showWebView()
        webView.loadUrl(url)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
        }

        webView.addJavascriptInterface(BlobDownloadBridge(), "WebBooksDownloadBridge")
        webView.addJavascriptInterface(ThemeBridge(), "WebBooksThemeBridge")
        webView.addJavascriptInterface(SyncBridge(), "WebBooksSyncBridge")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    loadingProgress.visibility = View.VISIBLE
                    loadingProgress.progress = newProgress
                } else {
                    loadingProgress.visibility = View.GONE
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback

                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }
                return try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, getString(R.string.app_name)))
                    true
                } catch (_: Exception) {
                    filePathCallback = null
                    callback?.onReceiveValue(null)
                    false
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                if (scheme == "http" || scheme == "https") {
                    val targetHost = uri.host?.lowercase()
                    val serverHost = activeHost?.lowercase()
                    if (serverHost != null && targetHost == serverHost) {
                        return false
                    }
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    false
                }
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                hasMainFrameError = false
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                CookieManager.getInstance().flush()
                mainHandler.removeCallbacks(stopSpinnerRunnable)
                swipeRefresh.isRefreshing = false
                if (!hasMainFrameError) {
                    hasLoadedPage = true
                    injectHelpers()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    hasMainFrameError = true
                    showError(error?.description?.toString())
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            if (url.startsWith("blob:", ignoreCase = true) || url.startsWith("data:", ignoreCase = true)) {
                handleBlobOrDataDownload(url, mimeType)
            } else {
                handleHttpDownload(url, userAgent, contentDisposition, mimeType)
            }
        }
    }

    private fun injectHelpers() {
        val js = """
            (function() {
              if (!window.__wbDownloadHooked) {
                window.__wbDownloadHooked = true;
                document.addEventListener('click', function(ev) {
                  var el = ev.target && ev.target.closest ? ev.target.closest('a[download]') : null;
                  if (el) {
                    window.__wbLastDownloadName = el.getAttribute('download') || el.download || '';
                  }
                }, true);
                if (typeof HTMLAnchorElement !== 'undefined' && HTMLAnchorElement.prototype) {
                  var origClick = HTMLAnchorElement.prototype.click;
                  HTMLAnchorElement.prototype.click = function() {
                    if (this.hasAttribute && this.hasAttribute('download')) {
                      window.__wbLastDownloadName = this.getAttribute('download') || this.download || '';
                    }
                    return origClick.apply(this, arguments);
                  };
                }
              }
              if (!window.__wbThemeObserved && window.WebBooksThemeBridge) {
                window.__wbThemeObserved = true;
                var syncMeta = function() {
                  var meta = document.querySelector('meta[name="theme-color"]');
                  if (meta && meta.content) {
                    window.WebBooksThemeBridge.onThemeColor(meta.content);
                  }
                };
                syncMeta();
                var obs = new MutationObserver(syncMeta);
                var head = document.head || document.documentElement;
                if (head) {
                  obs.observe(head, { attributes: true, childList: true, subtree: true, attributeFilter: ['content'] });
                }
              }
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    private fun handleHttpDownload(
        url: String,
        userAgent: String,
        contentDisposition: String?,
        mimeType: String?
    ) {
        try {
            val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
            val request = DownloadManager.Request(Uri.parse(url)).apply {
                setTitle(fileName)
                setMimeType(mimeType ?: "application/octet-stream")
                val cookie = CookieManager.getInstance().getCookie(url)
                if (!cookie.isNullOrBlank()) {
                    addRequestHeader("Cookie", cookie)
                }
                if (userAgent.isNotBlank()) {
                    addRequestHeader("User-Agent", userAgent)
                }
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
            }
            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(request)
            Toast.makeText(this, getString(R.string.download_started, fileName), Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, getString(R.string.download_failed), Toast.LENGTH_SHORT).show()
        }
    }

    private fun handleBlobOrDataDownload(url: String, mimeType: String?) {
        val safeUrlJson = JSONObject.quote(url)
        val safeMimeJson = JSONObject.quote(mimeType ?: "application/octet-stream")
        val script = """
            (function() {
              var targetUrl = $safeUrlJson;
              var fallbackMime = $safeMimeJson;
              var name = window.__wbLastDownloadName || 'webbooks-export.zip';
              window.__wbLastDownloadName = '';
              fetch(targetUrl).then(function(r) { return r.blob(); }).then(function(blob) {
                var reader = new FileReader();
                reader.onloadend = function() {
                  if (window.WebBooksDownloadBridge && reader.result) {
                    window.WebBooksDownloadBridge.saveBase64File(reader.result, name, blob.type || fallbackMime);
                  }
                };
                reader.readAsDataURL(blob);
              }).catch(function() {});
            })();
        """.trimIndent()
        webView.evaluateJavascript(script, null)
    }

    inner class BlobDownloadBridge {
        @JavascriptInterface
        fun saveBase64File(dataUri: String, rawFilename: String, mimeType: String) {
            try {
                val commaIdx = dataUri.indexOf(',')
                val base64Part = if (commaIdx >= 0) dataUri.substring(commaIdx + 1) else dataUri
                val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                val safeName = rawFilename.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank {
                    "webbooks-backup.zip"
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, mimeType.ifBlank { "application/octet-stream" })
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                    }
                } else {
                    @Suppress("DEPRECATION")
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    FileOutputStream(File(dir, safeName)).use { it.write(bytes) }
                }

                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        getString(R.string.download_saved, safeName),
                        Toast.LENGTH_LONG
                    ).show()
                }
            } catch (_: Exception) {
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        getString(R.string.download_failed),
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        }
    }

    inner class SyncBridge {
        @JavascriptInterface
        fun setPullRefreshAllowed(allowed: Boolean) {
            runOnUiThread {
                pullRefreshAllowedFromWeb = allowed
                swipeRefresh.isEnabled = allowed && swipeRefresh.visibility == View.VISIBLE
            }
        }

        @JavascriptInterface
        fun onSyncFinished() {
            runOnUiThread {
                mainHandler.removeCallbacks(stopSpinnerRunnable)
                swipeRefresh.isRefreshing = false
            }
        }
    }

    inner class ThemeBridge {
        @JavascriptInterface
        fun onThemeColor(colorStr: String) {
            runOnUiThread {
                try {
                    val parsed = Color.parseColor(colorStr.trim())
                    val isLight = ColorUtils.calculateLuminance(parsed) > 0.5
                    rootContainer.setBackgroundColor(parsed)
                    swipeRefresh.setProgressBackgroundColorSchemeColor(parsed)
                    swipeRefresh.setColorSchemeColors(
                        if (isLight) Color.parseColor("#171717") else Color.parseColor("#F5F5F5")
                    )
                    @Suppress("DEPRECATION")
                    window.statusBarColor = parsed
                    @Suppress("DEPRECATION")
                    window.navigationBarColor = parsed
                    val controller = WindowInsetsControllerCompat(window, window.decorView)
                    controller.isAppearanceLightStatusBars = isLight
                    controller.isAppearanceLightNavigationBars = isLight
                } catch (_: Exception) {
                    // Ignore malformed theme colors
                }
            }
        }
    }

    private fun normalizeServerUrl(input: String): String? {
        val trimmed = input.trim().trimEnd('/')
        if (trimmed.isEmpty()) return null
        val withScheme = if (trimmed.startsWith("http://", true) || trimmed.startsWith("https://", true)) {
            trimmed
        } else {
            val lower = trimmed.lowercase()
            val isLocal = lower.startsWith("localhost") ||
                lower.startsWith("127.") ||
                lower.startsWith("10.") ||
                lower.startsWith("192.168.") ||
                Regex("^172\\.(1[6-9]|2\\d|3[01])\\.").containsMatchIn(lower) ||
                lower.contains(".local")
            if (isLocal) "http://$trimmed" else "https://$trimmed"
        }
        return try {
            val uri = URI(withScheme)
            val host = uri.host
            if (host.isNullOrBlank()) null else withScheme
        } catch (_: Exception) {
            null
        }
    }

    private fun extractHost(url: String): String? {
        return try {
            URI(url).host
        } catch (_: Exception) {
            null
        }
    }
}
