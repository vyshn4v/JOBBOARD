package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.data.dto.*
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

@Composable
fun LogApplicationScreen(
    container: AppContainer,
    companies: List<Company>,
    hrs: List<HrContact>,
    resumes: List<Resume>,
    onBack: () -> Unit,
    onCreated: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var jobTitle by remember { mutableStateOf("") }
    var jobUrl by remember { mutableStateOf("") }
    var status by remember { mutableStateOf(ApplicationStatus.APPLIED) }
    var appliedAt by remember { mutableStateOf(LocalDate.now().toString()) }
    var workMode by remember { mutableStateOf("Remote") }
    var salaryRange by remember { mutableStateOf("") }
    var location by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }

    var createNewCompany by remember { mutableStateOf(companies.isEmpty()) }
    var selectedCompanyId by remember { mutableStateOf(companies.firstOrNull()?.id.orEmpty()) }
    var newCompanyName by remember { mutableStateOf("") }
    var newCompanyIndustry by remember { mutableStateOf("") }
    var newCompanyLocation by remember { mutableStateOf("") }
    var newCompanyWebsite by remember { mutableStateOf("") }
    var selectedWebsiteId by remember { mutableStateOf("") }
    var extraWebsiteUrl by remember { mutableStateOf("") }

    var selectedHrIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var showHrPicker by remember { mutableStateOf(false) }
    var showInlineHrCreate by remember { mutableStateOf(false) }

    var resumeMode by remember { mutableStateOf("existing") }
    var selectedResumeId by remember { mutableStateOf(resumes.firstOrNull()?.id.orEmpty()) }
    var newResumeTitle by remember { mutableStateOf("") }
    var newResumeDriveUrl by remember { mutableStateOf("") }
    var showUploadModal by remember { mutableStateOf(false) }
    var showLocationPicker by remember { mutableStateOf(false) }

    var errorText by remember { mutableStateOf<String?>(null) }
    var submitting by remember { mutableStateOf(false) }
    var cautiousMatches by remember { mutableStateOf<List<CautiousApplicationMatch>>(emptyList()) }
    var cautionLookupError by remember { mutableStateOf<String?>(null) }

    val selectedCompany = companies.firstOrNull { it.id == selectedCompanyId }

    LaunchedEffect(createNewCompany, selectedCompanyId, newCompanyName, selectedHrIds) {
        val companyIdQuery = if (!createNewCompany) selectedCompanyId.ifBlank { null } else null
        val companyNameQuery = if (createNewCompany) newCompanyName.trim().ifBlank { null } else null
        val hrQuery = selectedHrIds.toList()
        if (companyIdQuery == null && companyNameQuery == null && hrQuery.isEmpty()) {
            cautiousMatches = emptyList()
            cautionLookupError = null
            return@LaunchedEffect
        }
        delay(220L)
        try {
            cautiousMatches = container.workspaceRepository.fetchCautiousMatches(
                companyId = companyIdQuery,
                companyName = companyNameQuery,
                hrIds = hrQuery
            )
            cautionLookupError = null
        } catch (ex: Exception) {
            cautiousMatches = emptyList()
            cautionLookupError = ex.message ?: "Could not check caution history."
        }
    }

    val companyCautionMatches = remember(cautiousMatches) {
        cautiousMatches.filter { it.matchedCompany }
    }
    val hrOnlyCautionMatches = remember(cautiousMatches) {
        cautiousMatches.filter { !it.matchedCompany && it.matchedHrIds.isNotEmpty() }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(title = "Log application", onBack = onBack)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (errorText != null) {
                StripeErrorBanner(errorText.orEmpty())
            }

            StripeCard {
                Text("Role details", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    StripeTextField("Job Title", jobTitle, { jobTitle = it }, placeholder = "Senior Frontend Engineer", required = true)
                    StripeTextField("Job URL", jobUrl, { jobUrl = it }, placeholder = "https://...")
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeSelectField(
                            label = "Status",
                            selectedLabel = status.displayLabel,
                            options = ApplicationStatus.entries.map { it.apiValue to it.displayLabel },
                            onSelect = { status = ApplicationStatus.fromApi(it) },
                            modifier = Modifier.weight(1f)
                        )
                        StripeSelectField(
                            label = "Work Mode",
                            selectedLabel = workMode.ifEmpty { "Unspecified" },
                            options = listOf("" to "Unspecified") + WORK_MODES.map { it to it },
                            onSelect = { workMode = it },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeTextField("Applied Date", appliedAt, { appliedAt = it }, placeholder = "YYYY-MM-DD", modifier = Modifier.weight(1f))
                        StripeTextField("Salary Range", salaryRange, { salaryRange = it }, placeholder = "Optional", modifier = Modifier.weight(1f))
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        StripeTextField("Location", location, { location = it }, placeholder = "City, State, Country", modifier = Modifier.weight(1f))
                        StripeOutlineButton("Pick", onClick = { showLocationPicker = true }, compact = true)
                    }
                    StripeTextField("Notes", notes, { notes = it }, singleLine = false, minLines = 2)
                }
            }

            StripeCard {
                Text("Company & website", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ModeTabButton("Existing company", !createNewCompany, Modifier.weight(1f)) { createNewCompany = false }
                    ModeTabButton("New company", createNewCompany, Modifier.weight(1f)) { createNewCompany = true }
                }
                Spacer(Modifier.height(10.dp))
                if (!createNewCompany) {
                    StripeSelectField(
                        label = "Company",
                        selectedLabel = selectedCompany?.name ?: "Select a company",
                        options = companies.map { it.id to it.name },
                        onSelect = {
                            selectedCompanyId = it
                            selectedWebsiteId = ""
                        }
                    )
                    if (selectedCompany != null && selectedCompany.websites.isNotEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        StripeSelectField(
                            label = "Company Website",
                            selectedLabel = selectedCompany.websites.firstOrNull { it.id == selectedWebsiteId }?.url ?: "Auto / primary",
                            options = listOf("" to "Auto / primary") + selectedCompany.websites.map { it.id to "${it.label}: ${it.url}" },
                            onSelect = { selectedWebsiteId = it }
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    StripeTextField("Or add new website URL", extraWebsiteUrl, { extraWebsiteUrl = it }, placeholder = "https://...")
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        StripeTextField("Company Name", newCompanyName, { newCompanyName = it }, required = true)
                        StripeTextField("Industry", newCompanyIndustry, { newCompanyIndustry = it })
                        StripeTextField("Location", newCompanyLocation, { newCompanyLocation = it })
                        StripeTextField("Website URL", newCompanyWebsite, { newCompanyWebsite = it }, placeholder = "https://...")
                    }
                }
                if (cautionLookupError != null) {
                    Spacer(Modifier.height(10.dp))
                    StripeErrorBanner("Could not check caution history: $cautionLookupError")
                }
                if (companyCautionMatches.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    CautionMatchesBanner(
                        heading = if (companyCautionMatches.size == 1) {
                            "Caution: You previously flagged an application at this company"
                        } else {
                            "Caution: You previously flagged ${companyCautionMatches.size} applications at this company"
                        },
                        description = "Review these previous notes before logging another application here.",
                        matches = companyCautionMatches
                    )
                }
            }

            StripeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("HR contacts (${selectedHrIds.size})", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StripeOutlineButton("Select", onClick = { showHrPicker = true }, compact = true)
                        StripeOutlineButton("+ New HR", onClick = { showInlineHrCreate = true }, compact = true)
                    }
                }
                if (selectedHrIds.isNotEmpty()) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = hrs.filter { it.id in selectedHrIds }.joinToString(", ") { it.fullName },
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                if (hrOnlyCautionMatches.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    CautionMatchesBanner(
                        heading = if (hrOnlyCautionMatches.size == 1) {
                            "Caution: A selected HR contact is linked to a flagged application"
                        } else {
                            "Caution: Selected HR contacts are linked to ${hrOnlyCautionMatches.size} flagged applications"
                        },
                        description = "Review these flagged interactions before submitting.",
                        matches = hrOnlyCautionMatches
                    )
                }
            }

            StripeCard {
                Text("Resume (Google Drive)", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    ModeTabButton("Saved", resumeMode == "existing", Modifier.weight(1f)) { resumeMode = "existing" }
                    ModeTabButton("Drive URL", resumeMode == "url", Modifier.weight(1f)) { resumeMode = "url" }
                    ModeTabButton("Upload", resumeMode == "upload", Modifier.weight(1f)) { showUploadModal = true }
                }
                Spacer(Modifier.height(10.dp))
                when (resumeMode) {
                    "existing" -> {
                        StripeSelectField(
                            label = "Select resume",
                            selectedLabel = resumes.firstOrNull { it.id == selectedResumeId }?.let { "${it.title} (v${it.version})" } ?: "No resume attached",
                            options = listOf("" to "No resume attached") + resumes.map { it.id to "${it.title} (v${it.version} • ${it.fileName})" },
                            onSelect = { selectedResumeId = it }
                        )
                    }
                    "url" -> {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            StripeTextField("Resume Title", newResumeTitle, { newResumeTitle = it }, placeholder = "Backend Resume")
                            StripeTextField("Google Drive URL", newResumeDriveUrl, { newResumeDriveUrl = it }, placeholder = "https://drive.google.com/...")
                        }
                    }
                }
            }

            if (cautiousMatches.isNotEmpty()) {
                StripeCard(
                    backgroundColor = JobboardTokens.WarningSoft,
                    borderColor = JobboardTokens.WarningBorder,
                    padding = 10.dp
                ) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        CautionBadge(count = cautiousMatches.size)
                        Text(
                            text = "Reminder: prior flagged history matches this company or HR.",
                            color = JobboardTokens.WarningStrong,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            StripePrimaryButton(
                text = "Save application ›",
                busy = submitting,
                modifier = Modifier.fillMaxWidth(),
                onClick = {
                    val trimmedTitle = jobTitle.trim()
                    if (trimmedTitle.isEmpty()) {
                        errorText = "Job title is required."
                        return@StripePrimaryButton
                    }
                    if (jobUrl.isNotBlank() && !Validators.isValidHttpUrl(jobUrl)) {
                        errorText = "Enter a valid http(s) Job URL."
                        return@StripePrimaryButton
                    }
                    if (createNewCompany && newCompanyName.isBlank()) {
                        errorText = "Company name is required."
                        return@StripePrimaryButton
                    }
                    if (!createNewCompany && selectedCompanyId.isBlank()) {
                        errorText = "Select an existing company or create a new one."
                        return@StripePrimaryButton
                    }
                    if (extraWebsiteUrl.isNotBlank() && !Validators.isValidHttpUrl(extraWebsiteUrl)) {
                        errorText = "Enter a valid http(s) website URL."
                        return@StripePrimaryButton
                    }
                    if (newCompanyWebsite.isNotBlank() && !Validators.isValidHttpUrl(newCompanyWebsite)) {
                        errorText = "Enter a valid http(s) company website URL."
                        return@StripePrimaryButton
                    }
                    if (resumeMode == "url" && newResumeDriveUrl.isNotBlank() && !Validators.isValidHttpUrl(newResumeDriveUrl)) {
                        errorText = "Enter a valid Google Drive URL."
                        return@StripePrimaryButton
                    }
                    errorText = null
                    scope.launch {
                        submitting = true
                        try {
                            val input = CreateJobApplicationInputDto(
                                jobTitle = trimmedTitle,
                                jobUrl = jobUrl.trim().ifEmpty { null },
                                status = status.apiValue,
                                appliedAt = appliedAt.trim().ifEmpty { null },
                                workMode = workMode.ifEmpty { null },
                                salaryRange = salaryRange.trim().ifEmpty { null },
                                location = location.trim().ifEmpty { null },
                                notes = notes.trim().ifEmpty { null },
                                companyId = if (!createNewCompany) selectedCompanyId else null,
                                newCompany = if (createNewCompany) {
                                    CreateCompanyInputDto(
                                        name = newCompanyName.trim(),
                                        industry = newCompanyIndustry.trim().ifEmpty { null },
                                        location = newCompanyLocation.trim().ifEmpty { null },
                                        websiteUrl = newCompanyWebsite.trim().ifEmpty { null }
                                    )
                                } else {
                                    null
                                },
                                websiteId = if (!createNewCompany) selectedWebsiteId.ifEmpty { null } else null,
                                newWebsiteUrl = if (!createNewCompany) extraWebsiteUrl.trim().ifEmpty { null } else null,
                                hrContactIds = selectedHrIds.takeIf { it.isNotEmpty() }?.toList(),
                                resumeId = if (resumeMode == "existing") selectedResumeId.ifEmpty { null } else null,
                                newResume = if (resumeMode == "url" && newResumeDriveUrl.isNotBlank()) {
                                    CreateResumeInputDto(
                                        title = newResumeTitle.trim().ifEmpty { "Resume" },
                                        driveUrl = newResumeDriveUrl.trim()
                                    )
                                } else {
                                    null
                                }
                            )
                            val created = container.workspaceRepository.createJob(input)
                            onRefreshShared()
                            onNotify("Logged application for ${created.jobTitle}.", false)
                            onCreated(created.id)
                        } catch (ex: Exception) {
                            errorText = ex.message ?: "Unable to log application."
                        } finally {
                            submitting = false
                        }
                    }
                }
            )
            Spacer(Modifier.height(16.dp))
        }
    }

    if (showHrPicker) {
        HrMultiSelectDialog(
            hrs = hrs,
            initialSelected = selectedHrIds,
            prioritizeCompanyId = selectedCompanyId.ifEmpty { null },
            onDismiss = { showHrPicker = false },
            onCreateNewHr = {
                showHrPicker = false
                showInlineHrCreate = true
            },
            onSave = {
                selectedHrIds = it
                showHrPicker = false
            }
        )
    }

    if (showInlineHrCreate) {
        HrFormDialog(
            container = container,
            companies = companies,
            defaultCompanyId = selectedCompanyId.ifEmpty { null },
            editingHr = null,
            onDismiss = { showInlineHrCreate = false },
            onSaved = { created ->
                selectedHrIds = selectedHrIds + created.id
                onRefreshShared()
                showInlineHrCreate = false
            },
            onNotify = onNotify
        )
    }

    if (showUploadModal) {
        ResumeFormDialog(
            container = container,
            onDismiss = { showUploadModal = false },
            onSaved = { created ->
                resumeMode = "existing"
                selectedResumeId = created.id
                onRefreshShared()
                showUploadModal = false
            },
            onNotify = onNotify
        )
    }

    if (showLocationPicker) {
        LocationPickerDialog(
            container = container,
            initialLocation = location,
            onDismiss = { showLocationPicker = false },
            onSelect = {
                location = it
                showLocationPicker = false
            }
        )
    }
}

@Composable
fun ModeTabButton(
    label: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Box(
        modifier = modifier
            .heightIn(min = 38.dp)
            .background(if (selected) JobboardTokens.IndigoSoft else JobboardTokens.SurfaceTint, JobboardTokens.SharpShape)
            .border(
                width = 1.dp,
                color = if (selected) JobboardTokens.Indigo else JobboardTokens.Border,
                shape = JobboardTokens.SharpShape
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (selected) JobboardTokens.Indigo else JobboardTokens.Slate,
            maxLines = 1
        )
    }
}
