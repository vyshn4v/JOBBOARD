package com.vyshnavpc.jobboard.ui.state

import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.vyshnavpc.jobboard.AppContainer
import com.vyshnavpc.jobboard.BuildConfig
import com.vyshnavpc.jobboard.core.network.ApiException
import com.vyshnavpc.jobboard.domain.model.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

data class AppUiState(
    val checkingSession: Boolean = true,
    val authenticated: Boolean = false,
    val user: AuthUser? = null,
    val authError: String? = null,
    val authBusy: Boolean = false,
    val serverBaseUrl: String = BuildConfig.DEFAULT_BASE_URL,
    val biometricLockEnabled: Boolean = false,
    val screenPrivacyEnabled: Boolean = false,
    val isAppLocked: Boolean = false,
    val driveFolder: DriveFolderStatus? = null,
    val ensuringDriveFolder: Boolean = false,
    val companies: List<Company> = emptyList(),
    val hrs: List<HrContact> = emptyList(),
    val resumes: List<Resume> = emptyList(),
    val sharedDataVersion: Int = 0,
    val toast: ToastNotice? = null
)

class AppViewModel(private val container: AppContainer) : ViewModel() {
    private val _uiState = MutableStateFlow(AppUiState())
    val uiState: StateFlow<AppUiState> = _uiState.asStateFlow()

    private var toastCounter = 0L

    init {
        viewModelScope.launch {
            container.sessionStore.serverBaseUrl.collect { url ->
                container.currentBaseUrl = url
                _uiState.update { it.copy(serverBaseUrl = url) }
            }
        }
        viewModelScope.launch {
            container.sessionStore.biometricLockEnabled.collect { enabled ->
                _uiState.update { it.copy(biometricLockEnabled = enabled) }
            }
        }
        viewModelScope.launch {
            container.sessionStore.screenPrivacyEnabled.collect { enabled ->
                _uiState.update { it.copy(screenPrivacyEnabled = enabled) }
            }
        }
        viewModelScope.launch {
            container.unauthorizedEvents.collect {
                if (_uiState.value.authenticated) {
                    container.authRepository.clearLocalSession()
                    _uiState.update {
                        it.copy(
                            authenticated = false,
                            user = null,
                            driveFolder = null,
                            companies = emptyList(),
                            hrs = emptyList(),
                            resumes = emptyList(),
                            isAppLocked = false,
                            authError = "Your session expired. Please sign in again."
                        )
                    }
                }
            }
        }
        bootstrapSession()
    }

    private fun bootstrapSession() {
        viewModelScope.launch {
            val savedUrl = container.sessionStore.serverBaseUrl.first()
            container.currentBaseUrl = savedUrl
            val biometricEnabled = container.sessionStore.biometricLockEnabled.first()
            val token = container.authRepository.loadStoredToken()
            if (token.isNullOrBlank()) {
                _uiState.update {
                    it.copy(
                        checkingSession = false,
                        authenticated = false,
                        user = null,
                        serverBaseUrl = savedUrl
                    )
                }
                return@launch
            }

            try {
                val state = container.authRepository.fetchCurrentSession()
                if (state.authenticated && state.user != null) {
                    _uiState.update {
                        it.copy(
                            checkingSession = false,
                            authenticated = true,
                            user = state.user,
                            authError = null,
                            isAppLocked = biometricEnabled,
                            serverBaseUrl = savedUrl
                        )
                    }
                    refreshSharedData()
                } else {
                    container.authRepository.clearLocalSession()
                    _uiState.update {
                        it.copy(checkingSession = false, authenticated = false, user = null)
                    }
                }
            } catch (ex: Exception) {
                if (ex is ApiException && ex.statusCode == 401) {
                    container.authRepository.clearLocalSession()
                }
                _uiState.update {
                    it.copy(
                        checkingSession = false,
                        authenticated = false,
                        user = null,
                        authError = if (ex is ApiException && ex.statusCode == 401) {
                            "Your session expired. Please sign in again."
                        } else {
                            "Unable to verify session right now. Check connection and try again."
                        }
                    )
                }
            }
        }
    }

    fun prepareOAuthUri(): Uri {
        _uiState.update { it.copy(authError = null, authBusy = true) }
        return container.authRepository.startOAuthTransaction(_uiState.value.serverBaseUrl)
    }

    fun cancelOAuthBusy() {
        _uiState.update { it.copy(authBusy = false) }
    }

    fun handleOAuthCallback(uri: Uri) {
        viewModelScope.launch {
            _uiState.update { it.copy(authBusy = true, authError = null) }
            container.authRepository.completeOAuthCallback(uri)
                .onSuccess { user ->
                    _uiState.update {
                        it.copy(
                            authBusy = false,
                            checkingSession = false,
                            authenticated = true,
                            user = user,
                            authError = null,
                            isAppLocked = false
                        )
                    }
                    notify("Signed in as ${user.email}.")
                    refreshSharedData()
                }
                .onFailure { error ->
                    _uiState.update {
                        it.copy(
                            authBusy = false,
                            authError = error.message ?: "Authentication failed. Please try again."
                        )
                    }
                }
        }
    }

