package com.vyshnavpc.jobboard.data.dto

import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.serialization.Serializable

@Serializable
data class OkDto(val ok: Boolean = true)

@Serializable
data class AuthUserDto(
    val id: String,
    val email: String,
    val fullName: String? = null,
    val avatarUrl: String? = null,
    val driveFolderId: String? = null
)

@Serializable
data class AuthSessionStateDto(
    val authenticated: Boolean,
    val user: AuthUserDto? = null
)

@Serializable
data class MobileAuthExchangeInputDto(
    val code: String,
    val codeVerifier: String
)

@Serializable
data class MobileAuthExchangeResultDto(
    val token: String,
    val user: AuthUserDto,
    val expiresAt: String
)

@Serializable
data class DriveFolderStatusDto(
    val folderId: String? = null,
    val folderName: String? = null,
    val folderUrl: String? = null
)

@Serializable
data class CompanyWebsiteDto(
    val id: String,
    val companyId: String,
    val url: String,
    val label: String,
    val isPrimary: Boolean,
    val createdAt: String
)

@Serializable
data class CreateWebsiteInputDto(
    val url: String,
    val label: String? = null,
    val isPrimary: Boolean? = null
)

@Serializable
data class CompanyDto(
    val id: String,
    val name: String,
    val industry: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val websites: List<CompanyWebsiteDto> = emptyList(),
    val hrCount: Int = 0,
    val applicationCount: Int = 0,
    val cautiousApplicationCount: Int = 0,
    val archivedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = ""
)

@Serializable
data class CreateCompanyInputDto(
    val name: String,
    val industry: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val websiteUrl: String? = null,
    val websiteLabel: String? = null
)

@Serializable
data class UpdateCompanyInputDto(
    val name: String? = null,
    val industry: String? = null,
    val location: String? = null,
    val notes: String? = null
)

@Serializable
data class ArchiveInputDto(val archived: Boolean)

@Serializable
data class HrSummaryDto(
    val id: String,
    val fullName: String,
    val roleTitle: String? = null,
    val email: String? = null
)

@Serializable
data class HrCompanyLinkDto(
    val id: String,
    val name: String,
    val applicationCount: Int = 0,
    val cautiousApplicationCount: Int = 0
)

@Serializable
data class HrLinkedApplicationDto(
    val id: String,
    val jobTitle: String,
    val companyId: String,
    val companyName: String,
    val status: String,
    val appliedAt: String,
    val cautionedAt: String? = null,
    val cautionReason: String? = null,
    val archivedAt: String? = null
)

@Serializable
data class HrContactDto(
    val id: String,
    val companyId: String? = null,
    val companyName: String? = null,
    val fullName: String,
    val email: String? = null,
    val phone: String? = null,
    val linkedinUrl: String? = null,
    val roleTitle: String? = null,
    val notes: String? = null,
    val applicationCount: Int = 0,
    val archivedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val emails: List<String> = emptyList(),
    val phones: List<String> = emptyList(),
    val cautiousApplicationCount: Int = 0,
    val linkedCompanies: List<HrCompanyLinkDto> = emptyList(),
    val linkedApplications: List<HrLinkedApplicationDto> = emptyList()
)

@Serializable
data class CreateHrContactInputDto(
    val companyId: String? = null,
    val fullName: String,
    val email: String? = null,
    val phone: String? = null,
    val linkedinUrl: String? = null,
    val roleTitle: String? = null,
    val notes: String? = null,
    val emails: List<String>? = null,
    val phones: List<String>? = null
)

@Serializable
data class UpdateHrContactInputDto(
    val companyId: String? = null,
    val fullName: String? = null,
    val email: String? = null,
    val phone: String? = null,
    val linkedinUrl: String? = null,
    val roleTitle: String? = null,
    val notes: String? = null,
    val emails: List<String>? = null,
    val phones: List<String>? = null
)

