package com.vyshnavpc.jobboard.core.designsystem

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.vyshnavpc.jobboard.R
import com.vyshnavpc.jobboard.domain.model.*

@Composable
fun BrandLogoMark(size: Dp = 24.dp, modifier: Modifier = Modifier) {
    Image(
        painter = painterResource(id = R.drawable.ic_brand_mark),
        contentDescription = null,
        modifier = modifier.size(size)
    )
}

@Composable
fun BrandLockup(modifier: Modifier = Modifier, iconSize: Dp = 24.dp) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        BrandLogoMark(size = iconSize)
        Text(
            text = buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = JobboardTokens.Navy)) {
                    append("jobboard ")
                }
                withStyle(SpanStyle(fontWeight = FontWeight.Normal, color = JobboardTokens.Slate)) {
                    append("tracker")
                }
            },
            fontSize = 17.sp,
            letterSpacing = (-0.42).sp,
            maxLines = 1
        )
    }
}

@Composable
fun TwoToneHeadline(
    primary: String,
    muted: String,
    modifier: Modifier = Modifier,
    fontSize: Int = 22
) {
    Text(
        modifier = modifier,
        text = buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.Medium, color = JobboardTokens.Navy)) {
                append(primary)
            }
            if (muted.isNotBlank()) {
                append(" ")
                withStyle(SpanStyle(fontWeight = FontWeight.Normal, color = JobboardTokens.HeadlineMuted)) {
                    append(muted)
                }
            }
        },
        fontSize = fontSize.sp,
        lineHeight = (fontSize + 6).sp,
        letterSpacing = (-0.5).sp
    )
}

@Composable
fun StripePrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    compact: Boolean = false
) {
    Button(
        onClick = onClick,
        enabled = enabled && !busy,
        modifier = modifier.heightIn(min = if (compact) 36.dp else 44.dp),
        shape = JobboardTokens.SharpShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = JobboardTokens.Indigo,
            contentColor = Color.White,
            disabledContainerColor = JobboardTokens.Indigo.copy(alpha = 0.55f),
            disabledContentColor = Color.White
        ),
        contentPadding = PaddingValues(
            horizontal = if (compact) 12.dp else 16.dp,
            vertical = if (compact) 6.dp else 10.dp
        ),
        elevation = ButtonDefaults.buttonElevation(0.dp, 0.dp, 0.dp, 0.dp, 0.dp)
    ) {
        if (busy) {
            CircularProgressIndicator(
                modifier = Modifier.size(15.dp),
                color = Color.White,
                strokeWidth = 2.dp
            )
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            style = if (compact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun StripeOutlineButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    compact: Boolean = false,
    leadingIcon: ImageVector? = null
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = if (compact) 36.dp else 44.dp),
        shape = JobboardTokens.SharpShape,
        border = BorderStroke(1.dp, JobboardTokens.BorderStrong),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = JobboardTokens.Bg,
            contentColor = JobboardTokens.Navy
        ),
        contentPadding = PaddingValues(
            horizontal = if (compact) 10.dp else 14.dp,
            vertical = if (compact) 6.dp else 9.dp
        )
    ) {
        if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                modifier = Modifier.size(15.dp),
                tint = JobboardTokens.Slate
            )
            Spacer(Modifier.width(6.dp))
        }
        Text(
            text = text,
            style = if (compact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun StripeDangerButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    compact: Boolean = true
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = if (compact) 36.dp else 44.dp),
        shape = JobboardTokens.SharpShape,
        border = BorderStroke(1.dp, JobboardTokens.DangerBorder),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = JobboardTokens.Bg,
            contentColor = JobboardTokens.Danger
        ),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelMedium,
            maxLines = 1
        )
    }
}

@Composable
fun StripeLinkTextButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = JobboardTokens.Indigo,
    enabled: Boolean = true
) {
    Text(
        text = text,
        color = if (enabled) color else JobboardTokens.Muted,
        style = MaterialTheme.typography.labelMedium,
        modifier = modifier
            .clip(JobboardTokens.SharpShape)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 4.dp, vertical = 4.dp)
    )
}

