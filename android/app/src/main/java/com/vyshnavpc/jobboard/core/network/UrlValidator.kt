package com.vyshnavpc.jobboard.core.network

import java.net.URI

object UrlValidator {
    private val debugHttpHosts = setOf("localhost", "127.0.0.1", "10.0.2.2")
    private val ipv4Pattern = Regex("^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$")

    private fun isPrivateLanIpv4(host: String): Boolean {
        val match = ipv4Pattern.matchEntire(host) ?: return false
        val a = match.groupValues[1].toIntOrNull() ?: return false
        val b = match.groupValues[2].toIntOrNull() ?: return false
        val c = match.groupValues[3].toIntOrNull() ?: return false
        val d = match.groupValues[4].toIntOrNull() ?: return false
        if (a !in 0..255 || b !in 0..255 || c !in 0..255 || d !in 0..255) return false
        return a == 10 || (a == 192 && b == 168) || (a == 172 && b in 16..31)
    }

    fun normalizeBaseUrl(raw: String): String =
        raw.trim().trimEnd('/')

    fun isAllowedApiBaseUrl(raw: String, allowDebugHttp: Boolean): Boolean {
        val normalized = normalizeBaseUrl(raw)
        if (normalized.isEmpty()) return false
        return try {
            val uri = URI(normalized)
            val scheme = uri.scheme?.lowercase() ?: return false
            val host = uri.host?.lowercase() ?: return false
            when (scheme) {
                "https" -> host.isNotEmpty() && uri.userInfo == null
                "http" -> allowDebugHttp && uri.userInfo == null && (host in debugHttpHosts || isPrivateLanIpv4(host))
                else -> false
            }
        } catch (_: Exception) {
            false
        }
    }

    fun isAllowedDriveUploadUrl(raw: String): Boolean {
        return try {
            val uri = URI(raw.trim())
            val scheme = uri.scheme?.lowercase()
            val host = uri.host?.lowercase() ?: return false
            scheme == "https" && (host == "www.googleapis.com" || host.endsWith(".googleapis.com"))
        } catch (_: Exception) {
            false
        }
    }
}
