package com.vyshnavpc.jobboard

import com.vyshnavpc.jobboard.core.network.ApiClient
import com.vyshnavpc.jobboard.core.network.ApiException
import com.vyshnavpc.jobboard.data.dto.AuthSessionStateDto
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.concurrent.atomic.AtomicBoolean

class ApiClientTest {
    private lateinit var server: MockWebServer

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun injectsBearerTokenAndParsesJson() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setHeader("Content-Type", "application/json")
                .setBody("""{"authenticated":true,"user":{"id":"u1","email":"vyshnavpcnaravoor@gmail.com"}}""")
        )
        val client = ApiClient(
            cacheDir = null,
            allowDebugHttp = true,
            baseUrlProvider = { server.url("/").toString().trimEnd('/') },
            tokenProvider = { "signed.token" },
            onUnauthorized = {}
        )
        val result = client.get("/api/auth/me", AuthSessionStateDto.serializer())
        val recorded = server.takeRequest()
        assertEquals("Bearer signed.token", recorded.getHeader("Authorization"))
        assertEquals("no-store", recorded.getHeader("Cache-Control"))
        assertTrue(result.authenticated)
        assertEquals("vyshnavpcnaravoor@gmail.com", result.user?.email)
    }

    @Test
    fun triggersUnauthorizedCallbackOn401() = runTest {
        val triggered = AtomicBoolean(false)
        server.enqueue(
            MockResponse()
                .setResponseCode(401)
                .setHeader("Content-Type", "application/json")
                .setBody("""{"error":"Authentication required.","code":"UNAUTHORIZED"}""")
        )
        val client = ApiClient(
            cacheDir = null,
            allowDebugHttp = true,
            baseUrlProvider = { server.url("/").toString().trimEnd('/') },
            tokenProvider = { "expired.token" },
            onUnauthorized = { triggered.set(true) }
        )
        try {
            client.get("/api/jobs", AuthSessionStateDto.serializer())
            throw AssertionError("Expected ApiException")
        } catch (ex: ApiException) {
            assertEquals(401, ex.statusCode)
            assertTrue(triggered.get())
        }
    }
}
