package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.delay

@Composable
fun DraftsScreen(
    container: AppContainer,
    companies: List<Company>,
    sharedDataVersion: Int,
    onBack: () -> Unit,
    onOpenDetail: (String) -> Unit,
    onOpenLog: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var companyFilter by remember { mutableStateOf("ALL") }
    var archivedFilter by remember { mutableStateOf(false) }
    var sortBy by remember { mutableStateOf(JobSortOption.RECENT) }
    var showFilters by remember { mutableStateOf(false) }

    var drafts by remember { mutableStateOf<List<JobApplicationListItem>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    LaunchedEffect(searchQuery, statusFilter, companyFilter, archivedFilter, sortBy, sharedDataVersion, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            drafts = container.workspaceRepository.fetchJobs(
                status = statusFilter,
                companyId = companyFilter,
                query = searchQuery,
                sort = sortBy.apiValue,
                archived = archivedFilter,
                draft = true
            )
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load draft applications."
        } finally {
            loading = false
        }
    }

    val hasActiveFilters = searchQuery.isNotBlank() ||
        statusFilter != "ALL" ||
        companyFilter != "ALL" ||
        archivedFilter ||
        sortBy != JobSortOption.RECENT

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(title = "Drafts", onBack = onBack)

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            item(key = "hero", contentType = "hero") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    TwoToneHeadline(
                        primary = "Draft applications.",
                        muted = "Review drafts, attach a resume, and move ready roles to Jobs.",
                        fontSize = 19
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        StripePrimaryButton(
                            text = "+ Log application",
                            onClick = onOpenLog,
                            compact = true,
                            modifier = Modifier.weight(1f)
                        )
                        StripeOutlineButton(
                            text = if (showFilters) "Hide" else "Filters",
                            onClick = { showFilters = !showFilters },
                            leadingIcon = AppIcons.Filter,
                            compact = true
                        )
                        StripeOutlineButton(
                            text = "Refresh",
                            onClick = { reloadNonce += 1 },
                            compact = true
                        )
                    }
                }
            }

            item(key = "search", contentType = "search") {
                StripeSearchField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = "Search draft role, company, or HR"
                )
            }

            if (showFilters) {
                item(key = "filters", contentType = "filters") {
                    StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            StripeSelectField(
                                label = "State",
                                selectedLabel = if (archivedFilter) "State: Archived drafts" else "State: Active drafts",
                                options = listOf(
                                    "active" to "State: Active drafts",
                                    "archived" to "State: Archived drafts"
                                ),
                                onSelect = { archivedFilter = it == "archived" }
                            )
                            StripeSelectField(
                                label = "Intended status",
                                selectedLabel = if (statusFilter == "ALL") {
                                    "Status: All"
                                } else {
                                    ApplicationStatus.fromApi(statusFilter).displayLabel
                                },
                                options = listOf("ALL" to "Status: All") + ApplicationStatus.entries.map {
                                    it.apiValue to it.displayLabel
                                },
                                onSelect = { statusFilter = it }
                            )
                            StripeSelectField(
                                label = "Company",
                                selectedLabel = if (companyFilter == "ALL") {
                                    "Company: All"
                                } else {
                                    companies.firstOrNull { it.id == companyFilter }?.name ?: "Selected company"
                                },
                                options = listOf("ALL" to "Company: All") + companies.map { it.id to it.name },
                                onSelect = { companyFilter = it }
                            )
                            StripeSelectField(
                                label = "Sort by",
                                selectedLabel = "Sort: ${if (sortBy == JobSortOption.RECENT) "Recently updated" else sortBy.label}",
                                options = JobSortOption.entries.map {
                                    it.apiValue to "Sort: ${if (it == JobSortOption.RECENT) "Recently updated" else it.label}"
                                },
                                onSelect = { selected ->
                                    sortBy = JobSortOption.entries.firstOrNull { it.apiValue == selected } ?: JobSortOption.RECENT
                                }
                            )
                            if (hasActiveFilters) {
                                StripeLinkTextButton(
                                    text = "Reset filters",
                                    onClick = {
                                        searchQuery = ""
                                        statusFilter = "ALL"
                                        companyFilter = "ALL"
                                        archivedFilter = false
                                        sortBy = JobSortOption.RECENT
                                    }
                                )
                            }
                        }
                    }
                }
            }

            item(key = "meta", contentType = "meta") {
                StripeMetaBar(
                    countText = if (loading) {
                        "Loading drafts..."
                    } else {
                        "${drafts.size} ${if (drafts.size == 1) "draft" else "drafts"}"
                    }
                )
            }

            if (errorMessage != null) {
                item(key = "error", contentType = "error") {
                    StripeErrorBanner(message = errorMessage.orEmpty())
                }
            }

            if (loading && drafts.isEmpty()) {
                item(key = "loading", contentType = "loading") {
                    StripeLoadingState("Loading drafts...")
                }
            } else if (!loading && drafts.isEmpty()) {
                item(key = "empty", contentType = "empty") {
                    StripeEmptyState(
                        if (archivedFilter) {
                            "No archived draft applications match the current filters."
                        } else {
                            "No draft applications yet. Drafts sent by Muse will appear here."
                        }
                    )
                }
            } else {
                items(
                    items = drafts,
                    key = { it.id },
                    contentType = { "draft_row" }
                ) { draft ->
                    DraftRowCard(
                        draft = draft,
                        onClick = { onOpenDetail(draft.id) },
                        onOpenUrl = { url ->
                            if (!SafeUrlLauncher.openExternal(context, url)) {
                                onNotify("Unable to open link safely.", true)
                            }
                        }
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DraftRowCard(
    draft: JobApplicationListItem,
    onClick: () -> Unit,
    onOpenUrl: (String) -> Unit
) {
    val isMuse = draft.source.equals("muse", ignoreCase = true)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg)
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(JobboardTokens.SurfaceTint)
                .padding(horizontal = 11.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = draft.jobTitle,
                    color = JobboardTokens.Indigo,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                    lineHeight = 18.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(3.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    StripeBadge(
                        text = if (isMuse) "Muse" else "Web",
                        background = if (isMuse) JobboardTokens.IndigoSoft else JobboardTokens.SurfaceTint,
                        foreground = if (isMuse) JobboardTokens.Indigo else JobboardTokens.Slate,
                        border = if (isMuse) JobboardTokens.IndigoBorder else JobboardTokens.Border
                    )
                    Text(
                        text = "${draft.companyName} · ${draft.workMode ?: "Unspecified"} · ${draft.updatedAt.take(10)}",
                        style = TextStyle(
                            color = JobboardTokens.Slate,
                            fontSize = 11.5.sp,
                            fontFeatureSettings = JobboardTokens.TabularStyle
                        ),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            Spacer(Modifier.width(8.dp))
            StatusBadge(status = draft.status)
        }
        HorizontalDivider(color = JobboardTokens.Border)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 11.dp, vertical = 7.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (!draft.resumeDriveUrl.isNullOrBlank()) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    StripeBadge(
                        text = "Resume ready",
                        background = JobboardTokens.EasyBg,
                        foreground = JobboardTokens.EasyText,
                        border = JobboardTokens.EasyBorder
                    )
                    Text(
                        text = buildString {
                            append(draft.resumeTitle ?: "Resume")
                            if (draft.resumeVersion != null) append(" v${draft.resumeVersion}")
                        },
                        color = JobboardTokens.Slate,
                        fontSize = 11.5.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.clickable { onOpenUrl(draft.resumeDriveUrl) }
                    )
                }
            } else {
                StripeBadge(
                    text = "Missing — required",
                    background = JobboardTokens.UnreadPillBg,
                    foreground = JobboardTokens.UnreadPillFg,
                    border = JobboardTokens.UnreadPillBorder
                )
            }
            Spacer(Modifier.width(8.dp))
            Text(
                text = "View details ›",
                color = JobboardTokens.Indigo,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1
            )
        }
    }
}
