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
import com.vyshnavpc.jobboard.domain.model.Company
import com.vyshnavpc.jobboard.domain.model.HrContact

@Composable
fun HrContactsScreen(
    container: AppContainer,
    companies: List<Company>,
    hrs: List<HrContact>,
    onOpenDetail: (String) -> Unit,
    onRefreshShared: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var companyFilter by remember { mutableStateOf("ALL") }
    var showAdd by remember { mutableStateOf(false) }

    val filtered = remember(hrs, searchQuery, companyFilter) {
        val q = searchQuery.trim().lowercase()
        hrs.filter { hr ->
            if (companyFilter != "ALL" && hr.companyId != companyFilter) return@filter false
            if (q.isEmpty()) return@filter true
            listOf(hr.fullName, hr.roleTitle.orEmpty(), hr.email.orEmpty(), hr.companyName.orEmpty())
                .joinToString(" ").lowercase().contains(q)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item(key = "hero") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                TwoToneHeadline("HR contacts.", "Recruiters and hiring contacts across your applications.", fontSize = 21)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StripePrimaryButton("+ Add HR contact", onClick = { showAdd = true }, compact = true)
                    StripeOutlineButton("Refresh", onClick = onRefreshShared, compact = true)
                }
            }
        }
        item(key = "search") {
            StripeSearchField(searchQuery, { searchQuery = it }, "Search HR name, role, or email")
        }
        item(key = "filter") {
            StripeSelectField(
                label = "",
                selectedLabel = if (companyFilter == "ALL") {
                    "Company: All"
                } else {
                    companies.firstOrNull { it.id == companyFilter }?.name ?: "Company"
                },
                options = listOf("ALL" to "Company: All") + companies.map { it.id to it.name },
                onSelect = { companyFilter = it }
            )
        }
        item(key = "meta") {
            StripeMetaBar("${filtered.size} ${if (filtered.size == 1) "contact" else "contacts"}")
        }
        if (filtered.isEmpty()) {
            item(key = "empty") { StripeEmptyState("No HR contacts match the current filters.") }
        } else {
            items(filtered, key = { it.id }) { hr ->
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
                            Text(hr.fullName, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = JobboardTokens.Navy)
                            Text(
                                text = listOfNotNull(hr.roleTitle, hr.companyName ?: "Unassigned").joinToString(" • "),
                                fontSize = 12.sp,
                                color = JobboardTokens.Muted
                            )
                        }
                        StripeLinkTextButton("Details ›", onClick = { onOpenDetail(hr.id) })
                    }
                    HorizontalDivider(color = JobboardTokens.Border)
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (!hr.email.isNullOrBlank()) {
                            StripeLinkTextButton("Email", onClick = { SafeUrlLauncher.openEmail(context, hr.email) })
                        }
                        if (!hr.phone.isNullOrBlank()) {
                            StripeLinkTextButton("Call", onClick = { SafeUrlLauncher.openDialer(context, hr.phone) })
                        }
                        if (!hr.linkedinUrl.isNullOrBlank()) {
                            StripeLinkTextButton("LinkedIn ↗", onClick = { SafeUrlLauncher.openExternal(context, hr.linkedinUrl) })
                        }
                        Spacer(Modifier.weight(1f))
                        Text("${hr.applicationCount} apps", fontSize = 12.sp, color = JobboardTokens.Muted)
                    }
                }
            }
        }
    }

    if (showAdd) {
        HrFormDialog(
            container = container,
            companies = companies,
            defaultCompanyId = companyFilter.takeIf { it != "ALL" },
            editingHr = null,
            onDismiss = { showAdd = false },
            onSaved = {
                onRefreshShared()
                showAdd = false
            },
            onNotify = onNotify
        )
    }
}