@Composable
fun StripeCard(
    modifier: Modifier = Modifier,
    backgroundColor: Color = JobboardTokens.Bg,
    borderColor: Color = JobboardTokens.Border,
    padding: Dp = 14.dp,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val base = modifier
        .fillMaxWidth()
        .clip(JobboardTokens.SharpShape)
        .background(backgroundColor)
        .border(1.dp, borderColor, JobboardTokens.SharpShape)
    val interactive = if (onClick != null) base.clickable(onClick = onClick) else base
    Column(
        modifier = interactive.padding(padding),
        content = content
    )
}

@Composable
fun StripeBadge(
    text: String,
    background: Color,
    foreground: Color,
    border: Color,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .clip(JobboardTokens.SharpShape)
            .background(background)
            .border(1.dp, border, JobboardTokens.SharpShape)
            .padding(horizontal = 7.dp, vertical = 2.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            color = foreground,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            style = TextStyle(fontFeatureSettings = JobboardTokens.TabularStyle),
            maxLines = 1
        )
    }
}

@Composable
fun StatusBadge(status: ApplicationStatus, modifier: Modifier = Modifier) {
    val (bg, fg, border) = when (status) {
        ApplicationStatus.SAVED -> Triple(JobboardTokens.StatusSavedBg, JobboardTokens.StatusSavedFg, JobboardTokens.StatusSavedBorder)
        ApplicationStatus.APPLIED -> Triple(JobboardTokens.StatusAppliedBg, JobboardTokens.StatusAppliedFg, JobboardTokens.StatusAppliedBorder)
        ApplicationStatus.SCREENING -> Triple(JobboardTokens.StatusScreeningBg, JobboardTokens.StatusScreeningFg, JobboardTokens.StatusScreeningBorder)
        ApplicationStatus.TAKE_HOME_ASSIGNMENT -> Triple(JobboardTokens.StatusTakeHomeBg, JobboardTokens.StatusTakeHomeFg, JobboardTokens.StatusTakeHomeBorder)
        ApplicationStatus.INTERVIEW -> Triple(JobboardTokens.StatusInterviewBg, JobboardTokens.StatusInterviewFg, JobboardTokens.StatusInterviewBorder)
        ApplicationStatus.HOLD -> Triple(JobboardTokens.StatusHoldBg, JobboardTokens.StatusHoldFg, JobboardTokens.StatusHoldBorder)
        ApplicationStatus.OFFER -> Triple(JobboardTokens.StatusOfferBg, JobboardTokens.StatusOfferFg, JobboardTokens.StatusOfferBorder)
        ApplicationStatus.REJECTED -> Triple(JobboardTokens.StatusRejectedBg, JobboardTokens.StatusRejectedFg, JobboardTokens.StatusRejectedBorder)
        ApplicationStatus.WITHDRAWN -> Triple(JobboardTokens.StatusWithdrawnBg, JobboardTokens.StatusWithdrawnFg, JobboardTokens.StatusWithdrawnBorder)
    }
    StripeBadge(text = status.displayLabel, background = bg, foreground = fg, border = border, modifier = modifier)
}

@Composable
fun VersionTag(version: Int, modifier: Modifier = Modifier) {
    StripeBadge(
        text = "v$version",
        background = JobboardTokens.StatusAppliedBg,
        foreground = JobboardTokens.StatusAppliedFg,
        border = JobboardTokens.StatusAppliedBorder,
        modifier = modifier
    )
}

@Composable
fun DifficultyBadge(difficulty: String, modifier: Modifier = Modifier) {
    val upper = difficulty.uppercase()
    val (bg, fg, border) = when (upper) {
        "EASY" -> Triple(JobboardTokens.EasyBg, JobboardTokens.EasyText, JobboardTokens.EasyBorder)
        "HARD" -> Triple(JobboardTokens.HardBg, JobboardTokens.HardText, JobboardTokens.HardBorder)
        else -> Triple(JobboardTokens.MediumBg, JobboardTokens.MediumText, JobboardTokens.MediumBorder)
    }
    StripeBadge(text = upper, background = bg, foreground = fg, border = border, modifier = modifier)
}