@Serializable
data class ResumeDto(
    val id: String,
    val title: String,
    val version: Int = 1,
    val fileName: String,
    val mimeType: String,
    val fileSizeBytes: Long = 0,
    val driveFileId: String? = null,
    val driveUrl: String,
    val applicationCount: Int = 0,
    val archivedAt: String? = null,
    val createdAt: String = ""
)

@Serializable
data class CreateDriveUploadSessionInputDto(
    val fileName: String,
    val mimeType: String,
    val fileSizeBytes: Long
)

@Serializable
data class DriveUploadSessionDto(
    val uploadUrl: String,
    val folderId: String,
    val fileName: String,
    val version: Int = 1
)

@Serializable
data class CreateResumeInputDto(
    val title: String,
    val version: Int? = null,
    val fileName: String? = null,
    val mimeType: String? = null,
    val fileSizeBytes: Long? = null,
    val driveFileId: String? = null,
    val driveUrl: String? = null
)

@Serializable
data class StatusHistoryEntryDto(
    val id: String,
    val fromStatus: String? = null,
    val toStatus: String,
    val changedAt: String
)

@Serializable
data class JobApplicationNoteDto(
    val id: String,
    val content: String,
    val createdAt: String
)

@Serializable
data class AddJobApplicationNoteInputDto(
    val content: String
)

@Serializable
data class JobApplicationListItemDto(
    val id: String,
    val jobTitle: String,
    val jobUrl: String? = null,
    val status: String,
    val appliedAt: String,
    val workMode: String? = null,
    val salaryRange: String? = null,
    val location: String? = null,
    val companyId: String,
    val companyName: String,
    val websiteId: String? = null,
    val websiteUrl: String? = null,
    val hrContacts: List<HrSummaryDto> = emptyList(),
    val resumeId: String? = null,
    val resumeTitle: String? = null,
    val resumeVersion: Int? = null,
    val resumeDriveUrl: String? = null,
    val isDraft: Boolean = false,
    val source: String = "web",
    val externalRef: String? = null,
    val promotedAt: String? = null,
    val archivedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val cautionedAt: String? = null,
    val cautionReason: String? = null
)

@Serializable
data class JobCompanyDetailDto(
    val id: String,
    val name: String,
    val industry: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val websites: List<CompanyWebsiteDto> = emptyList(),
    val cautiousApplicationCount: Int = 0
)

@Serializable
data class JobApplicationDetailDto(
    val id: String,
    val jobTitle: String,
    val jobUrl: String? = null,
    val status: String,
    val appliedAt: String,
    val workMode: String? = null,
    val salaryRange: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val company: JobCompanyDetailDto,
    val selectedWebsite: CompanyWebsiteDto? = null,
    val hrContacts: List<HrContactDto> = emptyList(),
    val resume: ResumeDto? = null,
    val statusHistory: List<StatusHistoryEntryDto> = emptyList(),
    val noteEntries: List<JobApplicationNoteDto> = emptyList(),
    val isDraft: Boolean = false,
    val source: String = "web",
    val externalRef: String? = null,
    val promotedAt: String? = null,
    val archivedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val cautionedAt: String? = null,
    val cautionReason: String? = null
)

@Serializable
data class CautiousApplicationMatchDto(
    val id: String,
    val jobTitle: String,
    val companyId: String,
    val companyName: String,
    val status: String,
    val appliedAt: String,
    val cautionedAt: String,
    val cautionReason: String? = null,
    val archivedAt: String? = null,
    val matchedCompany: Boolean = false,
    val matchedHrIds: List<String> = emptyList(),
    val hrContacts: List<HrSummaryDto> = emptyList()
)

@Serializable
data class UpdateJobCautionInputDto(
    val cautious: Boolean,
    val reason: String? = null
)

@Serializable
data class CreateJobApplicationInputDto(
    val jobTitle: String,
    val jobUrl: String? = null,
    val status: String? = null,
    val appliedAt: String? = null,
    val salaryRange: String? = null,
    val workMode: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val companyId: String? = null,
    val newCompany: CreateCompanyInputDto? = null,
    val websiteId: String? = null,
    val newWebsiteUrl: String? = null,
    val hrContactIds: List<String>? = null,
    val newHrContacts: List<CreateHrContactInputDto>? = null,
    val resumeId: String? = null,
    val newResume: CreateResumeInputDto? = null
)

