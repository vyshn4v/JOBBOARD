package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun LeetCodeDashboardTab(
    container: AppContainer,
    onGoToSearch: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var dashboard by remember { mutableStateOf<LeetCodeDashboard?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var busyId by remember { mutableStateOf<String?>(null) }
    var editingQuestion by remember { mutableStateOf<LeetCodeQuestion?>(null) }
    var showImport by remember { mutableStateOf(false) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    LaunchedEffect(reloadNonce) {
        loading = true
        errorMessage = null
        try {
            dashboard = container.prepRepository.fetchLeetCodeDashboard()
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load LeetCode dashboard."
        } finally {
            loading = false
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item(key = "actions") {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StripePrimaryButton("Import JSON", onClick = { showImport = true }, compact = true, modifier = Modifier.weight(1f))
                StripeOutlineButton("Search catalog", onClick = onGoToSearch, compact = true, modifier = Modifier.weight(1f))
                StripeOutlineButton("Refresh", onClick = { reloadNonce += 1 }, compact = true)
            }
        }
        if (errorMessage != null) {
            item(key = "error") { StripeErrorBanner(errorMessage.orEmpty()) }
        }
        if (loading && dashboard == null) {
            item(key = "loading") { StripeLoadingState("Loading dashboard...") }
        } else {
            val data = dashboard ?: return@LazyColumn
            item(key = "donuts") {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    DonutChartCard("JavaScript", "${data.totalInBoard} in LeetBoard", data.jsSolved)
                    DonutChartCard("SQL / Database", "Cached: ${data.syncStatus.catalogCount}", data.sqlSolved)
                }
            }
            item(key = "daily_meta") {
                StripeMetaBar("Daily tasks (${data.dailyTasks.size})")
            }
            if (data.dailyTasks.isEmpty()) {
                item(key = "empty_daily") { StripeEmptyState("No daily tasks assigned yet.") }
            } else {
                items(data.dailyTasks, key = { it.id }) { q ->
                    LeetCodeQuestionCard(
                        question = q,
                        busy = busyId == q.id,
                        onOpenProblem = { SafeUrlLauncher.openExternal(context, "https://leetcode.com/problems/${q.titleSlug}/") },
                        onMarkSolved = {
                            scope.launch {
                                busyId = q.id
                                try {
                                    container.prepRepository.updateLeetCodeQuestion(q.id, status = LeetCodeStatus.SOLVED)
                                    onNotify("Marked \"${q.title}\" as Solved.", false)
                                    reloadNonce += 1
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to update question.", true)
                                } finally {
                                    busyId = null
                                }
                            }
                        },
                        onEdit = { editingQuestion = q }
                    )
                }
            }
        }
    }

    editingQuestion?.let { target ->
        LeetCodeNotesDialog(
            container = container,
            question = target,
            onDismiss = { editingQuestion = null },
            onSaved = {
                editingQuestion = null
                reloadNonce += 1
            },
            onNotify = onNotify
        )
    }

    if (showImport) {
        LeetCodeImportDialog(
            container = container,
            onDismiss = { showImport = false },
            onImported = {
                showImport = false
                reloadNonce += 1
            },
            onNotify = onNotify
        )
    }
}

@Composable
fun LeetCodeBoardTab(
    container: AppContainer,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var trackFilter by remember { mutableStateOf("ALL") }
    var diffFilter by remember { mutableStateOf("ALL") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var sortBy by remember { mutableStateOf("recent") }
    var showFilters by remember { mutableStateOf(false) }

    var items by remember { mutableStateOf<List<LeetCodeQuestion>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var busyId by remember { mutableStateOf<String?>(null) }
    var editingQuestion by remember { mutableStateOf<LeetCodeQuestion?>(null) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    LaunchedEffect(searchQuery, trackFilter, diffFilter, statusFilter, sortBy, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            items = container.prepRepository.fetchLeetCodeBoard(
                query = searchQuery,
                difficulty = if (diffFilter == "ALL") null else LeetCodeDifficulty.fromApi(diffFilter),
                track = if (trackFilter == "ALL") null else LeetCodeTrack.fromApi(trackFilter),
                status = if (statusFilter == "ALL") null else LeetCodeStatus.fromApi(statusFilter),
                sort = sortBy
            )
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load LeetBoard."
        } finally {
            loading = false
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item(key = "controls") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                StripeSearchField(searchQuery, { searchQuery = it }, "Search LeetBoard", modifier = Modifier.weight(1f))
                StripeOutlineButton(if (showFilters) "Hide" else "Filters", onClick = { showFilters = !showFilters }, compact = true)
            }
        }
        if (showFilters) {
            item(key = "filters") {
                StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        StripeSelectField("Track", trackFilter, listOf("ALL" to "Track: All", "JS" to "JS", "SQL" to "SQL"), { trackFilter = it })
                        StripeSelectField("Difficulty", diffFilter, listOf("ALL" to "Difficulty: All", "EASY" to "EASY", "MEDIUM" to "MEDIUM", "HARD" to "HARD"), { diffFilter = it })
                        StripeSelectField("Status", statusFilter, listOf("ALL" to "Status: All", "TODO" to "TODO", "ATTEMPTED" to "ATTEMPTED", "SOLVED" to "SOLVED"), { statusFilter = it })
                        StripeSelectField("Sort", sortBy, listOf("recent" to "Recent", "solved" to "Solved", "difficulty" to "Difficulty", "title" to "Title"), { sortBy = it })
                    }
                }
            }
        }
        item(key = "meta") { StripeMetaBar(if (loading) "Loading..." else "${items.size} questions") }
        if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
        if (loading && items.isEmpty()) {
            item(key = "loading") { StripeLoadingState("Loading LeetBoard...") }
        } else if (items.isEmpty()) {
            item(key = "empty") { StripeEmptyState("No questions match your filters.") }
        } else {
            items(items, key = { it.id }) { q ->
                LeetCodeQuestionCard(
                    question = q,
                    busy = busyId == q.id,
                    onOpenProblem = { SafeUrlLauncher.openExternal(context, "https://leetcode.com/problems/${q.titleSlug}/") },
                    onMarkSolved = {
                        scope.launch {
                            busyId = q.id
                            try {
                                container.prepRepository.updateLeetCodeQuestion(q.id, status = LeetCodeStatus.SOLVED)
                                onNotify("Marked \"${q.title}\" as Solved.", false)
                                reloadNonce += 1
                            } catch (ex: Exception) {
                                onNotify(ex.message ?: "Unable to update question.", true)
                            } finally {
                                busyId = null
                            }
                        }
                    },
                    onEdit = { editingQuestion = q }
                )
            }
        }
    }

    editingQuestion?.let { target ->
        LeetCodeNotesDialog(
            container = container,
            question = target,
            onDismiss = { editingQuestion = null },
            onSaved = {
                editingQuestion = null
                reloadNonce += 1
            },
            onNotify = onNotify
        )
    }
}