@Composable
fun TrackBadge(track: LeetCodeTrack, modifier: Modifier = Modifier) {
    val (bg, fg, border) = when (track) {
        LeetCodeTrack.SQL -> Triple(JobboardTokens.TrackSqlBg, JobboardTokens.TrackSqlFg, JobboardTokens.TrackSqlBorder)
        LeetCodeTrack.JS -> Triple(JobboardTokens.TrackJsBg, JobboardTokens.TrackJsFg, JobboardTokens.TrackJsBorder)
    }
    StripeBadge(text = track.apiValue, background = bg, foreground = fg, border = border, modifier = modifier)
}

@Composable
fun UrgencyBadge(urgency: LeetCodeUrgency, delayDays: Int, modifier: Modifier = Modifier) {
    val (label, bg, fg, border) = when (urgency) {
        LeetCodeUrgency.TODAY -> listOf("Today", JobboardTokens.StatusAppliedBg, JobboardTokens.StatusAppliedFg, JobboardTokens.StatusAppliedBorder)
        LeetCodeUrgency.DELAYED -> listOf("${delayDays}d late", JobboardTokens.UrgencyDelayedBg, JobboardTokens.UrgencyDelayedFg, JobboardTokens.MediumBorder)
        LeetCodeUrgency.TOO_DELAYED -> listOf("${delayDays}d overdue", JobboardTokens.UrgencyTooDelayedBg, JobboardTokens.HardText, JobboardTokens.HardBorder)
        LeetCodeUrgency.SOLVED -> listOf("Solved", JobboardTokens.EasyBg, JobboardTokens.EasyText, JobboardTokens.EasyBorder)
    }
    StripeBadge(
        text = label as String,
        background = bg as Color,
        foreground = fg as Color,
        border = border as Color,
        modifier = modifier
    )
}

@Composable
fun DigestBadge(isNew: Boolean, modifier: Modifier = Modifier) {
    if (isNew) {
        StripeBadge("New", JobboardTokens.IndigoSoft, JobboardTokens.Indigo, JobboardTokens.IndigoBorder, modifier)
    } else {
        StripeBadge("Emailed", JobboardTokens.EasyBg, JobboardTokens.EasyText, JobboardTokens.EasyBorder, modifier)
    }
}

@Composable
fun CautionBadge(
    count: Int? = null,
    label: String? = null,
    modifier: Modifier = Modifier
) {
    val text = label ?: if (count != null && count > 1) "Cautious ($count)" else "Cautious"
    Row(
        modifier = modifier
            .clip(JobboardTokens.SharpShape)
            .background(JobboardTokens.WarningSoft)
            .border(1.dp, JobboardTokens.WarningBorder, JobboardTokens.SharpShape)
            .padding(horizontal = 7.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = AppIcons.Warning,
            contentDescription = null,
            tint = JobboardTokens.WarningStrong,
            modifier = Modifier.size(12.dp)
        )
        Text(
            text = text,
            color = JobboardTokens.WarningStrong,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            style = TextStyle(fontFeatureSettings = JobboardTokens.TabularStyle),
            maxLines = 1
        )
    }
}

