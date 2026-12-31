package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.data.dto.PromoteDraftJobApplicationInputDto
import com.vyshnavpc.jobboard.data.dto.UpdateDraftJobApplicationInputDto
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.launch

private enum class DraftDetailTab(val label: String) {
    VIEW("View"),
    EDIT("Edit")
}

@Composable
fun DraftDetailScreen(
    container: AppContainer,
    draftId: String,
    companies: List<Company>,
    allHrs: List<HrContact>,
    allResumes: List<Resume>,
    onBack: () -> Unit,
    onOpenCompany: (String) -> Unit,
    onOpenHr: (String) -> Unit,
    onOpenLiveJob: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var detail by remember { mutableStateOf<JobApplicationDetail?>(null) }
    var cautiousMatches by remember { mutableStateOf<List<CautiousApplicationMatch>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var activeTab by remember { mutableStateOf(DraftDetailTab.VIEW) }

    var editTitle by remember { mutableStateOf("") }
    var editUrl by remember { mutableStateOf("") }
    var editStatus by remember { mutableStateOf(ApplicationStatus.SAVED) }
    var editAppliedAt by remember { mutableStateOf("") }
    var editWorkMode by remember { mutableStateOf("") }
    var editSalary by remember { mutableStateOf("") }
    var editLocation by remember { mutableStateOf("") }
    var editExternalRef by remember { mutableStateOf("") }
    var editNotes by remember { mutableStateOf("") }
    var editCompanyId by remember { mutableStateOf("") }
    var editWebsiteId by remember { mutableStateOf("") }
    var editHrIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var editResumeId by remember { mutableStateOf("") }
    var savingEdit by remember { mutableStateOf(false) }

    var showAttachHr by remember { mutableStateOf(false) }
    var showCreateHr by remember { mutableStateOf(false) }
    var showAddWebsite by remember { mutableStateOf(false) }
    var showAddResume by remember { mutableStateOf(false) }
    var showLocationPicker by remember { mutableStateOf(false) }
    var showArchiveConfirm by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var showPromoteDialog by remember { mutableStateOf(false) }
    var promoteStatus by remember { mutableStateOf(ApplicationStatus.APPLIED) }
    var promoteAppliedAt by remember { mutableStateOf("") }
    var promoting by remember { mutableStateOf(false) }
    var updatingArchive by remember { mutableStateOf(false) }
    var deletingDraft by remember { mutableStateOf(false) }

    fun syncFromDetail(data: JobApplicationDetail) {
        editTitle = data.jobTitle
        editUrl = data.jobUrl.orEmpty()
        editStatus = data.status
        editAppliedAt = data.appliedAt
        editWorkMode = data.workMode.orEmpty()
        editSalary = data.salaryRange.orEmpty()
        editLocation = data.location.orEmpty()
        editExternalRef = data.externalRef.orEmpty()
        editNotes = data.notes.orEmpty()
        editCompanyId = data.company.id
        editWebsiteId = data.selectedWebsite?.id.orEmpty()
        editHrIds = data.hrContacts.map { it.id }.toSet()
        editResumeId = data.resume?.id.orEmpty()
        promoteStatus = if (data.status == ApplicationStatus.SAVED) ApplicationStatus.APPLIED else data.status
        promoteAppliedAt = data.appliedAt
    }

    LaunchedEffect(draftId) {
        loading = true
        errorMessage = null
        activeTab = DraftDetailTab.VIEW
        try {
            val loaded = container.workspaceRepository.fetchJobDetail(draftId)
            detail = loaded
            syncFromDetail(loaded)
            cautiousMatches = runCatching {
                container.workspaceRepository.fetchCautiousMatches(
                    companyId = loaded.company.id,
                    hrIds = loaded.hrContacts.map { it.id }
                )
            }.getOrDefault(emptyList())
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load draft details."
        } finally {
            loading = false
        }
    }

    val companyOptions = remember(companies, detail) {
        val current = detail
        if (current == null || companies.any { it.id == current.company.id }) {
            companies
        } else {
            listOf(
                Company(
                    current.company.id,
                    current.company.name,
                    current.company.industry,
                    current.company.location,
                    current.company.notes,
                    current.company.websites,
                    0, 0, null, "", ""
                )
            ) + companies
        }
    }

    val resumeOptions = remember(allResumes, detail) {
        val currentResume = detail?.resume
        if (currentResume == null || allResumes.any { it.id == currentResume.id }) {
            allResumes
        } else {
            listOf(currentResume) + allResumes
        }
    }

    val selectedCompany = companyOptions.firstOrNull { it.id == editCompanyId }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = detail?.jobTitle ?: "Draft details",
            onBack = onBack,
            actions = {
                val current = detail
                if (current != null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (current.archivedAt != null) {
                            StripeOutlineButton(
                                text = if (updatingArchive) "Restoring..." else "Restore",
                                onClick = {
                                    scope.launch {
                                        updatingArchive = true
                                        try {
                                            val updated = container.workspaceRepository.setJobArchived(current.id, false)
                                            detail = updated
                                            syncFromDetail(updated)
                                            onNotify("Restored draft ${updated.jobTitle}.", false)
                                        } catch (ex: Exception) {
                                            onNotify(ex.message ?: "Unable to restore draft.", true)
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
                        StripeDangerButton(
                            text = "Delete",
                            onClick = { showDeleteConfirm = true },
                            compact = true
                        )
                    }
                }
            }
        )

        if (loading) {
            StripeLoadingState("Loading draft details...")
            return@Column
        }
        val current = detail
        if (errorMessage != null || current == null) {
            Box(modifier = Modifier.padding(16.dp)) {
                StripeErrorBanner(errorMessage ?: "Draft application not found.")
            }
            return@Column
        }

        if (!current.isDraft) {
            Box(modifier = Modifier.padding(16.dp)) {
                StripeCard(
                    backgroundColor = JobboardTokens.MediumBg,
                    borderColor = JobboardTokens.MediumBorder
                ) {
                    Text(
                        text = "This draft has already been moved to Applications.",
                        color = JobboardTokens.MediumText,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp
                    )
                    Spacer(Modifier.height(10.dp))
                    StripePrimaryButton(
                        text = "View application ›",
                        compact = true,
                        onClick = { onOpenLiveJob(current.id) }
                    )
                }
            }
            return@Column
        }

        val isMuse = current.source.equals("muse", ignoreCase = true)
        val canPromote = current.resume != null && current.archivedAt == null
        val effectiveTab = if (current.archivedAt != null) DraftDetailTab.VIEW else activeTab

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            StripeCard {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    StripeBadge(
                        text = "Draft",
                        background = JobboardTokens.MediumBg,
                        foreground = JobboardTokens.MediumText,
                        border = JobboardTokens.MediumBorder
                    )
                    StripeBadge(
                        text = if (isMuse) "Muse" else "Web",
                        background = if (isMuse) JobboardTokens.IndigoSoft else JobboardTokens.SurfaceTint,
                        foreground = if (isMuse) JobboardTokens.Indigo else JobboardTokens.Slate,
                        border = if (isMuse) JobboardTokens.IndigoBorder else JobboardTokens.Border
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(current.jobTitle, style = MaterialTheme.typography.headlineSmall)
                Spacer(Modifier.height(4.dp))
                Text(
                    text = buildString {
                        append("${current.company.name} • Updated ${current.updatedAt.take(10)}")
                        if (!current.externalRef.isNullOrBlank()) append(" • Ref ${current.externalRef}")
                        if (current.archivedAt != null) append(" • Archived ${current.archivedAt.take(10)}")
                    },
                    style = MaterialTheme.typography.bodySmall
                )
            }

            StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                if (current.resume != null) {
                    StripeBadge(
                        text = "Resume attached: ${current.resume.title} (v${current.resume.version})",
                        background = JobboardTokens.EasyBg,
                        foreground = JobboardTokens.EasyText,
                        border = JobboardTokens.EasyBorder
                    )
                } else {
                    StripeBadge(
                        text = "Resume missing — required to move",
                        background = JobboardTokens.UnreadPillBg,
                        foreground = JobboardTokens.UnreadPillFg,
                        border = JobboardTokens.UnreadPillBorder
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = when {
                        current.archivedAt != null -> "Restore this archived draft before editing or moving it to Applications."
                        current.resume != null -> "Review the details below before moving this draft to Applications."
                        else -> "Attach a Drive resume in the Edit tab before moving this draft to Applications."
                    },
                    style = MaterialTheme.typography.bodySmall
                )
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (current.resume == null && current.archivedAt == null && effectiveTab == DraftDetailTab.VIEW) {
                        StripeOutlineButton(
                            text = "Attach resume",
                            onClick = { activeTab = DraftDetailTab.EDIT },
                            compact = true
                        )
                    }
                    StripePrimaryButton(
                        text = "Move to Jobs ›",
                        enabled = canPromote,
                        compact = true,
                        onClick = {
                            promoteStatus = if (current.status == ApplicationStatus.SAVED) ApplicationStatus.APPLIED else current.status
                            promoteAppliedAt = current.appliedAt
                            showPromoteDialog = true
                        }
                    )
                }
            }

            if (current.archivedAt == null) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.fillMaxWidth()) {
                        DraftDetailTab.entries.forEach { tab ->
                            val selected = effectiveTab == tab
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { activeTab = tab }
                                    .padding(vertical = 10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text(
                                    text = tab.label,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (selected) JobboardTokens.Indigo else JobboardTokens.Slate
                                )
                                Spacer(Modifier.height(6.dp))
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(3.dp)
                                        .background(if (selected) JobboardTokens.Indigo else JobboardTokens.Border)
                                )
                            }
                        }
                    }
                }
            }

            if (cautiousMatches.isNotEmpty()) {
                CautionMatchesBanner(
                    heading = if (cautiousMatches.size == 1) {
                        "Caution: A linked company or HR contact has a flagged application"
                    } else {
                        "Caution: Linked company or HR contacts have ${cautiousMatches.size} flagged applications"
                    },
                    description = "Review these flagged applications before moving this draft to Applications.",
                    matches = cautiousMatches
                )
            }

            if (effectiveTab == DraftDetailTab.VIEW) {
                DraftViewContent(
                    detail = current,
                    onOpenCompany = onOpenCompany,
                    onOpenHr = onOpenHr,
                    onOpenUrl = { url ->
                        if (!SafeUrlLauncher.openExternal(context, url)) {
                            onNotify("Unable to open link safely.", true)
                        }
                    }
                )
            } else {
                StripeCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("1. Job details", style = MaterialTheme.typography.titleMedium)
                        StripeTextField("Job Title", editTitle, { editTitle = it }, required = true)
                        StripeTextField("Job Posting URL", editUrl, { editUrl = it }, placeholder = "https://...")
                        StripeSelectField(
                            label = "Intended Status",
                            selectedLabel = editStatus.displayLabel,
                            options = ApplicationStatus.entries.map { it.apiValue to it.displayLabel },
                            onSelect = { editStatus = ApplicationStatus.fromApi(it) }
                        )
                        StripeTextField("Draft Date", editAppliedAt, { editAppliedAt = it }, placeholder = "YYYY-MM-DD")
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
                                label = "Job Location",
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
                        StripeTextField("External Reference", editExternalRef, { editExternalRef = it })
                        StripeTextField(
                            label = "Notes",
                            value = editNotes,
                            onValueChange = { editNotes = it },
                            singleLine = false,
                            minLines = 3
                        )
                    }
                }

                StripeCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("2. Company & website", style = MaterialTheme.typography.titleMedium)
                            StripeOutlineButton("+ Website", onClick = { showAddWebsite = true }, compact = true)
                        }
                        StripeSelectField(
                            label = "Company",
                            selectedLabel = selectedCompany?.name ?: current.company.name,
                            options = companyOptions.map { it.id to it.name },
                            onSelect = { nextId ->
                                if (nextId != editCompanyId) {
                                    editCompanyId = nextId
                                    val nextCompany = companyOptions.firstOrNull { it.id == nextId }
                                    editWebsiteId = nextCompany?.websites?.firstOrNull()?.id.orEmpty()
                                }
                            }
                        )
                        StripeSelectField(
                            label = "Company Website",
                            selectedLabel = selectedCompany?.websites?.firstOrNull { it.id == editWebsiteId }?.let {
                                "${it.label}: ${Validators.formatHostPath(it.url)}"
                            } ?: "No specific website",
                            options = listOf("" to "No specific website") + (selectedCompany?.websites.orEmpty()).map {
                                it.id to "${it.label}: ${it.url}"
                            },
                            onSelect = { editWebsiteId = it }
                        )
                    }
                }

                StripeCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("3. HR contacts", style = MaterialTheme.typography.titleMedium)
                            StripeOutlineButton("Select HRs", onClick = { showAttachHr = true }, compact = true)
                        }
                        val selectedHrs = allHrs.filter { it.id in editHrIds }
                        if (selectedHrs.isEmpty()) {
                            Text("No HR contacts selected.", style = MaterialTheme.typography.bodySmall)
                        } else {
                            selectedHrs.forEach { hr ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                                        .background(JobboardTokens.SurfaceTint)
                                        .padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(hr.fullName, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = JobboardTokens.Navy)
                                        Text(hr.roleTitle ?: hr.email ?: "HR Contact", style = MaterialTheme.typography.bodySmall)
                                    }
                                    StripeLinkTextButton(
                                        text = "Remove",
                                        color = JobboardTokens.Danger,
                                        onClick = { editHrIds = editHrIds - hr.id }
                                    )
                                }
                            }
                        }
                    }
                }

                StripeCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("4. Resume (Google Drive)", style = MaterialTheme.typography.titleMedium)
                            StripeOutlineButton("+ New resume", onClick = { showAddResume = true }, compact = true)
                        }
                        StripeSelectField(
                            label = "Saved Drive Resumes",
                            selectedLabel = resumeOptions.firstOrNull { it.id == editResumeId }?.let {
                                "${it.title} (v${it.version})"
                            } ?: "None attached",
                            options = listOf("" to "None attached") + resumeOptions.map {
                                it.id to "${it.title} (v${it.version} • ${it.fileName})"
                            },
                            onSelect = { editResumeId = it }
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StripeOutlineButton(
                        text = "Cancel",
                        enabled = !savingEdit,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            syncFromDetail(current)
                            activeTab = DraftDetailTab.VIEW
                        }
                    )
                    StripePrimaryButton(
                        text = "Save draft",
                        busy = savingEdit,
                        modifier = Modifier.weight(1f),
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
                                    val updated = container.workspaceRepository.updateDraft(
                                        current.id,
                                        UpdateDraftJobApplicationInputDto(
                                            jobTitle = editTitle.trim(),
                                            jobUrl = editUrl.trim(),
                                            status = editStatus.apiValue,
                                            appliedAt = editAppliedAt.trim().ifEmpty { null },
                                            workMode = editWorkMode,
                                            salaryRange = editSalary.trim(),
                                            location = editLocation.trim(),
                                            notes = editNotes.trim(),
                                            externalRef = editExternalRef.trim(),
                                            companyId = editCompanyId.ifEmpty { null },
                                            websiteId = editWebsiteId,
                                            hrContactIds = editHrIds.toList(),
                                            resumeId = editResumeId
                                        )
                                    )
                                    detail = updated
                                    syncFromDetail(updated)
                                    activeTab = DraftDetailTab.VIEW
                                    onRefreshShared()
                                    onNotify("Saved draft changes for ${updated.jobTitle}.", false)
                                } catch (ex: Exception) {
                                    onNotify(ex.message ?: "Unable to save draft changes.", true)
                                } finally {
                                    savingEdit = false
                                }
                            }
                        }
                    )
                }
            }
        }
    }

    val current = detail
    if (showAttachHr && current != null) {
        HrMultiSelectDialog(
            hrs = allHrs,
            initialSelected = editHrIds,
            prioritizeCompanyId = editCompanyId.ifEmpty { current.company.id },
            onDismiss = { showAttachHr = false },
            onCreateNewHr = {
                showAttachHr = false
                showCreateHr = true
            },
            onSave = { selected ->
                editHrIds = selected
                showAttachHr = false
            }
        )
    }

    if (showCreateHr && current != null) {
        HrFormDialog(
            container = container,
            companies = companyOptions,
            defaultCompanyId = editCompanyId.ifEmpty { current.company.id },
            editingHr = null,
            onDismiss = { showCreateHr = false },
            onSaved = { created ->
                editHrIds = editHrIds + created.id
                onRefreshShared()
                showCreateHr = false
            },
            onNotify = onNotify
        )
    }

    if (showAddWebsite && current != null) {
        WebsiteFormDialog(
            container = container,
            companyId = editCompanyId.ifEmpty { current.company.id },
            onDismiss = { showAddWebsite = false },
            onSaved = {
                scope.launch {
                    val refreshed = container.workspaceRepository.fetchJobDetail(current.id)
                    detail = refreshed
                    onRefreshShared()
                    showAddWebsite = false
                }
            },
            onNotify = onNotify
        )
    }

    if (showAddResume) {
        ResumeFormDialog(
            container = container,
            onDismiss = { showAddResume = false },
            onSaved = { created ->
                editResumeId = created.id
                onRefreshShared()
                showAddResume = false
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

    if (showPromoteDialog && current != null) {
        StripeModalDialog(
            title = "Move draft to Applications",
            onDismiss = { if (!promoting) showPromoteDialog = false }
        ) {
            Text(
                text = "Confirm initial status and applied date for ${current.jobTitle} at ${current.company.name}.",
                style = MaterialTheme.typography.bodySmall
            )
            StripeSelectField(
                label = "Status in Applications",
                selectedLabel = promoteStatus.displayLabel,
                options = ApplicationStatus.entries.map { it.apiValue to it.displayLabel },
                onSelect = { promoteStatus = ApplicationStatus.fromApi(it) }
            )
            StripeTextField(
                label = "Applied Date",
                value = promoteAppliedAt,
                onValueChange = { promoteAppliedAt = it },
                placeholder = "YYYY-MM-DD",
                required = true
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
            ) {
                StripeOutlineButton("Cancel", onClick = { showPromoteDialog = false }, enabled = !promoting, compact = true)
                StripePrimaryButton(
                    text = "Confirm & move ›",
                    busy = promoting,
                    compact = true,
                    onClick = {
                        scope.launch {
                            promoting = true
                            try {
                                val promoted = container.workspaceRepository.promoteDraft(
                                    current.id,
                                    PromoteDraftJobApplicationInputDto(
                                        status = promoteStatus.apiValue,
                                        appliedAt = promoteAppliedAt.trim().ifEmpty { null }
                                    )
                                )
                                showPromoteDialog = false
                                onRefreshShared()
                                onNotify("Moved ${promoted.jobTitle} to Applications.", false)
                                onOpenLiveJob(promoted.id)
                            } catch (ex: Exception) {
                                onNotify(ex.message ?: "Unable to move draft.", true)
                            } finally {
                                promoting = false
                            }
                        }
                    }
                )
            }
        }
    }

    if (showArchiveConfirm && current != null) {
        ConfirmActionDialog(
            title = "Archive draft?",
            description = "Remove ${current.jobTitle} from active drafts? You can restore it anytime from Archived drafts.",
            confirmLabel = "Archive",
            busy = updatingArchive,
            onDismiss = { showArchiveConfirm = false },
            onConfirm = {
                scope.launch {
                    updatingArchive = true
                    try {
                        val updated = container.workspaceRepository.setJobArchived(current.id, true)
                        detail = updated
                        syncFromDetail(updated)
                        activeTab = DraftDetailTab.VIEW
                        showArchiveConfirm = false
                        onNotify("Archived draft ${current.jobTitle}.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to archive draft.", true)
                    } finally {
                        updatingArchive = false
                    }
                }
            }
        )
    }

    if (showDeleteConfirm && current != null) {
        ConfirmActionDialog(
            title = "Delete draft permanently?",
            description = "This permanently deletes ${current.jobTitle} from drafts. Company records, HR contacts, and Drive resumes will be kept.",
            confirmLabel = "Delete",
            busy = deletingDraft,
            isDanger = true,
            onDismiss = { showDeleteConfirm = false },
            onConfirm = {
                scope.launch {
                    deletingDraft = true
                    try {
                        container.workspaceRepository.deleteDraft(current.id)
                        showDeleteConfirm = false
                        onRefreshShared()
                        onNotify("Deleted draft ${current.jobTitle}.", false)
                        onBack()
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to delete draft.", true)
                    } finally {
                        deletingDraft = false
                    }
                }
            }
        )
    }
}

@Composable
private fun DraftViewContent(
    detail: JobApplicationDetail,
    onOpenCompany: (String) -> Unit,
    onOpenHr: (String) -> Unit,
    onOpenUrl: (String) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StripeCard {
            Text("Role overview", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(10.dp))
            DetailGridCard {
                DetailGridRow(
                    leftLabel = "Intended Status",
                    leftContent = { StatusBadge(detail.status) },
                    rightLabel = "Draft Date",
                    rightContent = { GridValueText(detail.appliedAt, tabular = true) }
                )
                HorizontalDivider(color = JobboardTokens.Border)
                DetailGridRow(
                    leftLabel = "Work Mode",
                    leftContent = { GridValueText(detail.workMode ?: "—") },
                    rightLabel = "Salary Range",
                    rightContent = { GridValueText(detail.salaryRange ?: "—") }
                )
                HorizontalDivider(color = JobboardTokens.Border)
                DetailGridRow(
                    leftLabel = "Job Location",
                    leftContent = { GridValueText(detail.location ?: "—") },
                    rightLabel = "Job URL",
                    rightContent = {
                        if (!detail.jobUrl.isNullOrBlank()) {
                            StripeLinkTextButton(
                                text = "Job Link ↗",
                                onClick = { onOpenUrl(detail.jobUrl) },
                                modifier = Modifier.padding(0.dp)
                            )
                        } else {
                            GridValueText("—")
                        }
                    }
                )
                if (!detail.externalRef.isNullOrBlank()) {
                    HorizontalDivider(color = JobboardTokens.Border)
                    Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("External Ref", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                        GridValueText(detail.externalRef)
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
                Text("Company & websites", style = MaterialTheme.typography.titleMedium)
                StripeLinkTextButton("View ›", onClick = { onOpenCompany(detail.company.id) })
            }
            Spacer(Modifier.height(10.dp))
            val primarySite = detail.selectedWebsite ?: detail.company.websites.firstOrNull { it.isPrimary } ?: detail.company.websites.firstOrNull()
            DetailGridCard {
                DetailGridRow(
                    leftLabel = "Company",
                    leftContent = {
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            GridValueText(detail.company.name, emphasize = true)
                            if (detail.company.cautiousApplicationCount > 0) {
                                CautionBadge(count = detail.company.cautiousApplicationCount)
                            }
                        }
                    },
                    rightLabel = "Industry",
                    rightContent = { GridValueText(detail.company.industry ?: "—") }
                )
                HorizontalDivider(color = JobboardTokens.Border)
                DetailGridRow(
                    leftLabel = "HQ Location",
                    leftContent = { GridValueText(detail.company.location ?: "—") },
                    rightLabel = "Website",
                    rightContent = {
                        if (primarySite != null) {
                            StripeLinkTextButton(
                                text = "${Validators.formatHostPath(primarySite.url).take(22)} ↗",
                                onClick = { onOpenUrl(primarySite.url) },
                                modifier = Modifier.padding(0.dp)
                            )
                        } else {
                            GridValueText("—")
                        }
                    }
                )
                if (detail.company.websites.size > 1) {
                    HorizontalDivider(color = JobboardTokens.Border)
                    Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("All Websites", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                        detail.company.websites.forEach { site ->
                            StripeTagChip(
                                label = "${site.label}: ${Validators.formatHostPath(site.url)} ↗",
                                onClick = { onOpenUrl(site.url) }
                            )
                        }
                    }
                }
                if (!detail.company.notes.isNullOrBlank()) {
                    HorizontalDivider(color = JobboardTokens.Border)
                    Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Notes", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                        GridValueText(detail.company.notes)
                    }
                }
            }
        }

        StripeCard {
            Text("HR contacts", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            if (detail.hrContacts.isEmpty()) {
                Text("No HR contacts linked yet.", style = MaterialTheme.typography.bodySmall)
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    detail.hrContacts.forEach { hr ->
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
                                if (!hr.notes.isNullOrBlank()) add(hr.notes)
                            },
                            actions = {
                                if (!hr.linkedinUrl.isNullOrBlank()) {
                                    RecordActionLink("LinkedIn ↗", onClick = { onOpenUrl(hr.linkedinUrl) })
                                }
                                RecordActionLink("Details ›", color = JobboardTokens.Navy, onClick = { onOpenHr(hr.id) })
                            }
                        )
                    }
                }
            }
        }

        StripeCard {
            Text("Resume (Google Drive)", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            val resume = detail.resume
            if (resume == null) {
                StripeBadge(
                    text = "Missing — required",
                    background = JobboardTokens.UnreadPillBg,
                    foreground = JobboardTokens.UnreadPillFg,
                    border = JobboardTokens.UnreadPillBorder
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Attach a Google Drive resume in the Edit tab before moving this draft to Applications.",
                    style = MaterialTheme.typography.bodySmall
                )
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
                    onClick = { onOpenUrl(resume.driveUrl) },
                    compact = true
                )
            }
        }

        StripeCard {
            Text("Notes", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            if (!detail.notes.isNullOrBlank()) {
                Text(
                    text = detail.notes,
                    fontSize = 13.sp,
                    lineHeight = 19.sp,
                    color = JobboardTokens.Navy
                )
            } else {
                Text("No notes added yet.", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
