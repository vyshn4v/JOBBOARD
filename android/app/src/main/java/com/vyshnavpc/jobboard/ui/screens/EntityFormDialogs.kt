package com.vyshnavpc.jobboard.ui.screens

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.data.dto.*
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.launch

@Composable
fun CompanyFormDialog(
    container: AppContainer,
    editingCompany: Company?,
    onDismiss: () -> Unit,
    onSaved: (Company) -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var name by remember(editingCompany) { mutableStateOf(editingCompany?.name.orEmpty()) }
    var industry by remember(editingCompany) { mutableStateOf(editingCompany?.industry.orEmpty()) }
    var location by remember(editingCompany) { mutableStateOf(editingCompany?.location.orEmpty()) }
    var websiteUrl by remember { mutableStateOf("") }
    var notes by remember(editingCompany) { mutableStateOf(editingCompany?.notes.orEmpty()) }
    var errorText by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    StripeModalDialog(
        title = if (editingCompany == null) "Add company" else "Edit company",
        onDismiss = { if (!saving) onDismiss() }
    ) {
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        StripeTextField("Company Name", name, { name = it }, required = true)
        StripeTextField("Industry", industry, { industry = it })
        StripeTextField("Location", location, { location = it })
        if (editingCompany == null) {
            StripeTextField("Website URL", websiteUrl, { websiteUrl = it }, placeholder = "https://...")
        }
        StripeTextField("Notes", notes, { notes = it }, singleLine = false, minLines = 2)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !saving, compact = true)
            StripePrimaryButton(
                text = if (editingCompany == null) "Add company" else "Save changes",
                busy = saving,
                compact = true,
                onClick = {
                    if (name.isBlank()) {
                        errorText = "Company name is required."
                        return@StripePrimaryButton
                    }
                    if (editingCompany == null && websiteUrl.isNotBlank() && !Validators.isValidHttpUrl(websiteUrl)) {
                        errorText = "Enter a valid http(s) website URL."
                        return@StripePrimaryButton
                    }
                    errorText = null
                    scope.launch {
                        saving = true
                        try {
                            val saved = if (editingCompany == null) {
                                container.workspaceRepository.createCompany(
                                    CreateCompanyInputDto(
                                        name = name.trim(),
                                        industry = industry.trim().ifEmpty { null },
                                        location = location.trim().ifEmpty { null },
                                        websiteUrl = websiteUrl.trim().ifEmpty { null },
                                        notes = notes.trim().ifEmpty { null }
                                    )
                                )
                            } else {
                                container.workspaceRepository.updateCompany(
                                    editingCompany.id,
                                    UpdateCompanyInputDto(
                                        name = name.trim(),
                                        industry = industry.trim(),
                                        location = location.trim(),
                                        notes = notes.trim()
                                    )
                                )
                            }
                            onNotify(if (editingCompany == null) "Added ${saved.name}." else "Updated ${saved.name}.", false)
                            onSaved(saved)
                        } catch (ex: Exception) {
                            errorText = ex.message ?: "Unable to save company."
                        } finally {
                            saving = false
                        }
                    }
                }
            )
        }
    }
}

@Composable
fun WebsiteFormDialog(
    container: AppContainer,
    companyId: String,
    onDismiss: () -> Unit,
    onSaved: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var url by remember { mutableStateOf("") }
    var label by remember { mutableStateOf("careers") }
    var isPrimary by remember { mutableStateOf(false) }
    var errorText by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    StripeModalDialog(title = "Add website", onDismiss = { if (!saving) onDismiss() }) {
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        StripeTextField("Website URL", url, { url = it }, placeholder = "https://careers.example.com", required = true)
        StripeSelectField(
            label = "Label",
            selectedLabel = label,
            options = WEBSITE_LABELS.map { it to it },
            onSelect = { label = it }
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.clickable { isPrimary = !isPrimary }
        ) {
            Checkbox(checked = isPrimary, onCheckedChange = { isPrimary = it })
            Text("Set as primary website", style = MaterialTheme.typography.bodyMedium)
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !saving, compact = true)
            StripePrimaryButton(
                text = "Add website",
                busy = saving,
                compact = true,
                onClick = {
                    if (!Validators.isValidHttpUrl(url)) {
                        errorText = "Enter a valid http(s) URL."
                        return@StripePrimaryButton
                    }
                    scope.launch {
                        saving = true
                        try {
                            container.workspaceRepository.addCompanyWebsite(
                                companyId,
                                CreateWebsiteInputDto(url.trim(), label, isPrimary)
                            )
                            onNotify("Website added.", false)
                            onSaved()
                        } catch (ex: Exception) {
                            errorText = ex.message ?: "Unable to add website."
                        } finally {
                            saving = false
                        }
                    }
                }
            )
        }
    }
}

