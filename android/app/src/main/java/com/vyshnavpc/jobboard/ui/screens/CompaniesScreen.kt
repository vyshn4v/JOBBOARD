package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.Company
import com.vyshnavpc.jobboard.domain.model.CompanyApplicationsFilter
import com.vyshnavpc.jobboard.domain.model.CompanyCautionFilter
import com.vyshnavpc.jobboard.domain.model.CompanySortOption
import com.vyshnavpc.jobboard.domain.model.Validators
import kotlinx.coroutines.delay

@Composable
fun CompaniesScreen(
    container: AppContainer,
    companies: List<Company>,
    onOpenDetail: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var cautionFilter by remember { mutableStateOf(CompanyCautionFilter.ALL) }
    var applicationsFilter by remember { mutableStateOf(CompanyApplicationsFilter.ALL) }
    var sortBy by remember { mutableStateOf(CompanySortOption.NAME) }
    var showFilters by remember { mutableStateOf(false) }
    var showAddDialog by remember { mutableStateOf(false) }

    var items by remember { mutableStateOf(companies) }
    var loading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    val hasActiveFilters =
        searchQuery.isNotBlank() ||
            cautionFilter != CompanyCautionFilter.ALL ||
            applicationsFilter != CompanyApplicationsFilter.ALL ||
            sortBy != CompanySortOption.NAME

    LaunchedEffect(companies, searchQuery, cautionFilter, applicationsFilter, sortBy, reloadNonce) {
        if (!hasActiveFilters && reloadNonce == 0) {
            items = companies
            errorMessage = null
            loading = false
            return@LaunchedEffect
        }
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            items = container.workspaceRepository.fetchCompanies(
                query = searchQuery,
                archived = false,
                cautious = when (cautionFilter) {
                    CompanyCautionFilter.ALL -> null
                    CompanyCautionFilter.CAUTIOUS -> true
                    CompanyCautionFilter.CLEAR -> false
                },
                hasApplications = when (applicationsFilter) {
                    CompanyApplicationsFilter.ALL -> null
                    CompanyApplicationsFilter.WITH_APPS -> true
                    CompanyApplicationsFilter.NO_APPS -> false
                },
                sort = sortBy.apiValue
            )
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load companies."
        } finally {
            loading = false
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(JobboardTokens.Bg),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        item(key = "hero") {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                TwoToneHeadline("Companies.", "Directory of saved companies and website links.", fontSize = 19)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StripePrimaryButton(
                        text = "+ Add company",
                        onClick = { showAddDialog = true },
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
                        onClick = {
                            onRefreshShared()
                            reloadNonce += 1
                        },
                        compact = true
                    )
                }
            }
        }
        item(key = "search") {
            StripeSearchField(searchQuery, { searchQuery = it }, "Search company or website")
        }
        if (showFilters) {
            item(key = "filters") {
                StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeSelectField(
                            label = "Caution flag",
                            selectedLabel = cautionFilter.label,
                            options = CompanyCautionFilter.entries.map { it.apiValue to it.label },
                            onSelect = { selected ->
                                cautionFilter = CompanyCautionFilter.entries.firstOrNull { it.apiValue == selected }
                                    ?: CompanyCautionFilter.ALL
                            }
                        )
                        StripeSelectField(
                            label = "Applications",
                            selectedLabel = applicationsFilter.label,
                            options = CompanyApplicationsFilter.entries.map { it.apiValue to it.label },
                            onSelect = { selected ->
                                applicationsFilter = CompanyApplicationsFilter.entries.firstOrNull { it.apiValue == selected }
                                    ?: CompanyApplicationsFilter.ALL
                            }
                        )
                        StripeSelectField(
                            label = "Sort by",
                            selectedLabel = "Sort: ${sortBy.label}",
                            options = CompanySortOption.entries.map { it.apiValue to "Sort: ${it.label}" },
                            onSelect = { selected ->
                                sortBy = CompanySortOption.entries.firstOrNull { it.apiValue == selected }
                                    ?: CompanySortOption.NAME
                            }
                        )
                        if (hasActiveFilters) {
                            StripeLinkTextButton(
                                text = "Reset filters",
                                onClick = {
                                    searchQuery = ""
                                    cautionFilter = CompanyCautionFilter.ALL
                                    applicationsFilter = CompanyApplicationsFilter.ALL
                                    sortBy = CompanySortOption.NAME
                                }
                            )
                        }
                    }
                }
            }
        }
        item(key = "meta") {
            StripeMetaBar(
                if (loading) {
                    "Loading companies..."
                } else {
                    "${items.size} ${if (items.size == 1) "company" else "companies"}"
                }
            )
        }
        if (errorMessage != null) {
            item(key = "error") {
                StripeErrorBanner(message = errorMessage.orEmpty())
            }
        }
        if (loading && items.isEmpty()) {
            item(key = "loading") { StripeLoadingState("Loading companies...") }
        } else if (!loading && items.isEmpty()) {
            item(key = "empty") { StripeEmptyState("No companies match the current filters.") }
        } else {
            items(items, key = { it.id }) { company ->
                val isCautious = company.cautiousApplicationCount > 0
                val subtitle = listOfNotNull(
                    company.industry?.takeIf { it.isNotBlank() },
                    company.location?.takeIf { it.isNotBlank() }
                ).joinToString(" · ").ifEmpty { "—" }
                StripeRecordCard(
                    title = company.name,
                    subtitle = "$subtitle · ${company.hrCount} HRs · ${company.applicationCount} apps",
                    isCautious = isCautious,
                    onClick = { onOpenDetail(company.id) },
                    badge = if (isCautious) {
                        { CautionBadge(count = company.cautiousApplicationCount) }
                    } else null,
                    actions = {
                        company.websites.forEach { site ->
                            RecordActionLink(
                                text = "${site.label}: ${Validators.formatHostPath(site.url).take(20)} ↗",
                                onClick = {
                                    if (!SafeUrlLauncher.openExternal(context, site.url)) {
                                        onNotify("Unable to open link safely.", true)
                                    }
                                }
                            )
                        }
                        RecordActionLink(
                            text = "Details ›",
                            color = JobboardTokens.Navy,
                            onClick = { onOpenDetail(company.id) }
                        )
                    }
                )
            }
        }
    }

    if (showAddDialog) {
        CompanyFormDialog(
            container = container,
            editingCompany = null,
            onDismiss = { showAddDialog = false },
            onSaved = {
                onRefreshShared()
                reloadNonce += 1
                showAddDialog = false
            },
            onNotify = onNotify
        )
    }
}