@Composable
fun StripeTagChip(
    label: String,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    onClick: (() -> Unit)? = null
) {
    val bg = if (selected) JobboardTokens.IndigoSoft else JobboardTokens.Bg
    val border = if (selected) JobboardTokens.Indigo else JobboardTokens.Border
    val fg = if (selected) JobboardTokens.Indigo else JobboardTokens.Slate
    val base = modifier
        .clip(JobboardTokens.SharpShape)
        .background(bg)
        .border(1.dp, border, JobboardTokens.SharpShape)
    val interactive = if (onClick != null) base.clickable(onClick = onClick) else base
    Box(
        modifier = interactive.padding(horizontal = 8.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = fg,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun StripeTextField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    errorText: String? = null,
    hint: String? = null,
    singleLine: Boolean = true,
    minLines: Int = 1,
    required: Boolean = false,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = if (required) "$label *" else label,
            style = MaterialTheme.typography.labelMedium,
            color = JobboardTokens.Slate
        )
        Spacer(Modifier.height(4.dp))
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.fillMaxWidth(),
            placeholder = if (placeholder.isNotEmpty()) {
                { Text(placeholder, color = JobboardTokens.Muted, fontSize = 14.sp) }
            } else {
                null
            },
            isError = errorText != null,
            singleLine = singleLine,
            minLines = minLines,
            shape = JobboardTokens.SharpShape,
            textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 14.sp),
            keyboardOptions = keyboardOptions,
            keyboardActions = keyboardActions,
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = JobboardTokens.Indigo,
                unfocusedBorderColor = JobboardTokens.BorderStrong,
                focusedContainerColor = JobboardTokens.Bg,
                unfocusedContainerColor = JobboardTokens.Bg,
                errorBorderColor = JobboardTokens.Danger,
                errorContainerColor = JobboardTokens.DangerSoft,
                cursorColor = JobboardTokens.Indigo
            )
        )
        if (errorText != null) {
            Spacer(Modifier.height(2.dp))
            Text(errorText, color = JobboardTokens.Danger, fontSize = 12.sp)
        } else if (!hint.isNullOrBlank()) {
            Spacer(Modifier.height(2.dp))
            Text(hint, color = JobboardTokens.Muted, fontSize = 11.sp)
        }
    }
}

@Composable
fun StripeSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(42.dp)
            .clip(JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg)
            .border(1.dp, JobboardTokens.BorderStrong, JobboardTokens.SharpShape)
            .padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = AppIcons.Search,
            contentDescription = null,
            tint = JobboardTokens.Muted,
            modifier = Modifier.size(16.dp)
        )
        Spacer(Modifier.width(8.dp))
        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            if (value.isEmpty()) {
                Text(placeholder, color = JobboardTokens.Muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = true,
                textStyle = TextStyle(color = JobboardTokens.Navy, fontSize = 14.sp),
                cursorBrush = SolidColor(JobboardTokens.Indigo),
                modifier = Modifier.fillMaxWidth()
            )
        }
        if (value.isNotEmpty()) {
            IconButton(
                onClick = { onValueChange("") },
                modifier = Modifier.size(28.dp)
            ) {
                Icon(
                    imageVector = AppIcons.Close,
                    contentDescription = "Clear search",
                    tint = JobboardTokens.Muted,
                    modifier = Modifier.size(14.dp)
                )
            }
        }
    }
}

@Composable
fun StripeSelectField(
    label: String,
    selectedLabel: String,
    options: List<Pair<String, String>>,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var expanded by remember { mutableStateOf(false) }
    Column(modifier = modifier.fillMaxWidth()) {
        if (label.isNotEmpty()) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = JobboardTokens.Slate)
            Spacer(Modifier.height(4.dp))
        }
        Box {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(42.dp)
                    .clip(JobboardTokens.SharpShape)
                    .background(JobboardTokens.Bg)
                    .border(1.dp, JobboardTokens.BorderStrong, JobboardTokens.SharpShape)
                    .clickable { expanded = true }
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = selectedLabel,
                    style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Navy),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Icon(
                    imageVector = AppIcons.ChevronDown,
                    contentDescription = null,
                    tint = JobboardTokens.Muted,
                    modifier = Modifier.size(16.dp)
                )
            }
            DropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false },
                modifier = Modifier
                    .background(JobboardTokens.Bg)
                    .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            ) {
                options.forEach { (value, display) ->
                    DropdownMenuItem(
                        text = {
                            Text(
                                text = display,
                                style = MaterialTheme.typography.bodyMedium.copy(color = JobboardTokens.Navy),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        },
                        onClick = {
                            expanded = false
                            onSelect(value)
                        }
                    )
                }
            }
        }
    }
}