@Composable
fun HrFormDialog(
    container: AppContainer,
    companies: List<Company>,
    defaultCompanyId: String?,
    editingHr: HrContact?,
    onDismiss: () -> Unit,
    onSaved: (HrContact) -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var fullName by remember(editingHr) { mutableStateOf(editingHr?.fullName.orEmpty()) }
    var roleTitle by remember(editingHr) { mutableStateOf(editingHr?.roleTitle.orEmpty()) }
    var companyId by remember(editingHr, defaultCompanyId) { mutableStateOf(editingHr?.companyId ?: defaultCompanyId.orEmpty()) }
    var emailDrafts by remember(editingHr) {
        mutableStateOf(
            editingHr?.resolvedEmails?.takeIf { it.isNotEmpty() } ?: listOf("")
        )
    }
    var phoneDrafts by remember(editingHr) {
        mutableStateOf(
            editingHr?.resolvedPhones?.takeIf { it.isNotEmpty() } ?: listOf("")
        )
    }
    var linkedinUrl by remember(editingHr) { mutableStateOf(editingHr?.linkedinUrl.orEmpty()) }
    var notes by remember(editingHr) { mutableStateOf(editingHr?.notes.orEmpty()) }
    var errorText by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    StripeModalDialog(
        title = if (editingHr == null) "Add HR contact" else "Edit HR contact",
        onDismiss = { if (!saving) onDismiss() }
    ) {
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        StripeTextField("Full Name", fullName, { fullName = it }, required = true)
        StripeTextField("Role Title", roleTitle, { roleTitle = it }, placeholder = "Technical Recruiter")
        StripeSelectField(
            label = "Company",
            selectedLabel = companies.firstOrNull { it.id == companyId }?.name ?: "Unassigned",
            options = listOf("" to "Unassigned") + companies.map { it.id to it.name },
            onSelect = { companyId = it }
        )
        MultiValueEditorSection(
            heading = "Emails",
            itemLabel = "Email",
            addLabel = "+ Add email",
            placeholder = "recruiter@company.com",
            values = emailDrafts,
            onChange = { emailDrafts = it }
        )
        MultiValueEditorSection(
            heading = "Phones",
            itemLabel = "Phone",
            addLabel = "+ Add phone",
            placeholder = "+91 98765 43210",
            values = phoneDrafts,
            onChange = { phoneDrafts = it }
        )
        StripeTextField("LinkedIn URL", linkedinUrl, { linkedinUrl = it }, placeholder = "https://linkedin.com/in/...")
        StripeTextField("Notes", notes, { notes = it }, singleLine = false, minLines = 2)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !saving, compact = true)
            StripePrimaryButton(
                text = if (editingHr == null) "Add contact" else "Save changes",
                busy = saving,
                compact = true,
                onClick = {
                    if (fullName.isBlank()) {
                        errorText = "Full name is required."
                        return@StripePrimaryButton
                    }
                    if (linkedinUrl.isNotBlank() && !Validators.isValidHttpUrl(linkedinUrl)) {
                        errorText = "Enter a valid LinkedIn http(s) URL."
                        return@StripePrimaryButton
                    }
                    val cleanedEmails = emailDrafts.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
                    val cleanedPhones = phoneDrafts.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
                    errorText = null
                    scope.launch {
                        saving = true
                        try {
                            val saved = if (editingHr == null) {
                                container.workspaceRepository.createHr(
                                    CreateHrContactInputDto(
                                        companyId = companyId.ifEmpty { null },
                                        fullName = fullName.trim(),
                                        email = cleanedEmails.firstOrNull(),
                                        emails = cleanedEmails,
                                        phone = cleanedPhones.firstOrNull(),
                                        phones = cleanedPhones,
                                        linkedinUrl = linkedinUrl.trim().ifEmpty { null },
                                        roleTitle = roleTitle.trim().ifEmpty { null },
                                        notes = notes.trim().ifEmpty { null }
                                    )
                                )
                            } else {
                                container.workspaceRepository.updateHr(
                                    editingHr.id,
                                    UpdateHrContactInputDto(
                                        companyId = companyId,
                                        fullName = fullName.trim(),
                                        email = cleanedEmails.firstOrNull() ?: "",
                                        emails = cleanedEmails,
                                        phone = cleanedPhones.firstOrNull() ?: "",
                                        phones = cleanedPhones,
                                        linkedinUrl = linkedinUrl.trim(),
                                        roleTitle = roleTitle.trim(),
                                        notes = notes.trim()
                                    )
                                )
                            }
                            onNotify(if (editingHr == null) "Added ${saved.fullName}." else "Updated ${saved.fullName}.", false)
                            onSaved(saved)
                        } catch (ex: Exception) {
                            errorText = ex.message ?: "Unable to save HR contact."
                        } finally {
                            saving = false
                        }
                    }
                }
            )
        }
    }
}

