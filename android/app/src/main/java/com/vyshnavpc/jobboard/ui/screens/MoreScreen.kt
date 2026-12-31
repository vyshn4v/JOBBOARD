package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.domain.model.AuthUser
import com.vyshnavpc.jobboard.domain.model.DriveFolderStatus

@Composable
fun MoreScreen(
    user: AuthUser?,
    driveFolder: DriveFolderStatus?,
    resumeCount: Int,
    onOpenDrafts: () -> Unit,
    onOpenResumes: () -> Unit,
    onOpenUsefulLinks: () -> Unit,
    onOpenLeetCode: () -> Unit,
    onOpenInterviewBank: () -> Unit,
    onOpenArchive: () -> Unit,
    onOpenAccount: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(JobboardTokens.Bg)
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        TwoToneHeadline("Workspace.", "Resumes, links, LeetCode, archive, and security.", fontSize = 21)

        if (user != null) {
            StripeCard(backgroundColor = JobboardTokens.SurfaceTint, padding = 12.dp) {
                Text(user.fullName ?: "Signed in", fontWeight = FontWeight.SemiBold, color = JobboardTokens.Navy, fontSize = 15.sp)
                Text(user.email, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(6.dp))
                Text(
                    text = if (!driveFolder?.folderId.isNullOrBlank()) {
                        "Google Drive folder ready"
                    } else {
                        "Google Drive folder not configured yet"
                    },
                    fontSize = 12.sp,
                    color = if (!driveFolder?.folderId.isNullOrBlank()) JobboardTokens.EasyText else JobboardTokens.MediumText
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                .background(JobboardTokens.Bg)
        ) {
            MoreRow(AppIcons.Briefcase, "Drafts", "Review Muse drafts, attach resumes, and move to Jobs", onOpenDrafts)
            HorizontalDivider(color = JobboardTokens.Border)
            MoreRow(AppIcons.File, "Resumes", "$resumeCount tracked versions in Google Drive", onOpenResumes)
            HorizontalDivider(color = JobboardTokens.Border)
            MoreRow(AppIcons.Link, "Useful Links", "Saved documentation, references, and sub-links", onOpenUsefulLinks)
            HorizontalDivider(color = JobboardTokens.Border)
            MoreRow(AppIcons.Code, "LeetCode", "Dashboard, LeetBoard, and problem catalog search", onOpenLeetCode)
            HorizontalDivider(color = JobboardTokens.Border)
            MoreRow(AppIcons.Grid, "Interview Bank", "Saved Q&A, tags, and persisted AI answers", onOpenInterviewBank)
            HorizontalDivider(color = JobboardTokens.Border)
            MoreRow(AppIcons.Archive, "Archive", "Restore archived jobs, HRs, companies, and resumes", onOpenArchive)
            HorizontalDivider(color = JobboardTokens.Border)
            MoreRow(AppIcons.Shield, "Account & Security", "Drive folder, biometric lock, privacy, and sign out", onOpenAccount)
        }
    }
}

@Composable
private fun MoreRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = JobboardTokens.Indigo,
            modifier = Modifier.size(20.dp)
        )
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold, color = JobboardTokens.Navy, fontSize = 15.sp)
            Text(subtitle, style = MaterialTheme.typography.bodySmall)
        }
        Text("›", fontSize = 20.sp, color = JobboardTokens.Muted)
    }
}
