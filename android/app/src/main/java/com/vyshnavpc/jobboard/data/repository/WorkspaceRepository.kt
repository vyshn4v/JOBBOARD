package com.vyshnavpc.jobboard.data.repository

import android.content.ContentResolver
import android.net.Uri
import com.vyshnavpc.jobboard.core.network.ApiClient
import com.vyshnavpc.jobboard.data.dto.*
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.serialization.builtins.ListSerializer
import java.net.URLEncoder

class WorkspaceRepository(private val apiClient: ApiClient) {
    private fun encode(value: String): String = URLEncoder.encode(value, "UTF-8")

    suspend fun fetchDriveFolderStatus(): DriveFolderStatus =
        apiClient.get("/api/drive/folder", DriveFolderStatusDto.serializer()).toDomain()

    suspend fun ensureDriveFolder(): DriveFolderStatus =
        apiClient.postEmpty("/api/drive/folder", DriveFolderStatusDto.serializer()).toDomain()

    suspend fun fetchJobs(
        status: String = "ALL",
        companyId: String = "ALL",
        query: String = "",
        sort: String = "recent",
        archived: Boolean = false,
        draft: Boolean = false,
        cautious: Boolean? = null
    ): List<JobApplicationListItem> {
        val params = buildList {
            if (draft) add("draft=true")
            if (archived) add("archived=true")
            if (cautious == true) add("cautious=true")
            if (cautious == false) add("cautious=false")
            if (status != "ALL" && status.isNotBlank()) add("status=${encode(status)}")
            if (companyId != "ALL" && companyId.isNotBlank()) add("companyId=${encode(companyId)}")
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
            if (sort.isNotBlank()) add("sort=${encode(sort)}")
        }
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        return apiClient.get("/api/jobs$suffix", ListSerializer(JobApplicationListItemDto.serializer()))
            .map { it.toDomain() }
    }

    suspend fun fetchCautiousMatches(
        companyId: String? = null,
        companyName: String? = null,
        hrIds: List<String> = emptyList()
    ): List<CautiousApplicationMatch> {
        val params = buildList {
            if (!companyId.isNullOrBlank()) add("companyId=${encode(companyId)}")
            if (!companyName.isNullOrBlank()) add("companyName=${encode(companyName.trim())}")
            val cleanedHrIds = hrIds.filter { it.isNotBlank() }.distinct()
            if (cleanedHrIds.isNotEmpty()) add("hrIds=${encode(cleanedHrIds.joinToString(","))}")
        }
        if (params.isEmpty()) return emptyList()
        return apiClient.get(
            "/api/jobs/cautions?${params.joinToString("&")}",
            ListSerializer(CautiousApplicationMatchDto.serializer())
        ).map { it.toDomain() }
    }

