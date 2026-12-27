package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.UsefulLink
import com.vyshnavpc.jobboard.domain.model.UsefulLinkListResponse
import com.vyshnavpc.jobboard.domain.model.UsefulLinkReadFilter
import com.vyshnavpc.jobboard.domain.model.UsefulLinkSort
import com.vyshnavpc.jobboard.domain.model.Validators
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun UsefulLinksScreen(
    container: AppContainer,
    onBack: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var searchQuery by remember { mutableStateOf("") }
    var readFilter by remember { mutableStateOf(UsefulLinkReadFilter.ALL) }
    var sortBy by remember { mutableStateOf(UsefulLinkSort.RECENT) }
    var page by remember { mutableIntStateOf(1) }
    var response by remember { mutableStateOf<UsefulLinkListResponse?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var expandedIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var reloadNonce by remember { mutableIntStateOf(0) }
    var updatingReadId by remember { mutableStateOf<String?>(null) }

    var modalVisible by remember { mutableStateOf(false) }
    var editingLink by remember { mutableStateOf<UsefulLink?>(null) }
    var parentLink by remember { mutableStateOf<UsefulLink?>(null) }
    var deleteTarget by remember { mutableStateOf<UsefulLink?>(null) }
    var deleting by remember { mutableStateOf(false) }

    fun toggleReadStatus(target: UsefulLink) {
        if (updatingReadId != null) return
        val nextRead = !target.isRead
        scope.launch {
            updatingReadId = target.id
            try {
                val updated = container.contentRepository.setUsefulLinkRead(target.id, nextRead)
                if (readFilter != UsefulLinkReadFilter.ALL) {
                    reloadNonce += 1
                } else {
                    response = response?.let { current ->
                        current.copy(items = applyReadStateUpdate(current.items, updated))
                    }
                }
                onNotify(if (nextRead) "Marked as read." else "Marked as unread.", false)
            } catch (ex: Exception) {
                onNotify(ex.message ?: "Unable to update read status.", true)
            } finally {
                updatingReadId = null
            }
        }
    }

    LaunchedEffect(searchQuery, readFilter, sortBy, page, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            response = container.contentRepository.fetchUsefulLinks(
                query = searchQuery,
                readStatus = readFilter,
                sort = sortBy,
                page = page,
                limit = 15
            )
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unable to load useful links."
        } finally {
            loading = false
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(
            title = "Useful Links",
            onBack = onBack,
            actions = {
                StripePrimaryButton(
                    text = "+ Add",
                    compact = true,
                    onClick = {
                        editingLink = null
                        parentLink = null
                        modalVisible = true
                    }
                )
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item(key = "search") {
                StripeSearchField(searchQuery, { searchQuery = it; page = 1 }, "Title or URL")
            }
            item(key = "filters") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StripeSelectField(
                        label = "",
                        selectedLabel = readFilter.label,
                        options = UsefulLinkReadFilter.entries.map { it.apiValue to it.label },
                        onSelect = { raw ->
                            readFilter = UsefulLinkReadFilter.entries.firstOrNull { it.apiValue == raw } ?: UsefulLinkReadFilter.ALL
                            page = 1
                        },
                        modifier = Modifier.weight(1f)
                    )
                    StripeSelectField(
                        label = "",
                        selectedLabel = "Sort: ${sortBy.label}",
                        options = UsefulLinkSort.entries.map { it.apiValue to "Sort: ${it.label}" },
                        onSelect = { raw ->
                            sortBy = UsefulLinkSort.entries.firstOrNull { it.apiValue == raw } ?: UsefulLinkSort.RECENT
                            page = 1
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            if (errorMessage != null) item(key = "err") { StripeErrorBanner(errorMessage.orEmpty()) }
            val res = response
            item(key = "meta") { StripeMetaBar(if (loading && res == null) "Loading..." else "${res?.total ?: 0} links") }

            if (loading && res == null) {
                item(key = "loading") { StripeLoadingState("Loading useful links...") }
            } else if (res != null && res.items.isEmpty()) {
                item(key = "empty") { StripeEmptyState("No useful links saved yet.") }
            } else if (res != null) {
                items(res.items, key = { it.id }) { link ->
                    val expanded = link.id in expandedIds
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                            .background(JobboardTokens.Bg)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(JobboardTokens.SurfaceTint)
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.Top
                            ) {
                                StripeLinkTextButton(
                                    text = link.title,
                                    color = if (link.isRead) JobboardTokens.Slate else JobboardTokens.Indigo,
                                    onClick = { SafeUrlLauncher.openExternal(context, link.url) },
                                    modifier = Modifier.weight(1f).padding(0.dp)
                                )
                                Spacer(Modifier.width(8.dp))
                                ReadStatusBadge(isRead = link.isRead)
                            }
                            Text(
                                text = buildString {
                                    append(Validators.extractHost(link.url))
                                    if (link.subLinks.isNotEmpty()) append(" · ${link.subLinks.size} sub-links")
                                },
                                fontSize = 12.sp,
                                color = JobboardTokens.Muted
                            )
                        }
                        HorizontalDivider(color = JobboardTokens.Border)
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            UsefulLinkOptionsButton(
                                link = link,
                                busy = updatingReadId == link.id,
                                onToggleRead = { toggleReadStatus(link) },
                                onOpen = { SafeUrlLauncher.openExternal(context, link.url) },
                                onAddSubLink = {
                                    editingLink = null
                                    parentLink = link
                                    modalVisible = true
                                },
                                onEdit = {
                                    parentLink = null
                                    editingLink = link
                                    modalVisible = true
                                },
                                onDelete = { deleteTarget = link }
                            )
                            if (link.subLinks.isNotEmpty()) {
                                Spacer(Modifier.weight(1f))
                                StripeLinkTextButton(
                                    text = if (expanded) "Hide sub-links" else "Show sub-links (${link.subLinks.size})",
                                    onClick = {
                                        expandedIds = if (expanded) expandedIds - link.id else expandedIds + link.id
                                    }
                                )
                            }
                        }
                        if (expanded) {
                            link.subLinks.forEach { sub ->
                                HorizontalDivider(color = JobboardTokens.Border)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(JobboardTokens.SurfaceTint)
                                        .padding(start = 16.dp, end = 10.dp, top = 8.dp, bottom = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Column(
                                        modifier = Modifier.weight(1f),
                                        verticalArrangement = Arrangement.spacedBy(3.dp)
                                    ) {
                                        StripeLinkTextButton(
                                            text = "↳ ${sub.title}",
                                            color = if (sub.isRead) JobboardTokens.Slate else JobboardTokens.Indigo,
                                            onClick = { SafeUrlLauncher.openExternal(context, sub.url) },
                                            modifier = Modifier.padding(0.dp)
                                        )
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Text(Validators.extractHost(sub.url), fontSize = 11.sp, color = JobboardTokens.Muted)
                                            ReadStatusBadge(isRead = sub.isRead)
                                        }
                                    }
                                    UsefulLinkOptionsButton(
                                        link = sub,
                                        busy = updatingReadId == sub.id,
                                        onToggleRead = { toggleReadStatus(sub) },
                                        onOpen = { SafeUrlLauncher.openExternal(context, sub.url) },
                                        onAddSubLink = null,
                                        onEdit = {
                                            parentLink = link
                                            editingLink = sub
                                            modalVisible = true
                                        },
                                        onDelete = { deleteTarget = sub }
                                    )
                                }
                            }
                        }
                    }
                }
                item(key = "pagination") {
                    PaginationControls(page = res.page, totalPages = res.totalPages, onPageChange = { page = it })
                }
            }
        }
    }

    if (modalVisible) {
        var title by remember(editingLink) { mutableStateOf(editingLink?.title.orEmpty()) }
        var url by remember(editingLink) { mutableStateOf(editingLink?.url.orEmpty()) }
        var err by remember { mutableStateOf<String?>(null) }
        var saving by remember { mutableStateOf(false) }

        StripeModalDialog(
            title = when {
                editingLink != null -> "Edit link"
                parentLink != null -> "Add sub-link"
                else -> "Add useful link"
            },
            onDismiss = { if (!saving) modalVisible = false }
        ) {
            if (err != null) StripeErrorBanner(err.orEmpty())
            StripeTextField("Title", title, { title = it }, required = true)
            StripeTextField("URL", url, { url = it }, placeholder = "https://...", required = true)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                StripeOutlineButton("Cancel", onClick = { modalVisible = false }, enabled = !saving, compact = true)
                StripePrimaryButton(
                    text = "Save",
                    busy = saving,
                    compact = true,
                    onClick = {
                        if (title.isBlank()) {
                            err = "Title is required."
                            return@StripePrimaryButton
                        }
                        if (!Validators.isValidHttpUrl(url)) {
                            err = "Enter a valid http(s) URL."
                            return@StripePrimaryButton
                        }
                        scope.launch {
                            saving = true
                            try {
                                if (editingLink != null) {
                                    container.contentRepository.updateUsefulLink(editingLink!!.id, title, url)
                                    onNotify("Link updated.", false)
                                } else {
                                    container.contentRepository.createUsefulLink(title, url, parentLink?.id)
                                    if (parentLink != null) expandedIds = expandedIds + parentLink!!.id
                                    onNotify("Link saved.", false)
                                }
                                modalVisible = false
                                reloadNonce += 1
                            } catch (ex: Exception) {
                                err = ex.message ?: "Unable to save link."
                            } finally {
                                saving = false
                            }
                        }
                    }
                )
            }
        }
    }

    deleteTarget?.let { target ->
        ConfirmActionDialog(
            title = "Delete link?",
            description = "Remove \"${target.title}\"${if (target.subLinks.isNotEmpty()) " and its ${target.subLinks.size} sub-links" else ""}?",
            confirmLabel = "Delete",
            busy = deleting,
            isDanger = true,
            onDismiss = { deleteTarget = null },
            onConfirm = {
                scope.launch {
                    deleting = true
                    try {
                        container.contentRepository.deleteUsefulLink(target.id)
                        deleteTarget = null
                        reloadNonce += 1
                        onNotify("Deleted link.", false)
                    } catch (ex: Exception) {
                        onNotify(ex.message ?: "Unable to delete link.", true)
                    } finally {
                        deleting = false
                    }
                }
            }
        )
    }
}