@Serializable
data class UpdateJobStatusInputDto(val status: String)

@Serializable
data class UpdateJobApplicationInputDto(
    val jobTitle: String? = null,
    val jobUrl: String? = null,
    val appliedAt: String? = null,
    val salaryRange: String? = null,
    val workMode: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val websiteId: String? = null,
    val hrContactIds: List<String>? = null,
    val resumeId: String? = null
)

@Serializable
data class UpdateDraftJobApplicationInputDto(
    val jobTitle: String? = null,
    val jobUrl: String? = null,
    val status: String? = null,
    val appliedAt: String? = null,
    val salaryRange: String? = null,
    val workMode: String? = null,
    val location: String? = null,
    val notes: String? = null,
    val externalRef: String? = null,
    val companyId: String? = null,
    val websiteId: String? = null,
    val hrContactIds: List<String>? = null,
    val resumeId: String? = null
)

@Serializable
data class PromoteDraftJobApplicationInputDto(
    val status: String? = null,
    val appliedAt: String? = null,
    val resumeId: String? = null
)

@Serializable
data class LocationDto(
    val name: String,
    val iso2: String? = null
)

@Serializable
data class LeetCodeTagDto(val name: String, val slug: String)

@Serializable
data class LeetCodeTagOptionDto(
    val name: String,
    val slug: String,
    val questionCount: Int = 0
)

@Serializable
data class LeetCodeDifficultyCountsDto(
    val low: Int = 0,
    val medium: Int = 0,
    val high: Int = 0,
    val total: Int = 0
)

@Serializable
data class LeetCodeCatalogSyncStatusDto(
    val catalogCount: Int = 0,
    val remoteTotal: Int = 0,
    val latestFrontendId: String? = null,
    val lastCheckedAt: String? = null,
    val lastSyncedAt: String? = null,
    val isStale: Boolean = false
)

@Serializable
data class LeetCodeCatalogSyncResultDto(
    val synced: Boolean = false,
    val reason: String = "up_to_date",
    val upsertedCount: Int = 0,
    val status: LeetCodeCatalogSyncStatusDto
)

@Serializable
data class LeetCodeCatalogQuestionDto(
    val frontendQuestionId: String,
    val title: String,
    val titleSlug: String,
    val difficulty: String,
    val track: String,
    val topicTags: List<LeetCodeTagDto> = emptyList(),
    val acRate: Double? = null,
    val isPaidOnly: Boolean = false,
    val inLeetBoard: Boolean = false,
    val boardQuestionId: String? = null,
    val boardStatus: String? = null,
    val isDailyTask: Boolean = false
)

@Serializable
data class LeetCodeActiveQuestionSummaryDto(
    val id: String,
    val frontendQuestionId: String? = null,
    val title: String,
    val titleSlug: String,
    val status: String,
    val assignedDate: String,
    val delayDays: Int = 0,
    val urgency: String = "TODAY"
)

@Serializable
data class LeetCodeSearchResponseDto(
    val items: List<LeetCodeCatalogQuestionDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val limit: Int = 25,
    val syncStatus: LeetCodeCatalogSyncStatusDto,
    val activeUnsolvedQuestion: LeetCodeActiveQuestionSummaryDto? = null
)

@Serializable
data class LeetCodeQuestionDto(
    val id: String,
    val frontendQuestionId: String? = null,
    val title: String,
    val titleSlug: String,
    val difficulty: String,
    val track: String,
    val topicTags: List<LeetCodeTagDto> = emptyList(),
    val acRate: Double? = null,
    val isPaidOnly: Boolean = false,
    val status: String,
    val dailyTaskDate: String? = null,
    val isDailyTaskToday: Boolean = false,
    val assignedDate: String,
    val delayDays: Int = 0,
    val urgency: String = "TODAY",
    val solvedAt: String? = null,
    val notes: String? = null,
    val createdAt: String = "",
    val updatedAt: String = ""
)

