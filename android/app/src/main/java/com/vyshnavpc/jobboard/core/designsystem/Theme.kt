package com.vyshnavpc.jobboard.core.designsystem

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object JobboardTokens {
    val Bg = Color(0xFFFFFFFF)
    val SurfaceTint = Color(0xFFF6F9FC)
    val Border = Color(0xFFE3E8EE)
    val BorderStrong = Color(0xFFCDD5E0)
    val Navy = Color(0xFF061B31)
    val Slate = Color(0xFF425466)
    val Muted = Color(0xFF697386)
    val HeadlineMuted = Color(0xFF6B7C93)
    val Indigo = Color(0xFF533AFD)
    val IndigoHover = Color(0xFF442EE6)
    val IndigoSoft = Color(0xFFF5F3FF)
    val IndigoBorder = Color(0xFFC7D2FE)
    val IndigoText = Color(0xFF4338CA)
    val Danger = Color(0xFFB91C1C)
    val DangerSoft = Color(0xFFFEF2F2)
    val DangerBorder = Color(0xFFFECACA)

    val Warning = Color(0xFFB45309)
    val WarningStrong = Color(0xFF92400E)
    val WarningSoft = Color(0xFFFFFBEB)
    val WarningBorder = Color(0xFFFCD34D)

    val StatusSavedBg = SurfaceTint
    val StatusSavedFg = Slate
    val StatusSavedBorder = Border

    val StatusAppliedBg = Color(0xFFEEF2FF)
    val StatusAppliedFg = Color(0xFF4338CA)
    val StatusAppliedBorder = Color(0xFFC7D2FE)

    val StatusScreeningBg = Color(0xFFF5F3FF)
    val StatusScreeningFg = Color(0xFF6D28D9)
    val StatusScreeningBorder = Color(0xFFDDD6FE)

    val StatusTakeHomeBg = Color(0xFFEFF6FF)
    val StatusTakeHomeFg = Color(0xFF1D4ED8)
    val StatusTakeHomeBorder = Color(0xFFBFDBFE)

    val StatusInterviewBg = Color(0xFFFFFBEB)
    val StatusInterviewFg = Color(0xFFB45309)
    val StatusInterviewBorder = Color(0xFFFDE68A)

    val StatusHoldBg = Color(0xFFFFF7ED)
    val StatusHoldFg = Color(0xFFC2410C)
    val StatusHoldBorder = Color(0xFFFED7AA)

    val StatusOfferBg = Color(0xFFECFDF5)
    val StatusOfferFg = Color(0xFF047857)
    val StatusOfferBorder = Color(0xFFA7F3D0)

    val StatusRejectedBg = DangerSoft
    val StatusRejectedFg = Danger
    val StatusRejectedBorder = DangerBorder

    val StatusWithdrawnBg = Color(0xFFF1F5F9)
    val StatusWithdrawnFg = Color(0xFF475569)
    val StatusWithdrawnBorder = Border

    val EasyColor = Color(0xFF0E9F6E)
    val EasyText = Color(0xFF065F46)
    val EasyBg = Color(0xFFECFDF5)
    val EasyBorder = Color(0xFFA7F3D0)

    val MediumColor = Color(0xFFD97706)
    val MediumText = Color(0xFF92400E)
    val MediumBg = Color(0xFFFFFBEB)
    val MediumBorder = Color(0xFFFDE68A)

    val HardColor = Color(0xFFE11D48)
    val HardText = Color(0xFF9F1239)
    val HardBg = Color(0xFFFFF1F2)
    val HardBorder = Color(0xFFFECDD3)

    val TrackJsBg = Color(0xFFF5F3FF)
    val TrackJsFg = Color(0xFF4F46E5)
    val TrackJsBorder = Color(0xFFDDD6FE)

    val TrackSqlBg = Color(0xFFEFF6FF)
    val TrackSqlFg = Color(0xFF1D4ED8)
    val TrackSqlBorder = Color(0xFFBFDBFE)

    val UrgencyTodayBg = Color(0xFFF6F4FF)
    val UrgencyTodayBar = Color(0xFF635BFF)
    val UrgencyDelayedBg = Color(0xFFFFF8EB)
    val UrgencyDelayedBar = Color(0xFFD97706)
    val UrgencyDelayedFg = Color(0xFF9A3412)
    val UrgencyTooDelayedBg = Color(0xFFFFF2F4)
    val UrgencyTooDelayedBar = Color(0xFFE11D48)

    val UnreadPillBg = Color(0xFFFFF7ED)
    val UnreadPillFg = Color(0xFF9A3412)
    val UnreadPillBorder = Color(0xFFFED7AA)

    val Radius = 4.dp
    val SharpShape = RoundedCornerShape(Radius)
    val TabularStyle = "tnum"
}

private val StripeLightColors = lightColorScheme(
    primary = JobboardTokens.Indigo,
    onPrimary = Color.White,
    primaryContainer = JobboardTokens.IndigoSoft,
    onPrimaryContainer = JobboardTokens.Indigo,
    secondary = JobboardTokens.Slate,
    onSecondary = Color.White,
    secondaryContainer = JobboardTokens.SurfaceTint,
    onSecondaryContainer = JobboardTokens.Navy,
    background = JobboardTokens.Bg,
    onBackground = JobboardTokens.Navy,
    surface = JobboardTokens.Bg,
    onSurface = JobboardTokens.Navy,
    surfaceVariant = JobboardTokens.SurfaceTint,
    onSurfaceVariant = JobboardTokens.Muted,
    outline = JobboardTokens.BorderStrong,
    outlineVariant = JobboardTokens.Border,
    error = JobboardTokens.Danger,
    onError = Color.White,
    errorContainer = JobboardTokens.DangerSoft,
    onErrorContainer = JobboardTokens.Danger
)

private val StripeShapes = Shapes(
    extraSmall = JobboardTokens.SharpShape,
    small = JobboardTokens.SharpShape,
    medium = JobboardTokens.SharpShape,
    large = JobboardTokens.SharpShape,
    extraLarge = JobboardTokens.SharpShape
)

private val StripeTypography = Typography(
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.6).sp,
        color = JobboardTokens.Navy
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.4).sp,
        color = JobboardTokens.Navy
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
        letterSpacing = (-0.2).sp,
        color = JobboardTokens.Navy
    ),
    titleSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = JobboardTokens.Navy
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp,
        color = JobboardTokens.Navy
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = JobboardTokens.Slate
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        color = JobboardTokens.Muted
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 18.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 14.sp
    )
)

@Composable
fun JobboardTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = StripeLightColors,
        shapes = StripeShapes,
        typography = StripeTypography,
        content = content
    )
}