    fun refreshSharedData() {
        if (!_uiState.value.authenticated) return
        viewModelScope.launch {
            try {
                coroutineScope {
                    val folderDeferred = async { container.workspaceRepository.fetchDriveFolderStatus() }
                    val companiesDeferred = async { container.workspaceRepository.fetchCompanies() }
                    val hrsDeferred = async { container.workspaceRepository.fetchHrs() }
                    val resumesDeferred = async { container.workspaceRepository.fetchResumes() }
                    val folder = folderDeferred.await()
                    val companies = companiesDeferred.await()
                    val hrs = hrsDeferred.await()
                    val resumes = resumesDeferred.await()
                    _uiState.update {
                        it.copy(
                            driveFolder = folder,
                            companies = companies,
                            hrs = hrs,
                            resumes = resumes,
                            sharedDataVersion = it.sharedDataVersion + 1
                        )
                    }
                }
            } catch (ex: Exception) {
                if (ex !is ApiException || ex.statusCode != 401) {
                    notify(ex.message ?: "Unable to refresh workspace data.", isError = true)
                }
            }
        }
    }

    fun ensureDriveFolder() {
        if (_uiState.value.ensuringDriveFolder) return
        viewModelScope.launch {
            _uiState.update { it.copy(ensuringDriveFolder = true) }
            try {
                val folder = container.workspaceRepository.ensureDriveFolder()
                _uiState.update { it.copy(driveFolder = folder, ensuringDriveFolder = false) }
                notify("Google Drive folder ready (${folder.folderId ?: "configured"}).")
            } catch (ex: Exception) {
                _uiState.update { it.copy(ensuringDriveFolder = false) }
                notify(ex.message ?: "Unable to setup Google Drive folder.", isError = true)
            }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            container.authRepository.logout()
            _uiState.update {
                it.copy(
                    authenticated = false,
                    user = null,
                    driveFolder = null,
                    companies = emptyList(),
                    hrs = emptyList(),
                    resumes = emptyList(),
                    isAppLocked = false,
                    authError = null
                )
            }
            notify("Signed out of JOBBOARD.")
        }
    }

    fun updateServerBaseUrl(rawUrl: String): String? {
        return try {
            val preview = rawUrl.trim().trimEnd('/')
            if (!com.vyshnavpc.jobboard.core.network.UrlValidator.isAllowedApiBaseUrl(preview, BuildConfig.ALLOW_CUSTOM_HTTP_HOST)) {
                return if (BuildConfig.ALLOW_CUSTOM_HTTP_HOST) {
                    "Enter a valid HTTPS URL (or HTTP localhost / 10.0.2.2 in debug builds)."
                } else {
                    "Release builds require a valid HTTPS URL."
                }
            }
            viewModelScope.launch {
                val saved = container.sessionStore.saveServerBaseUrl(preview)
                container.currentBaseUrl = saved
                _uiState.update { it.copy(serverBaseUrl = saved, authError = null) }
                notify("Server URL updated to $saved.")
            }
            null
        } catch (ex: Exception) {
            ex.message ?: "Invalid server URL."
        }
    }

    fun setBiometricLockEnabled(enabled: Boolean) {
        viewModelScope.launch {
            container.sessionStore.setBiometricLockEnabled(enabled)
            if (!enabled) {
                _uiState.update { it.copy(isAppLocked = false) }
            }
            notify(if (enabled) "Biometric app lock enabled." else "Biometric app lock disabled.")
        }
    }

    fun setScreenPrivacyEnabled(enabled: Boolean) {
        viewModelScope.launch {
            container.sessionStore.setScreenPrivacyEnabled(enabled)
            notify(if (enabled) "Screenshot blocking enabled." else "Screenshot blocking disabled.")
        }
    }

    fun lockIfEnabled() {
        if (_uiState.value.authenticated && _uiState.value.biometricLockEnabled) {
            _uiState.update { it.copy(isAppLocked = true) }
        }
    }

    fun unlockApp() {
        _uiState.update { it.copy(isAppLocked = false) }
    }

    fun notify(message: String, isError: Boolean = false) {
        toastCounter += 1
        val currentId = toastCounter
        _uiState.update { it.copy(toast = ToastNotice(currentId, message, isError)) }
        viewModelScope.launch {
            delay(3600)
            _uiState.update { state ->
                if (state.toast?.id == currentId) state.copy(toast = null) else state
            }
        }
    }

    fun dismissToast() {
        _uiState.update { it.copy(toast = null) }
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            AppViewModel(container) as T
    }
}
