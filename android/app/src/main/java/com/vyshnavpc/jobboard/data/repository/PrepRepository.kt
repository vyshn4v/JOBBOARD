package com.vyshnavpc.jobboard.data.repository

import com.vyshnavpc.jobboard.core.network.ApiClient
import com.vyshnavpc.jobboard.data.dto.*
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.serialization.builtins.ListSerializer
import java.net.URLEncoder

class PrepRepository(private val apiClient: ApiClient) {
    private fun encode(value: String): String = URLEncoder.encode(value, "UTF-8")

    suspend fun fetchLeetCodeDashboard(): LeetCodeDashboard =
        apiClient.get("/api/leetcode/dashboard", LeetCodeDashboardDto.serializer()).toDomain()

    suspend fun fetchLeetCodeTags(): List<LeetCodeTagOption> =
        apiClient.get("/api/leetcode/tags", ListSerializer(LeetCodeTagOptionDto.serializer()))
            .map { it.toDomain() }

    suspend fun searchLeetCodeCatalog(
        query: String = "",
        difficulty: LeetCodeDifficulty? = null,
        track: LeetCodeTrack? = null,
        tag: String = "",
        page: Int = 1,
        limit: Int = 25
    ): LeetCodeSearchResponse {
        val params = buildList {
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
            if (difficulty != null) add("difficulty=${difficulty.apiValue}")
            if (track != null) add("track=${track.apiValue}")
            if (tag.isNotBlank()) add("tag=${encode(tag.trim())}")
            add("page=$page")
            add("limit=$limit")
        }
        return apiClient.get(
            "/api/leetcode/search?${params.joinToString("&")}",
            LeetCodeSearchResponseDto.serializer()
        ).toDomain()
    }

    suspend fun syncLeetCodeCatalog(force: Boolean): LeetCodeCatalogSyncResult =
        apiClient.post(
            "/api/leetcode/sync",
            SyncLeetCodeCatalogInputDto(force),
            SyncLeetCodeCatalogInputDto.serializer(),
            LeetCodeCatalogSyncResultDto.serializer()
        ).toDomain()

    suspend fun fetchLeetCodeBoard(
        query: String = "",
        difficulty: LeetCodeDifficulty? = null,
        track: LeetCodeTrack? = null,
        status: LeetCodeStatus? = null,
        sort: String = "recent"
    ): List<LeetCodeQuestion> {
        val params = buildList {
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
            if (difficulty != null) add("difficulty=${difficulty.apiValue}")
            if (track != null) add("track=${track.apiValue}")
            if (status != null) add("status=${status.apiValue}")
            add("sort=${encode(sort)}")
        }
        return apiClient.get(
            "/api/leetcode/questions?${params.joinToString("&")}",
            ListSerializer(LeetCodeQuestionDto.serializer())
        ).map { it.toDomain() }
    }

    suspend fun addCatalogQuestionToBoard(item: LeetCodeCatalogQuestion): LeetCodeQuestion =
        apiClient.post(
            "/api/leetcode/questions",
            SaveLeetCodeQuestionInputDto(
                titleSlug = item.titleSlug,
                frontendQuestionId = item.frontendQuestionId,
                title = item.title,
                difficulty = item.difficulty.apiValue,
                track = item.track.apiValue,
                topicTags = item.topicTags.map { LeetCodeTagDto(it.name, it.slug) },
                acRate = item.acRate,
                isPaidOnly = item.isPaidOnly
            ),
            SaveLeetCodeQuestionInputDto.serializer(),
            LeetCodeQuestionDto.serializer()
        ).toDomain()

    suspend fun updateLeetCodeQuestion(
        id: String,
        status: LeetCodeStatus? = null,
        track: LeetCodeTrack? = null,
        setForToday: Boolean? = null,
        notes: String? = null
    ): LeetCodeQuestion =
        apiClient.patch(
            "/api/leetcode/questions/${encode(id)}",
            UpdateLeetCodeQuestionInputDto(
                status = status?.apiValue,
                track = track?.apiValue,
                setForToday = setForToday,
                notes = notes
            ),
            UpdateLeetCodeQuestionInputDto.serializer(),
            LeetCodeQuestionDto.serializer()
        ).toDomain()

    suspend fun importSolvedLeetCodeBatch(items: List<ImportSolvedLeetCodeItem>): ImportSolvedResult =
        apiClient.post(
            "/api/leetcode/questions/import",
            ImportSolvedLeetCodeBatchInputDto(
                items.map {
                    ImportSolvedLeetCodeItemInputDto(
                        titleSlug = it.titleSlug,
                        frontendQuestionId = it.frontendQuestionId,
                        title = it.title,
                        difficulty = it.difficulty.apiValue,
                        track = it.track.apiValue,
                        solvedAt = it.solvedAt
                    )
                }
            ),
            ImportSolvedLeetCodeBatchInputDto.serializer(),
            ImportSolvedResultDto.serializer()
        ).toDomain()
}
