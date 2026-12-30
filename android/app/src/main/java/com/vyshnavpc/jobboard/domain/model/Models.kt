package com.vyshnavpc.jobboard.domain.model

import androidx.compose.runtime.Immutable

enum class ApplicationStatus(val apiValue: String) {
    SAVED("SAVED"),
    APPLIED("APPLIED"),
    SCREENING("SCREENING"),
    TAKE_HOME_ASSIGNMENT("TAKE_HOME_ASSIGNMENT"),
    INTERVIEW("INTERVIEW"),
    HOLD("HOLD"),
    OFFER("OFFER"),
    REJECTED("REJECTED"),
    WITHDRAWN("WITHDRAWN");

    val displayLabel: String
        get() = apiValue.replace('_', ' ')

    companion object {
        fun fromApi(value: String): ApplicationStatus =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) } ?: SAVED
    }
}

val WORK_MODES = listOf("Remote", "Hybrid", "On-site")
val WEBSITE_LABELS = listOf("main", "careers", "linkedin", "other")
val ALLOWED_RESUME_MIME_TYPES = setOf(
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)
const val MAX_RESUME_FILE_SIZE_BYTES = 10L * 1024L * 1024L

enum class LeetCodeDifficulty(val apiValue: String) {
    EASY("EASY"),
    MEDIUM("MEDIUM"),
    HARD("HARD");

    companion object {
        fun fromApi(value: String): LeetCodeDifficulty =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) } ?: MEDIUM
    }
}

enum class LeetCodeTrack(val apiValue: String) {
    JS("JS"),
    SQL("SQL");

    companion object {
        fun fromApi(value: String): LeetCodeTrack =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) } ?: JS
    }
}

enum class LeetCodeStatus(val apiValue: String) {
    TODO("TODO"),
    ATTEMPTED("ATTEMPTED"),
    SOLVED("SOLVED");

    companion object {
        fun fromApi(value: String): LeetCodeStatus =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) } ?: TODO
    }
}

enum class LeetCodeUrgency(val apiValue: String) {
    TODAY("TODAY"),
    DELAYED("DELAYED"),
    TOO_DELAYED("TOO_DELAYED"),
    SOLVED("SOLVED");

    companion object {
        fun fromApi(value: String): LeetCodeUrgency =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) } ?: SOLVED
    }
}

enum class JobSortOption(val apiValue: String, val label: String) {
    RECENT("recent", "Recent applied"),
    COMPANY("company", "Company name"),
    STATUS("status", "Status")
}

enum class UsefulLinkSort(val apiValue: String, val label: String) {
    RECENT("recent", "Newest added"),
    OLDEST("oldest", "Oldest added"),
    TITLE("title", "Title A–Z")
}

enum class UsefulLinkReadFilter(val apiValue: String, val label: String) {
    ALL("ALL", "All links"),
    UNREAD("UNREAD", "Unread"),
    READ("READ", "Read")
}

enum class HackerNewsDigestFilter(val label: String) {
    ALL("All"),
    NEW("New"),
    EMAILED("Emailed")
}

enum class HackerNewsSortOption(val label: String) {
    RANK("Newest order"),
    POINTS("Most points"),
    COMMENTS("Most comments")
}

@Immutable
data class AuthUser(
    val id: String,
    val email: String,
    val fullName: String?,
    val avatarUrl: String?,
    val driveFolderId: String?
)

@Immutable
data class AuthSessionState(
    val authenticated: Boolean,
    val user: AuthUser?
)

@Immutable
data class DriveFolderStatus(
    val folderId: String?,
    val folderName: String?,
    val folderUrl: String?
)

@Immutable
data class CompanyWebsite(
    val id: String,
    val companyId: String,
    val url: String,
    val label: String,
    val isPrimary: Boolean,
    val createdAt: String
)

@Immutable
data class Company(
    val id: String,
    val name: String,
    val industry: String?,
    val location: String?,
    val notes: String?,
    val websites: List<CompanyWebsite>,
    val hrCount: Int,
    val applicationCount: Int,
    val archivedAt: String?,
    val createdAt: String,
    val updatedAt: String
)

@Immutable
data class HrSummary(
    val id: String,
    val fullName: String,
    val roleTitle: String?,
    val email: String?
)

