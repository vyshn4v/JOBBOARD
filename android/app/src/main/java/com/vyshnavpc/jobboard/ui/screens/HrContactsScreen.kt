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
import com.vyshnavpc.jobboard.domain.model.HrContact

@Composable
fun HrContactsScreen(
    container: AppContainer,
    companies: List<Company>,
    hrs: List<HrContact>,
    onOpenDetail: (String) -> Unit,
    onOpenCompany: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var companyFilter by remember { mutableStateOf("ALL") }
    var showFilters by remember { mutableStateOf(false) }
    var showAdd by remember { mutableStateOf(false) }

    val hasActiveFilters = searchQuery.isNotBlank() || companyFilter != "ALL"

    val filtered = remember(hrs, searchQuery, companyFilter) {
        val q = searchQuery.trim().lowercase()
        hrs.filter { hr ->
            if (companyFilter != "ALL" && !hr.isLinkedToCompany(companyFilter)) return@filter false
            if (q.isEmpty()) return@filter true
            val searchParts = buildList {
                add(hr.fullName)
                add(hr.roleTitle.orEmpty())
                addAll(hr.resolvedEmails)
                addAll(hr.resolvedPhones)
                addAll(hr.allCompanies().map { it.name })
            }
            searchParts.joinToString(" ").lowercase().contains(q)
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
                TwoToneHeadline("HR contacts.", "Recruiters and hiring contacts across your applications.", fontSize = 19)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StripePrimaryButton(
                        text = "+ Add HR contact",
                        onClick = { showAdd = true },
                        compact = true,
                        modifier = Modifier.weight(1f)
                    )
                    StripeOutlineButton(
                        text = if (showFilters) "Hide" else "Filters",
                        onClick = { showFilters = !showFilters },
                        leadingIcon = AppIcons.Filter,
                        compact = true
                    )
                    StripeOutlineButton("Refresh", onClick = onRefreshShared, compact = true)
                }
            }
        }
        item(key = "search") {
            StripeSearchField(searchQuery, { searchQuery = it }, "Search HR name, role, email, or phone")
        }
        if (showFilters) {
            item(key = "filter") {
                StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeSelectField(
                            label = "Company",
                            selectedLabel = if (companyFilter == "ALL") {
                                "Company: All"
                            } else {
                                companies.firstOrNull { it.id == companyFilter }?.name ?: "Company"
                            },
                            options = listOf("ALL" to "Company: All") + companies.map { it.id to it.name },
                            onSelect = { companyFilter = it }
                        )
                        if (hasActiveFilters) {
                            StripeLinkTextButton(
                                text = "Reset filters",
                                onClick = {
                                    searchQuery = ""
                                    companyFilter = "ALL"
                                }
                            )
                        }
                    }
                }
            }
        }
        item(key = "meta") {
            StripeMetaBar("${filtered.size} ${if (filtered.size == 1) "contact" else "contacts"}")
        }
        if (filtered.isEmpty()) {
            item(key = "empty") { StripeEmptyState("No HR contacts match the current filters.") }
        } else {
            items(filtered, key = { it.id }) { hr ->
                val isCautious = hr.cautiousApplicationCount > 0
                val hrCompanies = hr.allCompanies()
                val emails = hr.resolvedEmails
                val phones = hr.resolvedPhones
                val subtitle = listOfNotNull(
                    hr.roleTitle?.takeIf { it.isNotBlank() } ?: "HR Contact",
                    "${hr.applicationCount} ${if (hr.applicationCount == 1) "app" else "apps"}"
                ).joinToString(" · ")
                val metaLines = buildList {
                    if (emails.isNotEmpty()) add("Email: ${emails.joinToString(", ")}")
                    if (phones.isNotEmpty()) add("Phone: ${phones.joinToString(", ")}")
                }
                StripeRecordCard(
                    title = hr.fullName,
                    subtitle = subtitle,
                    isCautious = isCautious,
                    onClick = { onOpenDetail(hr.id) },
                    badge = if (isCautious) {
                        { CautionBadge(count = hr.cautiousApplicationCount) }
                    } else null,
                    metaLines = metaLines,
                    actions = {
                        hrCompanies.forEach { companyLink ->
                            RecordActionLink(
                                text = companyLink.name,
                                color = if (companyLink.cautiousApplicationCount > 0) {
                                    JobboardTokens.WarningStrong
                                } else {
                                    JobboardTokens.Slate
                                },
                                onClick = { onOpenCompany(companyLink.id) }
                            )
                        }
                        if (emails.isNotEmpty()) {
                            RecordActionLink("Email", onClick = { SafeUrlLauncher.openEmail(context, emails.first()) })
                        }
                        if (phones.isNotEmpty()) {
                            RecordActionLink("Call", onClick = { SafeUrlLauncher.openDialer(context, phones.first()) })
                        }
                        if (!hr.linkedinUrl.isNullOrBlank()) {
                            RecordActionLink("LinkedIn ↗", onClick = { SafeUrlLauncher.openExternal(context, hr.linkedinUrl) })
                        }
                        RecordActionLink(
                            text = "Details ›",
                            color = JobboardTokens.Navy,
                            onClick = { onOpenDetail(hr.id) }
                        )
                    }
                )
            }
        }
    }

    if (showAdd) {
        HrFormDialog(
            container = container,
            companies = companies,
            defaultCompanyId = companyFilter.takeIf { it != "ALL" },
            editingHr = null,
            onDismiss = { showAdd = false },
            onSaved = {
                onRefreshShared()
                showAdd = false
            },
            onNotify = onNotify
        )
    }
}
