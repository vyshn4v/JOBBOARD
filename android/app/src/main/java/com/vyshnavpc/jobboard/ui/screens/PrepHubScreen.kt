package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.JobboardTokens
import com.vyshnavpc.jobboard.core.designsystem.StripeTopHeader
import com.vyshnavpc.jobboard.core.designsystem.TwoToneHeadline

private enum class PrepTab(val label: String) {
    LC_DASHBOARD("Dashboard"),
    LC_BOARD("LeetBoard"),
    LC_SEARCH("Search")
}

@Composable
fun PrepHubScreen(
    container: AppContainer,
    onBack: () -> Unit,
    onNotify: (String, Boolean) -> Unit
) {
    var activeTab by remember { mutableStateOf(PrepTab.LC_DASHBOARD) }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(title = "LeetCode", onBack = onBack)
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp)) {
            TwoToneHeadline(
                primary = "LeetCode.",
                muted = when (activeTab) {
                    PrepTab.LC_DASHBOARD -> "Track JS & SQL solved breakdowns and daily problems."
                    PrepTab.LC_BOARD -> "Manage status, scheduling, and notes on LeetBoard."
                    PrepTab.LC_SEARCH -> "Search cached catalog and add questions to LeetBoard."
                },
                fontSize = 20
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            PrepTab.entries.forEach { tab ->
                val selected = activeTab == tab
                Column(
                    modifier = Modifier
                        .clickable { activeTab = tab }
                        .background(if (selected) JobboardTokens.Bg else JobboardTokens.SurfaceTint)
                        .border(1.dp, if (selected) JobboardTokens.BorderStrong else JobboardTokens.Border)
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = tab.label,
                        fontSize = 13.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                        color = if (selected) JobboardTokens.Indigo else JobboardTokens.Slate,
                        maxLines = 1
                    )
                }
            }
        }
        HorizontalDivider(color = JobboardTokens.Border)

        Box(modifier = Modifier.weight(1f)) {
            when (activeTab) {
                PrepTab.LC_DASHBOARD -> LeetCodeDashboardTab(
                    container = container,
                    onGoToSearch = { activeTab = PrepTab.LC_SEARCH },
                    onNotify = onNotify
                )
                PrepTab.LC_BOARD -> LeetCodeBoardTab(
                    container = container,
                    onNotify = onNotify
                )
                PrepTab.LC_SEARCH -> LeetCodeSearchTab(
                    container = container,
                    onNotify = onNotify
                )
            }
        }
    }
}
