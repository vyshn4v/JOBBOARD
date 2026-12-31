package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun ArchiveScreen(
    container: AppContainer,
    companies: List<Company>,
    onBack: () -> Unit,
    onOpenJob: (String) -> Unit,
    onOpenCompany: (String) -> Unit,
    onOpenHr: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var companyFilter by remember { mutableStateOf("ALL") }
    var sortBy by remember { mutableStateOf(JobSortOption.RECENT) }
    var showFilters by remember { mutableStateOf(false) }

    var archivedJobs by remember { mutableStateOf<List<JobApplicationListItem>>(emptyList()) }
    var archivedCompanies by remember { mutableStateOf<List<Company>>(emptyList()) }
    var archivedHrs by remember { mutableStateOf<List<HrContact>>(emptyList()) }
    var archivedResumes by remember { mutableStateOf<List<Resume>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var restoringKey by remember { mutableStateOf<String?>(null) }

    val hasActiveFilters =
        searchQuery.isNotBlank() ||
            statusFilter != "ALL" ||
            companyFilter != "ALL" ||
            sortBy != JobSortOption.RECENT

    LaunchedEffect(searchQuery, statusFilter, companyFilter, sortBy) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            coroutineScope {
                val j = async {
                    container.workspaceRepository.fetchJobs(
                        status = statusFilter,
                        companyId = companyFilter,
                        query = searchQuery,
                        sort = sortBy.apiValue,
                        archived = true
                    )
                }
                val c = async {
                    container.workspaceRepository.fetchCompanies(query = searchQuery, archived = true)
                }
                val h = async {
                    container.workspaceRepository.fetchHrs(
                        companyId = companyFilter,
                        query = searchQuery,
                        archived = true
                    )
                }
                val r = async {
                    container.workspaceRepository.fetchResumes(query = searchQuery, archived = true)
                }
                archivedJobs = j.await()
                archivedCompanies = c.await()
                archivedHrs = h.await()
                archivedResumes = r.await()
            }
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load archive."
        } finally {
            loading = false
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = "Archive",
            onBack = onBack,
            actions = {
                StripeOutlineButton(
                    text = if (showFilters) "Hide" else "Filters",
                    onClick = { showFilters = !showFilters },
                    leadingIcon = AppIcons.Filter,
                    compact = true
                )
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            item(key = "search") {
                StripeSearchField(searchQuery, { searchQuery = it }, "Search role, company, or HR")
            }
            if (showFilters) {
                item(key = "filters") {
                    StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            StripeSelectField(
                                label = "Application status",
                                selectedLabel = if (statusFilter == "ALL") {
                                    "Status: All"
                                } else {
                                    ApplicationStatus.fromApi(statusFilter).displayLabel
                                },
                                options = listOf("ALL" to "Status: All") + ApplicationStatus.entries.map {
                                    it.apiValue to it.displayLabel
                                },
                                onSelect = { statusFilter = it }
                            )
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
                            StripeSelectField(
                                label = "Sort applications",
                                selectedLabel = "Sort: ${if (sortBy == JobSortOption.RECENT) "Recent archived" else sortBy.label}",
                                options = JobSortOption.entries.map {
                                    it.apiValue to "Sort: ${if (it == JobSortOption.RECENT) "Recent archived" else it.label}"
                                },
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
            if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
            if (loading) {
                item(key = "loading") { StripeLoadingState("Loading archive...") }
            } else {
                item(key = "jobs_h") { StripeMetaBar("Archived applications (${archivedJobs.size})") }
                if (archivedJobs.isEmpty()) {
                    item(key = "jobs_e") { StripeEmptyState("No archived applications match the current filters.") }
                } else {
                    items(archivedJobs, key = { "job:${it.id}" }) { job ->
                        val isCautious = !job.cautionedAt.isNullOrBlank()
                        val archivedLabel = job.archivedAt?.take(10)?.let { " · Archived $it" }.orEmpty()
                        StripeRecordCard(
                            title = job.jobTitle,
                            subtitle = "${job.companyName} · ${job.appliedAt}$archivedLabel",
                            isCautious = isCautious,
                            onClick = { onOpenJob(job.id) },
                            badge = { StatusBadge(job.status) },
                            headerExtra = if (isCautious) {
                                {
                                    CautionBadge()
                                    if (!job.cautionReason.isNullOrBlank()) {
                                        Text(job.cautionReason, color = JobboardTokens.WarningStrong, fontSize = 11.5.sp)
                                    }
                                }
                            } else null,
                            metaLines = buildList {
                                if (job.hrContacts.isNotEmpty()) {
                                    add("HR: ${job.hrContacts.joinToString(", ") { it.fullName }}")
                                }
                            },
                            actions = {
                                RecordActionLink("Details ›", color = JobboardTokens.Navy, onClick = { onOpenJob(job.id) })
                                RecordActionLink(
                                    text = if (restoringKey == "job:${job.id}") "Restoring..." else "Restore",
                                    enabled = restoringKey != "job:${job.id}",
                                    onClick = {
                                        scope.launch {
                                            restoringKey = "job:${job.id}"
                                            try {
                                                container.workspaceRepository.setJobArchived(job.id, false)
                                                archivedJobs = archivedJobs.filterNot { it.id == job.id }
                                                onNotify("Restored ${job.jobTitle}.", false)
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Restore failed.", true)
                                            } finally {
                                                restoringKey = null
                                            }
                                        }
                                    }
                                )
                            }
                        )
                    }
                }

                item(key = "hrs_h") { StripeMetaBar("Archived HR contacts (${archivedHrs.size})") }
                if (archivedHrs.isEmpty()) {
                    item(key = "hrs_e") { StripeEmptyState("No archived HR contacts match the current filters.") }
                } else {
                    items(archivedHrs, key = { "hr:${it.id}" }) { hr ->
                        val isCautious = hr.cautiousApplicationCount > 0
                        val archivedLabel = hr.archivedAt?.take(10)?.let { " · Archived $it" }.orEmpty()
                        StripeRecordCard(
                            title = hr.fullName,
                            subtitle = "${hr.allCompanies().joinToString(", ") { it.name }.ifEmpty { "Unassigned" }}$archivedLabel",
                            isCautious = isCautious,
                            onClick = { onOpenHr(hr.id) },
                            badge = if (isCautious) {
                                { CautionBadge(count = hr.cautiousApplicationCount) }
                            } else null,
                            metaLines = buildList {
                                val emails = hr.resolvedEmails
                                val phones = hr.resolvedPhones
                                if (emails.isNotEmpty()) add("Email: ${emails.joinToString(", ")}")
                                if (phones.isNotEmpty()) add("Phone: ${phones.joinToString(", ")}")
                            },
                            actions = {
                                RecordActionLink("Details ›", color = JobboardTokens.Navy, onClick = { onOpenHr(hr.id) })
                                RecordActionLink(
                                    text = if (restoringKey == "hr:${hr.id}") "Restoring..." else "Restore",
                                    enabled = restoringKey != "hr:${hr.id}",
                                    onClick = {
                                        scope.launch {
                                            restoringKey = "hr:${hr.id}"
                                            try {
                                                container.workspaceRepository.setHrArchived(hr.id, false)
                                                archivedHrs = archivedHrs.filterNot { it.id == hr.id }
                                                onRefreshShared()
                                                onNotify("Restored ${hr.fullName}.", false)
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Restore failed.", true)
                                            } finally {
                                                restoringKey = null
                                            }
                                        }
                                    }
                                )
                            }
                        )
                    }
                }

                item(key = "comp_h") { StripeMetaBar("Archived companies (${archivedCompanies.size})") }
                if (archivedCompanies.isEmpty()) {
                    item(key = "comp_e") { StripeEmptyState("No archived companies match the current filters.") }
                } else {
                    items(archivedCompanies, key = { "company:${it.id}" }) { company ->
                        val isCautious = company.cautiousApplicationCount > 0
                        val archivedLabel = company.archivedAt?.take(10)?.let { " · Archived $it" }.orEmpty()
                        StripeRecordCard(
                            title = company.name,
                            subtitle = "${company.location ?: company.industry ?: "—"}$archivedLabel",
                            isCautious = isCautious,
                            onClick = { onOpenCompany(company.id) },
                            badge = if (isCautious) {
                                { CautionBadge(count = company.cautiousApplicationCount) }
                            } else null,
                            actions = {
                                RecordActionLink("Details ›", color = JobboardTokens.Navy, onClick = { onOpenCompany(company.id) })
                                RecordActionLink(
                                    text = if (restoringKey == "company:${company.id}") "Restoring..." else "Restore",
                                    enabled = restoringKey != "company:${company.id}",
                                    onClick = {
                                        scope.launch {
                                            restoringKey = "company:${company.id}"
                                            try {
                                                container.workspaceRepository.setCompanyArchived(company.id, false)
                                                archivedCompanies = archivedCompanies.filterNot { it.id == company.id }
                                                onRefreshShared()
                                                onNotify("Restored ${company.name}.", false)
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Restore failed.", true)
                                            } finally {
                                                restoringKey = null
                                            }
                                        }
                                    }
                                )
                            }
                        )
                    }
                }

                item(key = "res_h") { StripeMetaBar("Archived resumes (${archivedResumes.size})") }
                if (archivedResumes.isEmpty()) {
                    item(key = "res_e") { StripeEmptyState("No archived resumes match the current filters.") }
                } else {
                    items(archivedResumes, key = { "resume:${it.id}" }) { resume ->
                        val archivedLabel = resume.archivedAt?.take(10)?.let { " · Archived $it" }.orEmpty()
                        StripeRecordCard(
                            title = resume.title,
                            subtitle = "${resume.fileName}$archivedLabel",
                            badge = { VersionTag(resume.version) },
                            actions = {
                                RecordActionLink(
                                    text = if (restoringKey == "resume:${resume.id}") "Restoring..." else "Restore",
                                    enabled = restoringKey != "resume:${resume.id}",
                                    onClick = {
                                        scope.launch {
                                            restoringKey = "resume:${resume.id}"
                                            try {
                                                container.workspaceRepository.setResumeArchived(resume.id, false)
                                                archivedResumes = archivedResumes.filterNot { it.id == resume.id }
                                                onRefreshShared()
                                                onNotify("Restored ${resume.title}.", false)
                                            } catch (ex: Exception) {
                                                onNotify(ex.message ?: "Restore failed.", true)
                                            } finally {
                                                restoringKey = null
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
    }
}