@Composable
private fun MultiValueEditorSection(
    heading: String,
    itemLabel: String,
    addLabel: String,
    placeholder: String,
    values: List<String>,
    onChange: (List<String>) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(heading, style = MaterialTheme.typography.labelMedium, color = JobboardTokens.Slate)
            StripeLinkTextButton(
                text = addLabel,
                onClick = { onChange(values + "") }
            )
        }
        values.forEachIndexed { index, value ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                StripeTextField(
                    label = if (values.size == 1) itemLabel else "$itemLabel ${index + 1}",
                    value = value,
                    onValueChange = { next ->
                        onChange(values.toMutableList().also { it[index] = next })
                    },
                    placeholder = placeholder,
                    modifier = Modifier.weight(1f)
                )
                if (values.size > 1) {
                    StripeOutlineButton(
                        text = "Remove",
                        compact = true,
                        onClick = {
                            onChange(values.filterIndexed { i, _ -> i != index })
                        }
                    )
                }
            }
        }
    }
}

@Composable
fun HrMultiSelectDialog(
    hrs: List<HrContact>,
    initialSelected: Set<String>,
    prioritizeCompanyId: String?,
    onDismiss: () -> Unit,
    onCreateNewHr: () -> Unit,
    onSave: (Set<String>) -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedIds by remember(initialSelected) { mutableStateOf(initialSelected) }

    val sortedFiltered = remember(hrs, searchQuery, prioritizeCompanyId) {
        val q = searchQuery.trim().lowercase()
        hrs.filter { hr ->
            q.isEmpty() || buildList {
                add(hr.fullName)
                add(hr.roleTitle.orEmpty())
                addAll(hr.allCompanies().map { it.name })
                addAll(hr.resolvedEmails)
                addAll(hr.resolvedPhones)
            }.joinToString(" ").lowercase().contains(q)
        }.sortedWith(
            compareByDescending<HrContact> { prioritizeCompanyId != null && it.isLinkedToCompany(prioritizeCompanyId) }
                .thenBy { it.fullName.lowercase() }
        )
    }

    StripeModalDialog(title = "Select HR contacts", onDismiss = onDismiss) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("${selectedIds.size} selected", style = MaterialTheme.typography.bodySmall)
            StripeOutlineButton("+ New HR", onClick = onCreateNewHr, compact = true)
        }
        StripeSearchField(searchQuery, { searchQuery = it }, "Filter HR contacts")
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 260.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            if (sortedFiltered.isEmpty()) {
                Text("No matching HR contacts.", style = MaterialTheme.typography.bodySmall)
            } else {
                sortedFiltered.forEach { hr ->
                    val checked = hr.id in selectedIds
                    val isCompanyMatch = prioritizeCompanyId != null && hr.isLinkedToCompany(prioritizeCompanyId)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(if (isCompanyMatch) JobboardTokens.IndigoSoft else JobboardTokens.Bg, JobboardTokens.SharpShape)
                            .border(
                                1.dp,
                                if (isCompanyMatch) JobboardTokens.Indigo else JobboardTokens.Border,
                                JobboardTokens.SharpShape
                            )
                            .clickable {
                                selectedIds = if (checked) selectedIds - hr.id else selectedIds + hr.id
                            }
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(
                            checked = checked,
                            onCheckedChange = {
                                selectedIds = if (it) selectedIds + hr.id else selectedIds - hr.id
                            }
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(hr.fullName, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = JobboardTokens.Navy)
                                if (hr.cautiousApplicationCount > 0) {
                                    CautionBadge(count = hr.cautiousApplicationCount)
                                }
                            }
                            Text(
                                text = listOfNotNull(
                                    hr.roleTitle,
                                    hr.allCompanies().joinToString(", ") { it.name }.ifEmpty { null },
                                    hr.resolvedEmails.firstOrNull()
                                ).joinToString(" • ").ifEmpty { "HR Contact" },
                                fontSize = 12.sp,
                                color = JobboardTokens.Muted
                            )
                        }
                    }
                }
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            StripeOutlineButton("Cancel", onClick = onDismiss, compact = true)
            StripePrimaryButton("Save (${selectedIds.size})", onClick = { onSave(selectedIds) }, compact = true)
        }
    }
}

