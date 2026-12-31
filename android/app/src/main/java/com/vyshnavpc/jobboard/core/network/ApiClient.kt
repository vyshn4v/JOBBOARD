package com.vyshnavpc.jobboard.core.network

import android.content.ContentResolver
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.DeserializationStrategy
import kotlinx.serialization.SerializationStrategy
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.Cache
import okhttp3.Call
import okhttp3.Callback
import okhttp3.ConnectionPool
import okhttp3.ConnectionSpec
import okhttp3.MediaType
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okio.BufferedSink
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

class ApiException(
    val statusCode: Int,
    val code: String,
    override val message: String
) : IOException(message)

class ApiClient(
    cacheDir: File?,
    allowDebugHttp: Boolean,
    private val baseUrlProvider: () -> String,
    private val tokenProvider: () -> String?,
    private val onUnauthorized: () -> Unit
) {
    val json: Json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client: OkHttpClient = OkHttpClient.Builder().apply {
        if (cacheDir != null) {
            cache(Cache(File(cacheDir, "http_cache"), 10L * 1024L * 1024L))
        }
        connectionPool(ConnectionPool(8, 2, TimeUnit.MINUTES))
        connectTimeout(15, TimeUnit.SECONDS)
        readTimeout(30, TimeUnit.SECONDS)
        writeTimeout(30, TimeUnit.SECONDS)
        followRedirects(false)
        followSslRedirects(false)
        connectionSpecs(
            if (allowDebugHttp) {
                listOf(ConnectionSpec.MODERN_TLS, ConnectionSpec.CLEARTEXT)
            } else {
                listOf(ConnectionSpec.MODERN_TLS)
            }
        )
    }.build()

    private val driveUploadClient: OkHttpClient = client.newBuilder()
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .cache(null)
        .build()

    private val longJsonClient: OkHttpClient = client.newBuilder()
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .cache(null)
        .build()

    private fun buildUrl(pathAndQuery: String): String {
        val base = UrlValidator.normalizeBaseUrl(baseUrlProvider())
        val suffix = if (pathAndQuery.startsWith("/")) pathAndQuery else "/$pathAndQuery"
        return "$base$suffix"
    }

    private fun Request.Builder.applyAuth(includeAuth: Boolean): Request.Builder {
        header("Accept", "application/json")
        if (includeAuth) {
            val token = tokenProvider()
            if (!token.isNullOrBlank()) {
                header("Authorization", "Bearer $token")
            }
        }
        return this
    }

    suspend fun <T> get(
        pathAndQuery: String,
        deserializer: DeserializationStrategy<T>,
        includeAuth: Boolean = true,
        noStore: Boolean = true
    ): T {
        val request = Request.Builder()
            .url(buildUrl(pathAndQuery))
            .get()
            .applyAuth(includeAuth)
            .apply {
                if (noStore) {
                    header("Cache-Control", "no-store")
                }
            }
            .build()
        return executeJson(request, deserializer, notifyUnauthorized = includeAuth)
    }

    suspend fun <B, T> post(
        pathAndQuery: String,
        body: B,
        serializer: SerializationStrategy<B>,
        deserializer: DeserializationStrategy<T>,
        includeAuth: Boolean = true,
        longTimeout: Boolean = false
    ): T {
        val payload = json.encodeToString(serializer, body)
        val request = Request.Builder()
            .url(buildUrl(pathAndQuery))
            .post(payload.toRequestBody(jsonMediaType))
            .applyAuth(includeAuth)
            .build()
        return executeJson(
            request,
            deserializer,
            notifyUnauthorized = includeAuth,
            httpClient = if (longTimeout) longJsonClient else client
        )
    }

    suspend fun <T> postEmpty(
        pathAndQuery: String,
        deserializer: DeserializationStrategy<T>,
        includeAuth: Boolean = true
    ): T {
        val request = Request.Builder()
            .url(buildUrl(pathAndQuery))
            .post("{}".toRequestBody(jsonMediaType))
            .applyAuth(includeAuth)
            .build()
        return executeJson(request, deserializer, notifyUnauthorized = includeAuth)
    }

    suspend fun <B, T> patch(
        pathAndQuery: String,
        body: B,
        serializer: SerializationStrategy<B>,
        deserializer: DeserializationStrategy<T>
    ): T {
        val payload = json.encodeToString(serializer, body)
        val request = Request.Builder()
            .url(buildUrl(pathAndQuery))
            .patch(payload.toRequestBody(jsonMediaType))
            .applyAuth(true)
            .build()
        return executeJson(request, deserializer, notifyUnauthorized = true)
    }

    suspend fun <T> delete(
        pathAndQuery: String,
        deserializer: DeserializationStrategy<T>
    ): T {
        val request = Request.Builder()
            .url(buildUrl(pathAndQuery))
            .delete()
            .applyAuth(true)
            .build()
        return executeJson(request, deserializer, notifyUnauthorized = true)
    }

    suspend fun uploadFileToDrive(
        uploadUrl: String,
        contentResolver: ContentResolver,
        fileUri: Uri,
        mimeType: String,
        expectedSizeBytes: Long,
        onProgress: (Int) -> Unit
    ): String = withContext(Dispatchers.IO) {
        if (!UrlValidator.isAllowedDriveUploadUrl(uploadUrl)) {
            throw ApiException(400, "VALIDATION", "Upload URL host is not a valid Google Drive endpoint.")
        }
        val mediaType = mimeType.toMediaType()
        val streamingBody = object : RequestBody() {
            override fun contentType(): MediaType = mediaType
            override fun contentLength(): Long = if (expectedSizeBytes > 0L) expectedSizeBytes else -1L

            override fun writeTo(sink: BufferedSink) {
                val stream = contentResolver.openInputStream(fileUri)
                    ?: throw ApiException(400, "VALIDATION", "Unable to open selected resume file.")
                stream.use { input ->
                    val buffer = ByteArray(16 * 1024)
                    var uploaded = 0L
                    var lastPercent = -1
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        sink.write(buffer, 0, read)
                        uploaded += read
                        if (expectedSizeBytes > 0L) {
                            val pct = ((uploaded * 100L) / expectedSizeBytes).toInt().coerceIn(0, 100)
                            if (pct != lastPercent) {
                                lastPercent = pct
                                onProgress(pct)
                            }
                        }
                    }
                    sink.flush()
                }
            }
        }

        val request = Request.Builder()
            .url(uploadUrl)
            .put(streamingBody)
            .header("Content-Type", mimeType)
            .build()

        driveUploadClient.newCall(request).execute().use { response ->
            val rawBody = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw ApiException(
                    response.code,
                    "EXTERNAL_SERVICE",
                    "Google Drive upload failed (HTTP ${response.code})."
                )
            }
            val parsed = json.parseToJsonElement(rawBody) as? JsonObject
            val driveFileId = (parsed?.get("id") as? JsonPrimitive)?.contentOrNull
            if (driveFileId.isNullOrBlank()) {
                throw ApiException(502, "EXTERNAL_SERVICE", "Google Drive did not return a file ID.")
            }
            driveFileId
        }
    }

    private suspend fun <T> executeJson(
        request: Request,
        deserializer: DeserializationStrategy<T>,
        notifyUnauthorized: Boolean,
        httpClient: OkHttpClient = client
    ): T {
        val response = httpClient.newCall(request).awaitResponse()
        return withContext(Dispatchers.IO) {
            response.use { res ->
                if (!res.isSuccessful) {
                    throw parseError(res, notifyUnauthorized)
                }
                val body = res.body?.string().orEmpty()
                json.decodeFromString(deserializer, body)
            }
        }
    }

    private fun parseError(response: Response, notifyUnauthorized: Boolean): ApiException {
        val status = response.code
        val rawBody = try {
            response.body?.string().orEmpty()
        } catch (_: Exception) {
            ""
        }
        val parsed = try {
            if (rawBody.isNotBlank()) json.parseToJsonElement(rawBody) as? JsonObject else null
        } catch (_: Exception) {
            null
        }
        val code = (parsed?.get("code") as? JsonPrimitive)?.contentOrNull ?: "REQUEST_FAILED"
        val message = (parsed?.get("error") as? JsonPrimitive)?.contentOrNull
            ?: "Request failed (HTTP $status)."
        if (status == 401 && notifyUnauthorized) {
            onUnauthorized()
        }
        return ApiException(status, code, message)
    }

    private suspend fun Call.awaitResponse(): Response = suspendCancellableCoroutine { cont ->
        cont.invokeOnCancellation {
            cancel()
        }
        enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                if (cont.isCancelled) return
                cont.resumeWithException(e)
            }

            override fun onResponse(call: Call, response: Response) {
                cont.resume(response)
            }
        })
    }

    fun clearCache() {
        try {
            client.cache?.evictAll()
        } catch (_: Exception) {
        }
    }
}