@Composable
fun StripeTopHeader(
    title: String,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {}
) {
    Column(modifier = modifier.fillMaxWidth().background(JobboardTokens.Bg)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp)
                .padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (onBack != null) {
                IconButton(onClick = onBack, modifier = Modifier.size(40.dp)) {
                    Icon(AppIcons.Back, contentDescription = "Back", tint = JobboardTokens.Navy, modifier = Modifier.size(20.dp))
                }
                Spacer(Modifier.width(4.dp))
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Row(verticalAlignment = Alignment.CenterVertically, content = actions)
        }
        HorizontalDivider(thickness = 1.dp, color = JobboardTokens.Border)
    }
}

@Composable
fun StripeMetaBar(
    countText: String,
    modifier: Modifier = Modifier,
    trailing: @Composable RowScope.() -> Unit = {}
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(JobboardTokens.SurfaceTint)
            .border(1.dp, JobboardTokens.Border)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = countText,
            style = MaterialTheme.typography.labelMedium.copy(
                color = JobboardTokens.Slate,
                fontFeatureSettings = JobboardTokens.TabularStyle
            )
        )
        Row(verticalAlignment = Alignment.CenterVertically, content = trailing)
    }
}

@Composable
fun StripeErrorBanner(message: String, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .clip(JobboardTokens.SharpShape)
            .background(JobboardTokens.DangerSoft)
            .border(1.dp, JobboardTokens.DangerBorder, JobboardTokens.SharpShape)
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        Text(text = message, color = JobboardTokens.Danger, fontSize = 13.sp, lineHeight = 18.sp)
    }
}

@Composable
fun StripeEmptyState(message: String, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .clip(JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg)
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .padding(horizontal = 20.dp, vertical = 32.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text = message, color = JobboardTokens.Muted, fontSize = 14.sp)
    }
}

@Composable
fun StripeLoadingState(label: String = "Loading...", modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.fillMaxWidth().padding(vertical = 40.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        CircularProgressIndicator(
            modifier = Modifier.size(22.dp),
            color = JobboardTokens.Indigo,
            strokeWidth = 2.dp
        )
        Spacer(Modifier.height(10.dp))
        Text(label, color = JobboardTokens.Muted, fontSize = 13.sp)
    }
}

@Composable
fun StripeModalDialog(
    title: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp),
            shape = JobboardTokens.SharpShape,
            color = JobboardTokens.Bg,
            border = BorderStroke(1.dp, JobboardTokens.BorderStrong),
            shadowElevation = 8.dp
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(JobboardTokens.SurfaceTint)
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.weight(1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) {
                        Icon(AppIcons.Close, contentDescription = "Close", tint = JobboardTokens.Slate, modifier = Modifier.size(18.dp))
                    }
                }
                HorizontalDivider(color = JobboardTokens.Border)
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    content = content
                )
            }
        }
    }
}

@Composable
fun ConfirmActionDialog(
    title: String,
    description: String,
    confirmLabel: String,
    busy: Boolean = false,
    isDanger: Boolean = false,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit
) {
    StripeModalDialog(title = title, onDismiss = { if (!busy) onDismiss() }) {
        Text(text = description, style = MaterialTheme.typography.bodyMedium)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            StripeOutlineButton(text = "Cancel", onClick = onDismiss, enabled = !busy, compact = true)
            if (isDanger) {
                StripeDangerButton(
                    text = if (busy) "Working..." else confirmLabel,
                    onClick = onConfirm,
                    enabled = !busy
                )
            } else {
                StripePrimaryButton(
                    text = confirmLabel,
                    onClick = onConfirm,
                    busy = busy,
                    compact = true
                )
            }
        }
    }
}

@Composable
fun DetailRow(label: String, value: @Composable () -> Unit) {
    Column(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Text(text = label, style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
        Spacer(Modifier.height(2.dp))
        value()
    }
}

@Composable
fun DetailGridCard(content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg),
        content = content
    )
}