private data class SelectedResumeFile(
    val uri: Uri,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long
)

private fun querySelectedFile(context: Context, uri: Uri): SelectedResumeFile? {
    val resolver = context.contentResolver
    val mimeType = resolver.getType(uri).orEmpty()
    var fileName = "resume.pdf"
    var sizeBytes = 0L
    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) {
            val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
            if (nameIdx >= 0 && !cursor.isNull(nameIdx)) fileName = cursor.getString(nameIdx)
            if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) sizeBytes = cursor.getLong(sizeIdx)
        }
    }
    return SelectedResumeFile(uri, fileName, mimeType, sizeBytes)
}

@Composable
fun ResumeFormDialog(
    container: AppContainer,
    onDismiss: () -> Unit,
    onSaved: (Resume) -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf("upload") }
    var title by remember { mutableStateOf("") }
    var driveUrl by remember { mutableStateOf("") }
    var selectedFile by remember { mutableStateOf<SelectedResumeFile?>(null) }
    var progress by remember { mutableIntStateOf(0) }
    var errorText by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            val fileInfo = querySelectedFile(context, uri)
            if (fileInfo != null) {
                val validationError = Validators.validateResumeFile(fileInfo.mimeType, fileInfo.sizeBytes)
                if (validationError != null) {
                    errorText = validationError
                    selectedFile = null
                } else {
                    errorText = null
                    selectedFile = fileInfo
                    if (title.isBlank()) {
                        title = fileInfo.fileName.substringBeforeLast('.').replace('_', ' ').replace('-', ' ')
                    }
                }
            }
        }
    }

    StripeModalDialog(title = "Add resume", onDismiss = { if (!saving) onDismiss() }) {
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ModeTabButton("Upload to Drive", mode == "upload", Modifier.weight(1f)) { mode = "upload" }
            ModeTabButton("Paste Drive URL", mode == "url", Modifier.weight(1f)) { mode = "url" }
        }
        StripeTextField("Resume Title", title, { title = it }, placeholder = "Backend Engineer Resume", required = true)

        if (mode == "upload") {
            StripeOutlineButton(
                text = selectedFile?.fileName ?: "Choose PDF / DOC / DOCX (max 10 MB)",
                onClick = {
                    picker.launch(ALLOWED_RESUME_MIME_TYPES.toTypedArray())
                },
                enabled = !saving,
                modifier = Modifier.fillMaxWidth()
            )
            if (selectedFile != null) {
                Text(
                    text = "${Validators.formatMimeShort(selectedFile!!.mimeType)} • ${Validators.formatResumeSize(selectedFile!!.sizeBytes)}",
                    style = MaterialTheme.typography.bodySmall
                )
            }
            if (saving && progress > 0) {
                LinearProgressIndicator(
                    progress = { progress / 100f },
                    modifier = Modifier.fillMaxWidth(),
                    color = JobboardTokens.Indigo,
                    trackColor = JobboardTokens.Border
                )
                Text("Streaming directly to Google Drive: $progress%", style = MaterialTheme.typography.bodySmall)
            }
        } else {
            StripeTextField("Google Drive URL", driveUrl, { driveUrl = it }, placeholder = "https://drive.google.com/...", required = true)
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !saving, compact = true)
            StripePrimaryButton(
                text = if (mode == "upload") "Upload & save" else "Save link",
                busy = saving,
                compact = true,
                onClick = {
                    if (title.isBlank()) {
                        errorText = "Resume title is required."
                        return@StripePrimaryButton
                    }
                    if (mode == "upload") {
                        val file = selectedFile
                        if (file == null) {
                            errorText = "Choose a PDF, DOC, or DOCX file first."
                            return@StripePrimaryButton
                        }
                        scope.launch {
                            saving = true
                            progress = 1
                            errorText = null
                            try {
                                val created = container.workspaceRepository.uploadResumeToDrive(
                                    title = title,
                                    fileName = file.fileName,
                                    mimeType = file.mimeType,
                                    fileSizeBytes = file.sizeBytes,
                                    fileUri = file.uri,
                                    contentResolver = context.contentResolver,
                                    onProgress = { pct -> progress = pct }
                                )
                                onNotify("Uploaded ${created.title} (v${created.version}).", false)
                                onSaved(created)
                            } catch (ex: Exception) {
                                errorText = ex.message ?: "Unable to upload resume."
                            } finally {
                                saving = false
                            }
                        }
                    } else {
                        if (!Validators.isValidHttpUrl(driveUrl)) {
                            errorText = "Enter a valid Google Drive http(s) URL."
                            return@StripePrimaryButton
                        }
                        scope.launch {
                            saving = true
                            errorText = null
                            try {
                                val created = container.workspaceRepository.createResumeFromUrl(title, driveUrl)
                                onNotify("Saved ${created.title} (v${created.version}).", false)
                                onSaved(created)
                            } catch (ex: Exception) {
                                errorText = ex.message ?: "Unable to save resume link."
                            } finally {
                                saving = false
                            }
                        }
                    }
                }
            )
        }
    }
}

