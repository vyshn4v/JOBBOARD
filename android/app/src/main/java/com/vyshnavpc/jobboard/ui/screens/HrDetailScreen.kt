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
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.Company
import com.vyshnavpc.jobboard.domain.model.HrContact
import kotlinx.coroutines.launch

@Composable
fun HrDetailScreen(
    container: AppContainer,
    hrId: String,
    companies: List<Company>,
    onBack: () -> Unit,
    onOpenCompany: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var hr by remember { mutableStateOf<HrContact?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showEdit by remember { mutableStateOf(false) }
    var showArchiveConfirm by remember { mutableStateOf(false) }
    var updatingArchive by remember { mutableStateOf(false) }

    LaunchedEffect(hrId) {
        loading = true
        errorMessage = null
        try {
            hr = container.workspaceRepository.fetchHrDetail(hrId)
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

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(current.fullName, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.weight(1f))
                    StripeOutlineButton("Edit", onClick = { showEdit = true }, compact = true)
                }
                Spacer(Modifier.height(10.dp))
                DetailGridCard {
                    DetailGridRow(
                        leftLabel = "Role",
                        leftContent = { GridValueText(current.roleTitle ?: "—") },
                        rightLabel = "Company",
                        rightContent = {
                            if (!current.companyId.isNullOrBlank() && !current.companyName.isNullOrBlank()) {
                                StripeLinkTextButton(
                                    text = current.companyName,
                                    onClick = { onOpenCompany(current.companyId) },
                                    modifier = Modifier.padding(0.dp)
                                )
                            } else {
                                GridValueText(current.companyName ?: "Unassigned")
                            }
                        }
                    )
                    HorizontalDivider(color = JobboardTokens.Border)
                    DetailGridRow(
                        leftLabel = "Email",
                        leftContent = {
                            if (!current.email.isNullOrBlank()) {
                                StripeLinkTextButton(
                                    text = current.email,
                                    onClick = { SafeUrlLauncher.openEmail(context, current.email) },
                                    modifier = Modifier.padding(0.dp)
                                )
                            } else {
                                GridValueText("—")
                            }
                        },
                        rightLabel = "Phone",
                        rightContent = {
                            if (!current.phone.isNullOrBlank()) {
                                StripeLinkTextButton(
                                    text = current.phone,
                                    onClick = { SafeUrlLauncher.openDialer(context, current.phone) },
                                    modifier = Modifier.padding(0.dp)
                                )
                            } else {
                                GridValueText("—")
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