@Composable
fun DetailGridRow(
    leftLabel: String,
    leftContent: @Composable () -> Unit,
    rightLabel: String,
    rightContent: @Composable () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
    ) {
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(leftLabel, style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
            leftContent()
        }
        Box(
            modifier = Modifier
                .width(1.dp)
                .fillMaxHeight()
                .background(JobboardTokens.Border)
        )
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(rightLabel, style = MaterialTheme.typography.labelSmall, color = JobboardTokens.Muted)
            rightContent()
        }
    }
}

@Composable
fun GridValueText(
    text: String,
    emphasize: Boolean = false,
    tabular: Boolean = false
) {
    Text(
        text = text,
        color = if (emphasize) JobboardTokens.Navy else JobboardTokens.Slate,
        fontWeight = if (emphasize) FontWeight.SemiBold else FontWeight.Normal,
        style = TextStyle(
            fontSize = 13.sp,
            lineHeight = 18.sp,
            fontFeatureSettings = if (tabular) JobboardTokens.TabularStyle else null
        )
    )
}

@Composable
fun PaginationControls(
    page: Int,
    totalPages: Int,
    onPageChange: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    if (totalPages <= 1) return
    Row(
        modifier = modifier.fillMaxWidth().padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        StripeOutlineButton(
            text = "Prev",
            onClick = { onPageChange((page - 1).coerceAtLeast(1)) },
            enabled = page > 1,
            compact = true
        )
        Text(
            text = "Page $page of $totalPages",
            style = MaterialTheme.typography.labelMedium.copy(
                color = JobboardTokens.Slate,
                fontFeatureSettings = JobboardTokens.TabularStyle
            )
        )
        StripeOutlineButton(
            text = "Next",
            onClick = { onPageChange((page + 1).coerceAtMost(totalPages)) },
            enabled = page < totalPages,
            compact = true
        )
    }
}

@Composable
fun DonutChartCard(
    title: String,
    subtitle: String,
    counts: LeetCodeDifficultyCounts,
    modifier: Modifier = Modifier
) {
    val total = counts.total.coerceAtLeast(0)
    val safeDenom = total.coerceAtLeast(1).toFloat()
    val easySweep by animateFloatAsState(
        targetValue = (counts.low / safeDenom) * 360f,
        animationSpec = tween(600),
        label = "easySweep"
    )
    val medSweep by animateFloatAsState(
        targetValue = (counts.medium / safeDenom) * 360f,
        animationSpec = tween(600),
        label = "medSweep"
    )
    val hardSweep by animateFloatAsState(
        targetValue = (counts.high / safeDenom) * 360f,
        animationSpec = tween(600),
        label = "hardSweep"
    )

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg)
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(3.dp)
                .background(JobboardTokens.Indigo)
        )
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(subtitle, style = MaterialTheme.typography.bodySmall)
            }
            Spacer(Modifier.height(14.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(20.dp)
            ) {
                Box(modifier = Modifier.size(116.dp), contentAlignment = Alignment.Center) {
                    Canvas(modifier = Modifier.fillMaxSize().padding(8.dp)) {
                        val stroke = Stroke(width = 16.dp.toPx(), cap = StrokeCap.Butt)
                        drawArc(
                            color = Color(0xFFE8EDF5),
                            startAngle = 0f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = stroke
                        )
                        if (total > 0) {
                            var start = -90f
                            if (easySweep > 0f) {
                                drawArc(JobboardTokens.EasyColor, start, easySweep, false, style = stroke)
                                start += easySweep
                            }
                            if (medSweep > 0f) {
                                drawArc(JobboardTokens.MediumColor, start, medSweep, false, style = stroke)
                                start += medSweep
                            }
                            if (hardSweep > 0f) {
                                drawArc(JobboardTokens.HardColor, start, hardSweep, false, style = stroke)
                            }
                        }
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = total.toString(),
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            color = JobboardTokens.Navy,
                            style = TextStyle(fontFeatureSettings = JobboardTokens.TabularStyle)
                        )
                        Text(
                            text = "SOLVED",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = JobboardTokens.Muted
                        )
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    DonutLegendRow("Easy", counts.low, JobboardTokens.EasyColor)
                    DonutLegendRow("Medium", counts.medium, JobboardTokens.MediumColor)
                    DonutLegendRow("Hard", counts.high, JobboardTokens.HardColor)
                }
            }
        }
    }
}

