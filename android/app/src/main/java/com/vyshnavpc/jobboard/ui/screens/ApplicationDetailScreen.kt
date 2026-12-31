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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.data.dto.UpdateJobApplicationInputDto
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.launch

@Composable
fun ApplicationDetailScreen(
    container: AppContainer,
    jobId: String,
    allHrs: List<HrContact>,
    allResumes: List<Resume>,
    onBack: () -> Unit,
    onOpenCompany: (String) -> Unit,
    onOpenHr: (String) -> Unit,
    onOpenDraft: ((String) -> Unit)? = null,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var detail by remember { mutableStateOf<JobApplicationDetail?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var statusDraft by remember { mutableStateOf(ApplicationStatus.APPLIED) }
    var savingStatus by remember { mutableStateOf(false) }

    var editingRole by remember { mutableStateOf(false) }
    var editTitle by remember { mutableStateOf("") }
    var editUrl by remember { mutableStateOf("") }
    var editAppliedAt by remember { mutableStateOf("") }
    var editWorkMode by remember { mutableStateOf("") }
    var editSalary by remember { mutableStateOf("") }
    var editLocation by remember { mutableStateOf("") }
    var editWebsiteId by remember { mutableStateOf("") }
    var editResumeId by remember { mutableStateOf("") }
    var savingEdit by remember { mutableStateOf(false) }

    var addingNote by remember { mutableStateOf(false) }
    var newNoteDraft by remember { mutableStateOf("") }
    var savingNote by remember { mutableStateOf(false) }

    var showAttachHr by remember { mutableStateOf(false) }
    var showCreateHr by remember { mutableStateOf(false) }
    var showAddWebsite by remember { mutableStateOf(false) }
    var showArchiveConfirm by remember { mutableStateOf(false) }
    var showCautionDialog by remember { mutableStateOf(false) }
    var showRemoveCautionConfirm by remember { mutableStateOf(false) }
    var updatingCaution by remember { mutableStateOf(false) }
    var showLocationPicker by remember { mutableStateOf(false) }
    var updatingArchive by remember { mutableStateOf(false) }

    fun syncDrafts(data: JobApplicationDetail) {
        statusDraft = data.status
        editTitle = data.jobTitle
        editUrl = data.jobUrl.orEmpty()
        editAppliedAt = data.appliedAt
        editWorkMode = data.workMode.orEmpty()
        editSalary = data.salaryRange.orEmpty()
        editLocation = data.location.orEmpty()
        editWebsiteId = data.selectedWebsite?.id.orEmpty()
        editResumeId = data.resume?.id.orEmpty()
    }

    LaunchedEffect(jobId) {
        addingNote = false
        newNoteDraft = ""
        loading = true
        errorMessage = null
        try {
            val loaded = container.workspaceRepository.fetchJobDetail(jobId)
            detail = loaded
            syncDrafts(loaded)
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load application details."
        } finally {
            loading = false
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = detail?.jobTitle ?: "Application details",
            onBack = onBack,
            actions = {
                val current = detail
                if (current != null) {
                    if (current.archivedAt != null) {
                        StripeOutlineButton(
                            text = if (updatingArchive) "Restoring..." else "Restore",
                            onClick = {
                                scope.launch {
                                    updatingArchive = true
                                    try {
                                        val updated = container.workspaceRepository.setJobArchived(current.id, false)
                                        detail = updated
                                        syncDrafts(updated)
                                        onNotify("Restored ${updated.jobTitle}.", false)
                                    } catch (ex: Exception) {
                                        onNotify(ex.message ?: "Unable to restore application.", true)
                                    } finally {
                                        updatingArchive = false
                                    }
                                }
                            },
                            enabled = !updatingArchive,
                            compact = true
                        )
                    } else {
                        StripeOutlineButton(
                            text = "Archive",
                            onClick = { showArchiveConfirm = true },
                            compact = true
                        )
                    }
                }
            }
        )

        if (loading) {
            StripeLoadingState("Loading application details...")
            return@Column
        }
        val current = detail
        if (errorMessage != null || current == null) {
            Box(modifier = Modifier.padding(16.dp)) {
                StripeErrorBanner(errorMessage ?: "Job application not found.")
            }
            return@Column
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (current.isDraft && onOpenDraft != null) {
                StripeCard(
                    backgroundColor = JobboardTokens.MediumBg,
                    borderColor = JobboardTokens.MediumBorder,
                    padding = 12.dp
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "This record is a draft. Open it in Drafts to edit or move it.",
                            color = JobboardTokens.MediumText,
                            fontSize = 12.sp,
                            modifier = Modifier.weight(1f)
                        )
                        Spacer(Modifier.width(8.dp))
                        StripePrimaryButton(
                            text = "Open ›",
                            compact = true,
                            onClick = { onOpenDraft(current.id) }
                        )
                    }
                }
            }
            StripeCard(
                backgroundColor = if (!current.cautionedAt.isNullOrBlank()) JobboardTokens.WarningSoft else JobboardTokens.Bg,
                borderColor = if (!current.cautionedAt.isNullOrBlank()) JobboardTokens.WarningBorder else JobboardTokens.Border
            ) {
                Text(current.jobTitle, style = MaterialTheme.typography.headlineSmall)
                if (!current.cautionedAt.isNullOrBlank()) {
                    Spacer(Modifier.height(6.dp))
                    CautionBadge()
                    if (!current.cautionReason.isNullOrBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = current.cautionReason,
                            color = JobboardTokens.WarningStrong,
                            fontSize = 12.5.sp
                        )
                    }
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = buildString {
                        append("${current.company.name} • Applied ${current.appliedAt}")
                        if (current.archivedAt != null) append(" • Archived ${current.archivedAt.take(10)}")
                    },
                    style = MaterialTheme.typography.bodySmall
                )
                if (!current.isDraft) {
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (current.cautionedAt.isNullOrBlank()) {
                            StripeOutlineButton(
                                text = "Flag as cautious",
                                onClick = { showCautionDialog = true },
                                compact = true
                            )
                        } else {
                            StripeOutlineButton(
                                text = "Edit caution",
                                onClick = { showCautionDialog = true },
                                compact = true
                            )
                            StripeLinkTextButton(
                                text = "Remove caution",
                                color = JobboardTokens.Danger,
                                onClick = { showRemoveCautionConfirm = true }
                            )
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                Text(
                    text = "Status",
                    style = MaterialTheme.typography.labelMedium,
                    color = JobboardTokens.Slate
                )
                Spacer(Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    StripeSelectField(
                        label = "",
                        selectedLabel = statusDraft.displayLabel,
                        options = ApplicationStatus.entries.map { it.apiValue to it.displayLabel },
                        onSelect = { statusDraft = ApplicationStatus.fromApi(it) },
                        modifier = Modifier.weight(1f)
                    )
                    StripePrimaryButton(
                        text = "Update ›",
                        busy = savingStatus,
                        compact = true,
                        modifier = Modifier.height(42.dp),
                        onClick = {
                            scope.launch {
                                savingStatus = true
                                try {
                                    val updated = container.workspaceRepository.updateJobStatus(current.id, statusDraft)
                                    detail = updated
                                    syncDrafts(updated)
                                    onNotify("Status updated to ${updated.status.displayLabel}.", false)
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to update status.", true)
                                } finally {
                                    savingStatus = false
                                }
                            }
                        }
                    )
                }
            }

            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Role overview", style = MaterialTheme.typography.titleMedium)
                    StripeOutlineButton(
                        text = if (editingRole) "Cancel" else "Edit",
                        onClick = {
                            if (editingRole) syncDrafts(current)
                            editingRole = !editingRole
                        },
                        compact = true
                    )
                }
                Spacer(Modifier.height(10.dp))
                if (!editingRole) {
                    DetailGridCard {
                        DetailGridRow(
                            leftLabel = "Status",
                            leftContent = { StatusBadge(current.status) },
                            rightLabel = "Work Mode",
                            rightContent = { GridValueText(current.workMode ?: "—") }
                        )
                        HorizontalDivider(color = JobboardTokens.Border)
                        DetailGridRow(
                            leftLabel = "Salary Range",
                            leftContent = { GridValueText(current.salaryRange ?: "—") },
                            rightLabel = "Location",
                            rightContent = { GridValueText(current.location ?: "—") }
                        )
                        HorizontalDivider(color = JobboardTokens.Border)
                        DetailGridRow(
                            leftLabel = "Applied Date",
                            leftContent = { GridValueText(current.appliedAt, tabular = true) },
                            rightLabel = "Job URL",
                            rightContent = {
                                if (!current.jobUrl.isNullOrBlank()) {
                                    StripeLinkTextButton(
                                        text = "Job Link ↗",
                                        onClick = {
                                            if (!SafeUrlLauncher.openExternal(context, current.jobUrl)) {
                                                onNotify("Unable to open URL safely.", true)
                                            }
                                        },
                                        modifier = Modifier.padding(0.dp)
                                    )
                                } else {
                                    GridValueText("—")
                                }
                            }
                        )
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeTextField("Job Title", editTitle, { editTitle = it }, required = true)
                        StripeTextField("Job URL", editUrl, { editUrl = it }, placeholder = "https://...")
                        StripeTextField("Applied Date", editAppliedAt, { editAppliedAt = it }, placeholder = "YYYY-MM-DD")
                        StripeSelectField(
                            label = "Work Mode",
                            selectedLabel = editWorkMode.ifEmpty { "Unspecified" },
                            options = listOf("" to "Unspecified") + WORK_MODES.map { it to it },
                            onSelect = { editWorkMode = it }
                        )
                        StripeTextField("Salary Range", editSalary, { editSalary = it })
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            StripeTextField(
                                label = "Location",
                                value = editLocation,
                                onValueChange = { editLocation = it },
                                modifier = Modifier.weight(1f)
                            )
                            StripeOutlineButton(
                                text = "Pick",
                                onClick = { showLocationPicker = true },
                                compact = true,
                                modifier = Modifier.height(42.dp)
                            )
                        }
                        StripeSelectField(
                            label = "Company Website",
                            selectedLabel = current.company.websites.firstOrNull { it.id == editWebsiteId }?.let { "${it.label}: ${Validators.formatHostPath(it.url)}" }
                                ?: "None selected",
                            options = listOf("" to "None selected") + current.company.websites.map { it.id to "${it.label}: ${it.url}" },
                            onSelect = { editWebsiteId = it }
                        )
                        StripeSelectField(
                            label = "Resume",
                            selectedLabel = allResumes.firstOrNull { it.id == editResumeId }?.let { "${it.title} (v${it.version})" }
                                ?: "No resume attached",
                            options = listOf("" to "No resume attached") + allResumes.map { it.id to "${it.title} (v${it.version} • ${it.fileName})" },
                            onSelect = { editResumeId = it }
                        )
                        StripePrimaryButton(
                            text = "Save changes",
                            busy = savingEdit,
                            modifier = Modifier.fillMaxWidth(),
                            onClick = {
                                if (editTitle.isBlank()) {
                                    onNotify("Job title is required.", true)
                                    return@StripePrimaryButton
                                }
                                if (editUrl.isNotBlank() && !Validators.isValidHttpUrl(editUrl)) {
                                    onNotify("Enter a valid http(s) Job URL.", true)
                                    return@StripePrimaryButton
                                }
                                scope.launch {
                                    savingEdit = true
                                    try {
                                        val updated = container.workspaceRepository.updateJob(
                                            current.id,
                                            UpdateJobApplicationInputDto(
                                                jobTitle = editTitle.trim(),
                                                jobUrl = editUrl.trim(),
                                                appliedAt = editAppliedAt.trim().ifEmpty { null },
                                                workMode = editWorkMode,
                                                salaryRange = editSalary.trim(),
                                                location = editLocation.trim(),
                                                websiteId = editWebsiteId,
                                                resumeId = editResumeId
                                            )
                                        )
                                        detail = updated
                                        syncDrafts(updated)
                                        editingRole = false
                                        onNotify("Application details updated.", false)
                                    } catch (ex: Exception) {
                                        onNotify(ex.message ?: "Unable to update application.", true)
                                    } finally {
                                        savingEdit = false
                                    }
                                }
                            }
                        )
                    }
                }
            }

            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Company & websites", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        StripeLinkTextButton("View ›", onClick = { onOpenCompany(current.company.id) })
                        StripeOutlineButton("+ Website", onClick = { showAddWebsite = true }, compact = true)
                    }
                }
                Spacer(Modifier.height(10.dp))
                val primarySite = current.selectedWebsite ?: current.company.websites.firstOrNull { it.isPrimary } ?: current.company.websites.firstOrNull()
                DetailGridCard {
                    DetailGridRow(
                        leftLabel = "Company",
                        leftContent = {
                            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                GridValueText(current.company.name, emphasize = true)
                                if (current.company.cautiousApplicationCount > 0) {
                                    CautionBadge(count = current.company.cautiousApplicationCount)
                                }
                            }
                        },
                        rightLabel = "Industry",
                        rightContent = { GridValueText(current.company.industry ?: "—") }
                    )
                    HorizontalDivider(color = JobboardTokens.Border)
                    DetailGridRow(
                        leftLabel = "Location",
                        leftContent = { GridValueText(current.company.location ?: "—") },
                        rightLabel = "Website",
                        rightContent = {
                            if (primarySite != null) {
                                StripeLinkTextButton(
                                    text = "${Validators.formatHostPath(primarySite.url).take(22)} ↗",
                                    onClick = { SafeUrlLauncher.openExternal(context, primarySite.url) },
                                    modifier = Modifier.padding(0.dp)
                                )
                            } else {
                                GridValueText("—")
                            }
                        }
                    )
                    if (current.company.websites.size > 1) {
                        HorizontalDivider(color = JobboardTokens.Border)
                        Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("All Websites", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                            current.company.websites.forEach { site ->
                                StripeTagChip(
                                    label = "${site.label}: ${Validators.formatHostPath(site.url)} ↗",
                                    onClick = { SafeUrlLauncher.openExternal(context, site.url) }
                                )
                            }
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
                    Text("HR contacts", style = MaterialTheme.typography.titleMedium)
                    StripeOutlineButton("+ Attach HR", onClick = { showAttachHr = true }, compact = true)
                }
                Spacer(Modifier.height(8.dp))
                if (current.hrContacts.isEmpty()) {
                    Text("No HR contacts linked yet.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        current.hrContacts.forEach { hr ->
                            val emails = hr.resolvedEmails
                            val phones = hr.resolvedPhones
                            StripeRecordCard(
                                title = hr.fullName,
                                subtitle = hr.roleTitle ?: "HR Contact",
                                isCautious = hr.cautiousApplicationCount > 0,
                                onClick = { onOpenHr(hr.id) },
                                badge = if (hr.cautiousApplicationCount > 0) {
                                    { CautionBadge(count = hr.cautiousApplicationCount) }
                                } else null,
                                metaLines = buildList {
                                    if (emails.isNotEmpty()) add("Email: ${emails.joinToString(", ")}")
                                    if (phones.isNotEmpty()) add("Phone: ${phones.joinToString(", ")}")
                                },
                                actions = {
                                    RecordActionLink("Details ›", color = JobboardTokens.Navy, onClick = { onOpenHr(hr.id) })
                                    RecordActionLink(
                                        text = "Remove",
                                        color = JobboardTokens.Danger,
                                        onClick = {
                                            val remaining = current.hrContacts.filter { it.id != hr.id }.map { it.id }
                                            scope.launch {
                                                try {
                                                    val updated = container.workspaceRepository.updateJob(
                                                        current.id,
                                                        UpdateJobApplicationInputDto(hrContactIds = remaining)
                                                    )
                                                    detail = updated
                                                    onRefreshShared()
                                                    onNotify("Removed ${hr.fullName}.", false)
                                                } catch (ex: Exception) {
                                                    onNotify(ex.message ?: "Unable to remove HR.", true)
                                                }
                                            }
                                        }
                                    )
                                }
                            )
                        }
                    }
                }
            }

            StripeCard {
                Text("Resume (Google Drive)", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                val resume = current.resume
                if (resume == null) {
                    Text("No resume linked.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(resume.title, fontWeight = FontWeight.SemiBold, color = JobboardTokens.Navy)
                        VersionTag(resume.version)
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "${resume.fileName} (${Validators.formatResumeSize(resume.fileSizeBytes)})",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(10.dp))
                    StripeOutlineButton(
                        text = "Open in Google Drive ↗",
                        onClick = {
                            if (!SafeUrlLauncher.openExternal(context, resume.driveUrl)) {
                                onNotify("Unable to open Drive URL safely.", true)
                            }
                        },
                        compact = true
                    )
                }
            }

            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Notes", style = MaterialTheme.typography.titleMedium)
                    if (!addingNote) {
                        StripeOutlineButton(
                            text = "+ Add note",
                            onClick = {
                                newNoteDraft = ""
                                addingNote = true
                            },
                            compact = true
                        )
                    }
                }
                if (addingNote) {
                    Spacer(Modifier.height(10.dp))
                    StripeTextField(
                        label = "New note",
                        value = newNoteDraft,
                        onValueChange = { if (it.length <= 5000) newNoteDraft = it },
                        placeholder = "Add an update, interview feedback, or hold reason...",
                        singleLine = false,
                        minLines = 3
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
                    ) {
                        StripeOutlineButton(
                            text = "Cancel",
                            enabled = !savingNote,
                            compact = true,
                            onClick = {
                                newNoteDraft = ""
                                addingNote = false
                            }
                        )
                        StripePrimaryButton(
                            text = if (savingNote) "Adding..." else "Add note",
                            busy = savingNote,
                            compact = true,
                            onClick = {
                                val trimmed = newNoteDraft.trim()
                                if (trimmed.isEmpty()) {
                                    onNotify("Note content is required.", true)
                                    return@StripePrimaryButton
                                }
                                scope.launch {
                                    savingNote = true
                                    try {
                                        val updated = container.workspaceRepository.addJobApplicationNote(current.id, trimmed)
                                        detail = updated
                                        syncDrafts(updated)
                                        newNoteDraft = ""
                                        addingNote = false
                                        onNotify("Note added to application.", false)
                                    } catch (ex: Exception) {
                                        onNotify(ex.message ?: "Unable to add note.", true)
                                    } finally {
                                        savingNote = false
                                    }
                                }
                            }
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                if (current.noteEntries.isEmpty()) {
                    Text("No notes added yet.", style = MaterialTheme.typography.bodySmall)
                } else {
                    current.noteEntries.forEachIndexed { idx, entry ->
                        if (idx > 0) {
                            HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = JobboardTokens.Border)
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = entry.createdAt.take(16).replace('T', ' '),
                                style = TextStyle(
                                    color = JobboardTokens.Muted,
                                    fontSize = 11.sp,
                                    fontFeatureSettings = JobboardTokens.TabularStyle
                                )
                            )
                            Text(
                                text = entry.content,
                                fontSize = 13.sp,
                                lineHeight = 19.sp,
                                color = JobboardTokens.Navy
                            )
                        }
                    }
                }
            }

            StripeCard {
                Text("Status history", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                current.statusHistory.forEachIndexed { idx, entry ->
                    if (idx > 0) {
                        HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = JobboardTokens.Border)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        StatusBadge(entry.toStatus)
                        Text(
                            text = "${entry.fromStatus?.let { "from ${it.apiValue} • " } ?: "initial • "}${entry.changedAt.take(16).replace('T', ' ')}",
                            style = TextStyle(
                                color = JobboardTokens.Muted,
                                fontSize = 11.sp,
                                fontFeatureSettings = JobboardTokens.TabularStyle
                            )
                        )
                    }
                }
            }
        }
    }

    val current = detail
    if (showAttachHr && current != null) {
        HrMultiSelectDialog(
            hrs = allHrs,
            initialSelected = current.hrContacts.map { it.id }.toSet(),
            prioritizeCompanyId = current.company.id,
            onDismiss = { showAttachHr = false },
            onCreateNewHr = {
                showAttachHr = false
                showCreateHr = true
            },
            onSave = { selectedIds ->
                scope.launch {
                    try {
                        val updated = container.workspaceRepository.updateJob(
                            current.id,
                            UpdateJobApplicationInputDto(hrContactIds = selectedIds.toList())
                        )
                        detail = updated
                        onRefreshShared()
                        showAttachHr = false
                        onNotify("Updated HR contacts.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to update HR contacts.", true)
                    }
                }
            }
        )
    }

    if (showCreateHr && current != null) {
        HrFormDialog(
            container = container,
            companies = listOf(
                Company(
                    current.company.id,
                    current.company.name,
                    current.company.industry,
                    current.company.location,
                    current.company.notes,
                    current.company.websites,
                    0, 0, null, "", ""
                )
            ),
            defaultCompanyId = current.company.id,
            editingHr = null,
            onDismiss = { showCreateHr = false },
            onSaved = { created ->
                scope.launch {
                    val nextIds = (current.hrContacts.map { it.id } + created.id).distinct()
                    val updated = container.workspaceRepository.updateJob(
                        current.id,
                        UpdateJobApplicationInputDto(hrContactIds = nextIds)
                    )
                    detail = updated
                    onRefreshShared()
                    showCreateHr = false
                    onNotify("Created and attached ${created.fullName}.", false)
                }
            },
            onNotify = onNotify
        )
    }

    if (showAddWebsite && current != null) {
        WebsiteFormDialog(
            container = container,
            companyId = current.company.id,
            onDismiss = { showAddWebsite = false },
            onSaved = {
                scope.launch {
                    detail = container.workspaceRepository.fetchJobDetail(current.id)
                    onRefreshShared()
                    showAddWebsite = false
                }
            },
            onNotify = onNotify
        )
    }

    if (showLocationPicker) {
        LocationPickerDialog(
            container = container,
            initialLocation = editLocation,
            onDismiss = { showLocationPicker = false },
            onSelect = {
                editLocation = it
                showLocationPicker = false
            }
        )
    }

    if (showCautionDialog && current != null) {
        CautionReasonDialog(
            title = if (current.cautionedAt.isNullOrBlank()) "Flag application as cautious" else "Update caution reason",
            initialReason = current.cautionReason.orEmpty(),
            busy = updatingCaution,
            onDismiss = { showCautionDialog = false },
            onConfirm = { reason ->
                scope.launch {
                    updatingCaution = true
                    try {
                        val updated = container.workspaceRepository.setJobCaution(current.id, true, reason)
                        detail = updated
                        syncDrafts(updated)
                        showCautionDialog = false
                        onRefreshShared()
                        onNotify("Saved caution flag for ${updated.jobTitle}.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to save caution flag.", true)
                    } finally {
                        updatingCaution = false
                    }
                }
            }
        )
    }

    if (showRemoveCautionConfirm && current != null) {
        ConfirmActionDialog(
            title = "Remove caution flag?",
            description = "Clear the caution flag and reason from ${current.jobTitle}?",
            confirmLabel = "Remove caution",
            busy = updatingCaution,
            onDismiss = { showRemoveCautionConfirm = false },
            onConfirm = {
                scope.launch {
                    updatingCaution = true
                    try {
                        val updated = container.workspaceRepository.setJobCaution(current.id, false, null)
                        detail = updated
                        syncDrafts(updated)
                        showRemoveCautionConfirm = false
                        onRefreshShared()
                        onNotify("Removed caution flag from ${updated.jobTitle}.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to remove caution flag.", true)
                    } finally {
                        updatingCaution = false
                    }
                }
            }
        )
    }

    if (showArchiveConfirm && current != null) {
        ConfirmActionDialog(
            title = "Archive application?",
            description = "Move ${current.jobTitle} at ${current.company.name} to Archive? You can restore it anytime.",
            confirmLabel = "Archive",
            busy = updatingArchive,
            onDismiss = { showArchiveConfirm = false },
            onConfirm = {
                scope.launch {
                    updatingArchive = true
                    try {
                        val updated = container.workspaceRepository.setJobArchived(current.id, true)
                        detail = updated
                        syncDrafts(updated)
                        showArchiveConfirm = false
                        onNotify("Archived ${current.jobTitle}.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to archive application.", true)
                    } finally {
                        updatingArchive = false
                    }
                }
            }
        )
    }
}
