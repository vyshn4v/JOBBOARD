package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vyshnavpc.jobboard.BuildConfig
import com.vyshnavpc.jobboard.core.designsystem.*

@Composable
fun LoginScreen(
    serverBaseUrl: String,
    authError: String?,
    authBusy: Boolean,
    onContinueWithGoogle: () -> Unit,
    onSaveServerUrl: (String) -> String?
) {
    var showServerDialog by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(JobboardTokens.Bg)
            .displayCutoutPadding()
            .imePadding()
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 460.dp)
                .verticalScroll(rememberScrollState())
                .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                .background(JobboardTokens.Bg)
                .padding(24.dp)
        ) {
            BrandLockup(iconSize = 32.dp)
            Spacer(Modifier.height(16.dp))
            TwoToneHeadline(
                primary = "Track every application.",
                muted = "Keep companies, HRs, and Drive resumes organized.",
                fontSize = 24
            )

            if (!authError.isNullOrBlank()) {
                Spacer(Modifier.height(16.dp))
                StripeErrorBanner(message = authError)
            }

            Spacer(Modifier.height(22.dp))
            StripePrimaryButton(
                text = if (authBusy) "Opening Google Sign-In..." else "Continue with Google ›",
                onClick = onContinueWithGoogle,
                busy = authBusy,
                modifier = Modifier.fillMaxWidth()
            )

            if (BuildConfig.ALLOW_CUSTOM_HTTP_HOST) {
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = serverBaseUrl,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace,
                        color = JobboardTokens.Muted,
                        maxLines = 1,
                        modifier = Modifier.weight(1f)
                    )
                    StripeLinkTextButton(
                        text = "Server URL",
                        onClick = { showServerDialog = true }
                    )
                }
            }

            Spacer(Modifier.height(20.dp))
            HorizontalDivider(color = JobboardTokens.Border)
            Spacer(Modifier.height(14.dp))

            MetaRow(label = "Auth Gate", value = "ALLOWED_GOOGLE_EMAIL", mono = true)
            Spacer(Modifier.height(8.dp))
            MetaRow(label = "Sign-In Protocol", value = "Custom Tab + PKCE S256", mono = false)
            Spacer(Modifier.height(8.dp))
            MetaRow(label = "Resume Storage", value = "Google Drive (direct PUT)", mono = false)
            Spacer(Modifier.height(8.dp))
            MetaRow(label = "Session Vault", value = "Keystore + Tink AEAD", mono = false)
        }
    }

    if (showServerDialog) {
        var urlDraft by remember(serverBaseUrl) { mutableStateOf(serverBaseUrl) }
        var errorText by remember { mutableStateOf<String?>(null) }
        StripeModalDialog(
            title = "Server base URL",
            onDismiss = { showServerDialog = false }
        ) {
            Text(
                text = "Debug builds allow https:// hosts or http:// localhost / 10.0.2.2 / private LAN IPs.",
                style = MaterialTheme.typography.bodySmall
            )
            StripeTextField(
                label = "API Base URL",
                value = urlDraft,
                onValueChange = {
                    urlDraft = it
                    errorText = null
                },
                placeholder = "https://jobboard.vyshnavpc.com",
                errorText = errorText,
                required = true
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
            ) {
                StripeOutlineButton(
                    text = "Reset",
                    onClick = {
                        urlDraft = BuildConfig.DEFAULT_BASE_URL
                        errorText = null
                    },
                    compact = true
                )
                StripePrimaryButton(
                    text = "Save",
                    onClick = {
                        val err = onSaveServerUrl(urlDraft)
                        if (err != null) {
                            errorText = err
                        } else {
                            showServerDialog = false
                        }
                    },
                    compact = true
                )
            }
        }
    }
}

@Composable
private fun MetaRow(label: String, value: String, mono: Boolean) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(text = label, fontSize = 12.sp, color = JobboardTokens.Muted)
        Text(
            text = value,
            fontSize = 12.sp,
            fontFamily = if (mono) FontFamily.Monospace else FontFamily.SansSerif,
            color = JobboardTokens.Navy
        )
    }
}
