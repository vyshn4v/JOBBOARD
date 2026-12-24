package com.vyshnavpc.jobboard

import android.content.Context
import com.vyshnavpc.jobboard.core.network.ApiClient
import com.vyshnavpc.jobboard.core.security.EncryptedSessionStore
import com.vyshnavpc.jobboard.data.repository.AuthRepository
import com.vyshnavpc.jobboard.data.repository.ContentRepository
import com.vyshnavpc.jobboard.data.repository.PrepRepository
import com.vyshnavpc.jobboard.data.repository.WorkspaceRepository
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

class AppContainer(context: Context) {
    val sessionStore = EncryptedSessionStore(context.applicationContext)

    @Volatile
    var currentBaseUrl: String = BuildConfig.DEFAULT_BASE_URL

    private val _unauthorizedEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val unauthorizedEvents: SharedFlow<Unit> = _unauthorizedEvents.asSharedFlow()

    lateinit var authRepository: AuthRepository
        private set

    val apiClient: ApiClient = ApiClient(
        cacheDir = context.applicationContext.cacheDir,
        allowDebugHttp = BuildConfig.ALLOW_CUSTOM_HTTP_HOST,
        baseUrlProvider = { currentBaseUrl },
        tokenProvider = { if (::authRepository.isInitialized) authRepository.currentToken() else null },
        onUnauthorized = { _unauthorizedEvents.tryEmit(Unit) }
    )

    init {
        authRepository = AuthRepository(apiClient, sessionStore)
    }

    val workspaceRepository = WorkspaceRepository(apiClient)
    val prepRepository = PrepRepository(apiClient)
    val contentRepository = ContentRepository(apiClient)
}
