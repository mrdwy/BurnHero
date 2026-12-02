package com.burnhero.app

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * 独立标准启动模式的系统分享中转 Activity：
 * 确保无论是从相册、欢太健康还是小米三指截屏悬浮窗（带 NEW_TASK）发来的图片分享，
 * 都能 100% 拿到临时 content:// 读取授权并立即解码缓存，随后切回单实例 MainActivity。
 */
class ShareReceiverActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        SharedImageHolder.captureIntent(this, intent)
        val launch = Intent(this, MainActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
            putExtra("burnhero_shared_ready", true)
        }
        startActivity(launch)
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
        finish()
    }
}
