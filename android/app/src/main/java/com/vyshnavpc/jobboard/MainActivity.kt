package com.vyshnavpc.jobboard

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.exclude
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.vyshnavpc.jobboard.core.designsystem.JobboardTheme
import com.vyshnavpc.jobboard.core.designsystem.JobboardTokens
import com.vyshnavpc.jobboard.core.designsystem.StripeLoadingState
import com.vyshnavpc.jobboard.core.designsystem.ToastBar
import com.vyshnavpc.jobboard.core.security.BiometricLockController
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.ui.navigation.JobboardNavShell
import com.vyshnavpc.jobboard.ui.screens.LockScreen
import com.vyshnavpc.jobboard.ui.screens.LoginScreen
import com.vyshnavpc.jobboard.ui.state.AppViewModel

class MainActivity : FragmentActivity() {
    private val appContainer: AppContainer
        get() = (application as JobboardApplication).container

    private val viewModel: AppViewModel by viewModels {
        AppViewModel.Factory(appContainer)
    }

    private var lastStoppedAtMs: Long = 0L
    private var handlingOAuthCallback: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        val systemBarColor = JobboardTokens.SurfaceTint.toArgb()
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(systemBarColor, systemBarColor),
            navigationBarStyle = SystemBarStyle.light(systemBarColor, systemBarColor)
        )
        enforceLightSystemBars()
        handleOAuthIntent(intent)

        setContent {
            val uiState by viewModel.uiState.collectAsStateWithLifecycle()
            val biometricAvailable = remember { BiometricLockController.canAuthenticate(this@MainActivity) }
            var lockError by remember { mutableStateOf<String?>(null) }
            val view = LocalView.current

            SideEffect {
                val controller = WindowCompat.getInsetsController(window, view)
                controller.isAppearanceLightStatusBars = true
                controller.isAppearanceLightNavigationBars = true
            }

            LaunchedEffect(uiState.screenPrivacyEnabled) {
                if (uiState.screenPrivacyEnabled) {
                    window.setFlags(
                        WindowManager.LayoutParams.FLAG_SECURE,
                        WindowManager.LayoutParams.FLAG_SECURE
                    )
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                }
            }

            JobboardTheme {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(JobboardTokens.Bg)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(JobboardTokens.SurfaceTint)
                            .windowInsetsTopHeight(WindowInsets.statusBars)
                    )
                    HorizontalDivider(thickness = 1.dp, color = JobboardTokens.Border)

                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .consumeWindowInsets(
                                WindowInsets.statusBars.only(WindowInsetsSides.Top)
                            )
                            .consumeWindowInsets(
                                WindowInsets.navigationBars.only(WindowInsetsSides.Bottom)
                            )
                    ) {
                        when {
                            uiState.checkingSession -> {
                                Box(
                                    modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg),
                                    contentAlignment = Alignment.Center
                                ) {
                                    StripeLoadingState("Checking session...")
                                }
                            }

                            !uiState.authenticated -> {
                                Box(modifier = Modifier.fillMaxSize()) {
                                    LoginScreen(
                                        serverBaseUrl = uiState.serverBaseUrl,
                                        authError = uiState.authError,
                                        authBusy = uiState.authBusy,
                                        onContinueWithGoogle = {
                                            val authUri = viewModel.prepareOAuthUri()
                                            val opened = SafeUrlLauncher.openOAuthCustomTab(this@MainActivity, authUri)
                                            if (!opened) {
                                                viewModel.cancelOAuthBusy()
                                                viewModel.notify("No browser found to complete Google sign-in.", isError = true)
                                            }
                                        },
                                        onSaveServerUrl = { url -> viewModel.updateServerBaseUrl(url) }
                                    )
                                    ToastBar(
                                        notice = uiState.toast,
                                        onDismiss = viewModel::dismissToast,
                                        modifier = Modifier.align(Alignment.BottomCenter)
                                    )
                                }
                            }

                            uiState.isAppLocked -> {
                                LaunchedEffect(Unit) {
                                    lockError = null
                                    if (biometricAvailable) {
                                        BiometricLockController.promptUnlock(
                                            activity = this@MainActivity,
                                            onAuthenticated = { viewModel.unlockApp() },
                                            onError = { msg -> lockError = msg }
                                        )
                                    } else {
                                        viewModel.unlockApp()
                                    }
                                }
                                LockScreen(
                                    errorText = lockError,
                                    onUnlock = {
                                        lockError = null
                                        BiometricLockController.promptUnlock(
                                            activity = this@MainActivity,
                                            onAuthenticated = { viewModel.unlockApp() },
                                            onError = { msg -> lockError = msg }
                                        )
                                    },
                                    onSignOut = viewModel::signOut
                                )
                            }

                            else -> {
                                JobboardNavShell(
                                    container = appContainer,
                                    uiState = uiState,
                                    biometricAvailable = biometricAvailable,
                                    onRefreshShared = viewModel::refreshSharedData,
                                    onEnsureDriveFolder = viewModel::ensureDriveFolder,
                                    onToggleBiometricLock = viewModel::setBiometricLockEnabled,
                                    onToggleScreenPrivacy = viewModel::setScreenPrivacyEnabled,
                                    onSaveServerUrl = { url -> viewModel.updateServerBaseUrl(url) },
                                    onSignOut = viewModel::signOut,
                                    onNotify = { msg, isErr -> viewModel.notify(msg, isErr) },
                                    onDismissToast = viewModel::dismissToast
                                )
                            }
                        }
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(JobboardTokens.SurfaceTint)
                            .windowInsetsBottomHeight(
                                WindowInsets.navigationBars.exclude(WindowInsets.ime)
                            )
                    )
                }
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            enforceLightSystemBars()
        }
    }

    private fun enforceLightSystemBars() {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = true
        controller.isAppearanceLightNavigationBars = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleOAuthIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        val elapsed = System.currentTimeMillis() - lastStoppedAtMs
        if (lastStoppedAtMs > 0L && elapsed > LOCK_GRACE_MS) {
            viewModel.lockIfEnabled()
        }
        if (handlingOAuthCallback) {
            handlingOAuthCallback = false
        } else if (viewModel.uiState.value.authBusy) {
            viewModel.cancelOAuthBusy()
        }
    }

    override fun onStop() {
        super.onStop()
        lastStoppedAtMs = System.currentTimeMillis()
    }

    private fun handleOAuthIntent(intent: Intent?) {
        val uri = intent?.data ?: return
        if (!isOAuthCallbackUri(uri)) return
        handlingOAuthCallback = true
        intent.data = null
        viewModel.handleOAuthCallback(uri)
    }

    private fun isOAuthCallbackUri(uri: Uri?): Boolean =
        uri != null &&
            uri.scheme == "com.vyshnavpc.jobboard" &&
            uri.host == "oauth" &&
            uri.path?.startsWith("/callback") == true

    companion object {
        private const val LOCK_GRACE_MS = 30_000L
    }
}
