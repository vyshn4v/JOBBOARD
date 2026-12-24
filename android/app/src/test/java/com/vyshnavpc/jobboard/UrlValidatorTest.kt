package com.vyshnavpc.jobboard

import com.vyshnavpc.jobboard.core.network.UrlValidator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UrlValidatorTest {
    @Test
    fun releaseModeBlocksHttpAndAllowsHttps() {
        assertTrue(UrlValidator.isAllowedApiBaseUrl("https://jobboard.vyshnavpc.com/", allowDebugHttp = false))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("http://jobboard.vyshnavpc.com", allowDebugHttp = false))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("http://10.0.2.2:4000", allowDebugHttp = false))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("https://user:pass@example.com", allowDebugHttp = false))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("javascript:alert(1)", allowDebugHttp = false))
    }

    @Test
    fun debugModeAllowsOnlyLocalAndPrivateLanHttpHosts() {
        assertTrue(UrlValidator.isAllowedApiBaseUrl("http://10.0.2.2:4000", allowDebugHttp = true))
        assertTrue(UrlValidator.isAllowedApiBaseUrl("http://localhost:4000", allowDebugHttp = true))
        assertTrue(UrlValidator.isAllowedApiBaseUrl("http://127.0.0.1:4000", allowDebugHttp = true))
        assertTrue(UrlValidator.isAllowedApiBaseUrl("http://192.168.1.38:4000", allowDebugHttp = true))
        assertTrue(UrlValidator.isAllowedApiBaseUrl("http://192.168.1.40:4000", allowDebugHttp = true))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("http://192.168.1.38:4000", allowDebugHttp = false))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("http://evil.example.com", allowDebugHttp = true))
        assertFalse(UrlValidator.isAllowedApiBaseUrl("http://192.168.999.1:4000", allowDebugHttp = true))
    }

    @Test
    fun driveUploadUrlStrictlyRequiresGoogleApisHttps() {
        assertTrue(UrlValidator.isAllowedDriveUploadUrl("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable"))
        assertTrue(UrlValidator.isAllowedDriveUploadUrl("https://drive.googleapis.com/upload/session"))
        assertFalse(UrlValidator.isAllowedDriveUploadUrl("http://www.googleapis.com/upload"))
        assertFalse(UrlValidator.isAllowedDriveUploadUrl("https://evilgoogleapis.com/upload"))
        assertFalse(UrlValidator.isAllowedDriveUploadUrl("https://example.com/upload"))
    }

    @Test
    fun normalizeBaseUrlTrimsTrailingSlashes() {
        assertEquals("https://jobboard.vyshnavpc.com", UrlValidator.normalizeBaseUrl("  https://jobboard.vyshnavpc.com///  "))
    }
}
