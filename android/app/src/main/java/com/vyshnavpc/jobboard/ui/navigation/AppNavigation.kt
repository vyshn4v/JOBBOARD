package com.vyshnavpc.jobboard.ui.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.ui.screens.*
import com.vyshnavpc.jobboard.ui.state.AppUiState
import java.net.URLDecoder
import java.net.URLEncoder

private object Routes {
    const val APPLICATIONS = "applications"
    const val DRAFTS = "drafts"
    const val DRAFT_DETAIL = "drafts/{draftId}"
    const val LOG = "log"
    const val JOB_DETAIL = "jobs/{jobId}"
    const val COMPANIES = "companies"
    const val COMPANY_DETAIL = "companies/{companyId}"
    const val HRS = "hrs"
    const val HR_DETAIL = "hrs/{hrId}"
    const val PREP = "prep"
    const val INTERVIEW_BANK = "interview-bank"
    const val MORE = "more"
    const val RESUMES = "resumes"
    const val USEFUL_LINKS = "useful-links"
    const val HACKER_NEWS = "hacker-news"
    const val ARCHIVE = "archive"
    const val ACCOUNT = "account"

    fun jobDetail(id: String) = "jobs/${URLEncoder.encode(id, "UTF-8")}"
    fun draftDetail(id: String) = "drafts/${URLEncoder.encode(id, "UTF-8")}"
    fun companyDetail(id: String) = "companies/${URLEncoder.encode(id, "UTF-8")}"
    fun hrDetail(id: String) = "hrs/${URLEncoder.encode(id, "UTF-8")}"
}

private data class BottomDestination(
    val route: String,
    val label: String,
    val icon: ImageVector
)

private val bottomDestinations = listOf(
    BottomDestination(Routes.APPLICATIONS, "Jobs", AppIcons.Briefcase),
    BottomDestination(Routes.COMPANIES, "Companies", AppIcons.Building),
    BottomDestination(Routes.HRS, "Contacts", AppIcons.Users),
    BottomDestination(Routes.HACKER_NEWS, "Hacker News", AppIcons.News),
    BottomDestination(Routes.MORE, "More", AppIcons.Grid)
)