@Composable
fun LeetCodeSearchTab(
    container: AppContainer,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var trackFilter by remember { mutableStateOf("ALL") }
    var diffFilter by remember { mutableStateOf("ALL") }
    var page by remember { mutableIntStateOf(1) }
    var response by remember { mutableStateOf<LeetCodeSearchResponse?>(null) }
    var loading by remember { mutableStateOf(true) }
    var syncing by remember { mutableStateOf(false) }
    var busySlug by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    LaunchedEffect(searchQuery, trackFilter, diffFilter, page, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            response = container.prepRepository.searchLeetCodeCatalog(
                query = searchQuery,
                difficulty = if (diffFilter == "ALL") null else LeetCodeDifficulty.fromApi(diffFilter),
                track = if (trackFilter == "ALL") null else LeetCodeTrack.fromApi(trackFilter),
                page = page,
                limit = 20
            )
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to search LeetCode catalog."
        } finally {
            loading = false
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item(key = "sync_panel") {
            StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Cached catalog: ${response?.syncStatus?.catalogCount ?: 0}", fontWeight = FontWeight.SemiBold, color = JobboardTokens.Navy, fontSize = 13.sp)
                        Text("Remote total: ${response?.syncStatus?.remoteTotal ?: 0}", style = MaterialTheme.typography.bodySmall)
                    }
                    StripeOutlineButton(
                        text = if (syncing) "Syncing..." else "Sync",
                        enabled = !syncing,
                        compact = true,
                        onClick = {
                            scope.launch {
                                syncing = true
                                try {
                                    val result = container.prepRepository.syncLeetCodeCatalog(force = true)
                                    onNotify(
                                        if (result.synced) "Synced ${result.upsertedCount} questions." else "Catalog already up to date.",
                                        false
                                    )
                                    reloadNonce += 1
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to sync catalog.", true)
                                } finally {
                                    syncing = false
                                }
                            }
                        }
                    )
                }
            }
        }
        item(key = "search_bar") {
            StripeSearchField(searchQuery, { searchQuery = it; page = 1 }, "Search by title or number")
        }
        item(key = "filters") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StripeSelectField("", if (trackFilter == "ALL") "Track: All" else trackFilter, listOf("ALL" to "Track: All", "JS" to "JS", "SQL" to "SQL"), { trackFilter = it; page = 1 }, modifier = Modifier.weight(1f))
                StripeSelectField("", if (diffFilter == "ALL") "Diff: All" else diffFilter, listOf("ALL" to "Diff: All", "EASY" to "EASY", "MEDIUM" to "MEDIUM", "HARD" to "HARD"), { diffFilter = it; page = 1 }, modifier = Modifier.weight(1f))
            }
        }
        if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
        val res = response
        if (loading && res == null) {
            item(key = "loading") { StripeLoadingState("Searching catalog...") }
        } else if (res != null) {
            item(key = "meta") { StripeMetaBar("${res.total} matching problems") }
            if (res.items.isEmpty()) {
                item(key = "empty") { StripeEmptyState("No catalog problems match your search.") }
            } else {
                items(res.items, key = { it.titleSlug }) { item ->
                    StripeCard(padding = 12.dp) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                StripeLinkTextButton(
                                    text = "${item.frontendQuestionId}. ${item.title}",
                                    onClick = { SafeUrlLauncher.openExternal(context, "https://leetcode.com/problems/${item.titleSlug}/") },
                                    color = JobboardTokens.Navy
                                )
                                Spacer(Modifier.height(4.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    TrackBadge(item.track)
                                    DifficultyBadge(item.difficulty.apiValue)
                                    if (item.acRate != null) {
                                        Text(
                                            String.format(Locale.US, "%.1f%%", item.acRate),
                                            fontSize = 11.sp,
                                            color = JobboardTokens.Muted,
                                            modifier = Modifier.align(Alignment.CenterVertically)
                                        )
                                    }
                                }
                            }
                            if (item.inLeetBoard) {
                                StripeBadge(
                                    item.boardStatus?.apiValue ?: "IN BOARD",
                                    JobboardTokens.EasyBg,
                                    JobboardTokens.EasyText,
                                    JobboardTokens.EasyBorder
                                )
                            } else {
                                StripePrimaryButton(
                                    text = "+ Add",
                                    busy = busySlug == item.titleSlug,
                                    compact = true,
                                    onClick = {
                                        scope.launch {
                                            busySlug = item.titleSlug
                                            try {
                                                container.prepRepository.addCatalogQuestionToBoard(item)
                                                onNotify("Added \"${item.title}\" to LeetBoard.", false)
                                                reloadNonce += 1
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Unable to add question.", true)
                                            } finally {
                                                busySlug = null
                                            }
                                        }
                                    }
                                )
                            }
                        }
                    }
                }
                item(key = "pagination") {
                    val totalPages = ((res.total + res.limit - 1) / res.limit).coerceAtLeast(1)
                    PaginationControls(page = page, totalPages = totalPages, onPageChange = { page = it })
                }
            }
        }
    }
}

