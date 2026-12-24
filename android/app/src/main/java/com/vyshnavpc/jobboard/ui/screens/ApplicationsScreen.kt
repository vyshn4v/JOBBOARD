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
fun ApplicationsScreen(
    container: AppContainer,
    companies: List<Company>,
    sharedDataVersion: Int,
    onOpenDetail: (String) -> Unit,
    onOpenLog: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var companyFilter by remember { mutableStateOf("ALL") }
    var sortBy by remember { mutableStateOf(JobSortOption.RECENT) }
    var showFilters by remember { mutableStateOf(false) }

    var jobs by remember { mutableStateOf<List<JobApplicationListItem>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    LaunchedEffect(searchQuery, statusFilter, companyFilter, sortBy, sharedDataVersion, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            jobs = container.workspaceRepository.fetchJobs(
                status = statusFilter,
                companyId = companyFilter,
                query = searchQuery,
                sort = sortBy.apiValue,
                archived = false
            )
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load applications."
        } finally {
            loading = false
        }
    }

    val hasActiveFilters = searchQuery.isNotBlank() || statusFilter != "ALL" || companyFilter != "ALL" || sortBy != JobSortOption.RECENT

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(JobboardTokens.Bg),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        item(key = "hero", contentType = "hero") {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                TwoToneHeadline(
                    primary = "Job applications.",
                    muted = "Roles, websites, HRs, and resumes.",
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
                placeholder = "Search for a role or HR"
            )
        }

        if (showFilters) {
            item(key = "filters", contentType = "filters") {
                StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeSelectField(
                            label = "Status",
                            selectedLabel = if (statusFilter == "ALL") "Status: All" else ApplicationStatus.fromApi(statusFilter).displayLabel,
                            options = listOf("ALL" to "Status: All") + ApplicationStatus.entries.map { it.apiValue to it.displayLabel },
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
                            selectedLabel = "Sort: ${sortBy.label}",
                            options = JobSortOption.entries.map { it.apiValue to "Sort: ${it.label}" },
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
                    "Loading applications..."
                } else {
                    "${jobs.size} ${if (jobs.size == 1) "application" else "applications"}"
                }
            )
        }

        if (errorMessage != null) {
            item(key = "error", contentType = "error") {
                StripeErrorBanner(message = errorMessage.orEmpty())
            }
        }

        if (loading && jobs.isEmpty()) {
            item(key = "loading", contentType = "loading") {
                StripeLoadingState("Loading applications...")
            }
        } else if (!loading && jobs.isEmpty()) {
            item(key = "empty", contentType = "empty") {
                StripeEmptyState("No job applications match the current filters.")
            }
        } else {
            items(
                items = jobs,
                key = { it.id },
                contentType = { "job_row" }
            ) { job ->
                JobRowCard(
                    job = job,
                    onClick = { onOpenDetail(job.id) },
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun JobRowCard(
    job: JobApplicationListItem,
    onClick: () -> Unit,
    onOpenUrl: (String) -> Unit
) {
    val hasLinks = !job.websiteUrl.isNullOrBlank() ||
        !job.jobUrl.isNullOrBlank() ||
        !job.resumeDriveUrl.isNullOrBlank()
    val hasSecondaryRow = job.hrContacts.isNotEmpty() || hasLinks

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
                    text = job.jobTitle,
                    color = JobboardTokens.Indigo,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                    lineHeight = 18.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "${job.companyName} · ${job.workMode ?: "Unspecified"} · ${job.appliedAt}",
                    style = TextStyle(
                        color = JobboardTokens.Slate,
                        fontSize = 11.5.sp,
                        fontFeatureSettings = JobboardTokens.TabularStyle
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Spacer(Modifier.width(8.dp))
            StatusBadge(status = job.status)
        }
        if (hasSecondaryRow) {
            HorizontalDivider(color = JobboardTokens.Border)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 11.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (job.hrContacts.isNotEmpty()) {
                    Text(
                        text = "HR: ${job.hrContacts.joinToString(", ") { it.fullName }}",
                        color = JobboardTokens.Muted,
                        fontSize = 11.5.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (hasLinks) {
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (!job.websiteUrl.isNullOrBlank()) {
                            CompactMetaLink(
                                text = Validators.formatHostPath(job.websiteUrl).take(22),
                                onClick = { onOpenUrl(job.websiteUrl) }
                            )
                        }
                        if (!job.jobUrl.isNullOrBlank()) {
                            CompactMetaLink(
                                text = "Job Link ↗",
                                onClick = { onOpenUrl(job.jobUrl) }
                            )
                        }
                        if (!job.resumeDriveUrl.isNullOrBlank()) {
                            CompactMetaLink(
                                text = buildString {
                                    append(job.resumeTitle ?: "Resume")
                                    if (job.resumeVersion != null) append(" v${job.resumeVersion}")
                                }.take(22),
                                color = JobboardTokens.Slate,
                                onClick = { onOpenUrl(job.resumeDriveUrl) }
                            )
                        }
                        CompactMetaLink(
                            text = "Details ›",
                            color = JobboardTokens.Navy,
                            onClick = onClick
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CompactMetaLink(
    text: String,
    color: androidx.compose.ui.graphics.Color = JobboardTokens.Indigo,
    onClick: () -> Unit
) {
    Text(
        text = text,
        color = color,
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier
            .clickable(onClick = onClick)
            .padding(vertical = 2.dp)
    )
}
