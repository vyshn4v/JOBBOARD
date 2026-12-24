package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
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
    onBack: () -> Unit,
    onOpenJob: (String) -> Unit,
    onOpenCompany: (String) -> Unit,
    onOpenHr: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var archivedJobs by remember { mutableStateOf<List<JobApplicationListItem>>(emptyList()) }
    var archivedCompanies by remember { mutableStateOf<List<Company>>(emptyList()) }
    var archivedHrs by remember { mutableStateOf<List<HrContact>>(emptyList()) }
    var archivedResumes by remember { mutableStateOf<List<Resume>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var restoringKey by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(searchQuery) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            coroutineScope {
                val j = async { container.workspaceRepository.fetchJobs(query = searchQuery, archived = true) }
                val c = async { container.workspaceRepository.fetchCompanies(query = searchQuery, archived = true) }
                val h = async { container.workspaceRepository.fetchHrs(query = searchQuery, archived = true) }
                val r = async { container.workspaceRepository.fetchResumes(query = searchQuery, archived = true) }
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
        StripeTopHeader(title = "Archive", onBack = onBack)

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item(key = "search") {
                StripeSearchField(searchQuery, { searchQuery = it }, "Search archived items")
            }
            if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
            if (loading) {
                item(key = "loading") { StripeLoadingState("Loading archive...") }
            } else {
                item(key = "jobs_h") { StripeMetaBar("Archived applications (${archivedJobs.size})") }
                if (archivedJobs.isEmpty()) {
                    item(key = "jobs_e") { StripeEmptyState("No archived applications.") }
                } else {
                    items(archivedJobs, key = { "job:${it.id}" }) { job ->
                        ArchiveRow(
                            title = job.jobTitle,
                            subtitle = "${job.companyName} • ${job.status.apiValue}",
                            restoring = restoringKey == "job:${job.id}",
                            onOpen = { onOpenJob(job.id) },
                            onRestore = {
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
                }

                item(key = "hrs_h") { StripeMetaBar("Archived HR contacts (${archivedHrs.size})") }
                if (archivedHrs.isEmpty()) {
                    item(key = "hrs_e") { StripeEmptyState("No archived HR contacts.") }
                } else {
                    items(archivedHrs, key = { "hr:${it.id}" }) { hr ->
                        ArchiveRow(
                            title = hr.fullName,
                            subtitle = hr.companyName ?: "Unassigned",
                            restoring = restoringKey == "hr:${hr.id}",
                            onOpen = { onOpenHr(hr.id) },
                            onRestore = {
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
                }

                item(key = "comp_h") { StripeMetaBar("Archived companies (${archivedCompanies.size})") }
                if (archivedCompanies.isEmpty()) {
                    item(key = "comp_e") { StripeEmptyState("No archived companies.") }
                } else {
                    items(archivedCompanies, key = { "company:${it.id}" }) { company ->
                        ArchiveRow(
                            title = company.name,
                            subtitle = company.location ?: company.industry ?: "—",
                            restoring = restoringKey == "company:${company.id}",
                            onOpen = { onOpenCompany(company.id) },
                            onRestore = {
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
                }

                item(key = "res_h") { StripeMetaBar("Archived resumes (${archivedResumes.size})") }
                if (archivedResumes.isEmpty()) {
                    item(key = "res_e") { StripeEmptyState("No archived resumes.") }
                } else {
                    items(archivedResumes, key = { "resume:${it.id}" }) { resume ->
                        ArchiveRow(
                            title = "${resume.title} (v${resume.version})",
                            subtitle = resume.fileName,
                            restoring = restoringKey == "resume:${resume.id}",
                            onOpen = null,
                            onRestore = {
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
                }
            }
        }
    }
}

@Composable
private fun ArchiveRow(
    title: String,
    subtitle: String,
    restoring: Boolean,
    onOpen: (() -> Unit)?,
    onRestore: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg)
            .padding(12.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            if (onOpen != null) {
                StripeLinkTextButton(title, onClick = onOpen)
            } else {
                Text(title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = JobboardTokens.Navy)
            }
            Text(subtitle, fontSize = 12.sp, color = JobboardTokens.Muted)
        }
        StripeOutlineButton(
            text = if (restoring) "Restoring..." else "Restore",
            enabled = !restoring,
            compact = true,
            onClick = onRestore
        )
    }
}