@Composable
private fun LeetCodeQuestionCard(
    question: LeetCodeQuestion,
    busy: Boolean,
    onOpenProblem: () -> Unit,
    onMarkSolved: () -> Unit,
    onEdit: () -> Unit
) {
    val (bg, accentBar) = when (question.urgency) {
        LeetCodeUrgency.TODAY -> JobboardTokens.UrgencyTodayBg to JobboardTokens.UrgencyTodayBar
        LeetCodeUrgency.DELAYED -> JobboardTokens.UrgencyDelayedBg to JobboardTokens.UrgencyDelayedBar
        LeetCodeUrgency.TOO_DELAYED -> JobboardTokens.UrgencyTooDelayedBg to JobboardTokens.UrgencyTooDelayedBar
        LeetCodeUrgency.SOLVED -> JobboardTokens.Bg to JobboardTokens.Border
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .background(bg)
    ) {
        Box(modifier = Modifier.width(4.dp).fillMaxHeight().background(accentBar))
        Column(modifier = Modifier.weight(1f).padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                StripeLinkTextButton(
                    text = "${question.frontendQuestionId?.let { "$it. " }.orEmpty()}${question.title}",
                    onClick = onOpenProblem,
                    color = JobboardTokens.Navy,
                    modifier = Modifier.weight(1f)
                )
                UrgencyBadge(question.urgency, question.delayDays)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TrackBadge(question.track)
                DifficultyBadge(question.difficulty.apiValue)
                StripeBadge(question.status.apiValue, JobboardTokens.SurfaceTint, JobboardTokens.Slate, JobboardTokens.BorderStrong)
            }
            if (!question.notes.isNullOrBlank()) {
                Text(question.notes, style = MaterialTheme.typography.bodySmall, maxLines = 2)
            }
            HorizontalDivider(color = JobboardTokens.Border)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                if (question.status != LeetCodeStatus.SOLVED) {
                    StripePrimaryButton("Mark solved", onClick = onMarkSolved, busy = busy, compact = true)
                }
                StripeOutlineButton("Notes / Status", onClick = onEdit, compact = true)
            }
        }
    }
}

