package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.BuildConfig
import com.vyshnavpc.jobboard.core.designsystem.*
import com.vyshnavpc.jobboard.core.security.SafeUrlLauncher
import com.vyshnavpc.jobboard.domain.model.AuthUser
import com.vyshnavpc.jobboard.domain.model.DriveFolderStatus

@Composable
fun AccountSecurityScreen(
    user: AuthUser?,
    serverBaseUrl: String,
    driveFolder: DriveFolderStatus?,
    ensuringDriveFolder: Boolean,
    biometricLockEnabled: Boolean,
    biometricAvailable: Boolean,
    screenPrivacyEnabled: Boolean,
    onBack: () -> Unit,
    onEnsureDriveFolder: () -> Unit,
    onToggleBiometricLock: (Boolean) -> Unit,
    onToggleScreenPrivacy: (Boolean) -> Unit,
    onSaveServerUrl: (String) -> String?,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    var showServerDialog by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize().background(JobboardTokens.Bg)) {
        StripeTopHeader(title = "Account & Security", onBack = onBack)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            StripeCard {
                Text("Account", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                DetailRow("Name") { Text(user?.fullName ?: "—", style = MaterialTheme.typography.bodyMedium) }
                DetailRow("Email") { Text(user?.email ?: "—", style = MaterialTheme.typography.bodyMedium) }
                DetailRow("Server") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(serverBaseUrl, fontSize = 12.sp, fontFamily = FontFamily.Monospace, color = JobboardTokens.Navy, modifier = Modifier.weight(1f))
                        if (BuildConfig.ALLOW_CUSTOM_HTTP_HOST) {
                            StripeLinkTextButton("Change", onClick = { showServerDialog = true })
                        }
                    }
                }
            }

            StripeCard {
                Text("Google Drive", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                if (!driveFolder?.folderId.isNullOrBlank()) {
                    Text("Folder ID: ${driveFolder?.folderId}", fontSize = 12.sp, fontFamily = FontFamily.Monospace, color = JobboardTokens.Slate)
                    Spacer(Modifier.height(8.dp))
                    StripeOutlineButton(
                        text = "Open Drive folder ↗",
                        onClick = { SafeUrlLauncher.openExternal(context, driveFolder?.folderUrl) },
                        compact = true
                    )
                } else {
                    StripePrimaryButton(
                        text = "Setup Drive folder",
                        busy = ensuringDriveFolder,
                        onClick = onEnsureDriveFolder,
                        compact = true
                    )
                }
            }

            StripeCard {
                Text("Security controls", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Biometric app lock", style = MaterialTheme.typography.titleSmall)
                        Text(
                            if (biometricAvailable) "Require biometrics or device credential when returning." else "No biometric or device lock configured on this device.",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    Switch(
                        checked = biometricLockEnabled,
                        enabled = biometricAvailable || biometricLockEnabled,
                        onCheckedChange = onToggleBiometricLock
                    )
                }
                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = JobboardTokens.Border)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Block screenshots (FLAG_SECURE)", style = MaterialTheme.typography.titleSmall)
                        Text("Hide app content in recents switcher and block screen capture.", style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(
                        checked = screenPrivacyEnabled,
                        onCheckedChange = onToggleScreenPrivacy
                    )
                }
            }

            StripeCard(backgroundColor = JobboardTokens.SurfaceTint) {
                Text("Security architecture", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                Text("• OAuth 2.0 via Chrome Custom Tabs + PKCE S256 (zero WebViews)", style = MaterialTheme.typography.bodySmall)
                Text("• Session token encrypted with Google Tink AES-256-GCM + Android Keystore", style = MaterialTheme.typography.bodySmall)
                Text("• Cloud backup & device-to-device transfer disabled", style = MaterialTheme.typography.bodySmall)
                Text("• Release builds enforce HTTPS-only TLS 1.2/1.3 & system CAs", style = MaterialTheme.typography.bodySmall)
                Text("• Resume bytes stream directly from Storage Access Framework to Drive", style = MaterialTheme.typography.bodySmall)
            }

            StripeDangerButton(
                text = "Sign out",
                onClick = onSignOut,
                compact = false,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

    if (showServerDialog) {
        var urlDraft by remember(serverBaseUrl) { mutableStateOf(serverBaseUrl) }
        var errorText by remember { mutableStateOf<String?>(null) }
        StripeModalDialog(title = "Server base URL", onDismiss = { showServerDialog = false }) {
            StripeTextField("API Base URL", urlDraft, { urlDraft = it; errorText = null }, errorText = errorText, required = true)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                StripeOutlineButton("Cancel", onClick = { showServerDialog = false }, compact = true)
                StripePrimaryButton(
                    text = "Save",
                    compact = true,
                    onClick = {
                        val err = onSaveServerUrl(urlDraft)
                        if (err != null) errorText = err else showServerDialog = false
                    }
                )
            }
        }
    }
}
