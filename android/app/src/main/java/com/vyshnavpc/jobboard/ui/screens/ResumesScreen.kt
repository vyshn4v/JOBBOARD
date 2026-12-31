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
import com.vyshnavpc.jobboard.domain.model.Resume
import com.vyshnavpc.jobboard.domain.model.Validators
import kotlinx.coroutines.launch

@Composable
fun ResumesScreen(
    container: AppContainer,
    resumes: List<Resume>,
    onBack: () -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var sortBy by remember { mutableStateOf("recent") }
    var showAdd by remember { mutableStateOf(false) }
    var archiveTarget by remember { mutableStateOf<Resume?>(null) }
    var archiving by remember { mutableStateOf(false) }

    val filtered = remember(resumes, searchQuery, sortBy) {
        val q = searchQuery.trim().lowercase()
        val matched = if (q.isEmpty()) resumes else resumes.filter {
            "${it.title} ${it.fileName} v${it.version}".lowercase().contains(q)
        }
        when (sortBy) {
            "title" -> matched.sortedWith(compareBy({ it.title.lowercase() }, { -it.version }))
            "version" -> matched.sortedWith(compareBy({ -it.version }, { it.createdAt }))
            "apps" -> matched.sortedWith(compareBy({ -it.applicationCount }, { it.createdAt }))
            else -> matched.sortedWith(compareByDescending<Resume> { it.createdAt }.thenByDescending { it.version })
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = "Resumes",
            onBack = onBack,
            actions = {
                StripePrimaryButton("+ Add", onClick = { showAdd = true }, compact = true)
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            item(key = "hero") {
                TwoToneHeadline("Resumes.", "Track Drive resume versions, linked applications, and upload directly.", fontSize = 19)
            }
            item(key = "search") {
                StripeSearchField(searchQuery, { searchQuery = it }, "Search title, filename, or v2")
            }
            item(key = "sort") {
                StripeSelectField(
                    label = "",
                    selectedLabel = when (sortBy) {
                        "title" -> "Sort: Title"
                        "version" -> "Sort: Highest version"
                        "apps" -> "Sort: Most used"
                        else -> "Sort: Most recent"
                    },
                    options = listOf(
                        "recent" to "Sort: Most recent",
                        "title" to "Sort: Title",
                        "version" to "Sort: Highest version",
                        "apps" to "Sort: Most used"
                    ),
                    onSelect = { sortBy = it }
                )
            }
            item(key = "meta") {
                StripeMetaBar("${filtered.size} ${if (filtered.size == 1) "resume" else "resumes"}")
            }
            if (filtered.isEmpty()) {
                item(key = "empty") { StripeEmptyState("No resumes match your search.") }
            } else {
                items(filtered, key = { it.id }) { resume ->
                    StripeRecordCard(
                        title = resume.title,
                        subtitle = "${Validators.formatMimeShort(resume.mimeType)} · ${Validators.formatResumeSize(resume.fileSizeBytes)} · ${resume.applicationCount} apps",
                        onClick = { SafeUrlLauncher.openExternal(context, resume.driveUrl) },
                        badge = { VersionTag(resume.version) },
                        metaLines = listOf(resume.fileName),
                        actions = {
                            RecordActionLink(
                                text = "Open in Drive ↗",
                                onClick = { SafeUrlLauncher.openExternal(context, resume.driveUrl) }
                            )
                            RecordActionLink(
                                text = "Archive",
                                color = JobboardTokens.Danger,
                                onClick = { archiveTarget = resume }
                            )
                        }
                    )
                }
            }
        }
    }

    if (showAdd) {
        ResumeFormDialog(
            container = container,
            onDismiss = { showAdd = false },
            onSaved = {
                onRefreshShared()
                showAdd = false
            },
            onNotify = onNotify
        )
    }
    val target = archiveTarget
    if (target != null) {
        ConfirmActionDialog(
            title = "Archive resume?",
            description = "Move ${target.title} (v${target.version} • ${target.fileName}) to Archive?",
            confirmLabel = "Archive resume",
            busy = archiving,
            onDismiss = { archiveTarget = null },
            onConfirm = {
                scope.launch {
                    archiving = true
                    try {
                        container.workspaceRepository.setResumeArchived(target.id, true)
                        onRefreshShared()
                        archiveTarget = null
                        onNotify("Archived ${target.title} (v${target.version}).", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to archive resume.", true)
                    } finally {
                        archiving = false
                    }
                }
            }
        )
    }
}
