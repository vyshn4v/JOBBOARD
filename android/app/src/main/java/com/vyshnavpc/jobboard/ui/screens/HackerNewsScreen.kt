package com.vyshnavpc.jobboard.ui.screens

import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun HackerNewsScreen(
    container: AppContainer,
    onBack: (() -> Unit)? = null,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var stories by remember { mutableStateOf<List<HackerNewsStory>>(emptyList()) }
    var status by remember { mutableStateOf<HackerNewsDigestStatus?>(null) }
    var total by remember { mutableIntStateOf(0) }
    var page by remember { mutableIntStateOf(1) }
    var totalPages by remember { mutableIntStateOf(1) }
    var loading by remember { mutableStateOf(true) }
    var syncing by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var markingAll by remember { mutableStateOf(false) }
    var updatingReadId by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    var searchQuery by remember { mutableStateOf("") }
    var digestFilter by remember { mutableStateOf(HackerNewsDigestFilter.ALL) }
    var sortBy by remember { mutableStateOf(HackerNewsSortOption.RANK) }
    var reloadNonce by remember { mutableIntStateOf(0) }
    var showFilters by remember { mutableStateOf(false) }
    var showPreview by remember { mutableStateOf(false) }
    var previewScope by remember { mutableStateOf("new") }
    var preview by remember { mutableStateOf<HackerNewsEmailPreview?>(null) }
    var loadingPreview by remember { mutableStateOf(false) }

    LaunchedEffect(searchQuery, digestFilter, sortBy, page, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            val res = container.contentRepository.fetchHackerNewsFeed(
                query = searchQuery,
                digest = digestFilter,
                sort = sortBy,
                page = page,
                limit = 20
            )
            stories = res.stories
            status = res.status
            total = res.total
            totalPages = res.totalPages
            if (res.page != page) {
                page = res.page
            }
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load Hacker News."
        } finally {
            loading = false
        }
    }

    fun toggleStoryRead(story: HackerNewsStory) {
        scope.launch {
            updatingReadId = story.hnId
            try {
                val res = if (story.isRead) {
                    container.contentRepository.markHackerNewsUnread(story.hnId)
                } else {
                    container.contentRepository.markHackerNewsRead(hnIds = listOf(story.hnId))
                }
                status = res.status
                stories = stories.map { current ->
                    if (current.hnId == story.hnId) {
                        current.copy(isRead = !story.isRead)
                    } else {
                        current
                    }
                }
                if (digestFilter == HackerNewsDigestFilter.UNREAD || digestFilter == HackerNewsDigestFilter.READ) {
                    reloadNonce += 1
                }
            } catch (ex: Exception) {
                onNotify(ex.message ?: "Unable to update read status.", true)
            } finally {
                updatingReadId = null
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        if (onBack != null) {
            StripeTopHeader(
                title = "Hacker News",
                onBack = onBack,
                actions = {
                    StripeOutlineButton(
                        text = if (syncing) "Syncing..." else "Refresh",
                        enabled = !syncing && !sending,
                        compact = true,
                        onClick = {
                            scope.launch {
                                syncing = true
                                try {
                                    val res = container.contentRepository.syncHackerNews()
                                    status = res.status
                                    reloadNonce += 1
                                    onNotify("Synced ${res.fetchedCount} stories (${res.newCount} new).", false)
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to sync Hacker News.", true)
                                } finally {
                                    syncing = false
                                }
                            }
                        }
                    )
                }
            )
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (onBack == null) {
                item(key = "hero") {
                    TwoToneHeadline("Hacker News.", "Newest stories, unread tracking, and digest preview.", fontSize = 19)
                }
            }
            item(key = "actions") {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StripePrimaryButton(
                        text = if (sending) "Sending..." else "Send digest",
                        busy = sending,
                        compact = true,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            scope.launch {
                                sending = true
                                try {
                                    val res = container.contentRepository.sendHackerNewsDigest(force = false)
                                    status = res.status
                                    onNotify(
                                        when {
                                            res.sent -> "Sent ${res.sentCount} stories to ${res.recipientEmail}."
                                            res.reason == "no_new_stories" -> "No new stories to email."
                                            else -> "SMTP is not configured on the server."
                                        },
                                        res.reason == "not_configured"
                                    )
                                    if (res.sent) reloadNonce += 1
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to send digest.", true)
                                } finally {
                                    sending = false
                                }
                            }
                        }
                    )
                    StripeOutlineButton(
                        text = if (showFilters) "Hide" else "Filters",
                        leadingIcon = AppIcons.Filter,
                        compact = true,
                        onClick = { showFilters = !showFilters }
                    )
                    if (onBack == null) {
                        StripeOutlineButton(
                            text = if (syncing) "Sync..." else "Sync",
                            enabled = !syncing && !sending,
                            compact = true,
                            onClick = {
                                scope.launch {
                                    syncing = true
                                    try {
                                        val res = container.contentRepository.syncHackerNews()
                                        status = res.status
                                        reloadNonce += 1
                                        onNotify("Synced ${res.fetchedCount} stories (${res.newCount} new).", false)
                                    } catch (ex: Exception) {
                                        onNotify(ex.message ?: "Unable to sync Hacker News.", true)
                                    } finally {
                                        syncing = false
                                    }
                                }
                            }
                        )
                    }
                    StripeOutlineButton(
                        text = "Preview",
                        enabled = stories.isNotEmpty(),
                        compact = true,
                        onClick = {
                            previewScope = if ((status?.newCount ?: 0) > 0) "new" else "frontPage"
                            showPreview = true
                            scope.launch {
                                loadingPreview = true
                                try {
                                    preview = container.contentRepository.fetchHackerNewsEmailPreview(previewScope)
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to load preview.", true)
                                } finally {
                                    loadingPreview = false
                                }
                            }
                        }
                    )
                }
            }
            item(key = "search") {
                StripeSearchField(searchQuery, {
                    searchQuery = it
                    page = 1
                }, "Title, domain, author")
            }
            if (showFilters) {
                item(key = "filters") {
                    StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            StripeSelectField(
                                label = "Filter",
                                selectedLabel = "Show: ${digestFilter.label}",
                                options = HackerNewsDigestFilter.entries.map { it.name to it.label },
                                onSelect = {
                                    digestFilter = HackerNewsDigestFilter.valueOf(it)
                                    page = 1
                                }
                            )
                            StripeSelectField(
                                label = "Sort by",
                                selectedLabel = "Sort: ${sortBy.label}",
                                options = HackerNewsSortOption.entries.map { it.name to it.label },
                                onSelect = {
                                    sortBy = HackerNewsSortOption.valueOf(it)
                                    page = 1
                                }
                            )
                            if ((status?.unreadCount ?: 0) > 0) {
                                StripeOutlineButton(
                                    text = if (markingAll) "Marking..." else "Mark all read (${status?.unreadCount})",
                                    enabled = !markingAll,
                                    compact = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    onClick = {
                                        scope.launch {
                                            markingAll = true
                                            try {
                                                val res = container.contentRepository.markHackerNewsRead(markAll = true)
                                                status = res.status
                                                reloadNonce += 1
                                                onNotify("Marked ${res.updatedCount} stories as read.", false)
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Unable to mark all read.", true)
                                            } finally {
                                                markingAll = false
                                            }
                                        }
                                    }
                                )
                            }
                        }
                    }
                }
            }
            if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
            if (!status?.lastSyncError.isNullOrBlank()) {
                item(key = "sync_err") { StripeErrorBanner("Last sync error: ${status?.lastSyncError}") }
            }
            if (!status?.lastRunError.isNullOrBlank()) {
                item(key = "digest_err") { StripeErrorBanner("Last digest error: ${status?.lastRunError}") }
            }
            item(key = "meta") {
                val unreadLabel = status?.unreadCount?.takeIf { it > 0 }?.let { " · $it unread" }.orEmpty()
                StripeMetaBar(
                    if (loading) {
                        "Loading stories..."
                    } else {
                        "$total ${if (total == 1) "story" else "stories"}$unreadLabel"
                    }
                )
            }
            if (loading && stories.isEmpty()) {
                item(key = "loading") { StripeLoadingState("Loading Hacker News...") }
            } else if (stories.isEmpty()) {
                item(key = "empty") { StripeEmptyState("No stories match your filters.") }
            } else {
                items(stories, key = { it.hnId }) { story ->
                    val stats = listOfNotNull(
                        story.points?.let { "$it pts" },
                        story.commentsCount?.let { "$it comments" },
                        story.ageText
                    ).joinToString(" · ")
                    StripeRecordCard(
                        title = story.title,
                        subtitle = "#${story.rank} · ${story.domain ?: "news.ycombinator.com"}${if (stats.isNotEmpty()) " · $stats" else ""}",
                        onClick = {
                            if (!story.isRead) toggleStoryRead(story)
                            SafeUrlLauncher.openExternal(context, story.url)
                        },
                        badge = {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                DigestBadge(story.isNew)
                                if (!story.isRead) {
                                    StripeBadge(
                                        "Unread",
                                        JobboardTokens.UnreadPillBg,
                                        JobboardTokens.UnreadPillFg,
                                        JobboardTokens.UnreadPillBorder
                                    )
                                }
                            }
                        },
                        actions = {
                            RecordActionLink("Read ↗", onClick = {
                                if (!story.isRead) toggleStoryRead(story)
                                SafeUrlLauncher.openExternal(context, story.url)
                            })
                            RecordActionLink("HN ↗", color = JobboardTokens.Slate, onClick = {
                                SafeUrlLauncher.openExternal(context, story.commentsUrl)
                            })
                            RecordActionLink(
                                text = when {
                                    updatingReadId == story.hnId -> "Updating..."
                                    story.isRead -> "Mark unread"
                                    else -> "Mark read"
                                },
                                color = JobboardTokens.Navy,
                                enabled = updatingReadId != story.hnId,
                                onClick = { toggleStoryRead(story) }
                            )
                        }
                    )
                }
                item(key = "pager") {
                    PaginationControlsRow(
                        page = page,
                        totalPages = totalPages,
                        loading = loading,
                        onPageChange = { page = it }
                    )
                }
            }
        }
    }

    if (showPreview) {
        StripeModalDialog(title = "Daily HN email preview", onDismiss = { showPreview = false }) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ModeTabButton("New (${status?.newCount ?: 0})", previewScope == "new", Modifier.weight(1f)) {
                    previewScope = "new"
                    scope.launch {
                        loadingPreview = true
                        try {
                            preview = container.contentRepository.fetchHackerNewsEmailPreview("new")
                        } finally {
                            loadingPreview = false
                        }
                    }
                }
                ModeTabButton("All (${status?.totalTracked ?: stories.size})", previewScope == "frontPage", Modifier.weight(1f)) {
                    previewScope = "frontPage"
                    scope.launch {
                        loadingPreview = true
                        try {
                            preview = container.contentRepository.fetchHackerNewsEmailPreview("frontPage")
                        } finally {
                            loadingPreview = false
                        }
                    }
                }
            }
            if (loadingPreview || preview == null) {
                StripeLoadingState("Rendering preview...")
            } else {
                Text("Subject: ${preview!!.subject}", style = MaterialTheme.typography.bodySmall)
                AndroidView(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(320.dp)
                        .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape),
                    factory = { ctx ->
                        WebView(ctx).apply {
                            settings.javaScriptEnabled = false
                            settings.javaScriptCanOpenWindowsAutomatically = false
                            settings.setSupportMultipleWindows(false)
                            settings.allowFileAccess = false
                            settings.allowContentAccess = false
                            settings.domStorageEnabled = false
                            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                    val url = request?.url?.toString()
                                    if (!url.isNullOrBlank()) {
                                        SafeUrlLauncher.openExternal(ctx, url)
                                    }
                                    return true
                                }
                            }
                        }
                    },
                    update = { webView ->
                        webView.loadDataWithBaseURL(null, preview!!.html, "text/html", "utf-8", null)
                    }
                )
            }
        }
    }
}
