package com.vyshnavpc.jobboard.core.security

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.graphics.toColorInt
import androidx.core.net.toUri
import com.vyshnavpc.jobboard.domain.model.Validators

object SafeUrlLauncher {
    private val toolbarColor = "#FFFFFF".toColorInt()

    fun openExternal(context: Context, rawUrl: String?): Boolean {
        val safeUrl = Validators.toSafeHttpUrlOrNull(rawUrl) ?: return false
        return openCustomTab(context, safeUrl.toUri())
    }

    fun openOAuthCustomTab(context: Context, authUri: Uri): Boolean {
        val scheme = authUri.scheme?.lowercase()
        if (scheme != "https" && scheme != "http") return false
        return openCustomTab(context, authUri)
    }

    private fun openCustomTab(context: Context, uri: Uri): Boolean = try {
        val schemeParams = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(toolbarColor)
            .build()
        val intent = CustomTabsIntent.Builder()
            .setDefaultColorSchemeParams(schemeParams)
            .setShowTitle(true)
            .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
            .build()
        intent.intent.addFlags(Intent.FLAG_ACTIVITY_NO_HISTORY)
        intent.launchUrl(context, uri)
        true
    } catch (_: Exception) {
        try {
            val fallback = Intent(Intent.ACTION_VIEW, uri).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
            }
            context.startActivity(fallback)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun openEmail(context: Context, email: String): Boolean {
        val trimmed = email.trim()
        if (trimmed.isEmpty() || !trimmed.contains("@")) return false
        return try {
            val intent = Intent(Intent.ACTION_SENDTO, "mailto:$trimmed".toUri())
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun openDialer(context: Context, phone: String): Boolean {
        val sanitized = phone.filter { it.isDigit() || it == '+' || it == '-' || it == ' ' }.trim()
        if (sanitized.isEmpty()) return false
        return try {
            val intent = Intent(Intent.ACTION_DIAL, "tel:$sanitized".toUri())
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }
}