@Serializable
data class LeetCodeDashboardDto(
    val jsSolved: LeetCodeDifficultyCountsDto,
    val sqlSolved: LeetCodeDifficultyCountsDto,
    val totalInBoard: Int = 0,
    val dailyTasks: List<LeetCodeQuestionDto> = emptyList(),
    val syncStatus: LeetCodeCatalogSyncStatusDto
)

@Serializable
data class SaveLeetCodeQuestionInputDto(
    val titleSlug: String,
    val frontendQuestionId: String? = null,
    val title: String? = null,
    val difficulty: String? = null,
    val track: String? = null,
    val topicTags: List<LeetCodeTagDto>? = null,
    val acRate: Double? = null,
    val isPaidOnly: Boolean? = null,
    val status: String? = null,
    val setForToday: Boolean? = null,
    val notes: String? = null
)

@Serializable
data class UpdateLeetCodeQuestionInputDto(
    val status: String? = null,
    val track: String? = null,
    val setForToday: Boolean? = null,
    val notes: String? = null
)

@Serializable
data class SyncLeetCodeCatalogInputDto(val force: Boolean = false)

@Serializable
data class ImportSolvedLeetCodeItemInputDto(
    val titleSlug: String,
    val frontendQuestionId: String,
    val title: String,
    val difficulty: String,
    val track: String,
    val solvedAt: String
)

@Serializable
data class ImportSolvedLeetCodeBatchInputDto(val items: List<ImportSolvedLeetCodeItemInputDto>)

@Serializable
data class ImportSolvedResultDto(
    val importedCount: Int = 0,
    val unmatchedItems: List<String> = emptyList()
)

@Serializable
data class HackerNewsStoryDto(
    val hnId: String,
    val rank: Int,
    val title: String,
    val url: String,
    val domain: String? = null,
    val points: Int? = null,
    val author: String? = null,
    val postedAt: String? = null,
    val ageText: String? = null,
    val commentsCount: Int? = null,
    val commentsUrl: String,
    val isNew: Boolean = false,
    val firstSeenAt: String = "",
    val lastSeenAt: String = "",
    val emailedAt: String? = null,
    val isRead: Boolean = false,
    val readAt: String? = null
)

@Serializable
data class HackerNewsDigestStatusDto(
    val emailConfigured: Boolean = false,
    val digestEnabled: Boolean = false,
    val recipientEmail: String = "",
    val scheduleTime: String = "07:00",
    val scheduleTimezone: String = "Asia/Kolkata",
    val lastSyncedAt: String? = null,
    val lastEmailedAt: String? = null,
    val newCount: Int = 0,
    val totalTracked: Int = 0,
    val lastRunError: String? = null,
    val unreadCount: Int = 0,
    val lastSyncError: String? = null
)

@Serializable
data class HackerNewsFeedResponseDto(
    val stories: List<HackerNewsStoryDto> = emptyList(),
    val status: HackerNewsDigestStatusDto,
    val total: Int? = null,
    val page: Int? = null,
    val limit: Int? = null,
    val totalPages: Int? = null
)

@Serializable
data class MarkHackerNewsReadInputDto(
    val hnIds: List<String>? = null,
    val markAll: Boolean? = null
)

@Serializable
data class HackerNewsReadUpdateResultDto(
    val updatedCount: Int = 0,
    val status: HackerNewsDigestStatusDto
)

@Serializable
data class InterviewTagDto(
    val slug: String,
    val label: String
)

@Serializable
data class InterviewTagOptionDto(
    val slug: String,
    val label: String,
    val questionCount: Int = 0
)

@Serializable
data class InterviewAiStatusDto(
    val available: Boolean = false,
    val provider: String = "unconfigured",
    val model: String? = null,
    val availableModels: List<String> = emptyList(),
    val message: String = ""
)

