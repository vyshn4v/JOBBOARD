package com.vyshnavpc.jobboard.domain.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import java.net.URI
import java.time.Instant
import java.time.format.DateTimeFormatter

object Validators {
    fun isValidHttpUrl(raw: String): Boolean {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return false
        return try {
            val uri = URI(trimmed)
            val scheme = uri.scheme?.lowercase()
            (scheme == "https" || scheme == "http") && !uri.host.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    fun toSafeHttpUrlOrNull(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val trimmed = raw.trim()
        return if (isValidHttpUrl(trimmed)) trimmed else null
    }

    fun formatHostPath(rawUrl: String): String =
        rawUrl.removePrefix("https://").removePrefix("http://").trimEnd('/')

    fun extractHost(rawUrl: String): String =
        try {
            URI(rawUrl).host ?: rawUrl
        } catch (_: Exception) {
            rawUrl
        }

    fun formatResumeSize(bytes: Long): String =
        if (bytes <= 0L) "Drive link" else "${maxOf(1L, (bytes + 512L) / 1024L)} KB"

    fun formatMimeShort(mimeType: String): String = when (mimeType) {
        "application/pdf" -> "PDF"
        "application/msword" -> "DOC"
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> "DOCX"
        else -> mimeType
    }

    fun validateResumeFile(mimeType: String, sizeBytes: Long): String? {
        if (mimeType !in ALLOWED_RESUME_MIME_TYPES) {
            return "Only PDF, DOC, and DOCX files are supported."
        }
        if (sizeBytes <= 0L) {
            return "Selected file appears to be empty."
        }
        if (sizeBytes > MAX_RESUME_FILE_SIZE_BYTES) {
            return "Resume file exceeds the 10 MB limit."
        }
        return null
    }

    private val slugPattern = Regex("^[a-z0-9]+(?:-[a-z0-9]+)*$")
    private val positiveIntPattern = Regex("^[1-9]\\d{0,6}$")
    private val isoDateTimePattern = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,9})?(?:Z|[+-]\\d{2}:\\d{2})$")
    private val rootEnvelopeKeys = setOf("data", "userProgressQuestionList", "questions", "totalNum", "hasMore")
    private val dataEnvelopeKeys = setOf("userProgressQuestionList")
    private val progressListKeys = setOf("questions", "totalNum", "hasMore")
    private val questionItemKeys = setOf(
        "translatedTitle",
        "frontendId",
        "title",
        "titleSlug",
        "difficulty",
        "lastSubmittedAt",
        "numSubmitted",
        "questionStatus",
        "lastResult",
        "topicTags"
    )
    private val topicTagKeys = setOf("name", "slug", "nameTranslated")
    private val questionStatuses = setOf("SOLVED", "ATTEMPTED", "TO_DO", "TODO", "NOT_STARTED")

    private fun assertAllowedKeys(obj: JsonObject, allowed: Set<String>, location: String) {
        for (key in obj.keys) {
            if (key !in allowed) {
                throw IllegalArgumentException("$location: unexpected property \"$key\".")
            }
        }
    }

    private fun parseIsoTimestamp(raw: String?): String? {
        if (raw == null) return null
        val trimmed = raw.trim()
        if (!isoDateTimePattern.matches(trimmed)) return null
        return try {
            Instant.from(DateTimeFormatter.ISO_OFFSET_DATE_TIME.parse(trimmed)).toString()
        } catch (_: Exception) {
            null
        }
    }