@Composable
private fun DonutLegendRow(label: String, count: Int, swatch: Color) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(9.dp)
                    .clip(RoundedCornerShape(50))
                    .background(swatch)
            )
            Spacer(Modifier.width(8.dp))
            Text(label, fontSize = 13.sp, color = JobboardTokens.Slate, fontWeight = FontWeight.Medium)
        }
        Text(
            text = count.toString(),
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = JobboardTokens.Navy,
            style = TextStyle(fontFeatureSettings = JobboardTokens.TabularStyle)
        )
    }
}

@Composable
fun ToastBar(notice: ToastNotice?, modifier: Modifier = Modifier, onDismiss: () -> Unit) {
    if (notice == null) return
    val bg = if (notice.isError) JobboardTokens.Danger else JobboardTokens.Navy
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 10.dp)
            .clip(JobboardTokens.SharpShape)
            .background(bg)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = notice.message,
            color = Color.White,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.weight(1f)
        )
        Spacer(Modifier.width(8.dp))
        IconButton(onClick = onDismiss, modifier = Modifier.size(24.dp)) {
            Icon(AppIcons.Close, contentDescription = "Dismiss", tint = Color.White, modifier = Modifier.size(14.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StripeRecordCard(
    title: String,
    subtitle: String,
    onClick: (() -> Unit)? = null,
    isCautious: Boolean = false,
    badge: (@Composable () -> Unit)? = null,
    headerExtra: (@Composable ColumnScope.() -> Unit)? = null,
    metaLines: List<String> = emptyList(),
    bodyExtra: (@Composable ColumnScope.() -> Unit)? = null,
    actions: (@Composable FlowRowScope.() -> Unit)? = null
) {
    val borderColor = if (isCautious) JobboardTokens.WarningBorder else JobboardTokens.Border
    val headerBg = if (isCautious) JobboardTokens.WarningSoft else JobboardTokens.SurfaceTint
    val hasFooter = metaLines.isNotEmpty() || bodyExtra != null || actions != null

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, borderColor, JobboardTokens.SharpShape)
            .background(JobboardTokens.Bg)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(headerBg)
                .padding(horizontal = 11.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = title,
                    color = JobboardTokens.Indigo,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                    lineHeight = 18.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (subtitle.isNotBlank()) {
                    Text(
                        text = subtitle,
                        style = TextStyle(
                            color = JobboardTokens.Slate,
                            fontSize = 11.5.sp,
                            fontFeatureSettings = JobboardTokens.TabularStyle
                        ),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (headerExtra != null) {
                    Spacer(Modifier.height(2.dp))
                    headerExtra()
                }
            }
            if (badge != null) {
                Spacer(Modifier.width(8.dp))
                badge()
            }
        }
        if (hasFooter) {
            HorizontalDivider(color = if (isCautious) JobboardTokens.WarningBorder else JobboardTokens.Border)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 11.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                metaLines.forEach { line ->
                    Text(
                        text = line,
                        style = TextStyle(
                            color = JobboardTokens.Muted,
                            fontSize = 11.5.sp,
                            fontFeatureSettings = JobboardTokens.TabularStyle
                        ),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (bodyExtra != null) {
                    bodyExtra()
                }
                if (actions != null) {
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        content = actions
                    )
                }
            }
        }
    }
}

@Composable
fun RecordActionLink(
    text: String,
    color: Color = JobboardTokens.Indigo,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    Text(
        text = text,
        color = if (enabled) color else JobboardTokens.Muted,
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier
            .then(if (enabled) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(vertical = 2.dp)
    )
}

@Composable
fun CautionMatchesBanner(
    heading: String,
    description: String,
    matches: List<CautiousApplicationMatch>,
    highlightMatchedHrs: Boolean = true,
    onOpenJob: ((String) -> Unit)? = null
) {
    if (matches.isEmpty()) return
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(JobboardTokens.WarningSoft)
            .border(1.dp, JobboardTokens.WarningBorder, JobboardTokens.SharpShape)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = AppIcons.Warning,
                contentDescription = null,
                tint = JobboardTokens.WarningStrong,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = heading,
                color = JobboardTokens.WarningStrong,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp,
                modifier = Modifier.weight(1f)
            )
        }
        Text(
            text = description,
            color = JobboardTokens.Slate,
            fontSize = 12.sp
        )
        matches.forEach { match ->
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(JobboardTokens.Bg)
                    .border(1.dp, JobboardTokens.WarningBorder, JobboardTokens.SharpShape)
                    .then(
                        if (onOpenJob != null) Modifier.clickable { onOpenJob(match.id) } else Modifier
                    )
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${match.jobTitle} • ${match.companyName}",
                        color = JobboardTokens.WarningStrong,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 12.5.sp,
                        modifier = Modifier.weight(1f)
                    )
                    StatusBadge(match.status)
                }
                val matchedHrNames = if (highlightMatchedHrs) {
                    match.hrContacts
                        .filter { match.matchedHrIds.contains(it.id) }
                        .joinToString(", ") { it.fullName }
                } else {
                    ""
                }
                Text(
                    text = buildString {
                        append("Applied ${match.appliedAt} • Flagged ${match.cautionedAt.take(10)}")
                        if (match.archivedAt != null) append(" • Archived")
                        if (matchedHrNames.isNotEmpty()) append(" • HR: $matchedHrNames")
                    },
                    style = TextStyle(
                        color = JobboardTokens.Muted,
                        fontSize = 11.sp,
                        fontFeatureSettings = JobboardTokens.TabularStyle
                    )
                )
                if (!match.cautionReason.isNullOrBlank()) {
                    Text(
                        text = match.cautionReason,
                        color = JobboardTokens.Navy,
                        fontSize = 12.sp
                    )
                }
            }
        }
    }
}

