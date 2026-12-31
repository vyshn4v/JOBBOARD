package com.vyshnavpc.jobboard.data.repository

import com.vyshnavpc.jobboard.core.network.ApiClient
import com.vyshnavpc.jobboard.data.dto.*
import com.vyshnavpc.jobboard.domain.model.*
import java.net.URLEncoder

class ContentRepository(private val apiClient: ApiClient) {
    private fun encode(value: String): String = URLEncoder.encode(value, "UTF-8")

    suspend fun fetchUsefulLinks(
        query: String = "",
        readStatus: UsefulLinkReadFilter = UsefulLinkReadFilter.ALL,
        sort: UsefulLinkSort = UsefulLinkSort.RECENT,
        page: Int = 1,
        limit: Int = 10
    ): UsefulLinkListResponse {
        val params = buildList {
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
            if (readStatus != UsefulLinkReadFilter.ALL) add("readStatus=${readStatus.apiValue}")
            add("sort=${sort.apiValue}")
            add("page=$page")
            add("limit=$limit")
        }
        return apiClient.get(
            "/api/useful-links?${params.joinToString("&")}",
            UsefulLinkListResponseDto.serializer()
        ).toDomain()
    }

    suspend fun createUsefulLink(title: String, url: String, parentId: String? = null): UsefulLink =
        apiClient.post(
            "/api/useful-links",
            CreateUsefulLinkInputDto(title.trim(), url.trim(), parentId),
            CreateUsefulLinkInputDto.serializer(),
            UsefulLinkDto.serializer()
        ).toDomain()

    suspend fun updateUsefulLink(linkId: String, title: String, url: String): UsefulLink =
        apiClient.patch(
            "/api/useful-links/${encode(linkId)}",
            UpdateUsefulLinkInputDto(title.trim(), url.trim()),
            UpdateUsefulLinkInputDto.serializer(),
            UsefulLinkDto.serializer()
        ).toDomain()

    suspend fun setUsefulLinkRead(linkId: String, isRead: Boolean): UsefulLink =
        apiClient.patch(
            "/api/useful-links/${encode(linkId)}",
            UpdateUsefulLinkReadInputDto(isRead),
            UpdateUsefulLinkReadInputDto.serializer(),
            UsefulLinkDto.serializer()
        ).toDomain()

    suspend fun deleteUsefulLink(linkId: String): Boolean =
        apiClient.delete("/api/useful-links/${encode(linkId)}", OkDto.serializer()).ok

    suspend fun fetchHackerNewsFeed(
        query: String = "",
        digest: HackerNewsDigestFilter = HackerNewsDigestFilter.ALL,
        sort: HackerNewsSortOption = HackerNewsSortOption.RANK,
        page: Int = 1,
        limit: Int = 20
    ): HackerNewsFeedResponse {
        val params = buildList {
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
            if (digest != HackerNewsDigestFilter.ALL) add("digest=${digest.apiValue}")
            add("sort=${sort.apiValue}")
            add("page=$page")
            add("limit=$limit")
        }
        return apiClient.get(
            "/api/hacker-news?${params.joinToString("&")}",
            HackerNewsFeedResponseDto.serializer()
        ).toDomain()
    }

    suspend fun markHackerNewsRead(
        hnIds: List<String>? = null,
        markAll: Boolean = false
    ): HackerNewsReadUpdateResult =
        apiClient.post(
            "/api/hacker-news/read",
            MarkHackerNewsReadInputDto(
                hnIds = hnIds,
                markAll = if (markAll) true else null
            ),
            MarkHackerNewsReadInputDto.serializer(),
            HackerNewsReadUpdateResultDto.serializer()
        ).toDomain()

    suspend fun markHackerNewsUnread(hnId: String): HackerNewsReadUpdateResult =
        apiClient.postEmpty(
            "/api/hacker-news/${encode(hnId)}/unread",
            HackerNewsReadUpdateResultDto.serializer()
        ).toDomain()

    suspend fun syncHackerNews(): HackerNewsSyncResult =
        apiClient.postEmpty("/api/hacker-news/sync", HackerNewsSyncResultDto.serializer()).toDomain()

    suspend fun fetchHackerNewsEmailPreview(scope: String): HackerNewsEmailPreview =
        apiClient.get(
            "/api/hacker-news/email-preview?scope=${encode(scope)}",
            HackerNewsEmailPreviewDto.serializer()
        ).toDomain()

    suspend fun sendHackerNewsDigest(force: Boolean): HackerNewsSendDigestResult =
        apiClient.post(
            "/api/hacker-news/send-digest",
            HackerNewsSendDigestInputDto(force),
            HackerNewsSendDigestInputDto.serializer(),
            HackerNewsSendDigestResultDto.serializer()
        ).toDomain()
}