    suspend fun setJobCaution(
        jobId: String,
        cautious: Boolean,
        reason: String? = null
    ): JobApplicationDetail =
        apiClient.patch(
            "/api/jobs/${encode(jobId)}/caution",
            UpdateJobCautionInputDto(cautious, reason),
            UpdateJobCautionInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun fetchJobDetail(jobId: String): JobApplicationDetail =
        apiClient.get("/api/jobs/${encode(jobId)}", JobApplicationDetailDto.serializer()).toDomain()

    suspend fun createJob(input: CreateJobApplicationInputDto): JobApplicationDetail =
        apiClient.post(
            "/api/jobs",
            input,
            CreateJobApplicationInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun updateJob(jobId: String, input: UpdateJobApplicationInputDto): JobApplicationDetail =
        apiClient.patch(
            "/api/jobs/${encode(jobId)}",
            input,
            UpdateJobApplicationInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun updateJobStatus(jobId: String, status: ApplicationStatus): JobApplicationDetail =
        apiClient.patch(
            "/api/jobs/${encode(jobId)}/status",
            UpdateJobStatusInputDto(status.apiValue),
            UpdateJobStatusInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun addJobApplicationNote(jobId: String, content: String): JobApplicationDetail =
        apiClient.post(
            "/api/jobs/${encode(jobId)}/notes",
            AddJobApplicationNoteInputDto(content.trim()),
            AddJobApplicationNoteInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun setJobArchived(jobId: String, archived: Boolean): JobApplicationDetail =
        apiClient.patch(
            "/api/jobs/${encode(jobId)}/archive",
            ArchiveInputDto(archived),
            ArchiveInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun updateDraft(
        jobId: String,
        input: UpdateDraftJobApplicationInputDto
    ): JobApplicationDetail =
        apiClient.patch(
            "/api/jobs/${encode(jobId)}/draft",
            input,
            UpdateDraftJobApplicationInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun promoteDraft(
        jobId: String,
        input: PromoteDraftJobApplicationInputDto = PromoteDraftJobApplicationInputDto()
    ): JobApplicationDetail =
        apiClient.post(
            "/api/jobs/${encode(jobId)}/promote",
            input,
            PromoteDraftJobApplicationInputDto.serializer(),
            JobApplicationDetailDto.serializer()
        ).toDomain()

    suspend fun deleteDraft(draftId: String): Boolean =
        apiClient.delete("/api/jobs/${encode(draftId)}/draft", OkDto.serializer()).ok

    suspend fun fetchCompanies(
        query: String = "",
        archived: Boolean = false,
        cautious: Boolean? = null,
        hasApplications: Boolean? = null,
        sort: String = "name"
    ): List<Company> {
        val params = buildList {
            if (archived) add("archived=true")
            if (cautious == true) add("cautious=true")
            if (cautious == false) add("cautious=false")
            if (hasApplications == true) add("hasApplications=true")
            if (hasApplications == false) add("hasApplications=false")
            if (sort.isNotBlank() && sort != "name") add("sort=${encode(sort)}")
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
        }
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        return apiClient.get("/api/companies$suffix", ListSerializer(CompanyDto.serializer()))
            .map { it.toDomain() }
    }

    suspend fun fetchCompanyDetail(companyId: String): Company =
        apiClient.get("/api/companies/${encode(companyId)}", CompanyDto.serializer()).toDomain()

    suspend fun createCompany(input: CreateCompanyInputDto): Company =
        apiClient.post(
            "/api/companies",
            input,
            CreateCompanyInputDto.serializer(),
            CompanyDto.serializer()
        ).toDomain()

    suspend fun updateCompany(companyId: String, input: UpdateCompanyInputDto): Company =
        apiClient.patch(
            "/api/companies/${encode(companyId)}",
            input,
            UpdateCompanyInputDto.serializer(),
            CompanyDto.serializer()
        ).toDomain()

    suspend fun setCompanyArchived(companyId: String, archived: Boolean): Company =
        apiClient.patch(
            "/api/companies/${encode(companyId)}/archive",
            ArchiveInputDto(archived),
            ArchiveInputDto.serializer(),
            CompanyDto.serializer()
        ).toDomain()

    suspend fun addCompanyWebsite(companyId: String, input: CreateWebsiteInputDto): CompanyWebsite =
        apiClient.post(
            "/api/companies/${encode(companyId)}/websites",
            input,
            CreateWebsiteInputDto.serializer(),
            CompanyWebsiteDto.serializer()
        ).toDomain()

    suspend fun deleteWebsite(websiteId: String): Boolean =
        apiClient.delete("/api/websites/${encode(websiteId)}", OkDto.serializer()).ok

    suspend fun fetchHrs(
        companyId: String = "ALL",
        query: String = "",
        archived: Boolean = false
    ): List<HrContact> {
        val params = buildList {
            if (archived) add("archived=true")
            if (companyId != "ALL" && companyId.isNotBlank()) add("companyId=${encode(companyId)}")
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
        }
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        return apiClient.get("/api/hrs$suffix", ListSerializer(HrContactDto.serializer()))
            .map { it.toDomain() }
    }

    suspend fun fetchHrDetail(hrId: String): HrContact =
        apiClient.get("/api/hrs/${encode(hrId)}", HrContactDto.serializer()).toDomain()

    suspend fun createHr(input: CreateHrContactInputDto): HrContact =
        apiClient.post(
            "/api/hrs",
            input,
            CreateHrContactInputDto.serializer(),
            HrContactDto.serializer()
        ).toDomain()

    suspend fun updateHr(hrId: String, input: UpdateHrContactInputDto): HrContact =
        apiClient.patch(
            "/api/hrs/${encode(hrId)}",
            input,
            UpdateHrContactInputDto.serializer(),
            HrContactDto.serializer()
        ).toDomain()

    suspend fun setHrArchived(hrId: String, archived: Boolean): HrContact =
        apiClient.patch(
            "/api/hrs/${encode(hrId)}/archive",
            ArchiveInputDto(archived),
            ArchiveInputDto.serializer(),
            HrContactDto.serializer()
        ).toDomain()

    suspend fun fetchResumes(query: String = "", archived: Boolean = false): List<Resume> {
        val params = buildList {
            if (archived) add("archived=true")
            if (query.isNotBlank()) add("q=${encode(query.trim())}")
        }
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        return apiClient.get("/api/resumes$suffix", ListSerializer(ResumeDto.serializer()))
            .map { it.toDomain() }
    }

    suspend fun createResumeFromUrl(title: String, driveUrl: String): Resume =
        apiClient.post(
            "/api/resumes",
            CreateResumeInputDto(title = title.trim(), driveUrl = driveUrl.trim()),
            CreateResumeInputDto.serializer(),
            ResumeDto.serializer()
        ).toDomain()

    suspend fun uploadResumeToDrive(
        title: String,
        fileName: String,
        mimeType: String,
        fileSizeBytes: Long,
        fileUri: Uri,
        contentResolver: ContentResolver,
        onProgress: (Int) -> Unit
    ): Resume {
        val session = apiClient.post(
            "/api/resumes/upload-session",
            CreateDriveUploadSessionInputDto(fileName, mimeType, fileSizeBytes),
            CreateDriveUploadSessionInputDto.serializer(),
            DriveUploadSessionDto.serializer()
        ).toDomain()
        val driveFileId = apiClient.uploadFileToDrive(
            uploadUrl = session.uploadUrl,
            contentResolver = contentResolver,
            fileUri = fileUri,
            mimeType = mimeType,
            expectedSizeBytes = fileSizeBytes,
            onProgress = onProgress
        )
        return apiClient.post(
            "/api/resumes",
            CreateResumeInputDto(
                title = title.trim(),
                version = session.version,
                fileName = session.fileName,
                mimeType = mimeType,
                fileSizeBytes = fileSizeBytes,
                driveFileId = driveFileId
            ),
            CreateResumeInputDto.serializer(),
            ResumeDto.serializer()
        ).toDomain()
    }

    suspend fun setResumeArchived(resumeId: String, archived: Boolean): Resume =
        apiClient.patch(
            "/api/resumes/${encode(resumeId)}/archive",
            ArchiveInputDto(archived),
            ArchiveInputDto.serializer(),
            ResumeDto.serializer()
        ).toDomain()

    suspend fun fetchCountries(): List<LocationOption> =
        apiClient.get(
            "/api/locations/countries",
            ListSerializer(LocationDto.serializer()),
            noStore = false
        ).map { it.toDomain() }

    suspend fun fetchStates(countryIso2: String): List<LocationOption> =
        apiClient.get(
            "/api/locations/countries/${encode(countryIso2)}/states",
            ListSerializer(LocationDto.serializer()),
            noStore = false
        ).map { it.toDomain() }

    suspend fun fetchCities(countryIso2: String, stateIso2: String): List<LocationOption> =
        apiClient.get(
            "/api/locations/countries/${encode(countryIso2)}/states/${encode(stateIso2)}/cities",
            ListSerializer(LocationDto.serializer()),
            noStore = false
        ).map { it.toDomain() }
}