@Composable
private fun LeetCodeNotesDialog(
    container: AppContainer,
    question: LeetCodeQuestion,
    onDismiss: () -> Unit,
    onSaved: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var status by remember(question) { mutableStateOf(question.status) }
    var track by remember(question) { mutableStateOf(question.track) }
    var notes by remember(question) { mutableStateOf(question.notes.orEmpty()) }
    var saving by remember { mutableStateOf(false) }

    StripeModalDialog(title = "Edit: ${question.title}", onDismiss = { if (!saving) onDismiss() }) {
        StripeSelectField(
            label = "Status",
            selectedLabel = status.apiValue,
            options = LeetCodeStatus.entries.map { it.apiValue to it.apiValue },
            onSelect = { status = LeetCodeStatus.fromApi(it) }
        )
        StripeSelectField(
            label = "Track",
            selectedLabel = track.apiValue,
            options = LeetCodeTrack.entries.map { it.apiValue to it.apiValue },
            onSelect = { track = LeetCodeTrack.fromApi(it) }
        )
        StripeTextField("Study notes", notes, { notes = it }, singleLine = false, minLines = 3)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !saving, compact = true)
            StripePrimaryButton(
                text = "Save",
                busy = saving,
                compact = true,
                onClick = {
                    scope.launch {
                        saving = true
                        try {
                            container.prepRepository.updateLeetCodeQuestion(
                                question.id,
                                status = status,
                                track = track,
                                notes = notes.trim()
                            )
                            onNotify("Question updated.", false)
                            onSaved()
                        } catch (ex: Exception) {
                            onNotify(ex.message ?: "Unable to save question.", true)
                        } finally {
                            saving = false
                        }
                    }
                }
            )
        }
    }
}

@Composable
private fun LeetCodeImportDialog(
    container: AppContainer,
    onDismiss: () -> Unit,
    onImported: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var rawJson by remember { mutableStateOf("") }
    var errorText by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var progressText by remember { mutableStateOf<String?>(null) }
    var progressFraction by remember { mutableFloatStateOf(0f) }

    StripeModalDialog(title = "Import solved LeetCode JSON", onDismiss = { if (!busy) onDismiss() }) {
        Text(
            text = "Paste a strict userProgressQuestionList JSON response or array of question objects.",
            style = MaterialTheme.typography.bodySmall
        )
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        StripeTextField("Solved JSON", rawJson, { rawJson = it }, singleLine = false, minLines = 6, required = true)
        if (busy && progressText != null) {
            LinearProgressIndicator(
                progress = { progressFraction },
                modifier = Modifier.fillMaxWidth(),
                color = JobboardTokens.Indigo,
                trackColor = JobboardTokens.Border
            )
            Text(progressText.orEmpty(), style = MaterialTheme.typography.bodySmall)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !busy, compact = true)
            StripePrimaryButton(
                text = "Import",
                busy = busy,
                compact = true,
                onClick = {
                    val parsed = Validators.parseLeetCodeSolvedJson(rawJson)
                    parsed.onFailure {
                        errorText = it.message ?: "Invalid solved JSON."
                        return@StripePrimaryButton
                    }
                    val items = parsed.getOrDefault(emptyList())
                    if (items.isEmpty()) {
                        errorText = "No SOLVED questions found in JSON."
                        return@StripePrimaryButton
                    }
                    errorText = null
                    scope.launch {
                        busy = true
                        try {
                            val chunks = items.chunked(200)
                            var importedTotal = 0
                            var unmatchedTotal = 0
                            chunks.forEachIndexed { idx, chunk ->
                                progressText = "Importing batch ${idx + 1} of ${chunks.size}..."
                                val res = container.prepRepository.importSolvedLeetCodeBatch(chunk)
                                importedTotal += res.importedCount
                                unmatchedTotal += res.unmatchedItems.size
                                progressFraction = (idx + 1).toFloat() / chunks.size
                            }
                            onNotify(
                                "Imported $importedTotal solved problems" +
                                    if (unmatchedTotal > 0) " ($unmatchedTotal unmatched skipped)." else ".",
                                false
                            )
                            onImported()
                        } catch (ex: Exception) {
                            errorText = ex.message ?: "Import failed."
                        } finally {
                            busy = false
                            progressText = null
                        }
                    }
                }
            )
        }
    }
}
