package com.vyshnavpc.jobboard.ui.screens

import android.annotation.SuppressLint
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.launch

@SuppressLint("SetJavaScriptEnabled")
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
    var loading by remember { mutableStateOf(true) }
    var syncing by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    var searchQuery by remember { mutableStateOf("") }
    var digestFilter by remember { mutableStateOf(HackerNewsDigestFilter.ALL) }
    var sortBy by remember { mutableStateOf(HackerNewsSortOption.RANK) }
    var showPreview by remember { mutableStateOf(false) }
    var previewScope by remember { mutableStateOf("new") }
    var preview by remember { mutableStateOf<HackerNewsEmailPreview?>(null) }
    var loadingPreview by remember { mutableStateOf(false) }

    fun loadFeed() {
        scope.launch {
            loading = true
            errorMessage = null
            try {
                val res = container.contentRepository.fetchHackerNewsFeed()
                stories = res.stories
                status = res.status
            } catch (ex: Exception) {
                errorMessage = ex.message ?: "Unable to load Hacker News."
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) { loadFeed() }

    val visibleStories = remember(stories, searchQuery, digestFilter, sortBy) {
        val q = searchQuery.trim().lowercase()
        stories.filter { s ->
            when (digestFilter) {
                HackerNewsDigestFilter.NEW -> s.isNew
                HackerNewsDigestFilter.EMAILED -> !s.isNew
                HackerNewsDigestFilter.ALL -> true
            } && (q.isEmpty() || "${s.title} ${s.domain.orEmpty()} ${s.author.orEmpty()}".lowercase().contains(q))
        }.let { list ->
            when (sortBy) {
                HackerNewsSortOption.POINTS -> list.sortedWith(compareByDescending<HackerNewsStory> { it.points ?: -1 }.thenBy { it.rank })
                HackerNewsSortOption.COMMENTS -> list.sortedWith(compareByDescending<HackerNewsStory> { it.commentsCount ?: -1 }.thenBy { it.rank })
                HackerNewsSortOption.RANK -> list.sortedBy { it.rank }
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
                                    stories = res.stories
                                    status = res.status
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
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (onBack == null) {
                item(key = "hero") {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        TwoToneHeadline("Hacker News.", "Newest stories, digest status, and email preview.", fontSize = 19)
                    }
                }
            }
            item(key = "actions") {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StripePrimaryButton(
                        text = if (sending) "Sending..." else "Send new digest",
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
                                    if (res.sent) loadFeed()
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to send digest.", true)
                                } finally {
                                    sending = false
                                }
                            }
                        }
                    )
                    if (onBack == null) {
                        StripeOutlineButton(
                            text = if (syncing) "Syncing..." else "Refresh",
                            enabled = !syncing && !sending,
                            compact = true,
                            onClick = {
                                scope.launch {
                                    syncing = true
                                    try {
                                        val res = container.contentRepository.syncHackerNews()
                                        stories = res.stories
                                        status = res.status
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
                StripeSearchField(searchQuery, { searchQuery = it }, "Title, domain, author")
            }
            item(key = "filters") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StripeSelectField(
                        "",
                        "Digest: ${digestFilter.label}",
                        HackerNewsDigestFilter.entries.map { it.name to it.label },
                        { digestFilter = HackerNewsDigestFilter.valueOf(it) },
                        modifier = Modifier.weight(1f)
                    )
                    StripeSelectField(
                        "",
                        sortBy.label,
                        HackerNewsSortOption.entries.map { it.name to it.label },
                        { sortBy = HackerNewsSortOption.valueOf(it) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
            if (!status?.lastRunError.isNullOrBlank()) {
                item(key = "digest_err") { StripeErrorBanner("Last digest error: ${status?.lastRunError}") }
            }
            item(key = "meta") { StripeMetaBar("${visibleStories.size} stories") }
            if (loading && stories.isEmpty()) {
                item(key = "loading") { StripeLoadingState("Loading Hacker News...") }
            } else if (visibleStories.isEmpty()) {
                item(key = "empty") { StripeEmptyState("No stories match your filters.") }
            } else {
                items(visibleStories, key = { it.hnId }) { story ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                            .background(JobboardTokens.Bg)
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().background(JobboardTokens.SurfaceTint).padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                Text(
                                    text = "#${story.rank} • ${story.domain ?: "news.ycombinator.com"}",
                                    fontSize = 11.sp,
                                    color = JobboardTokens.Muted
                                )
                                DigestBadge(story.isNew)
                            }
                            Text(story.title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = JobboardTokens.Navy)
                            Text(
                                text = listOfNotNull(
                                    story.points?.let { "$it pts" },
                                    story.commentsCount?.let { "$it comments" },
                                    story.ageText
                                ).joinToString(" • "),
                                fontSize = 12.sp,
                                color = JobboardTokens.Slate
                            )
                        }
                        HorizontalDivider(color = JobboardTokens.Border)
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            StripeOutlineButton("Read", onClick = { SafeUrlLauncher.openExternal(context, story.url) }, compact = true)
                            StripeOutlineButton("HN", onClick = { SafeUrlLauncher.openExternal(context, story.commentsUrl) }, compact = true)
                        }
                    }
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
                ModeTabButton("All (${stories.size})", previewScope == "frontPage", Modifier.weight(1f)) {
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