    fun parseLeetCodeSolvedJson(rawJson: String): Result<List<ImportSolvedLeetCodeItem>> = runCatching {
        val trimmed = rawJson.trim()
        if (trimmed.isEmpty()) return@runCatching emptyList()
        val root = Json.parseToJsonElement(trimmed)
        val array = when (root) {
            is JsonArray -> {
                if (root.isEmpty()) {
                    throw IllegalArgumentException("JSON array must contain at least one question object.")
                }
                root
            }
            is JsonObject -> {
                assertAllowedKeys(root, rootEnvelopeKeys, "Root payload")
                val questionsCandidate = when {
                    "data" in root -> {
                        if (root.size != 1) {
                            throw IllegalArgumentException("Root payload with \"data\" cannot contain other top-level properties.")
                        }
                        val dataObj = root["data"] as? JsonObject
                            ?: throw IllegalArgumentException("\"data\" must be an object.")
                        assertAllowedKeys(dataObj, dataEnvelopeKeys, "data")
                        val progressObj = dataObj["userProgressQuestionList"] as? JsonObject
                            ?: throw IllegalArgumentException("\"data.userProgressQuestionList\" must be an object.")
                        assertAllowedKeys(progressObj, progressListKeys, "data.userProgressQuestionList")
                        progressObj["questions"]
                    }
                    "userProgressQuestionList" in root -> {
                        if (root.size != 1) {
                            throw IllegalArgumentException("Root payload with \"userProgressQuestionList\" cannot contain other top-level properties.")
                        }
                        val progressObj = root["userProgressQuestionList"] as? JsonObject
                            ?: throw IllegalArgumentException("\"userProgressQuestionList\" must be an object.")
                        assertAllowedKeys(progressObj, progressListKeys, "userProgressQuestionList")
                        progressObj["questions"]
                    }
                    "questions" in root -> {
                        assertAllowedKeys(root, progressListKeys, "Root payload")
                        root["questions"]
                    }
                    else -> throw IllegalArgumentException(
                        "Root payload must contain \"questions\", \"userProgressQuestionList\", or \"data.userProgressQuestionList\"."
                    )
                }
                val list = questionsCandidate as? JsonArray
                    ?: throw IllegalArgumentException("\"questions\" must be an array.")
                if (list.isEmpty()) {
                    throw IllegalArgumentException("\"questions\" array cannot be empty.")
                }
                list
            }
            else -> throw IllegalArgumentException("JSON must be an array of question objects or a userProgressQuestionList response.")
        }

        val bySlug = linkedMapOf<String, ImportSolvedLeetCodeItem>()
        array.forEachIndexed { index, element ->
            val location = "Item #${index + 1}"
            val obj = element as? JsonObject
                ?: throw IllegalArgumentException("$location: must be a JSON object.")
            assertAllowedKeys(obj, questionItemKeys, location)

            val frontendId = (obj["frontendId"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()
                ?.takeIf { positiveIntPattern.matches(it) }
                ?: throw IllegalArgumentException("$location: \"frontendId\" must be a positive integer string.")
            val title = (obj["title"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()
                ?.takeIf { it.isNotEmpty() && it.length <= 300 }
                ?: throw IllegalArgumentException("$location: \"title\" must be a non-empty string up to 300 characters.")
            val titleSlug = (obj["titleSlug"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()
                ?.takeIf { slugPattern.matches(it) }
                ?: throw IllegalArgumentException("$location: \"titleSlug\" must be a valid lowercase LeetCode slug.")
            val diffRaw = (obj["difficulty"] as? JsonPrimitive)?.takeIf { it.isString }?.content
                ?: throw IllegalArgumentException("$location: \"difficulty\" must be one of EASY, MEDIUM, or HARD.")
            val difficulty = LeetCodeDifficulty.entries.firstOrNull { it.apiValue == diffRaw }
                ?: throw IllegalArgumentException("$location: \"difficulty\" must be one of EASY, MEDIUM, or HARD.")
            val statusRaw = (obj["questionStatus"] as? JsonPrimitive)?.takeIf { it.isString }?.content
                ?.takeIf { it in questionStatuses }
                ?: throw IllegalArgumentException("$location: \"questionStatus\" must be SOLVED, ATTEMPTED, TO_DO, or NOT_STARTED.")
            val numSubmittedPrimitive = obj["numSubmitted"] as? JsonPrimitive
            val numSubmitted = numSubmittedPrimitive?.takeIf { !it.isString }?.longOrNull
                ?.takeIf { it >= 0 && numSubmittedPrimitive.content.all(Char::isDigit) }
                ?: throw IllegalArgumentException("$location: \"numSubmitted\" must be a non-negative integer.")
            if ("lastResult" !in obj) {
                throw IllegalArgumentException("$location: \"lastResult\" is required.")
            }
            if ("lastSubmittedAt" !in obj) {
                throw IllegalArgumentException("$location: \"lastSubmittedAt\" is required.")
            }
            val rawSubmittedAt = obj["lastSubmittedAt"]
            val parsedSubmittedAt = when (rawSubmittedAt) {
                is JsonPrimitive -> if (rawSubmittedAt.isString) {
                    parseIsoTimestamp(rawSubmittedAt.content)
                        ?: throw IllegalArgumentException("$location: \"lastSubmittedAt\" must be a valid ISO-8601 timestamp with timezone offset.")
                } else if (rawSubmittedAt.contentOrNull == null) {
                    null
                } else {
                    throw IllegalArgumentException("$location: \"lastSubmittedAt\" must be a valid ISO-8601 timestamp with timezone offset.")
                }
                else -> throw IllegalArgumentException("$location: \"lastSubmittedAt\" must be a string or null.")
            }

            val rawTags = obj["topicTags"] as? JsonArray
                ?: throw IllegalArgumentException("$location: \"topicTags\" must be an array.")
            var track = LeetCodeTrack.JS
            rawTags.forEachIndexed { tagIdx, tagElement ->
                val tagLocation = "$location.topicTags[$tagIdx]"
                val tagObj = tagElement as? JsonObject
                    ?: throw IllegalArgumentException("$tagLocation: must be an object.")
                assertAllowedKeys(tagObj, topicTagKeys, tagLocation)
                val tagName = (tagObj["name"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()
                if (tagName.isNullOrEmpty()) {
                    throw IllegalArgumentException("$tagLocation: \"name\" must be a non-empty string.")
                }
                val tagSlug = (tagObj["slug"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.trim()
                if (tagSlug.isNullOrEmpty() || !slugPattern.matches(tagSlug)) {
                    throw IllegalArgumentException("$tagLocation: \"slug\" must be a lowercase hyphenated slug.")
                }
                if (tagSlug == "database") {
                    track = LeetCodeTrack.SQL
                }
            }

            if (statusRaw != "SOLVED") {
                return@forEachIndexed
            }
            if (numSubmitted < 1L) {
                throw IllegalArgumentException("$location: solved question must have \"numSubmitted\" >= 1.")
            }
            if (parsedSubmittedAt == null) {
                throw IllegalArgumentException("$location: solved question must include a valid \"lastSubmittedAt\" timestamp.")
            }

            val candidate = ImportSolvedLeetCodeItem(
                titleSlug = titleSlug,
                frontendQuestionId = frontendId,
                title = title,
                difficulty = difficulty,
                track = track,
                solvedAt = parsedSubmittedAt
            )
            val existing = bySlug[titleSlug]
            if (existing == null || Instant.parse(candidate.solvedAt) > Instant.parse(existing.solvedAt)) {
                bySlug[titleSlug] = candidate
            }
        }
        bySlug.values.toList()
    }
}
