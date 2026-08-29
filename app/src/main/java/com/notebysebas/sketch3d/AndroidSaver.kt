package com.notebysebas.sketch3d

import android.content.ContentValues
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.widget.Toast

/**
 * Exposed to the web app as `window.AndroidSaver` (see MainActivity.buildWebView).
 *
 * assets/www/android-bridge.js intercepts every export the app makes — PNG, SVG,
 * JSON, GLB, OBJ, USDA, USDZ — which the app normally triggers via a blob: or data:
 * URL and a synthetic <a download> click. A plain WebView has no download handling
 * for those URL schemes, so the shim reads the bytes in JS and hands them here as
 * base64, and this class writes them to the device's public Downloads folder.
 *
 * Uses MediaStore (available since Android 10 / API 29, this app's minSdk) rather
 * than direct file paths, so no storage permission is needed and this works
 * unchanged under scoped storage.
 */
class AndroidSaver(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun saveFile(base64Data: String, filename: String, mimeType: String) {
        Thread {
            try {
                val bytes = Base64.decode(base64Data, Base64.DEFAULT)
                val safeName = filename.ifBlank { "sketch3d-export" }
                val resolvedMime = mimeType.ifBlank { guessMimeType(safeName) }
                writeToDownloads(bytes, safeName, resolvedMime)
                notify("Saved to Downloads")
            } catch (e: Exception) {
                Log.e(TAG, "Save failed for $filename", e)
                notify("Couldn't save $filename")
            }
        }.start()
    }

    private fun guessMimeType(filename: String): String = when (
        filename.substringAfterLast('.', "").lowercase()
    ) {
        "png" -> "image/png"
        "svg" -> "image/svg+xml"
        "json" -> "application/json"
        "glb" -> "model/gltf-binary"
        "obj" -> "text/plain"
        "usda" -> "model/vnd.usda"
        "usdz" -> "model/vnd.usdz+zip"
        else -> "application/octet-stream"
    }

    private fun writeToDownloads(bytes: ByteArray, filename: String, mime: String) {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, filename)
            put(MediaStore.Downloads.MIME_TYPE, mime)
            put(MediaStore.Downloads.IS_PENDING, 1)
        }

        val itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IllegalStateException("MediaStore returned no Uri for $filename")

        resolver.openOutputStream(itemUri)?.use { out ->
            out.write(bytes)
        } ?: throw IllegalStateException("Could not open output stream for $filename")

        values.clear()
        values.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(itemUri, values, null, null)
    }

    private fun notify(message: String) {
        mainHandler.post {
            Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
        }
    }

    companion object {
        private const val TAG = "Sketch3D-Saver"
    }
}
