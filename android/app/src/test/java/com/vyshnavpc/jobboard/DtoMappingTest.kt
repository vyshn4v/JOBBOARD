package com.vyshnavpc.jobboard

import com.vyshnavpc.jobboard.data.dto.AddJobApplicationNoteInputDto
import com.vyshnavpc.jobboard.data.dto.JobApplicationDetailDto
import com.vyshnavpc.jobboard.data.dto.JobApplicationListItemDto
import com.vyshnavpc.jobboard.data.dto.PromoteDraftJobApplicationInputDto
import com.vyshnavpc.jobboard.data.dto.UpdateDraftJobApplicationInputDto
import com.vyshnavpc.jobboard.data.dto.UpdateUsefulLinkReadInputDto
import com.vyshnavpc.jobboard.data.dto.UsefulLinkDto
import com.vyshnavpc.jobboard.data.dto.toDomain
import com.vyshnavpc.jobboard.domain.model.ApplicationStatus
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
}