private fun applyReadStateUpdate(items: List<UsefulLink>, updated: UsefulLink): List<UsefulLink> =
    items.map { item ->
        if (item.id == updated.id) {
            item.copy(readAt = updated.readAt, isRead = updated.isRead, updatedAt = updated.updatedAt)
        } else if (item.subLinks.any { it.id == updated.id }) {
            item.copy(
                subLinks = item.subLinks.map { sub ->
                    if (sub.id == updated.id) {
                        sub.copy(readAt = updated.readAt, isRead = updated.isRead, updatedAt = updated.updatedAt)
                    } else {
                        sub
                    }
                }
            )
        } else {
            item
        }
    }

@Composable
private fun ReadStatusBadge(isRead: Boolean) {
    if (isRead) {
        StripeBadge(
            text = "Read",
            background = JobboardTokens.SurfaceTint,
            foreground = JobboardTokens.Slate,
            border = JobboardTokens.Border
        )
    } else {
        StripeBadge(
            text = "Unread",
            background = JobboardTokens.UnreadPillBg,
            foreground = JobboardTokens.UnreadPillFg,
            border = JobboardTokens.UnreadPillBorder
        )
    }
}

@Composable
private fun UsefulLinkOptionsButton(
    link: UsefulLink,
    busy: Boolean,
    onToggleRead: () -> Unit,
    onOpen: () -> Unit,
    onAddSubLink: (() -> Unit)?,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(
            onClick = { expanded = true },
            enabled = !busy,
            modifier = Modifier.heightIn(min = 34.dp),
            shape = JobboardTokens.SharpShape,
            border = BorderStroke(1.dp, JobboardTokens.BorderStrong),
            colors = ButtonDefaults.outlinedButtonColors(
                containerColor = JobboardTokens.Bg,
                contentColor = JobboardTokens.Navy
            ),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 5.dp)
        ) {
            Text(
                text = if (busy) "Saving..." else "Options",
                style = MaterialTheme.typography.labelMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.width(4.dp))
            Icon(
                imageVector = AppIcons.ChevronDown,
                contentDescription = null,
                tint = JobboardTokens.Muted,
                modifier = Modifier.size(14.dp)
            )
        }
        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            modifier = Modifier
                .background(JobboardTokens.Bg)
                .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
        ) {
            DropdownMenuItem(
                text = {
                    Text(
                        text = if (link.isRead) "Mark as unread" else "Mark as read",
                        style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Navy)
                    )
                },
                enabled = !busy,
                onClick = {
                    expanded = false
                    onToggleRead()
                }
            )
            DropdownMenuItem(
                text = {
                    Text(
                        text = "Open link",
                        style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Navy)
                    )
                },
                onClick = {
                    expanded = false
                    onOpen()
                }
            )
            if (onAddSubLink != null) {
                DropdownMenuItem(
                    text = {
                        Text(
                            text = "+ Sub-link",
                            style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Navy)
                        )
                    },
                    onClick = {
                        expanded = false
                        onAddSubLink()
                    }
                )
            }
            DropdownMenuItem(
                text = {
                    Text(
                        text = "Edit",
                        style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Navy)
                    )
                },
                onClick = {
                    expanded = false
                    onEdit()
                }
            )
            HorizontalDivider(color = JobboardTokens.Border)
            DropdownMenuItem(
                text = {
                    Text(
                        text = "Delete",
                        style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Danger)
                    )
                },
                onClick = {
                    expanded = false
                    onDelete()
                }
            )
        }
    }
}
