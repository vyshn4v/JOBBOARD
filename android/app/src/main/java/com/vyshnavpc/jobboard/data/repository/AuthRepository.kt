package com.vyshnavpc.jobboard.data.repository

import android.net.Uri
import androidx.core.net.toUri
import com.vyshnavpc.jobboard.core.network.ApiClient
import com.vyshnavpc.jobboard.core.network.UrlValidator
import com.vyshnavpc.jobboard.core.security.EncryptedSessionStore
import com.vyshnavpc.jobboard.core.security.PkceHelper
import com.vyshnavpc.jobboard.core.security.PkceTransaction
import com.vyshnavpc.jobboard.data.dto.*
import com.vyshnavpc.jobboard.domain.model.AuthSessionState
import com.vyshnavpc.jobboard.domain.model.AuthUser

class AuthRepository(
    private val apiClient: ApiClient,
    private val sessionStore: EncryptedSessionStore
) {
    @Volatile
    private var inMemoryToken: String? = null

    @Volatile
    private var activePkceTransaction: PkceTransaction? = null

    fun currentToken(): String? = inMemoryToken

    fun clearInMemorySession() {
        inMemoryToken = null
        activePkceTransaction = null
    }

    suspend fun loadStoredToken(): String? {
        val stored = sessionStore.readSession()
        inMemoryToken = stored?.bearerToken
        return inMemoryToken
    }

    fun startOAuthTransaction(baseUrl: String): Uri {
        val tx = PkceHelper.generateTransaction()
        activePkceTransaction = tx
        val normalized = UrlValidator.normalizeBaseUrl(baseUrl)
        return "$normalized/api/auth/google".toUri().buildUpon()
            .appendQueryParameter("platform", "android")
            .appendQueryParameter("app_state", tx.state)
            .appendQueryParameter("app_challenge", tx.codeChallenge)
            .build()
    }

    suspend fun completeOAuthCallback(callbackUri: Uri): Result<AuthUser> = runCatching {
        val pendingTx = activePkceTransaction
            ?: throw IllegalStateException("No sign-in session is currently in progress.")
        activePkceTransaction = null

        val returnedState = callbackUri.getQueryParameter("state")
        if (!PkceHelper.constantTimeEquals(returnedState, pendingTx.state)) {
            throw SecurityException("OAuth state verification failed. Please sign in again.")
        }

        val errorCode = callbackUri.getQueryParameter("error")
        if (!errorCode.isNullOrBlank()) {
            throw IllegalStateException(mapOAuthError(errorCode))
        }

        val handoffCode = callbackUri.getQueryParameter("code")
            ?: throw IllegalStateException("Missing authorization code from Google sign-in.")

        val exchanged = apiClient.post(
            pathAndQuery = "/api/auth/mobile/exchange",
            body = MobileAuthExchangeInputDto(
                code = handoffCode,
                codeVerifier = pendingTx.codeVerifier
            ),
            serializer = MobileAuthExchangeInputDto.serializer(),
            deserializer = MobileAuthExchangeResultDto.serializer(),
            includeAuth = false
        )
        inMemoryToken = exchanged.token
        sessionStore.saveSession(exchanged.token, exchanged.expiresAt)
        exchanged.user.toDomain()
    }

    suspend fun fetchCurrentSession(): AuthSessionState {
        val dto = apiClient.get(
            pathAndQuery = "/api/auth/me",
            deserializer = AuthSessionStateDto.serializer(),
            includeAuth = true,
            noStore = true
        )
        return AuthSessionState(
            authenticated = dto.authenticated,
            user = dto.user?.toDomain()
        )
    }

    suspend fun logout() {
        try {
            if (!inMemoryToken.isNullOrBlank()) {
                apiClient.postEmpty(
                    pathAndQuery = "/api/auth/logout",
                    deserializer = OkDto.serializer(),
                    includeAuth = true
                )
            }
        } catch (_: Exception) {
        } finally {
            clearInMemorySession()
            sessionStore.clearSession()
            apiClient.clearCache()
        }
    }

    suspend fun clearLocalSession() {
        clearInMemorySession()
        sessionStore.clearSession()
        apiClient.clearCache()
    }

    private fun mapOAuthError(code: String): String = when (code) {
        "unauthorized_email" -> "403 Forbidden: This Google account is not permitted by ALLOWED_GOOGLE_EMAIL."
        "oauth_denied" -> "Google sign-in was cancelled before authorization completed."
        "oauth_state_invalid" -> "OAuth verification session expired or state did not match."
        else -> "Unable to complete Google OAuth sign-in. Please verify server OAuth settings."
    }
}
