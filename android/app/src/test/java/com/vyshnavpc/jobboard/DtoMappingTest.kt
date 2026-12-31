package com.vyshnavpc.jobboard

import com.vyshnavpc.jobboard.data.dto.AddJobApplicationNoteInputDto
import com.vyshnavpc.jobboard.data.dto.CautiousApplicationMatchDto
import com.vyshnavpc.jobboard.data.dto.CompanyDto
import com.vyshnavpc.jobboard.data.dto.HackerNewsFeedResponseDto
import com.vyshnavpc.jobboard.data.dto.HrContactDto
import com.vyshnavpc.jobboard.data.dto.InterviewQuestionListResponseDto
import com.vyshnavpc.jobboard.data.dto.JobApplicationDetailDto
import com.vyshnavpc.jobboard.data.dto.JobApplicationListItemDto
import com.vyshnavpc.jobboard.data.dto.PromoteDraftJobApplicationInputDto
import com.vyshnavpc.jobboard.data.dto.UpdateDraftJobApplicationInputDto
import com.vyshnavpc.jobboard.data.dto.UpdateUsefulLinkReadInputDto
import com.vyshnavpc.jobboard.data.dto.UsefulLinkDto
import com.vyshnavpc.jobboard.data.dto.toDomain
import com.vyshnavpc.jobboard.domain.model.ApplicationStatus
import com.vyshnavpc.jobboard.domain.model.CompanyApplicationsFilter
import com.vyshnavpc.jobboard.domain.model.CompanyCautionFilter
import com.vyshnavpc.jobboard.domain.model.CompanySortOption
import com.vyshnavpc.jobboard.domain.model.HackerNewsDigestFilter
import com.vyshnavpc.jobboard.domain.model.InterviewDifficulty
import com.vyshnavpc.jobboard.domain.model.UsefulLinkReadFilter
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DtoMappingTest {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    @Test
    fun holdStatusMapsFromApiAndHasDisplayLabel() {
        assertEquals(ApplicationStatus.HOLD, ApplicationStatus.fromApi("HOLD"))
        assertEquals(ApplicationStatus.HOLD, ApplicationStatus.fromApi("hold"))
        assertEquals("HOLD", ApplicationStatus.HOLD.displayLabel)
    }

    @Test
    fun usefulLinkReadFieldsDeserializeAndDefaultSafely() {
        val readJson = """
            {
              "id": "link-1",
              "parentId": null,
              "title": "System Design Primer",
              "url": "https://example.com/sd",
              "readAt": "2026-12-27T10:30:00.000Z",
              "isRead": true,
              "createdAt": "2026-12-20T09:00:00.000Z",
              "updatedAt": "2026-12-27T10:30:00.000Z",
              "subLinks": [
                {
                  "id": "link-2",
                  "parentId": "link-1",
                  "title": "Caching",
                  "url": "https://example.com/sd/cache"
                }
              ]
            }
        """.trimIndent()
        val mapped = json.decodeFromString(UsefulLinkDto.serializer(), readJson).toDomain()
        assertTrue(mapped.isRead)
        assertEquals("2026-12-27T10:30:00.000Z", mapped.readAt)
        assertEquals(1, mapped.subLinks.size)
        assertFalse(mapped.subLinks[0].isRead)
        assertNull(mapped.subLinks[0].readAt)
    }

    @Test
    fun usefulLinkReadFilterValuesMatchApiContract() {
        assertEquals("ALL", UsefulLinkReadFilter.ALL.apiValue)
        assertEquals("UNREAD", UsefulLinkReadFilter.UNREAD.apiValue)
        assertEquals("READ", UsefulLinkReadFilter.READ.apiValue)
    }

    @Test
    fun updateUsefulLinkReadPayloadOnlyEncodesIsRead() {
        val encoded = json.encodeToString(UpdateUsefulLinkReadInputDto(isRead = true))
        assertEquals("""{"isRead":true}""", encoded)
    }

    @Test
    fun jobApplicationDetailMapsDatedNoteEntries() {
        val raw = """
            {
              "id": "job-1",
              "jobTitle": "Backend Engineer",
              "status": "HOLD",
              "appliedAt": "2026-12-26",
              "company": { "id": "comp-1", "name": "Acme" },
              "noteEntries": [
                {
                  "id": "note-2",
                  "content": "Hiring paused until January",
                  "createdAt": "2026-12-27T11:00:00.000Z"
                },
                {
                  "id": "note-1",
                  "content": "Initial recruiter call went well",
                  "createdAt": "2026-12-26T15:00:00.000Z"
                }
              ]
            }
        """.trimIndent()
        val detail = json.decodeFromString(JobApplicationDetailDto.serializer(), raw).toDomain()
        assertEquals(ApplicationStatus.HOLD, detail.status)
        assertEquals(2, detail.noteEntries.size)
        assertEquals("note-2", detail.noteEntries[0].id)
        assertEquals("Hiring paused until January", detail.noteEntries[0].content)
        assertEquals("2026-12-27T11:00:00.000Z", detail.noteEntries[0].createdAt)
    }

    @Test
    fun addJobApplicationNoteInputEncodesContent() {
        val encoded = json.encodeToString(AddJobApplicationNoteInputDto(content = "Follow up Monday"))
        assertEquals("""{"content":"Follow up Monday"}""", encoded)
    }

    @Test
    fun draftFieldsDeserializeAndEncodeSafely() {
        val raw = """
            {
              "id": "draft-1",
              "jobTitle": "Staff Engineer",
              "status": "SAVED",
              "appliedAt": "2026-12-30",
              "companyId": "comp-1",
              "companyName": "Acme",
              "isDraft": true,
              "source": "muse",
              "externalRef": "muse:acme:1"
            }
        """.trimIndent()
        val item = json.decodeFromString(JobApplicationListItemDto.serializer(), raw).toDomain()
        assertTrue(item.isDraft)
        assertEquals("muse", item.source)
        assertEquals("muse:acme:1", item.externalRef)
        assertNull(item.promotedAt)

        val updatePayload = json.encodeToString(
            UpdateDraftJobApplicationInputDto(jobTitle = "Principal Engineer", location = "Remote")
        )
        assertEquals("""{"jobTitle":"Principal Engineer","location":"Remote"}""", updatePayload)

        val promotePayload = json.encodeToString(
            PromoteDraftJobApplicationInputDto(status = "APPLIED", appliedAt = "2026-12-30")
        )
        assertEquals("""{"status":"APPLIED","appliedAt":"2026-12-30"}""", promotePayload)
    }

    @Test
    fun companyCautionCountAndFilterEnumsMapCorrectly() {
        val flaggedRaw = """
            {
              "id": "comp-1",
              "name": "Acme Corp",
              "hrCount": 2,
              "applicationCount": 5,
              "cautiousApplicationCount": 3
            }
        """.trimIndent()
        val flagged = json.decodeFromString(CompanyDto.serializer(), flaggedRaw).toDomain()
        assertEquals(3, flagged.cautiousApplicationCount)

        val defaultRaw = """
            {
              "id": "comp-2",
              "name": "Beta Inc"
            }
        """.trimIndent()
        val defaults = json.decodeFromString(CompanyDto.serializer(), defaultRaw).toDomain()
        assertEquals(0, defaults.cautiousApplicationCount)

        assertEquals("CAUTIOUS", CompanyCautionFilter.CAUTIOUS.apiValue)
        assertEquals("CLEAR", CompanyCautionFilter.CLEAR.apiValue)
        assertEquals("WITH_APPS", CompanyApplicationsFilter.WITH_APPS.apiValue)
        assertEquals("NO_APPS", CompanyApplicationsFilter.NO_APPS.apiValue)
        assertEquals("name", CompanySortOption.NAME.apiValue)
        assertEquals("recent", CompanySortOption.RECENT.apiValue)
        assertEquals("apps", CompanySortOption.APPS.apiValue)
        assertEquals("cautious", CompanySortOption.CAUTIOUS.apiValue)
    }

    @Test
    fun hrMultiContactsCautionMatchHnUnreadAndInterviewBankDeserializeSafely() {
        val hrRaw = """
            {
              "id": "hr-1",
              "companyId": "c1",
              "companyName": "Acme",
              "fullName": "Jane Doe",
              "email": "jane@acme.com",
              "emails": ["jane@acme.com", "jane.alt@acme.com"],
              "phone": "+91 111",
              "phones": ["+91 111", "+91 222"],
              "cautiousApplicationCount": 2,
              "linkedCompanies": [
                { "id": "c1", "name": "Acme", "applicationCount": 2, "cautiousApplicationCount": 1 },
                { "id": "c2", "name": "Beta", "applicationCount": 1, "cautiousApplicationCount": 1 }
              ],
              "linkedApplications": [
                {
                  "id": "j1",
                  "jobTitle": "SWE",
                  "companyId": "c2",
                  "companyName": "Beta",
                  "status": "HOLD",
                  "appliedAt": "2026-12-20",
                  "cautionedAt": "2026-12-25T10:00:00.000Z",
                  "cautionReason": "Delayed feedback"
                }
              ]
            }
        """.trimIndent()
        val hr = json.decodeFromString(HrContactDto.serializer(), hrRaw).toDomain()
        assertEquals(2, hr.resolvedEmails.size)
        assertEquals(2, hr.resolvedPhones.size)
        assertTrue(hr.isLinkedToCompany("c2"))
        assertEquals(2, hr.allCompanies().size)
        assertEquals(2, hr.cautiousApplicationCount)
        assertEquals(1, hr.linkedApplications.size)
        assertEquals("Delayed feedback", hr.linkedApplications[0].cautionReason)

        val cautionRaw = """
            {
              "id": "j1",
              "jobTitle": "SWE",
              "companyId": "c1",
              "companyName": "Acme",
              "status": "REJECTED",
              "appliedAt": "2026-12-01",
              "cautionedAt": "2026-12-10T00:00:00.000Z",
              "cautionReason": "Ghosted",
              "matchedCompany": true,
              "matchedHrIds": ["hr-1"],
              "hrContacts": [{ "id": "hr-1", "fullName": "Jane Doe" }]
            }
        """.trimIndent()
        val match = json.decodeFromString(CautiousApplicationMatchDto.serializer(), cautionRaw).toDomain()
        assertTrue(match.matchedCompany)
        assertEquals(listOf("hr-1"), match.matchedHrIds)
        assertEquals("Ghosted", match.cautionReason)

        val hnRaw = """
            {
              "stories": [
                {
                  "hnId": "42",
                  "rank": 1,
                  "title": "News",
                  "url": "https://example.com",
                  "commentsUrl": "https://news.ycombinator.com/item?id=42",
                  "isNew": true,
                  "isRead": false
                }
              ],
              "status": { "unreadCount": 1, "newCount": 1, "totalTracked": 10 },
              "total": 10,
              "page": 2,
              "limit": 20,
              "totalPages": 1
            }
        """.trimIndent()
        val hnFeed = json.decodeFromString(HackerNewsFeedResponseDto.serializer(), hnRaw).toDomain()
        assertFalse(hnFeed.stories[0].isRead)
        assertEquals(1, hnFeed.status.unreadCount)
        assertEquals(2, hnFeed.page)
        assertEquals("UNREAD", HackerNewsDigestFilter.UNREAD.apiValue)
        assertEquals("READ", HackerNewsDigestFilter.READ.apiValue)

        val interviewRaw = """
            {
              "items": [
                {
                  "id": "q1",
                  "title": "Explain event loop",
                  "difficulty": "MEDIUM",
                  "tags": [{ "slug": "js", "label": "JavaScript" }],
                  "solutionMarkdown": "## Answer"
                }
              ],
              "totalCount": 1,
              "solvedCount": 1,
              "tags": [{ "slug": "js", "label": "JavaScript", "questionCount": 1 }]
            }
        """.trimIndent()
        val interviewList = json.decodeFromString(InterviewQuestionListResponseDto.serializer(), interviewRaw).toDomain()
        assertEquals(1, interviewList.solvedCount)
        assertEquals(InterviewDifficulty.MEDIUM, interviewList.items[0].difficulty)
        assertTrue(interviewList.items[0].hasSolution)
    }
}
