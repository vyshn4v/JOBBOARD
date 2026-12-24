package com.vyshnavpc.jobboard

import com.vyshnavpc.jobboard.core.security.PkceHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PkceHelperTest {
    @Test
    fun deriveChallengeMatchesRfc7636Vector() {
        val verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        val expected = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        assertEquals(expected, PkceHelper.deriveChallenge(verifier))
    }

    @Test
    fun generateTransactionProducesUniqueHighEntropyTokens() {
        val first = PkceHelper.generateTransaction()
        val second = PkceHelper.generateTransaction()
        assertTrue(first.state.length >= 32)
        assertTrue(first.codeVerifier.length >= 43)
        assertEquals(43, first.codeChallenge.length)
        assertNotEquals(first.state, second.state)
        assertNotEquals(first.codeVerifier, second.codeVerifier)
        assertEquals(first.codeChallenge, PkceHelper.deriveChallenge(first.codeVerifier))
    }

    @Test
    fun constantTimeEqualsChecksExactMatch() {
        assertTrue(PkceHelper.constantTimeEquals("abc123", "abc123"))
        assertFalse(PkceHelper.constantTimeEquals("abc123", "abc124"))
        assertFalse(PkceHelper.constantTimeEquals("abc123", null))
        assertFalse(PkceHelper.constantTimeEquals(null, "abc123"))
    }
}