@Composable
fun JobboardNavShell(
    container: AppContainer,
    uiState: AppUiState,
    biometricAvailable: Boolean,
    onRefreshShared: () -> Unit,
    onEnsureDriveFolder: () -> Unit,
    onToggleBiometricLock: (Boolean) -> Unit,
    onToggleScreenPrivacy: (Boolean) -> Unit,
    onSaveServerUrl: (String) -> String?,
    onSignOut: () -> Unit,
    onNotify: (String, Boolean) -> Unit,
    onDismissToast: () -> Unit
) {
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentDestination = backStackEntry?.destination
    val topLevelRoutes = bottomDestinations.map { it.route }.toSet()
    val isTopLevel = currentDestination?.route in topLevelRoutes

    Scaffold(
        containerColor = JobboardTokens.Bg,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        topBar = {
            if (isTopLevel) {
                Column(modifier = Modifier.fillMaxWidth().background(JobboardTokens.Bg)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(56.dp)
                            .padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        BrandLockup()
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = uiState.user?.email.orEmpty(),
                                fontSize = 11.sp,
                                color = JobboardTokens.Muted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.widthIn(max = 104.dp)
                            )
                            StripePrimaryButton(
                                text = "+ Log",
                                compact = true,
                                onClick = { navController.navigate(Routes.LOG) }
                            )
                        }
                    }
                    HorizontalDivider(thickness = 1.dp, color = JobboardTokens.Border)
                }
            }
        },
        bottomBar = {
            if (isTopLevel) {
                Column(modifier = Modifier.fillMaxWidth().background(JobboardTokens.SurfaceTint)) {
                    HorizontalDivider(thickness = 1.dp, color = JobboardTokens.Border)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(58.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        bottomDestinations.forEach { dest ->
                            val selected = currentDestination?.hierarchy?.any { it.route == dest.route } == true
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight()
                                    .clickable {
                                        navController.navigate(dest.route) {
                                            popUpTo(navController.graph.findStartDestination().id) {
                                                saveState = true
                                            }
                                            launchSingleTop = true
                                            restoreState = true
                                        }
                                    },
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center
                            ) {
                                Box(
                                    modifier = Modifier
                                        .width(28.dp)
                                        .height(2.dp)
                                        .background(if (selected) JobboardTokens.Indigo else JobboardTokens.SurfaceTint)
                                )
                                Spacer(Modifier.height(5.dp))
                                Icon(
                                    imageVector = dest.icon,
                                    contentDescription = dest.label,
                                    tint = if (selected) JobboardTokens.Indigo else JobboardTokens.Slate,
                                    modifier = Modifier.size(19.dp)
                                )
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    text = dest.label,
                                    fontSize = 10.sp,
                                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                    color = if (selected) JobboardTokens.Indigo else JobboardTokens.Slate,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding).imePadding()) {
            NavHost(
                navController = navController,
                startDestination = Routes.APPLICATIONS
            ) {
                composable(Routes.APPLICATIONS) {
                    ApplicationsScreen(
                        container = container,
                        companies = uiState.companies,
                        sharedDataVersion = uiState.sharedDataVersion,
                        onOpenDetail = { id -> navController.navigate(Routes.jobDetail(id)) },
                        onOpenLog = { navController.navigate(Routes.LOG) },
                        onNotify = onNotify
                    )
                }
                composable(Routes.DRAFTS) {
                    DraftsScreen(
                        container = container,
                        companies = uiState.companies,
                        sharedDataVersion = uiState.sharedDataVersion,
                        onBack = { navController.popBackStack() },
                        onOpenDetail = { id -> navController.navigate(Routes.draftDetail(id)) },
                        onOpenLog = { navController.navigate(Routes.LOG) },
                        onNotify = onNotify
                    )
                }
                composable(
                    route = Routes.DRAFT_DETAIL,
                    arguments = listOf(navArgument("draftId") { type = NavType.StringType })
                ) { entry ->
                    val draftId = URLDecoder.decode(entry.arguments?.getString("draftId").orEmpty(), "UTF-8")
                    DraftDetailScreen(
                        container = container,
                        draftId = draftId,
                        companies = uiState.companies,
                        allHrs = uiState.hrs,
                        allResumes = uiState.resumes,
                        onBack = { navController.popBackStack() },
                        onOpenCompany = { id -> navController.navigate(Routes.companyDetail(id)) },
                        onOpenHr = { id -> navController.navigate(Routes.hrDetail(id)) },
                        onOpenLiveJob = { id ->
                            navController.navigate(Routes.jobDetail(id)) {
                                popUpTo(Routes.DRAFT_DETAIL) { inclusive = true }
                            }
                        },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(Routes.LOG) {
                    LogApplicationScreen(
                        container = container,
                        companies = uiState.companies,
                        hrs = uiState.hrs,
                        resumes = uiState.resumes,
                        onBack = { navController.popBackStack() },
                        onCreated = { jobId ->
                            navController.popBackStack()
                            navController.navigate(Routes.jobDetail(jobId))
                        },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(
                    route = Routes.JOB_DETAIL,
                    arguments = listOf(navArgument("jobId") { type = NavType.StringType })
                ) { entry ->
                    val jobId = URLDecoder.decode(entry.arguments?.getString("jobId").orEmpty(), "UTF-8")
                    ApplicationDetailScreen(
                        container = container,
                        jobId = jobId,
                        allHrs = uiState.hrs,
                        allResumes = uiState.resumes,
                        onBack = { navController.popBackStack() },
                        onOpenCompany = { id -> navController.navigate(Routes.companyDetail(id)) },
                        onOpenHr = { id -> navController.navigate(Routes.hrDetail(id)) },
                        onOpenDraft = { id -> navController.navigate(Routes.draftDetail(id)) },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(Routes.COMPANIES) {
                    CompaniesScreen(
                        container = container,
                        companies = uiState.companies,
                        onOpenDetail = { id -> navController.navigate(Routes.companyDetail(id)) },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(
                    route = Routes.COMPANY_DETAIL,
                    arguments = listOf(navArgument("companyId") { type = NavType.StringType })
                ) { entry ->
                    val companyId = URLDecoder.decode(entry.arguments?.getString("companyId").orEmpty(), "UTF-8")
                    CompanyDetailScreen(
                        container = container,
                        companyId = companyId,
                        allHrs = uiState.hrs,
                        onBack = { navController.popBackStack() },
                        onOpenHr = { id -> navController.navigate(Routes.hrDetail(id)) },
                        onOpenJob = { id -> navController.navigate(Routes.jobDetail(id)) },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(Routes.HRS) {
                    HrContactsScreen(
                        container = container,
                        companies = uiState.companies,
                        hrs = uiState.hrs,
                        onOpenDetail = { id -> navController.navigate(Routes.hrDetail(id)) },
                        onOpenCompany = { id -> navController.navigate(Routes.companyDetail(id)) },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(
                    route = Routes.HR_DETAIL,
                    arguments = listOf(navArgument("hrId") { type = NavType.StringType })
                ) { entry ->
                    val hrId = URLDecoder.decode(entry.arguments?.getString("hrId").orEmpty(), "UTF-8")
                    HrDetailScreen(
                        container = container,
                        hrId = hrId,
                        companies = uiState.companies,
                        onBack = { navController.popBackStack() },
                        onOpenCompany = { id -> navController.navigate(Routes.companyDetail(id)) },
                        onOpenJob = { id -> navController.navigate(Routes.jobDetail(id)) },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(Routes.PREP) {
                    PrepHubScreen(
                        container = container,
                        onBack = { navController.popBackStack() },
                        onNotify = onNotify
                    )
                }
                composable(Routes.INTERVIEW_BANK) {
                    InterviewBankScreen(
                        container = container,
                        onBack = { navController.popBackStack() },
                        onNotify = onNotify
                    )
                }
                composable(Routes.MORE) {
                    MoreScreen(
                        user = uiState.user,
                        driveFolder = uiState.driveFolder,
                        resumeCount = uiState.resumes.size,
                        onOpenDrafts = { navController.navigate(Routes.DRAFTS) },
                        onOpenResumes = { navController.navigate(Routes.RESUMES) },
                        onOpenUsefulLinks = { navController.navigate(Routes.USEFUL_LINKS) },
                        onOpenLeetCode = { navController.navigate(Routes.PREP) },
                        onOpenInterviewBank = { navController.navigate(Routes.INTERVIEW_BANK) },
                        onOpenArchive = { navController.navigate(Routes.ARCHIVE) },
                        onOpenAccount = { navController.navigate(Routes.ACCOUNT) }
                    )
                }
                composable(Routes.RESUMES) {
                    ResumesScreen(
                        container = container,
                        resumes = uiState.resumes,
                        onBack = { navController.popBackStack() },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(Routes.USEFUL_LINKS) {
                    UsefulLinksScreen(
                        container = container,
                        onBack = { navController.popBackStack() },
                        onNotify = onNotify
                    )
                }
                composable(Routes.HACKER_NEWS) {
                    HackerNewsScreen(
                        container = container,
                        onBack = null,
                        onNotify = onNotify
                    )
                }
                composable(Routes.ARCHIVE) {
                    ArchiveScreen(
                        container = container,
                        companies = uiState.companies,
                        onBack = { navController.popBackStack() },
                        onOpenJob = { id -> navController.navigate(Routes.jobDetail(id)) },
                        onOpenCompany = { id -> navController.navigate(Routes.companyDetail(id)) },
                        onOpenHr = { id -> navController.navigate(Routes.hrDetail(id)) },
                        onRefreshShared = onRefreshShared,
                        onNotify = onNotify
                    )
                }
                composable(Routes.ACCOUNT) {
                    AccountSecurityScreen(
                        user = uiState.user,
                        serverBaseUrl = uiState.serverBaseUrl,
                        driveFolder = uiState.driveFolder,
                        ensuringDriveFolder = uiState.ensuringDriveFolder,
                        biometricLockEnabled = uiState.biometricLockEnabled,
                        biometricAvailable = biometricAvailable,
                        screenPrivacyEnabled = uiState.screenPrivacyEnabled,
                        onBack = { navController.popBackStack() },
                        onEnsureDriveFolder = onEnsureDriveFolder,
                        onToggleBiometricLock = onToggleBiometricLock,
                        onToggleScreenPrivacy = onToggleScreenPrivacy,
                        onSaveServerUrl = onSaveServerUrl,
                        onSignOut = onSignOut
                    )
                }
            }

            ToastBar(
                notice = uiState.toast,
                onDismiss = onDismissToast,
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }
}
