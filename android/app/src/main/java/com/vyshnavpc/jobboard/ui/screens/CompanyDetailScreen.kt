package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.CautiousApplicationMatch
import com.vyshnavpc.jobboard.domain.model.Company
import com.vyshnavpc.jobboard.domain.model.HrContact
import com.vyshnavpc.jobboard.domain.model.Validators
import kotlinx.coroutines.launch

@Composable
fun CompanyDetailScreen(
    container: AppContainer,
    companyId: String,
    allHrs: List<HrContact>,
    onBack: () -> Unit,
    onOpenHr: (String) -> Unit,
    onOpenJob: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var company by remember { mutableStateOf<Company?>(null) }
    var cautiousMatches by remember { mutableStateOf<List<CautiousApplicationMatch>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showEdit by remember { mutableStateOf(false) }
    var showAddWebsite by remember { mutableStateOf(false) }
    var showArchiveConfirm by remember { mutableStateOf(false) }
    var updatingArchive by remember { mutableStateOf(false) }

    LaunchedEffect(companyId) {
        loading = true
        errorMessage = null
        try {
            val loaded = container.workspaceRepository.fetchCompanyDetail(companyId)
            company = loaded
            cautiousMatches = if (loaded.cautiousApplicationCount > 0) {
                runCatching {
                    container.workspaceRepository.fetchCautiousMatches(companyId = loaded.id)
                }.getOrDefault(emptyList())
            } else {
                emptyList()
            }
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load company."
        } finally {
            loading = false
        }
    }

    val companyHrs = remember(allHrs, companyId) {
        allHrs.filter { it.isLinkedToCompany(companyId) }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = company?.name ?: "Company details",
            onBack = onBack,
            actions = {
                val current = company
                if (current != null) {
                    if (current.archivedAt != null) {
                        StripeOutlineButton(
                            text = if (updatingArchive) "Restoring..." else "Restore",
                            onClick = {
                                scope.launch {
                                    updatingArchive = true
                                    try {
                                        company = container.workspaceRepository.setCompanyArchived(current.id, false)
                                        onRefreshShared()
                                        onNotify("Restored ${current.name}.", false)
                                    } catch (ex: Exception) {
                                        onNotify(ex.message ?: "Unable to restore company.", true)
                                    } finally {
                                        updatingArchive = false
                                    }
                                }
                            },
                            enabled = !updatingArchive,
                            compact = true
                        )
                    } else {
                        StripeOutlineButton("Archive", onClick = { showArchiveConfirm = true }, compact = true)
                    }
                }
            }
        )

        if (loading) {
            StripeLoadingState("Loading company...")
            return@Column
        }
        val current = company
        if (errorMessage != null || current == null) {
            Box(Modifier.padding(16.dp)) { StripeErrorBanner(errorMessage ?: "Company not found.") }
            return@Column
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            CautionMatchesBanner(
                heading = if (cautiousMatches.size == 1) {
                    "1 cautious application recorded for this company"
                } else {
                    "${cautiousMatches.size} cautious applications recorded for this company"
                },
                description = "These flagged applications will warn you whenever you log a new application for this company.",
                matches = cautiousMatches,
                onOpenJob = onOpenJob
            )

            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(current.name, style = MaterialTheme.typography.headlineSmall)
                        if (current.cautiousApplicationCount > 0) {
                            CautionBadge(count = current.cautiousApplicationCount)
                        }
                    }
                    StripeOutlineButton("Edit", onClick = { showEdit = true }, compact = true)
                }
                Spacer(Modifier.height(10.dp))
                DetailGridCard {
                    DetailGridRow(
                        leftLabel = "Industry",
                        leftContent = { GridValueText(current.industry ?: "—") },
                        rightLabel = "Location",
                        rightContent = { GridValueText(current.location ?: "—") }
                    )
                    HorizontalDivider(color = JobboardTokens.Border)
                    DetailGridRow(
                        leftLabel = "HR Contacts",
                        leftContent = { GridValueText(current.hrCount.toString(), emphasize = true, tabular = true) },
                        rightLabel = "Applications",
                        rightContent = { GridValueText(current.applicationCount.toString(), emphasize = true, tabular = true) }
                    )
                    if (!current.notes.isNullOrBlank()) {
                        HorizontalDivider(color = JobboardTokens.Border)
                        Column(modifier = Modifier.fillMaxWidth().padding(10.dp)) {
                            Text("Notes", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                            Spacer(Modifier.height(3.dp))
                            GridValueText(current.notes)
                        }
                    }
                }
            }

            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Websites", style = MaterialTheme.typography.titleMedium)
                    StripeOutlineButton("+ Add website", onClick = { showAddWebsite = true }, compact = true)
                }
                Spacer(Modifier.height(8.dp))
                if (current.websites.isEmpty()) {
                    Text("No websites saved yet.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        current.websites.forEach { site ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(JobboardTokens.SurfaceTint)
                                    .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                                    .padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "${site.label}${if (site.isPrimary) " (primary)" else ""}",
                                        fontWeight = FontWeight.SemiBold,
                                        color = JobboardTokens.Navy,
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                    StripeLinkTextButton(
                                        text = Validators.formatHostPath(site.url),
                                        onClick = { SafeUrlLauncher.openExternal(context, site.url) }
                                    )
                                }
                                StripeLinkTextButton(
                                    text = "Delete",
                                    color = JobboardTokens.Danger,
                                    onClick = {
                                        scope.launch {
                                            try {
                                                container.workspaceRepository.deleteWebsite(site.id)
                                                company = container.workspaceRepository.fetchCompanyDetail(current.id)
                                                onRefreshShared()
                                                onNotify("Deleted website.", false)
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Unable to delete website.", true)
                                            }
                                        }
                                    }
                                )
                            }
                        }
                    }
                }
            }

            StripeCard {
                Text("Linked HR contacts (${companyHrs.size})", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                if (companyHrs.isEmpty()) {
                    Text("No HR contacts assigned to this company yet.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        companyHrs.forEach { hr ->
                            val emails = hr.resolvedEmails
                            val phones = hr.resolvedPhones
                            val subtitle = buildList {
                                add(hr.roleTitle ?: "HR Contact")
                                if (!hr.companyId.isNullOrBlank() && hr.companyId != companyId && !hr.companyName.isNullOrBlank()) {
                                    add("Primary: ${hr.companyName}")
                                }
                            }.joinToString(" · ")
                            val metaLines = buildList {
                                if (emails.isNotEmpty()) add("Email: ${emails.joinToString(", ")}")
                                if (phones.isNotEmpty()) add("Phone: ${phones.joinToString(", ")}")
                            }
                            StripeRecordCard(
                                title = hr.fullName,
                                subtitle = subtitle,
                                isCautious = hr.cautiousApplicationCount > 0,
                                onClick = { onOpenHr(hr.id) },
                                badge = if (hr.cautiousApplicationCount > 0) {
                                    { CautionBadge(count = hr.cautiousApplicationCount) }
                                } else null,
                                metaLines = metaLines,
                                actions = {
                                    RecordActionLink(
                                        text = "Details ›",
                                        color = JobboardTokens.Navy,
                                        onClick = { onOpenHr(hr.id) }
                                    )
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    val current = company
    if (showEdit && current != null) {
        CompanyFormDialog(
            container = container,
            editingCompany = current,
            onDismiss = { showEdit = false },
            onSaved = { updated ->
                company = updated
                onRefreshShared()
                showEdit = false
            },
            onNotify = onNotify
        )
    }
    if (showAddWebsite && current != null) {
        WebsiteFormDialog(
            container = container,
            companyId = current.id,
            onDismiss = { showAddWebsite = false },
            onSaved = {
                scope.launch {
                    company = container.workspaceRepository.fetchCompanyDetail(current.id)
                    onRefreshShared()
                    showAddWebsite = false
                }
            },
            onNotify = onNotify
        )
    }
    if (showArchiveConfirm && current != null) {
        ConfirmActionDialog(
            title = "Archive company?",
            description = "Move ${current.name} to Archive? You can restore it anytime.",
            confirmLabel = "Archive",
            busy = updatingArchive,
            onDismiss = { showArchiveConfirm = false },
            onConfirm = {
                scope.launch {
                    updatingArchive = true
                    try {
                        company = container.workspaceRepository.setCompanyArchived(current.id, true)
                        onRefreshShared()
                        showArchiveConfirm = false
                        onNotify("Archived ${current.name}.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to archive company.", true)
                    } finally {
                        updatingArchive = false
                    }
                }
            }
        )
    }
}
