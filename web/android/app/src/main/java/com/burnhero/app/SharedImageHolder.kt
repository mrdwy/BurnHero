package com.burnhero.app

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

object SharedImageHolder {
    private val pendingDataUrls = mutableListOf<String>()

    @Synchronized
    fun captureIntent(context: Context, intent: Intent?): Boolean {
        if (intent == null) return false
        val action = intent.action ?: return false
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return false
        val mime = intent.type ?: ""
        if (!mime.startsWith("image/")) return false

        val uris = mutableListOf<Uri>()
        if (action == Intent.ACTION_SEND) {
            val single = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (single != null) uris.add(single)
        } else {
            val list = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
            }
            if (list != null) uris.addAll(list)
        }

        if (uris.isEmpty() && intent.clipData != null) {
            val clip = intent.clipData!!
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        }

        // 清空 Intent action 避免屏幕旋转或切回前台时重复消费同一批截图
        intent.action = Intent.ACTION_MAIN
        intent.removeExtra(Intent.EXTRA_STREAM)

        if (uris.isEmpty()) return false

        val decoded = mutableListOf<String>()
        for (uri in uris.take(4)) {
            uriToDataUrl(context, uri)?.let { decoded.add(it) }
        }
        if (decoded.isEmpty()) return false

        pendingDataUrls.clear()
        pendingDataUrls.addAll(decoded)
        return true
    }

    @Synchronized
    fun hasPending(): Boolean = pendingDataUrls.isNotEmpty()

    @Synchronized
    fun consume(): List<String> {
        if (pendingDataUrls.isEmpty()) return emptyList()
        val copy = pendingDataUrls.toList()
        pendingDataUrls.clear()
        return copy
    }

    private fun uriToDataUrl(context: Context, uri: Uri): String? {
        return try {
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sample = 1
            val maxSide = max(bounds.outWidth, bounds.outHeight)
            while (maxSide / sample > 2560) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts) ?: return null
            val targetMaxWidth = 1120
            val scaled = if (bmp.width > targetMaxWidth) {
                val ratio = targetMaxWidth.toFloat() / bmp.width.toFloat()
                val h = (bmp.height * ratio).roundToInt().coerceAtLeast(1)
                Bitmap.createScaledBitmap(bmp, targetMaxWidth, h, true)
            } else {
                bmp
            }
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 86, out)
            if (scaled !== bmp) scaled.recycle()
            bmp.recycle()
            "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) {
            null
        }
    }
}
