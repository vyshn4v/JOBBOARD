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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.Company
import com.vyshnavpc.jobboard.domain.model.Validators

@Composable
fun CompaniesScreen(
    container: AppContainer,
    companies: List<Company>,
    onOpenDetail: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var showAddDialog by remember { mutableStateOf(false) }

    val filtered = remember(companies, searchQuery) {
        val q = searchQuery.trim().lowercase()
        if (q.isEmpty()) companies else companies.filter { company ->
            buildString {
                append(company.name)
                append(' ')
                append(company.industry.orEmpty())
                append(' ')
                append(company.location.orEmpty())
                company.websites.forEach {
                    append(' ')
                    append(it.url)
                }
            }.lowercase().contains(q)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item(key = "hero") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                TwoToneHeadline("Companies.", "Directory of saved companies and website links.", fontSize = 21)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StripePrimaryButton("+ Add company", onClick = { showAddDialog = true }, compact = true)
                    StripeOutlineButton("Refresh", onClick = onRefreshShared, compact = true)
                }
            }
        }
        item(key = "search") {
            StripeSearchField(searchQuery, { searchQuery = it }, "Search company or website")
        }
        item(key = "meta") {
            StripeMetaBar("${filtered.size} ${if (filtered.size == 1) "company" else "companies"}")
        }
        if (filtered.isEmpty()) {
            item(key = "empty") { StripeEmptyState("No companies found.") }
        } else {
            items(filtered, key = { it.id }) { company ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                        .background(JobboardTokens.Bg)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(JobboardTokens.SurfaceTint)
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(company.name, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = JobboardTokens.Navy)
                            Text(
                                text = listOfNotNull(company.industry, company.location).joinToString(" • ").ifEmpty { "—" },
                                fontSize = 12.sp,
                                color = JobboardTokens.Muted
                            )
                        }
                        StripeLinkTextButton("Details ›", onClick = { onOpenDetail(company.id) })
                    }
                    HorizontalDivider(color = JobboardTokens.Border)
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${company.hrCount} HRs • ${company.applicationCount} apps",
                            style = TextStyle(color = JobboardTokens.Slate, fontSize = 12.sp, fontFeatureSettings = JobboardTokens.TabularStyle)
                        )
                        val primarySite = company.websites.firstOrNull { it.isPrimary } ?: company.websites.firstOrNull()
                        if (primarySite != null) {
                            StripeLinkTextButton(
                                text = "${Validators.formatHostPath(primarySite.url).take(22)} ↗",
                                onClick = { SafeUrlLauncher.openExternal(context, primarySite.url) }
                            )
                        }
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        CompanyFormDialog(
            container = container,
            editingCompany = null,
            onDismiss = { showAddDialog = false },
            onSaved = {
                onRefreshShared()
                showAddDialog = false
            },
            onNotify = onNotify
        )
    }
}
