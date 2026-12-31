package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.CautiousApplicationMatch
import com.vyshnavpc.jobboard.domain.model.Company
import com.vyshnavpc.jobboard.domain.model.HrContact
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HrDetailScreen(
    container: AppContainer,
    hrId: String,
    companies: List<Company>,
    onBack: () -> Unit,
    onOpenCompany: (String) -> Unit,
    onOpenJob: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var hr by remember { mutableStateOf<HrContact?>(null) }
    var cautiousMatches by remember { mutableStateOf<List<CautiousApplicationMatch>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showEdit by remember { mutableStateOf(false) }
    var showArchiveConfirm by remember { mutableStateOf(false) }
    var updatingArchive by remember { mutableStateOf(false) }

    LaunchedEffect(hrId) {
        loading = true
        errorMessage = null
        try {
            val loaded = container.workspaceRepository.fetchHrDetail(hrId)
            hr = loaded
            cautiousMatches = if (loaded.cautiousApplicationCount > 0) {
                runCatching {
                    container.workspaceRepository.fetchCautiousMatches(hrIds = listOf(loaded.id))
                }.getOrDefault(emptyList())
            } else {
                emptyList()
            }
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load HR contact."
        } finally {
            loading = false
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = hr?.fullName ?: "HR contact",
            onBack = onBack,
            actions = {
                val current = hr
                if (current != null) {
                    if (current.archivedAt != null) {
                        StripeOutlineButton(
                            text = if (updatingArchive) "Restoring..." else "Restore",
                            onClick = {
                                scope.launch {
                                    updatingArchive = true
                                    try {
                                        hr = container.workspaceRepository.setHrArchived(current.id, false)
                                        onRefreshShared()
                                        onNotify("Restored ${current.fullName}.", false)
                                    } catch (ex: Exception) {
                                        onNotify(ex.message ?: "Unable to restore contact.", true)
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
            StripeLoadingState("Loading HR contact...")
            return@Column
        }
        val current = hr
        if (errorMessage != null || current == null) {
            Box(Modifier.padding(16.dp)) { StripeErrorBanner(errorMessage ?: "HR contact not found.") }
            return@Column
        }

        val allHrCompanies = current.allCompanies()
        val emails = current.resolvedEmails
        val phones = current.resolvedPhones

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            CautionMatchesBanner(
                heading = if (cautiousMatches.size == 1) {
                    "1 cautious application linked to this HR contact"
                } else {
                    "${cautiousMatches.size} cautious applications linked to this HR contact"
                },
                description = "Selecting this HR contact on a new application will remind you about these flagged experiences.",
                matches = cautiousMatches,
                highlightMatchedHrs = false,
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
                        Text(current.fullName, style = MaterialTheme.typography.headlineSmall)
                        if (current.cautiousApplicationCount > 0) {
                            CautionBadge(count = current.cautiousApplicationCount)
                        }
                    }
                    StripeOutlineButton("Edit", onClick = { showEdit = true }, compact = true)
                }
                Spacer(Modifier.height(10.dp))
                DetailGridCard {
                    DetailGridRow(
                        leftLabel = "Role",
                        leftContent = { GridValueText(current.roleTitle ?: "—") },
                        rightLabel = "Primary Company",
                        rightContent = {
                            if (!current.companyId.isNullOrBlank() && !current.companyName.isNullOrBlank()) {
                                StripeLinkTextButton(
                                    text = current.companyName,
                                    onClick = { onOpenCompany(current.companyId) },
                                    modifier = Modifier.padding(0.dp)
                                )
                            } else {
                                GridValueText("Independent / Unassigned")
                            }
                        }
                    )
                    HorizontalDivider(color = JobboardTokens.Border)
                    Column(modifier = Modifier.fillMaxWidth().padding(10.dp)) {
                        Text("All Companies", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                        Spacer(Modifier.height(4.dp))
                        if (allHrCompanies.isEmpty()) {
                            GridValueText("—")
                        } else {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                allHrCompanies.forEach { link ->
                                    val label = if (link.applicationCount > 0) {
                                        "${link.name} (${link.applicationCount})"
                                    } else {
                                        link.name
                                    }
                                    StripeTagChip(
                                        label = label,
                                        selected = link.cautiousApplicationCount > 0,
                                        onClick = { onOpenCompany(link.id) }
                                    )
                                }
                            }
                        }
                    }
                    HorizontalDivider(color = JobboardTokens.Border)
                    DetailGridRow(
                        leftLabel = "Emails",
                        leftContent = {
                            if (emails.isEmpty()) {
                                GridValueText("—")
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    emails.forEach { emailValue ->
                                        StripeLinkTextButton(
                                            text = emailValue,
                                            onClick = { SafeUrlLauncher.openEmail(context, emailValue) },
                                            modifier = Modifier.padding(0.dp)
                                        )
                                    }
                                }
                            }
                        },
                        rightLabel = "Phones",
                        rightContent = {
                            if (phones.isEmpty()) {
                                GridValueText("—")
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    phones.forEach { phoneValue ->
                                        StripeLinkTextButton(
                                            text = phoneValue,
                                            onClick = { SafeUrlLauncher.openDialer(context, phoneValue) },
                                            modifier = Modifier.padding(0.dp)
                                        )
                                    }
                                }
                            }
                        }
                    )
                    HorizontalDivider(color = JobboardTokens.Border)
                    DetailGridRow(
                        leftLabel = "LinkedIn",
                        leftContent = {
                            if (!current.linkedinUrl.isNullOrBlank()) {
                                StripeLinkTextButton(
                                    text = "Open profile ↗",
                                    onClick = { SafeUrlLauncher.openExternal(context, current.linkedinUrl) },
                                    modifier = Modifier.padding(0.dp)
                                )
                            } else {
                                GridValueText("—")
                            }
                        },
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
                Text(
                    "Linked applications (${current.linkedApplications.size})",
                    style = MaterialTheme.typography.titleMedium
                )
                Spacer(Modifier.height(8.dp))
                if (current.linkedApplications.isEmpty()) {
                    Text("No applications linked to this HR contact yet.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        current.linkedApplications.forEach { app ->
                            val isCautious = !app.cautionedAt.isNullOrBlank()
                            StripeRecordCard(
                                title = app.jobTitle,
                                subtitle = "${app.companyName} · Applied ${app.appliedAt}",
                                isCautious = isCautious,
                                onClick = { onOpenJob(app.id) },
                                badge = { StatusBadge(app.status) },
                                headerExtra = if (isCautious || app.archivedAt != null) {
                                    {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            if (isCautious) CautionBadge()
                                            if (app.archivedAt != null) {
                                                StripeBadge(
                                                    "Archived",
                                                    JobboardTokens.StatusWithdrawnBg,
                                                    JobboardTokens.StatusWithdrawnFg,
                                                    JobboardTokens.Border
                                                )
                                            }
                                        }
                                        if (isCautious && !app.cautionReason.isNullOrBlank()) {
                                            Text(
                                                text = app.cautionReason,
                                                color = JobboardTokens.WarningStrong,
                                                fontSize = 11.5.sp
                                            )
                                        }
                                    }
                                } else null,
                                actions = {
                                    RecordActionLink(
                                        text = app.companyName,
                                        color = JobboardTokens.Slate,
                                        onClick = { onOpenCompany(app.companyId) }
                                    )
                                    RecordActionLink(
                                        text = "Details ›",
                                        color = JobboardTokens.Navy,
                                        onClick = { onOpenJob(app.id) }
                                    )
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    val current = hr
    if (showEdit && current != null) {
        HrFormDialog(
            container = container,
            companies = companies,
            defaultCompanyId = current.companyId,
            editingHr = current,
            onDismiss = { showEdit = false },
            onSaved = { updated ->
                hr = updated
                onRefreshShared()
                showEdit = false
            },
            onNotify = onNotify
        )
    }
    if (showArchiveConfirm && current != null) {
        ConfirmActionDialog(
            title = "Archive HR contact?",
            description = "Move ${current.fullName} to Archive? You can restore this contact anytime.",
            confirmLabel = "Archive",
            busy = updatingArchive,
            onDismiss = { showArchiveConfirm = false },
            onConfirm = {
                scope.launch {
                    updatingArchive = true
                    try {
                        hr = container.workspaceRepository.setHrArchived(current.id, true)
                        onRefreshShared()
                        showArchiveConfirm = false
                        onNotify("Archived ${current.fullName}.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to archive contact.", true)
                    } finally {
                        updatingArchive = false
                    }
                }
            }
        )
    }
}