@Serializable
data class InterviewQuestionDto(
    val id: String,
    val title: String,
    val promptDetails: String? = null,
    val difficulty: String? = null,
    val tags: List<InterviewTagDto> = emptyList(),
    val solutionMarkdown: String? = null,
    val solutionProvider: String? = null,
    val solutionModel: String? = null,
    val solutionGeneratedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = ""
)

@Serializable
data class InterviewQuestionListResponseDto(
    val items: List<InterviewQuestionDto> = emptyList(),
    val totalCount: Int = 0,
    val solvedCount: Int = 0,
    val tags: List<InterviewTagOptionDto> = emptyList()
)

@Serializable
data class CreateInterviewQuestionInputDto(
    val title: String,
    val promptDetails: String? = null,
    val difficulty: String? = null,
    val tags: List<String> = emptyList()
)

@Serializable
data class UpdateInterviewQuestionInputDto(
    val title: String? = null,
    val promptDetails: String? = null,
    val difficulty: String? = null,
    val tags: List<String>? = null,
    val solutionMarkdown: String? = null
)

@Serializable
data class GenerateInterviewSolutionInputDto(
    val force: Boolean = false,
    val customInstruction: String? = null,
    val model: String? = null
)

@Serializable
data class GenerateInterviewSolutionResultDto(
    val cached: Boolean = false,
    val question: InterviewQuestionDto
)

@Serializable
data class HackerNewsSyncResultDto(
    val stories: List<HackerNewsStoryDto> = emptyList(),
    val status: HackerNewsDigestStatusDto,
    val fetchedCount: Int = 0,
    val newCount: Int = 0
)

@Serializable
data class HackerNewsEmailPreviewDto(
    val subject: String,
    val html: String,
    val text: String,
    val storyCount: Int = 0,
    val scope: String = "new",
    val recipientEmail: String = ""
)

@Serializable
data class HackerNewsSendDigestInputDto(val force: Boolean = false)

@Serializable
data class HackerNewsSendDigestResultDto(
    val sent: Boolean = false,
    val reason: String = "no_new_stories",
    val recipientEmail: String = "",
    val sentCount: Int = 0,
    val status: HackerNewsDigestStatusDto
)

@Serializable
data class UsefulLinkDto(
    val id: String,
    val parentId: String? = null,
    val title: String,
    val url: String,
    val readAt: String? = null,
    val isRead: Boolean = false,
    val createdAt: String = "",
    val updatedAt: String = "",
    val subLinks: List<UsefulLinkDto> = emptyList()
)

@Serializable
data class CreateUsefulLinkInputDto(
    val title: String,
    val url: String,
    val parentId: String? = null
)

@Serializable
data class UpdateUsefulLinkInputDto(
    val title: String? = null,
    val url: String? = null,
    val isRead: Boolean? = null
)

@Serializable
data class UpdateUsefulLinkReadInputDto(
    val isRead: Boolean
)

@Serializable
data class UsefulLinkListResponseDto(
    val items: List<UsefulLinkDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val limit: Int = 10,
    val totalPages: Int = 1
)

