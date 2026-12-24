package com.vyshnavpc.jobboard.core.security

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import com.vyshnavpc.jobboard.BuildConfig
import com.vyshnavpc.jobboard.core.network.UrlValidator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Base64

private val Context.secureSessionDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "jobboard_secure_prefs"
)

data class StoredSessionSecrets(
    val bearerToken: String,
    val expiresAtIso: String?
)

class EncryptedSessionStore(private val context: Context) {
    private val initMutex = Mutex()

    @Volatile
    private var cachedAead: Aead? = null

    private suspend fun requireAead(): Aead {
        cachedAead?.let { return it }
        return initMutex.withLock {
            cachedAead?.let { return@withLock it }
            withContext(Dispatchers.IO) {
                AeadConfig.register()
                val keyset = buildOrRecoverKeyset()
                val aead = keyset.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
                cachedAead = aead
                aead
            }
        }
    }

    private fun buildOrRecoverKeyset() = try {
        createKeysetManager().keysetHandle
    } catch (_: Exception) {
        context.getSharedPreferences(KEYSET_PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .commit()
        File(context.noBackupFilesDir, KEYSET_PREFS_NAME).delete()
        createKeysetManager().keysetHandle
    }

    private fun createKeysetManager(): AndroidKeysetManager =
        AndroidKeysetManager.Builder()
            .withSharedPref(context, KEYSET_NAME, KEYSET_PREFS_NAME)
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri(MASTER_KEY_URI)
            .build()

    suspend fun saveSession(token: String, expiresAtIso: String?) {
        val aead = requireAead()
        val encryptedToken = withContext(Dispatchers.IO) {
            Base64.getEncoder().encodeToString(
                aead.encrypt(token.toByteArray(Charsets.UTF_8), TOKEN_ASSOCIATED_DATA)
            )
        }
        context.secureSessionDataStore.edit { prefs ->
            prefs[KEY_ENCRYPTED_TOKEN] = encryptedToken
            if (!expiresAtIso.isNullOrBlank()) {
                prefs[KEY_EXPIRES_AT] = expiresAtIso
            } else {
                prefs.remove(KEY_EXPIRES_AT)
            }
        }
    }

    suspend fun readSession(): StoredSessionSecrets? {
        val prefs = context.secureSessionDataStore.data.first()
        val encoded = prefs[KEY_ENCRYPTED_TOKEN] ?: return null
        val expiresAt = prefs[KEY_EXPIRES_AT]
        val aead = requireAead()
        return try {
            val plaintext = withContext(Dispatchers.IO) {
                val ciphertext = Base64.getDecoder().decode(encoded)
                String(aead.decrypt(ciphertext, TOKEN_ASSOCIATED_DATA), Charsets.UTF_8)
            }
            if (plaintext.isBlank()) {
                clearSession()
                null
            } else {
                StoredSessionSecrets(bearerToken = plaintext, expiresAtIso = expiresAt)
            }
        } catch (_: Exception) {
            clearSession()
            null
        }
    }

    suspend fun clearSession() {
        context.secureSessionDataStore.edit { prefs ->
            prefs.remove(KEY_ENCRYPTED_TOKEN)
            prefs.remove(KEY_EXPIRES_AT)
        }
    }

    val biometricLockEnabled: Flow<Boolean> =
        context.secureSessionDataStore.data.map { prefs ->
            prefs[KEY_BIOMETRIC_LOCK] ?: false
        }

    suspend fun setBiometricLockEnabled(enabled: Boolean) {
        context.secureSessionDataStore.edit { prefs ->
            prefs[KEY_BIOMETRIC_LOCK] = enabled
        }
    }

    val screenPrivacyEnabled: Flow<Boolean> =
        context.secureSessionDataStore.data.map { prefs ->
            prefs[KEY_SCREEN_PRIVACY] ?: false
        }

    suspend fun setScreenPrivacyEnabled(enabled: Boolean) {
        context.secureSessionDataStore.edit { prefs ->
            prefs[KEY_SCREEN_PRIVACY] = enabled
        }
    }

    val serverBaseUrl: Flow<String> =
        context.secureSessionDataStore.data.map { prefs ->
            val stored = prefs[KEY_BASE_URL]
            if (stored != null && UrlValidator.isAllowedApiBaseUrl(stored, BuildConfig.ALLOW_CUSTOM_HTTP_HOST)) {
                UrlValidator.normalizeBaseUrl(stored)
            } else {
                BuildConfig.DEFAULT_BASE_URL
            }
        }

    suspend fun saveServerBaseUrl(rawUrl: String): String {
        val normalized = UrlValidator.normalizeBaseUrl(rawUrl)
        require(UrlValidator.isAllowedApiBaseUrl(normalized, BuildConfig.ALLOW_CUSTOM_HTTP_HOST)) {
            if (BuildConfig.ALLOW_CUSTOM_HTTP_HOST) {
                "Enter a valid HTTPS URL (or HTTP localhost/10.0.2.2 in debug builds)."
            } else {
                "Release builds require a valid HTTPS server URL."
            }
        }
        context.secureSessionDataStore.edit { prefs ->
            prefs[KEY_BASE_URL] = normalized
        }
        return normalized
    }

    companion object {
        private const val KEYSET_NAME = "jobboard_tink_aead_keyset"
        private const val KEYSET_PREFS_NAME = "jobboard_tink_keyset_prefs"
        private const val MASTER_KEY_URI = "android-keystore://jobboard_master_key_v1"
        private val TOKEN_ASSOCIATED_DATA = "com.vyshnavpc.jobboard.session.token.v1".toByteArray(Charsets.UTF_8)
        private val KEY_ENCRYPTED_TOKEN = stringPreferencesKey("encrypted_bearer_token")
        private val KEY_EXPIRES_AT = stringPreferencesKey("session_expires_at")
        private val KEY_BIOMETRIC_LOCK = booleanPreferencesKey("biometric_lock_enabled")
        private val KEY_SCREEN_PRIVACY = booleanPreferencesKey("screen_privacy_enabled")
        private val KEY_BASE_URL = stringPreferencesKey("api_base_url")
    }
}
