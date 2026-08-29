package com.notebysebas.sketch3d

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

/**
 * Hosts the Sketch3D web app in a WebView.
 *
 * The app's HTML/CSS/JS lives entirely under app/src/main/assets/www and is served
 * through [WebViewAssetLoader] at https://appassets.androidplatform.net/assets/www/,
 * which gives it a real HTTPS-style origin (so IndexedDB/localStorage behave exactly
 * like they do in a normal browser tab, unlike loading raw file:// URLs).
 *
 * Two behaviours a stock WebView doesn't provide out of the box are wired up here:
 *  - Exporting a sketch (PNG/SVG/JSON/GLB/OBJ/USDA/USDZ) — handled by AndroidSaver,
 *    called from assets/www/android-bridge.js.
 *  - Importing a sketch JSON file via <input type="file"> — handled below in
 *    onShowFileChooser.
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private var pendingFileChooserCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher: ActivityResultLauncher<Intent> =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFileChooserCallback
            pendingFileChooserCallback = null
            val data = result.data
            if (callback == null) return@registerForActivityResult
            if (result.resultCode == Activity.RESULT_OK && data?.data != null) {
                callback.onReceiveValue(arrayOf(data.data!!))
            } else {
                callback.onReceiveValue(null)
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        window.attributes.layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = buildWebView(assetLoader)
        setContentView(webView)

        // Enable Immersive Mode (hide status and navigation bars)
        WindowCompat.getInsetsController(window, webView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }

        // Keep the canvas clear of the status bar / gesture nav area / cutouts
        // letting the drawing surface run underneath them.
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val cutouts = insets.getInsets(WindowInsetsCompat.Type.displayCutout())

            val left = maxOf(bars.left, cutouts.left)
            val top = maxOf(bars.top, cutouts.top)
            val right = maxOf(bars.right, cutouts.right)
            val bottom = maxOf(bars.bottom, cutouts.bottom)

            view.setPadding(left, top, right, bottom)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        // A drawing app benefits from the screen not dimming mid-stroke.
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        if (savedInstanceState == null) {
            webView.loadUrl(APP_URL)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView(assetLoader: WebViewAssetLoader): WebView {
        val wv = WebView(this)

        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }

        // The app implements its own touch-based pan/zoom/orbit controls on the
        // canvas, so the WebView's own overscroll glow and zoom UI would only get
        // in the way.
        wv.overScrollMode = View.OVER_SCROLL_NEVER
        wv.isLongClickable = false
        wv.setOnLongClickListener { true }

        wv.addJavascriptInterface(AndroidSaver(this), "AndroidSaver")

        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") return false
                // The app is a single page and never links out, but just in case:
                // send anything else to a real browser instead of navigating away
                // from the app inside the WebView.
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                    true
                } catch (e: Exception) {
                    Log.w(TAG, "No app found to open $url", e)
                    true
                }
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: RenderProcessGoneDetail
            ): Boolean {
                Log.w(TAG, "WebView render process gone (crashed=${detail.didCrash()}); recreating")
                (view.parent as? ViewGroup)?.removeView(view)
                view.destroy()
                if (view === webView) recreate()
                return true
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            // Backs the JSON "Import" button in the app, which uses a hidden
            // <input type="file" accept=".json">.
            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                pendingFileChooserCallback?.onReceiveValue(null)
                pendingFileChooserCallback = filePathCallback

                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain"))
                }
                return try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Choose a sketch file"))
                    true
                } catch (e: Exception) {
                    pendingFileChooserCallback = null
                    Log.w(TAG, "Couldn't launch file chooser", e)
                    false
                }
            }

            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                Log.d("Sketch3D-Web", "${message.message()} [${message.sourceId()}:${message.lineNumber()}]")
                return true
            }
        }

        return wv
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "Sketch3D"
        private const val APP_URL = "https://appassets.androidplatform.net/assets/www/index.html"
    }
}
