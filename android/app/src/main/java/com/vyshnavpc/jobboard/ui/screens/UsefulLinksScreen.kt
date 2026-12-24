package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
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
import com.vyshnavpc.jobboard.domain.model.UsefulLink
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
    var sortBy by remember { mutableStateOf(UsefulLinkSort.RECENT) }
    var page by remember { mutableIntStateOf(1) }
    var response by remember { mutableStateOf<com.vyshnavpc.jobboard.domain.model.UsefulLinkListResponse?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var expandedIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var reloadNonce by remember { mutableIntStateOf(0) }

    var modalVisible by remember { mutableStateOf(false) }
    var editingLink by remember { mutableStateOf<UsefulLink?>(null) }
    var parentLink by remember { mutableStateOf<UsefulLink?>(null) }
    var deleteTarget by remember { mutableStateOf<UsefulLink?>(null) }
    var deleting by remember { mutableStateOf(false) }

    LaunchedEffect(searchQuery, sortBy, page, reloadNonce) {
        delay(if (searchQuery.isEmpty()) 0L else 180L)
        loading = true
        errorMessage = null
        try {
            response = container.contentRepository.fetchUsefulLinks(
                query = searchQuery,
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
            item(key = "sort") {
                StripeSelectField(
                    "",
                    "Sort: ${sortBy.label}",
                    UsefulLinkSort.entries.map { it.apiValue to "Sort: ${it.label}" },
                    { raw ->
                        sortBy = UsefulLinkSort.entries.firstOrNull { it.apiValue == raw } ?: UsefulLinkSort.RECENT
                        page = 1
                    }
                )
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
                                .padding(12.dp)
                        ) {
                            StripeLinkTextButton(
                                text = link.title,
                                onClick = { SafeUrlLauncher.openExternal(context, link.url) }
                            )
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
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            StripeOutlineButton("Open", onClick = { SafeUrlLauncher.openExternal(context, link.url) }, compact = true)
                            StripeOutlineButton("+ Sub", onClick = {
                                editingLink = null
                                parentLink = link
                                modalVisible = true
                            }, compact = true)
                            StripeOutlineButton("Edit", onClick = {
                                parentLink = null
                                editingLink = link
                                modalVisible = true
                            }, compact = true)
                            StripeLinkTextButton("Delete", color = JobboardTokens.Danger, onClick = { deleteTarget = link })
                            if (link.subLinks.isNotEmpty()) {
                                Spacer(Modifier.weight(1f))
                                StripeLinkTextButton(
                                    text = if (expanded) "Hide" else "Show",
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
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        StripeLinkTextButton(
                                            text = "↳ ${sub.title}",
                                            onClick = { SafeUrlLauncher.openExternal(context, sub.url) }
                                        )
                                        Text(Validators.extractHost(sub.url), fontSize = 11.sp, color = JobboardTokens.Muted)
                                    }
                                    StripeLinkTextButton("Edit", onClick = {
                                        parentLink = link
                                        editingLink = sub
                                        modalVisible = true
                                    })
                                    Spacer(Modifier.width(8.dp))
                                    StripeLinkTextButton("Del", color = JobboardTokens.Danger, onClick = { deleteTarget = sub })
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