@Immutable
data class HrContact(
    val id: String,
    val companyId: String?,
    val companyName: String?,
    val fullName: String,
    val email: String?,
    val phone: String?,
    val linkedinUrl: String?,
    val roleTitle: String?,
    val notes: String?,
    val applicationCount: Int,
    val archivedAt: String?,
    val createdAt: String,
    val updatedAt: String
)

@Immutable
data class Resume(
    val id: String,
    val title: String,
    val version: Int,
    val fileName: String,
    val mimeType: String,
    val fileSizeBytes: Long,
    val driveFileId: String?,
    val driveUrl: String,
    val applicationCount: Int,
    val archivedAt: String?,
    val createdAt: String
)

@Immutable
data class DriveUploadSession(
    val uploadUrl: String,
    val folderId: String,
    val fileName: String,
    val version: Int
)

@Immutable
data class StatusHistoryEntry(
    val id: String,
    val fromStatus: ApplicationStatus?,
    val toStatus: ApplicationStatus,
    val changedAt: String
)

@Immutable
data class JobApplicationNote(
    val id: String,
    val content: String,
    val createdAt: String
)

@Immutable
data class JobApplicationListItem(
    val id: String,
    val jobTitle: String,
    val jobUrl: String?,
    val status: ApplicationStatus,
    val appliedAt: String,
    val workMode: String?,
    val salaryRange: String?,
    val location: String?,
    val companyId: String,
    val companyName: String,
    val websiteId: String?,
    val websiteUrl: String?,
    val hrContacts: List<HrSummary>,
    val resumeId: String?,
    val resumeTitle: String?,
    val resumeVersion: Int?,
    val resumeDriveUrl: String?,
    val isDraft: Boolean = false,
    val source: String = "web",
    val externalRef: String? = null,
    val promotedAt: String? = null,
    val archivedAt: String?,
    val createdAt: String,
    val updatedAt: String
)

@Immutable
data class JobCompanyDetail(
    val id: String,
    val name: String,
    val industry: String?,
    val location: String?,
    val notes: String?,
    val websites: List<CompanyWebsite>
)

@Immutable
data class JobApplicationDetail(
    val id: String,
    val jobTitle: String,
    val jobUrl: String?,
    val status: ApplicationStatus,
    val appliedAt: String,
    val workMode: String?,
    val salaryRange: String?,
    val location: String?,
    val notes: String?,
    val company: JobCompanyDetail,
    val selectedWebsite: CompanyWebsite?,
    val hrContacts: List<HrContact>,
    val resume: Resume?,
    val statusHistory: List<StatusHistoryEntry>,
    val noteEntries: List<JobApplicationNote> = emptyList(),
    val isDraft: Boolean = false,
    val source: String = "web",
    val externalRef: String? = null,
    val promotedAt: String? = null,
    val archivedAt: String?,
    val createdAt: String,
    val updatedAt: String
)

@Immutable
data class LocationOption(
    val name: String,
    val iso2: String? = null
)

@Immutable
data class LeetCodeTag(
    val name: String,
    val slug: String
)

@Immutable
data class LeetCodeTagOption(
    val name: String,
    val slug: String,
    val questionCount: Int
)

@Immutable
data class LeetCodeDifficultyCounts(
    val low: Int,
    val medium: Int,
    val high: Int,
    val total: Int
)

@Immutable
data class LeetCodeCatalogSyncStatus(
    val catalogCount: Int,
    val remoteTotal: Int,
    val latestFrontendId: String?,
    val lastCheckedAt: String?,
    val lastSyncedAt: String?,
    val isStale: Boolean
)

@Immutable
data class LeetCodeCatalogSyncResult(
    val synced: Boolean,
    val reason: String,
    val upsertedCount: Int,
    val status: LeetCodeCatalogSyncStatus
)

@Immutable
data class LeetCodeCatalogQuestion(
    val frontendQuestionId: String,
    val title: String,
    val titleSlug: String,
    val difficulty: LeetCodeDifficulty,
    val track: LeetCodeTrack,
    val topicTags: List<LeetCodeTag>,
    val acRate: Double?,
    val isPaidOnly: Boolean,
    val inLeetBoard: Boolean,
    val boardQuestionId: String?,
    val boardStatus: LeetCodeStatus?,
    val isDailyTask: Boolean
)

