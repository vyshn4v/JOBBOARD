package com.vyshnavpc.jobboard.core.security

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

data class PkceTransaction(
    val state: String,
    val codeVerifier: String,
    val codeChallenge: String
)

object PkceHelper {
    private val secureRandom = SecureRandom()
    private val urlEncoder = Base64.getUrlEncoder().withoutPadding()

    fun generateTransaction(): PkceTransaction {
        val stateBytes = ByteArray(24)
        secureRandom.nextBytes(stateBytes)
        val verifierBytes = ByteArray(32)
        secureRandom.nextBytes(verifierBytes)

        val state = urlEncoder.encodeToString(stateBytes)
        val codeVerifier = urlEncoder.encodeToString(verifierBytes)
        val codeChallenge = deriveChallenge(codeVerifier)

        return PkceTransaction(
            state = state,
            codeVerifier = codeVerifier,
            codeChallenge = codeChallenge
        )
    }

    fun deriveChallenge(codeVerifier: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(codeVerifier.toByteArray(Charsets.UTF_8))
        return urlEncoder.encodeToString(digest)
    }

    fun constantTimeEquals(left: String?, right: String?): Boolean {
        if (left == null || right == null) return false
        return MessageDigest.isEqual(
            left.toByteArray(Charsets.UTF_8),
            right.toByteArray(Charsets.UTF_8)
        )
    }
}
