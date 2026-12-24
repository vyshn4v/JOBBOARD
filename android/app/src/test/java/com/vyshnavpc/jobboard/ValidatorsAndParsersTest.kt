package com.vyshnavpc.jobboard

import com.vyshnavpc.jobboard.domain.model.LeetCodeDifficulty
import com.vyshnavpc.jobboard.domain.model.LeetCodeTrack
import com.vyshnavpc.jobboard.domain.model.Validators
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ValidatorsAndParsersTest {
    @Test
    fun httpUrlValidatorBlocksDangerousSchemes() {
        assertTrue(Validators.isValidHttpUrl("https://stripe.com/jobs"))
        assertTrue(Validators.isValidHttpUrl("http://localhost:4000"))
        assertFalse(Validators.isValidHttpUrl("javascript:alert(1)"))
        assertFalse(Validators.isValidHttpUrl("file:///etc/passwd"))
        assertFalse(Validators.isValidHttpUrl("content://media/external"))
        assertNull(Validators.toSafeHttpUrlOrNull("intent://scan"))
    }

    @Test
    fun resumeValidatorEnforcesMimeAndSize() {
        assertNull(Validators.validateResumeFile("application/pdf", 1024L))
        assertNotNull(Validators.validateResumeFile("application/x-executable", 1024L))
        assertNotNull(Validators.validateResumeFile("application/pdf", 0L))
        assertNotNull(Validators.validateResumeFile("application/pdf", 11L * 1024L * 1024L))
    }

    @Test
    fun strictLeetCodeSolvedJsonParserExtractsTracksAndDeduplicates() {
        val raw = """
            {
              "data": {
                "userProgressQuestionList": {
                  "questions": [
                    {
                      "frontendId": "175",
                      "title": "Combine Two Tables",
                      "titleSlug": "combine-two-tables",
                      "difficulty": "EASY",
                      "questionStatus": "SOLVED",
                      "numSubmitted": 2,
                      "lastResult": "AC",
                      "lastSubmittedAt": "2026-01-10T08:00:00Z",
                      "topicTags": [{"name": "Database", "slug": "database"}]
                    },
                    {
                      "frontendId": "1",
                      "title": "Two Sum",
                      "titleSlug": "two-sum",
                      "difficulty": "EASY",
                      "questionStatus": "ATTEMPTED",
                      "numSubmitted": 1,
                      "lastResult": "WA",
                      "lastSubmittedAt": "2026-01-11T08:00:00Z",
                      "topicTags": [{"name": "Array", "slug": "array"}]
                    },
                    {
                      "frontendId": "175",
                      "title": "Combine Two Tables",
                      "titleSlug": "combine-two-tables",
                      "difficulty": "EASY",
                      "questionStatus": "SOLVED",
                      "numSubmitted": 3,
                      "lastResult": "AC",
                      "lastSubmittedAt": "2026-02-01T12:00:00Z",
                      "topicTags": [{"name": "Database", "slug": "database"}]
                    }
                  ]
                }
              }
            }
        """.trimIndent()
        val parsed = Validators.parseLeetCodeSolvedJson(raw).getOrThrow()
        assertEquals(1, parsed.size)
        assertEquals(LeetCodeTrack.SQL, parsed[0].track)
        assertEquals(LeetCodeDifficulty.EASY, parsed[0].difficulty)
        assertEquals("2026-02-01T12:00:00Z", parsed[0].solvedAt)
    }

    @Test
    fun strictLeetCodeSolvedJsonParserRejectsUnknownProperties() {
        val raw = """
            [{"frontendId":"1","title":"Two Sum","titleSlug":"two-sum","difficulty":"EASY","questionStatus":"SOLVED","numSubmitted":1,"lastResult":"AC","lastSubmittedAt":"2026-01-01T00:00:00Z","topicTags":[],"evil":true}]
        """.trimIndent()
        assertTrue(Validators.parseLeetCodeSolvedJson(raw).isFailure)
    }
}