@Immutable
data class LeetCodeActiveQuestionSummary(
    val id: String,
    val frontendQuestionId: String?,
    val title: String,
    val titleSlug: String,
    val status: LeetCodeStatus,
    val assignedDate: String,
    val delayDays: Int,
    val urgency: LeetCodeUrgency
)

@Immutable
data class LeetCodeSearchResponse(
    val items: List<LeetCodeCatalogQuestion>,
    val total: Int,
    val page: Int,
    val limit: Int,
    val syncStatus: LeetCodeCatalogSyncStatus,
    val activeUnsolvedQuestion: LeetCodeActiveQuestionSummary?
)

@Immutable
data class LeetCodeQuestion(
    val id: String,
    val frontendQuestionId: String?,
    val title: String,
    val titleSlug: String,
    val difficulty: LeetCodeDifficulty,
    val track: LeetCodeTrack,
    val topicTags: List<LeetCodeTag>,
    val acRate: Double?,
    val isPaidOnly: Boolean,
    val status: LeetCodeStatus,
    val dailyTaskDate: String?,
    val isDailyTaskToday: Boolean,
    val assignedDate: String,
    val delayDays: Int,
    val urgency: LeetCodeUrgency,
    val solvedAt: String?,
    val notes: String?,
    val createdAt: String,
    val updatedAt: String
)

@Immutable
data class LeetCodeDashboard(
    val jsSolved: LeetCodeDifficultyCounts,
    val sqlSolved: LeetCodeDifficultyCounts,
    val totalInBoard: Int,
    val dailyTasks: List<LeetCodeQuestion>,
    val syncStatus: LeetCodeCatalogSyncStatus
)

@Immutable
data class ImportSolvedLeetCodeItem(
    val titleSlug: String,
    val frontendQuestionId: String,
    val title: String,
    val difficulty: LeetCodeDifficulty,
    val track: LeetCodeTrack,
    val solvedAt: String
)

@Immutable
data class ImportSolvedResult(
    val importedCount: Int,
    val unmatchedItems: List<String>
)

@Immutable
data class HackerNewsStory(
    val hnId: String,
    val rank: Int,
    val title: String,
    val url: String,
    val domain: String?,
    val points: Int?,
    val author: String?,
    val postedAt: String?,
    val ageText: String?,
    val commentsCount: Int?,
    val commentsUrl: String,
    val isNew: Boolean,
    val firstSeenAt: String,
    val lastSeenAt: String,
    val emailedAt: String?
)

@Immutable
data class HackerNewsDigestStatus(
    val emailConfigured: Boolean,
    val digestEnabled: Boolean,
    val recipientEmail: String,
    val scheduleTime: String,
    val scheduleTimezone: String,
    val lastSyncedAt: String?,
    val lastEmailedAt: String?,
    val newCount: Int,
    val totalTracked: Int,
    val lastRunError: String?
)

@Immutable
data class HackerNewsFeedResponse(
    val stories: List<HackerNewsStory>,
    val status: HackerNewsDigestStatus
)

@Immutable
data class HackerNewsSyncResult(
    val stories: List<HackerNewsStory>,
    val status: HackerNewsDigestStatus,
    val fetchedCount: Int,
    val newCount: Int
)

@Immutable
data class HackerNewsEmailPreview(
    val subject: String,
    val html: String,
    val text: String,
    val storyCount: Int,
    val scope: String,
    val recipientEmail: String
)

@Immutable
data class HackerNewsSendDigestResult(
    val sent: Boolean,
    val reason: String,
    val recipientEmail: String,
    val sentCount: Int,
    val status: HackerNewsDigestStatus
)

@Immutable
data class UsefulLink(
    val id: String,
    val parentId: String?,
    val title: String,
    val url: String,
    val readAt: String? = null,
    val isRead: Boolean = false,
    val createdAt: String,
    val updatedAt: String,
    val subLinks: List<UsefulLink>
)

@Immutable
data class UsefulLinkListResponse(
    val items: List<UsefulLink>,
    val total: Int,
    val page: Int,
    val limit: Int,
    val totalPages: Int
)

@Immutable
data class ToastNotice(
    val id: Long,
    val message: String,
    val isError: Boolean = false
)