@Composable
fun LocationPickerDialog(
    container: AppContainer,
    initialLocation: String,
    onDismiss: () -> Unit,
    onSelect: (String) -> Unit
) {
    var countries by remember { mutableStateOf<List<LocationOption>>(emptyList()) }
    var states by remember { mutableStateOf<List<LocationOption>>(emptyList()) }
    var cities by remember { mutableStateOf<List<LocationOption>>(emptyList()) }

    var selectedCountry by remember { mutableStateOf<LocationOption?>(null) }
    var selectedState by remember { mutableStateOf<LocationOption?>(null) }
    var selectedCity by remember { mutableStateOf<LocationOption?>(null) }
    var errorText by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        loading = true
        try {
            countries = container.workspaceRepository.fetchCountries()
        } catch (ex: Exception) {
            errorText = ex.message ?: "Unable to load countries."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(selectedCountry?.iso2) {
        val iso = selectedCountry?.iso2 ?: return@LaunchedEffect
        selectedState = null
        selectedCity = null
        cities = emptyList()
        try {
            states = container.workspaceRepository.fetchStates(iso)
        } catch (ex: Exception) {
            errorText = ex.message ?: "Unable to load states."
        }
    }

    LaunchedEffect(selectedCountry?.iso2, selectedState?.iso2) {
        val cIso = selectedCountry?.iso2 ?: return@LaunchedEffect
        val sIso = selectedState?.iso2 ?: return@LaunchedEffect
        selectedCity = null
        try {
            cities = container.workspaceRepository.fetchCities(cIso, sIso)
        } catch (ex: Exception) {
            errorText = ex.message ?: "Unable to load cities."
        }
    }

    StripeModalDialog(title = "Pick location", onDismiss = onDismiss) {
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        if (loading) {
            StripeLoadingState("Loading locations...")
        } else {
            StripeSelectField(
                label = "Country",
                selectedLabel = selectedCountry?.name ?: "Select country",
                options = countries.mapNotNull { c -> c.iso2?.let { it to c.name } },
                onSelect = { iso -> selectedCountry = countries.firstOrNull { it.iso2 == iso } }
            )
            if (states.isNotEmpty()) {
                StripeSelectField(
                    label = "State / Region",
                    selectedLabel = selectedState?.name ?: "Optional state",
                    options = listOf("" to "None") + states.mapNotNull { s -> s.iso2?.let { it to s.name } },
                    onSelect = { iso -> selectedState = if (iso.isEmpty()) null else states.firstOrNull { it.iso2 == iso } }
                )
            }
            if (cities.isNotEmpty()) {
                StripeSelectField(
                    label = "City",
                    selectedLabel = selectedCity?.name ?: "Optional city",
                    options = listOf("" to "None") + cities.map { it.name to it.name },
                    onSelect = { name -> selectedCity = if (name.isEmpty()) null else cities.firstOrNull { it.name == name } }
                )
            }
            val preview = listOfNotNull(selectedCity?.name, selectedState?.name, selectedCountry?.name)
                .joinToString(", ")
                .ifEmpty { initialLocation }
            if (preview.isNotBlank()) {
                Text("Selected: $preview", style = MaterialTheme.typography.bodySmall)
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
            ) {
                StripeOutlineButton("Cancel", onClick = onDismiss, compact = true)
                StripePrimaryButton(
                    text = "Use location",
                    enabled = preview.isNotBlank(),
                    compact = true,
                    onClick = { onSelect(preview) }
                )
            }
        }
    }
}