@Composable
fun CautionReasonDialog(
    title: String,
    initialReason: String,
    busy: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (String?) -> Unit
) {
    var reason by remember(initialReason) { mutableStateOf(initialReason) }
    StripeModalDialog(title = title, onDismiss = { if (!busy) onDismiss() }) {
        Text(
            text = "Flagging this application will warn you whenever you log another role with the same company or HR contact.",
            style = MaterialTheme.typography.bodySmall
        )
        StripeTextField(
            label = "Caution reason (optional)",
            value = reason,
            onValueChange = { if (it.length <= 1000) reason = it },
            placeholder = "e.g., Ghosted after final round, bait-and-switch salary",
            singleLine = false,
            minLines = 3
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StripeOutlineButton(
                text = "Cancel",
                onClick = onDismiss,
                enabled = !busy,
                modifier = Modifier.weight(1f)
            )
            StripePrimaryButton(
                text = if (busy) "Saving..." else "Save caution",
                onClick = { onConfirm(reason.trim().ifEmpty { null }) },
                busy = busy,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
fun PaginationControlsRow(
    page: Int,
    totalPages: Int,
    loading: Boolean,
    onPageChange: (Int) -> Unit
) {
    if (totalPages <= 1) return
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, JobboardTokens.Border, JobboardTokens.SharpShape)
            .background(JobboardTokens.SurfaceTint)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        StripeOutlineButton(
            text = "Prev",
            enabled = !loading && page > 1,
            compact = true,
            onClick = { onPageChange((page - 1).coerceAtLeast(1)) }
        )
        Text(
            text = "Page $page of $totalPages",
            style = TextStyle(
                color = JobboardTokens.Slate,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                fontFeatureSettings = JobboardTokens.TabularStyle
            )
        )
        StripeOutlineButton(
            text = "Next",
            enabled = !loading && page < totalPages,
            compact = true,
            onClick = { onPageChange((page + 1).coerceAtMost(totalPages)) }
        )
    }
}
