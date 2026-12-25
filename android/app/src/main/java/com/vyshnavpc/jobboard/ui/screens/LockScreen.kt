package com.vyshnavpc.jobboard.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vyshnavpc.jobboard.core.designsystem.*

@Composable
fun LockScreen(
    errorText: String?,
    onUnlock: () -> Unit,
    onSignOut: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(JobboardTokens.Bg)
            .displayCutoutPadding()
            .imePadding()
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 420.dp)
                .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = AppIcons.Shield,
                contentDescription = null,
                tint = JobboardTokens.Indigo,
                modifier = Modifier.size(36.dp)
            )
            Spacer(Modifier.height(14.dp))
            BrandLockup(iconSize = 28.dp)
            Spacer(Modifier.height(8.dp))
            Text(
                text = "App locked",
                style = MaterialTheme.typography.titleMedium
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Authenticate with biometrics or device credential to continue.",
                style = MaterialTheme.typography.bodyMedium
            )
            if (!errorText.isNullOrBlank()) {
                Spacer(Modifier.height(12.dp))
                StripeErrorBanner(message = errorText)
            }
            Spacer(Modifier.height(20.dp))
            StripePrimaryButton(
                text = "Unlock ›",
                onClick = onUnlock,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            StripeLinkTextButton(
                text = "Sign out",
                onClick = onSignOut,
                color = JobboardTokens.Danger
            )
        }
    }
}
