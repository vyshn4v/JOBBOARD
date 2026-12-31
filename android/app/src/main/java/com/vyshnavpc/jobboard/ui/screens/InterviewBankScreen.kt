package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InterviewBankScreen(
    container: AppContainer,
    onBack: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var selectedTags by remember { mutableStateOf<List<String>>(emptyList()) }
    var tagMode by remember { mutableStateOf(InterviewTagMatchMode.ANY) }
    var solutionFilter by remember { mutableStateOf(InterviewSolutionFilter.ALL) }
    var difficultyFilter by remember { mutableStateOf("ALL") }
    var sortBy by remember { mutableStateOf(InterviewBankSort.RECENT) }
    var showFilters by remember { mutableStateOf(false) }

    var questions by remember { mutableStateOf<List<InterviewQuestion>>(emptyList()) }
    var tags by remember { mutableStateOf<List<InterviewTagOption>>(emptyList()) }
    var totalCount by remember { mutableIntStateOf(0) }
    var solvedCount by remember { mutableIntStateOf(0) }
    var aiStatus by remember { mutableStateOf<InterviewAiStatus?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    var showQuestionDialog by remember { mutableStateOf(false) }
    var editingQuestion by remember { mutableStateOf<InterviewQuestion?>(null) }
    var viewingSolution by remember { mutableStateOf<InterviewQuestion?>(null) }
    var deleteTarget by remember { mutableStateOf<InterviewQuestion?>(null) }
    var deleting by remember { mutableStateOf(false) }
    var generatingId by remember { mutableStateOf<String?>(null) }

    val hasActiveFilters =
        searchQuery.isNotBlank() ||
            selectedTags.isNotEmpty() ||
            solutionFilter != InterviewSolutionFilter.ALL ||
            difficultyFilter != "ALL" ||
            sortBy != InterviewBankSort.RECENT

    LaunchedEffect(Unit) {
        aiStatus = runCatching { container.prepRepository.fetchInterviewAiStatus() }.getOrNull()
    }

    LaunchedEffect(searchQuery, selectedTags, tagMode, solutionFilter, difficultyFilter, sortBy, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            val res = container.prepRepository.fetchInterviewQuestions(
                query = searchQuery,
                tags = selectedTags,
                tagMode = tagMode,
                solution = solutionFilter,
                difficulty = if (difficultyFilter == "ALL") null else InterviewDifficulty.fromApi(difficultyFilter),
                sort = sortBy
            )
            questions = res.items
            tags = res.tags
            totalCount = res.totalCount
            solvedCount = res.solvedCount
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load interview questions."
        } finally {
            loading = false
        }
    }

    fun generateAnswer(question: InterviewQuestion, force: Boolean) {
        scope.launch {
            generatingId = question.id
            try {
                val res = container.prepRepository.generateInterviewSolution(question.id, force = force)
                questions = questions.map { if (it.id == res.question.id) res.question else it }
                if (viewingSolution?.id == res.question.id) {
                    viewingSolution = res.question
                }
                reloadNonce += 1
                onNotify(if (res.cached) "Loaded cached solution." else "Generated AI solution.", false)
            } catch (ex: Exception) {
                onNotify(ex.message ?: "Unable to generate solution.", true)
            } finally {
                generatingId = null
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = "Interview Bank",
            onBack = onBack,
            actions = {
                StripePrimaryButton(
                    text = "+ Add",
                    compact = true,
                    onClick = {
                        editingQuestion = null
                        showQuestionDialog = true
                    }
                )
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            item(key = "hero") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    TwoToneHeadline("Interview Bank.", "Curated Q&A, tags, and persisted AI answers.", fontSize = 19)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        StripeOutlineButton(
                            text = if (showFilters) "Hide" else "Filters",
                            leadingIcon = AppIcons.Filter,
                            compact = true,
                            onClick = { showFilters = !showFilters }
                        )
                        StripeOutlineButton(
                            text = "Refresh",
                            compact = true,
                            onClick = { reloadNonce += 1 }
                        )
                        aiStatus?.let { status ->
                            StripeBadge(
                                text = if (status.available) "AI Ready" else "AI Off",
                                background = if (status.available) JobboardTokens.EasyBg else JobboardTokens.StatusWithdrawnBg,
                                foreground = if (status.available) JobboardTokens.EasyText else JobboardTokens.StatusWithdrawnFg,
                                border = if (status.available) JobboardTokens.EasyBorder else JobboardTokens.Border
                            )
                        }
                    }
                }
            }
            item(key = "search") {
                StripeSearchField(searchQuery, { searchQuery = it }, "Search questions or answers")
            }
            if (showFilters) {
                item(key = "filters") {
                    StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            StripeSelectField(
                                label = "Solution",
                                selectedLabel = solutionFilter.label,
                                options = InterviewSolutionFilter.entries.map { it.apiValue to it.label },
                                onSelect = { selected ->
                                    solutionFilter = InterviewSolutionFilter.entries.firstOrNull { it.apiValue == selected }
                                        ?: InterviewSolutionFilter.ALL
                                }
                            )
                            StripeSelectField(
                                label = "Difficulty",
                                selectedLabel = if (difficultyFilter == "ALL") {
                                    "Difficulty: All"
                                } else {
                                    InterviewDifficulty.fromApi(difficultyFilter)?.label ?: "All"
                                },
                                options = listOf("ALL" to "Difficulty: All") + InterviewDifficulty.entries.map {
                                    it.apiValue to it.label
                                },
                                onSelect = { difficultyFilter = it }
                            )
                            StripeSelectField(
                                label = "Sort by",
                                selectedLabel = "Sort: ${sortBy.label}",
                                options = InterviewBankSort.entries.map { it.apiValue to "Sort: ${it.label}" },
                                onSelect = { selected ->
                                    sortBy = InterviewBankSort.entries.firstOrNull { it.apiValue == selected }
                                        ?: InterviewBankSort.RECENT
                                }
                            )
                            if (tags.isNotEmpty()) {
                                Text("Tags", style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    tags.forEach { tag ->
                                        val isSelected = selectedTags.contains(tag.slug)
                                        StripeTagChip(
                                            label = "${tag.label} (${tag.questionCount})",
                                            selected = isSelected,
                                            onClick = {
                                                selectedTags = if (isSelected) {
                                                    selectedTags - tag.slug
                                                } else {
                                                    selectedTags + tag.slug
                                                }
                                            }
                                        )
                                    }
                                }
                                if (selectedTags.size > 1) {
                                    StripeSelectField(
                                        label = "Tag matching",
                                        selectedLabel = tagMode.label,
                                        options = InterviewTagMatchMode.entries.map { it.apiValue to it.label },
                                        onSelect = { selected ->
                                            tagMode = InterviewTagMatchMode.entries.firstOrNull { it.apiValue == selected }
                                                ?: InterviewTagMatchMode.ANY
                                        }
                                    )
                                }
                            }
                            if (hasActiveFilters) {
                                StripeLinkTextButton(
                                    text = "Reset filters",
                                    onClick = {
                                        searchQuery = ""
                                        selectedTags = emptyList()
                                        tagMode = InterviewTagMatchMode.ANY
                                        solutionFilter = InterviewSolutionFilter.ALL
                                        difficultyFilter = "ALL"
                                        sortBy = InterviewBankSort.RECENT
                                    }
                                )
                            }
                        }
                    }
                }
            }
            if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
            item(key = "meta") {
                StripeMetaBar(
                    if (loading) {
                        "Loading questions..."
                    } else {
                        "${questions.size} shown · $solvedCount/$totalCount solved"
                    }
                )
            }
            if (loading && questions.isEmpty()) {
                item(key = "loading") { StripeLoadingState("Loading interview questions...") }
            } else if (questions.isEmpty()) {
                item(key = "empty") { StripeEmptyState("No interview questions match the current filters.") }
            } else {
                items(questions, key = { it.id }) { q ->
                    val tagsLabel = q.tags.joinToString(", ") { it.label }
                    StripeRecordCard(
                        title = q.title,
                        subtitle = "Updated ${q.updatedAt.take(10)}${if (tagsLabel.isNotEmpty()) " · $tagsLabel" else ""}",
                        onClick = { viewingSolution = q },
                        badge = {
                            if (q.difficulty != null) {
                                DifficultyBadge(q.difficulty.apiValue)
                            }
                        },
                        metaLines = buildList {
                            if (!q.promptDetails.isNullOrBlank()) {
                                add(q.promptDetails.take(140))
                            }
                            add(if (q.hasSolution) "Solution saved${q.solutionModel?.let { " ($it)" }.orEmpty()}" else "Needs solution")
                        },
                        actions = {
                            RecordActionLink(
                                text = if (q.hasSolution) "View answer" else "Open",
                                onClick = { viewingSolution = q }
                            )
                            RecordActionLink(
                                text = when {
                                    generatingId == q.id -> "Generating..."
                                    q.hasSolution -> "Regenerate AI"
                                    else -> "Generate AI"
                                },
                                color = JobboardTokens.Navy,
                                enabled = generatingId == null && (aiStatus?.available != false),
                                onClick = { generateAnswer(q, force = q.hasSolution) }
                            )
                            RecordActionLink(
                                text = "Edit",
                                color = JobboardTokens.Slate,
                                onClick = {
                                    editingQuestion = q
                                    showQuestionDialog = true
                                }
                            )
                            RecordActionLink(
                                text = "Delete",
                                color = JobboardTokens.Danger,
                                onClick = { deleteTarget = q }
                            )
                        }
                    )
                }
            }
        }
    }

    if (showQuestionDialog) {
        InterviewQuestionFormDialog(
            container = container,
            editing = editingQuestion,
            onDismiss = { showQuestionDialog = false },
            onSaved = {
                showQuestionDialog = false
                reloadNonce += 1
            },
            onNotify = onNotify
        )
    }

    val solutionItem = viewingSolution
    if (solutionItem != null) {
        StripeModalDialog(title = solutionItem.title, onDismiss = { viewingSolution = null }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 360.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (!solutionItem.promptDetails.isNullOrBlank()) {
                    Text(solutionItem.promptDetails, style = MaterialTheme.typography.bodySmall)
                }
                if (solutionItem.hasSolution) {
                    Text(
                        text = solutionItem.solutionMarkdown.orEmpty(),
                        color = JobboardTokens.Navy,
                        fontSize = 13.sp,
                        lineHeight = 19.sp
                    )
                } else {
                    Text("No saved answer yet. Generate one using AI.", style = MaterialTheme.typography.bodySmall)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                StripeOutlineButton(
                    text = "Close",
                    onClick = { viewingSolution = null },
                    modifier = Modifier.weight(1f)
                )
                StripePrimaryButton(
                    text = if (generatingId == solutionItem.id) {
                        "Generating..."
                    } else if (solutionItem.hasSolution) {
                        "Regenerate"
                    } else {
                        "Generate AI"
                    },
                    busy = generatingId == solutionItem.id,
                    enabled = generatingId == null && (aiStatus?.available != false),
                    onClick = { generateAnswer(solutionItem, force = solutionItem.hasSolution) },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }

    val target = deleteTarget
    if (target != null) {
        ConfirmActionDialog(
            title = "Delete interview question?",
            description = "Permanently delete \"${target.title}\" and any saved AI answer?",
            confirmLabel = "Delete",
            busy = deleting,
            isDanger = true,
            onDismiss = { deleteTarget = null },
            onConfirm = {
                scope.launch {
                    deleting = true
                    try {
                        container.prepRepository.deleteInterviewQuestion(target.id)
                        deleteTarget = null
                        reloadNonce += 1
                        onNotify("Deleted question.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to delete question.", true)
                    } finally {
                        deleting = false
                    }
                }
            }
        )
    }
}

@Composable
private fun InterviewQuestionFormDialog(
    container: AppContainer,
    editing: InterviewQuestion?,
    onDismiss: () -> Unit,
    onSaved: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val scope = rememberCoroutineScope()
    var title by remember(editing) { mutableStateOf(editing?.title.orEmpty()) }
    var details by remember(editing) { mutableStateOf(editing?.promptDetails.orEmpty()) }
    var difficulty by remember(editing) { mutableStateOf(editing?.difficulty?.apiValue.orEmpty()) }
    var tagsText by remember(editing) {
        mutableStateOf(editing?.tags?.joinToString(", ") { it.label }.orEmpty())
    }
    var errorText by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    StripeModalDialog(
        title = if (editing == null) "Add interview question" else "Edit interview question",
        onDismiss = { if (!saving) onDismiss() }
    ) {
        if (errorText != null) StripeErrorBanner(errorText.orEmpty())
        StripeTextField("Question", title, { title = it }, required = true)
        StripeTextField("Details (optional)", details, { details = it }, singleLine = false, minLines = 3)
        StripeSelectField(
            label = "Difficulty",
            selectedLabel = InterviewDifficulty.fromApi(difficulty)?.label ?: "Unspecified",
            options = listOf("" to "Unspecified") + InterviewDifficulty.entries.map { it.apiValue to it.label },
            onSelect = { difficulty = it }
        )
        StripeTextField("Tags (comma separated)", tagsText, { tagsText = it }, placeholder = "React, System Design, SQL")
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StripeOutlineButton("Cancel", onClick = onDismiss, enabled = !saving, modifier = Modifier.weight(1f))
            StripePrimaryButton(
                text = if (editing == null) "Add question" else "Save changes",
                busy = saving,
                modifier = Modifier.weight(1f),
                onClick = {
                    if (title.isBlank()) {
                        errorText = "Question title is required."
                        return@StripePrimaryButton
                    }
                    val tagList = tagsText.split(',').map { it.trim() }.filter { it.isNotEmpty() }.distinct()
                    errorText = null
                    scope.launch {
                        saving = true
                        try {
                            if (editing == null) {
                                container.prepRepository.createInterviewQuestion(
                                    title = title.trim(),
                                    promptDetails = details.trim().ifEmpty { null },
                                    difficulty = InterviewDifficulty.fromApi(difficulty),
                                    tags = tagList
                                )
                                onNotify("Added interview question.", false)
                            } else {
                                container.prepRepository.updateInterviewQuestion(
                                    id = editing.id,
                                    title = title.trim(),
                                    promptDetails = details.trim().ifEmpty { null },
                                    difficulty = InterviewDifficulty.fromApi(difficulty),
                                    tags = tagList
                                )
                                onNotify("Updated interview question.", false)
                            }
                            onSaved()
                        } catch (ex: Exception) {
                            errorText = ex.message ?: "Unable to save question."
                        } finally {
                            saving = false
                        }
                    }
                }
            )
        }
    }
}