fun AuthUserDto.toDomain() = AuthUser(id, email, fullName, avatarUrl, driveFolderId)
fun DriveFolderStatusDto.toDomain() = DriveFolderStatus(folderId, folderName, folderUrl)
fun CompanyWebsiteDto.toDomain() = CompanyWebsite(id, companyId, url, label, isPrimary, createdAt)
fun CompanyDto.toDomain() = Company(
    id, name, industry, location, notes, websites.map { it.toDomain() },
    hrCount, applicationCount, archivedAt, createdAt, updatedAt, cautiousApplicationCount
)
fun HrSummaryDto.toDomain() = HrSummary(id, fullName, roleTitle, email)
fun HrCompanyLinkDto.toDomain() = HrCompanyLink(id, name, applicationCount, cautiousApplicationCount)
fun HrLinkedApplicationDto.toDomain() = HrLinkedApplication(
    id, jobTitle, companyId, companyName, ApplicationStatus.fromApi(status),
    appliedAt, cautionedAt, cautionReason, archivedAt
)
fun HrContactDto.toDomain() = HrContact(
    id, companyId, companyName, fullName, email, phone, linkedinUrl,
    roleTitle, notes, applicationCount, archivedAt, createdAt, updatedAt,
    emails, phones, cautiousApplicationCount,
    linkedCompanies.map { it.toDomain() },
    linkedApplications.map { it.toDomain() }
)
fun ResumeDto.toDomain() = Resume(
    id, title, version, fileName, mimeType, fileSizeBytes,
    driveFileId, driveUrl, applicationCount, archivedAt, createdAt
)
fun DriveUploadSessionDto.toDomain() = DriveUploadSession(uploadUrl, folderId, fileName, version)
fun StatusHistoryEntryDto.toDomain() = StatusHistoryEntry(
    id, fromStatus?.let { ApplicationStatus.fromApi(it) }, ApplicationStatus.fromApi(toStatus), changedAt
)
fun JobApplicationNoteDto.toDomain() = JobApplicationNote(id, content, createdAt)
fun JobApplicationListItemDto.toDomain() = JobApplicationListItem(
    id, jobTitle, jobUrl, ApplicationStatus.fromApi(status), appliedAt, workMode,
    salaryRange, location, companyId, companyName, websiteId, websiteUrl,
    hrContacts.map { it.toDomain() }, resumeId, resumeTitle, resumeVersion,
    resumeDriveUrl, isDraft, source, externalRef, promotedAt,
    archivedAt, createdAt, updatedAt, cautionedAt, cautionReason
)
fun JobCompanyDetailDto.toDomain() = JobCompanyDetail(
    id, name, industry, location, notes, websites.map { it.toDomain() },
    cautiousApplicationCount
)
fun JobApplicationDetailDto.toDomain() = JobApplicationDetail(
    id, jobTitle, jobUrl, ApplicationStatus.fromApi(status), appliedAt, workMode,
    salaryRange, location, notes, company.toDomain(), selectedWebsite?.toDomain(),
    hrContacts.map { it.toDomain() }, resume?.toDomain(),
    statusHistory.map { it.toDomain() }, noteEntries.map { it.toDomain() },
    isDraft, source, externalRef, promotedAt,
    archivedAt, createdAt, updatedAt, cautionedAt, cautionReason
)
fun CautiousApplicationMatchDto.toDomain() = CautiousApplicationMatch(
    id, jobTitle, companyId, companyName, ApplicationStatus.fromApi(status),
    appliedAt, cautionedAt, cautionReason, archivedAt, matchedCompany,
    matchedHrIds, hrContacts.map { it.toDomain() }
)
fun LocationDto.toDomain() = LocationOption(name, iso2)
fun LeetCodeTagDto.toDomain() = LeetCodeTag(name, slug)
fun LeetCodeTagOptionDto.toDomain() = LeetCodeTagOption(name, slug, questionCount)
fun LeetCodeDifficultyCountsDto.toDomain() = LeetCodeDifficultyCounts(low, medium, high, total)
fun LeetCodeCatalogSyncStatusDto.toDomain() = LeetCodeCatalogSyncStatus(
    catalogCount, remoteTotal, latestFrontendId, lastCheckedAt, lastSyncedAt, isStale
)
fun LeetCodeCatalogSyncResultDto.toDomain() = LeetCodeCatalogSyncResult(
    synced, reason, upsertedCount, status.toDomain()
)
fun LeetCodeCatalogQuestionDto.toDomain() = LeetCodeCatalogQuestion(
    frontendQuestionId, title, titleSlug, LeetCodeDifficulty.fromApi(difficulty),
    LeetCodeTrack.fromApi(track), topicTags.map { it.toDomain() }, acRate, isPaidOnly,
    inLeetBoard, boardQuestionId, boardStatus?.let { LeetCodeStatus.fromApi(it) }, isDailyTask
)
fun LeetCodeActiveQuestionSummaryDto.toDomain() = LeetCodeActiveQuestionSummary(
    id, frontendQuestionId, title, titleSlug, LeetCodeStatus.fromApi(status),
    assignedDate, delayDays, LeetCodeUrgency.fromApi(urgency)
)
fun LeetCodeSearchResponseDto.toDomain() = LeetCodeSearchResponse(
    items.map { it.toDomain() }, total, page, limit,
    syncStatus.toDomain(), activeUnsolvedQuestion?.toDomain()
)
fun LeetCodeQuestionDto.toDomain() = LeetCodeQuestion(
    id, frontendQuestionId, title, titleSlug, LeetCodeDifficulty.fromApi(difficulty),
    LeetCodeTrack.fromApi(track), topicTags.map { it.toDomain() }, acRate, isPaidOnly,
    LeetCodeStatus.fromApi(status), dailyTaskDate, isDailyTaskToday, assignedDate,
    delayDays, LeetCodeUrgency.fromApi(urgency), solvedAt, notes, createdAt, updatedAt
)
fun LeetCodeDashboardDto.toDomain() = LeetCodeDashboard(
    jsSolved.toDomain(), sqlSolved.toDomain(), totalInBoard,
    dailyTasks.map { it.toDomain() }, syncStatus.toDomain()
)
fun ImportSolvedResultDto.toDomain() = ImportSolvedResult(importedCount, unmatchedItems)
fun HackerNewsStoryDto.toDomain() = HackerNewsStory(
    hnId, rank, title, url, domain, points, author, postedAt, ageText,
    commentsCount, commentsUrl, isNew, firstSeenAt, lastSeenAt, emailedAt,
    isRead, readAt
)
fun HackerNewsDigestStatusDto.toDomain() = HackerNewsDigestStatus(
    emailConfigured, digestEnabled, recipientEmail, scheduleTime, scheduleTimezone,
    lastSyncedAt, lastEmailedAt, newCount, totalTracked, lastRunError,
    unreadCount, lastSyncError
)
fun HackerNewsFeedResponseDto.toDomain() = HackerNewsFeedResponse(
    stories.map { it.toDomain() },
    status.toDomain(),
    total ?: stories.size,
    page ?: 1,
    limit ?: 20,
    totalPages ?: 1
)
fun HackerNewsReadUpdateResultDto.toDomain() = HackerNewsReadUpdateResult(
    updatedCount, status.toDomain()
)
fun InterviewTagDto.toDomain() = InterviewTag(slug, label)
fun InterviewTagOptionDto.toDomain() = InterviewTagOption(slug, label, questionCount)
fun InterviewAiStatusDto.toDomain() = InterviewAiStatus(
    available, provider, model, availableModels, message
)
fun InterviewQuestionDto.toDomain() = InterviewQuestion(
    id, title, promptDetails, InterviewDifficulty.fromApi(difficulty),
    tags.map { it.toDomain() }, solutionMarkdown, solutionProvider,
    solutionModel, solutionGeneratedAt, createdAt, updatedAt
)
fun InterviewQuestionListResponseDto.toDomain() = InterviewQuestionListResponse(
    items.map { it.toDomain() }, totalCount, solvedCount, tags.map { it.toDomain() }
)
fun GenerateInterviewSolutionResultDto.toDomain() = GenerateInterviewSolutionResult(
    cached, question.toDomain()
)
fun HackerNewsSyncResultDto.toDomain() = HackerNewsSyncResult(
    stories.map { it.toDomain() }, status.toDomain(), fetchedCount, newCount
)
fun HackerNewsEmailPreviewDto.toDomain() = HackerNewsEmailPreview(
    subject, html, text, storyCount, scope, recipientEmail
)
fun HackerNewsSendDigestResultDto.toDomain() = HackerNewsSendDigestResult(
    sent, reason, recipientEmail, sentCount, status.toDomain()
)
fun UsefulLinkDto.toDomain(): UsefulLink = UsefulLink(
    id, parentId, title, url, readAt, isRead, createdAt, updatedAt, subLinks.map { it.toDomain() }
)
fun UsefulLinkListResponseDto.toDomain() = UsefulLinkListResponse(
    items.map { it.toDomain() }, total, page, limit, totalPages
)
