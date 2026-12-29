package com.zivthink.app.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.ui.theme.LocalZivColors

/**
 * Polished Material 3 dropdown container with rounded corners, crisp outline border,
 * and consistent surface theming across Light and Dark modes.
 */
@Composable
fun ZivDropdownMenu(
    expanded: Boolean,
    onDismissRequest: () -> Unit,
    modifier: Modifier = Modifier,
    offset: DpOffset = DpOffset(0.dp, 6.dp),
    minWidth: Dp = 216.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = LocalZivColors.current
    DropdownMenu(
        expanded = expanded,
        onDismissRequest = onDismissRequest,
        offset = offset,
        shape = RoundedCornerShape(18.dp),
        containerColor = colors.surface,
        tonalElevation = 0.dp,
        shadowElevation = 10.dp,
        border = BorderStroke(1.dp, colors.borderSubtle),
        modifier = modifier.widthIn(min = minWidth),
        content = content,
    )
}

/**
 * Standardized dropdown row with optional leading icon badge, subtitle, trailing badge/checkmark,
 * and destructive tinting.
 */
@Composable
fun ZivDropdownItem(
    title: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    leadingIcon: ImageVector? = null,
    selected: Boolean = false,
    destructive: Boolean = false,
    badge: String? = null,
) {
    val colors = LocalZivColors.current
    val fgColor: Color = when {
        destructive -> MaterialTheme.colorScheme.error
        selected -> colors.accent
        else -> colors.textPrimary
    }
    val iconContainerColor: Color = when {
        destructive -> MaterialTheme.colorScheme.error.copy(alpha = 0.12f)
        selected -> colors.accentSoft
        else -> colors.surfaceMuted
    }

    DropdownMenuItem(
        onClick = onClick,
        modifier = modifier
            .padding(horizontal = 6.dp, vertical = 2.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (selected) colors.accentSoft.copy(alpha = 0.55f) else Color.Transparent),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
        text = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (leadingIcon != null) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(iconContainerColor),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = leadingIcon,
                            contentDescription = null,
                            tint = if (destructive) MaterialTheme.colorScheme.error else if (selected) colors.accent else colors.textSecondary,
                            modifier = Modifier.size(17.dp),
                        )
                    }
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        fontSize = 14.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                        color = fgColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (!subtitle.isNullOrBlank()) {
                        Text(
                            text = subtitle,
                            fontSize = 11.5.sp,
                            color = colors.textSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (!badge.isNullOrBlank()) {
                    Text(
                        text = badge,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.textSecondary,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(colors.surfaceMuted)
                            .padding(horizontal = 7.dp, vertical = 2.dp),
                    )
                }
                if (selected) {
                    Icon(
                        imageVector = Icons.Outlined.Check,
                        contentDescription = "Selected",
                        tint = colors.accent,
                        modifier = Modifier.size(17.dp),
                    )
                }
            }
        },
    )
}

/**
 * Pill selector trigger paired with animated rotating chevron for crisp inline dropdown controls.
 */
@Composable
fun ZivDropdownSelector(
    label: String,
    expanded: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    leadingIcon: ImageVector? = null,
    compact: Boolean = false,
) {
    val colors = LocalZivColors.current
    val rotation by animateFloatAsState(
        targetValue = if (expanded) 180f else 0f,
        animationSpec = tween(durationMillis = 180),
        label = "dropdownArrow",
    )

    Row(
        modifier = modifier
            .heightIn(min = if (compact) 38.dp else 44.dp)
            .clip(RoundedCornerShape(50))
            .background(if (expanded) colors.accentSoft else colors.surface)
            .border(
                width = 1.dp,
                color = if (expanded) colors.accent else colors.borderSubtle,
                shape = RoundedCornerShape(50),
            )
            .semantics { role = Role.DropdownList }
            .clickable(onClick = onClick)
            .padding(horizontal = if (compact) 12.dp else 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                tint = if (expanded) colors.accent else colors.textSecondary,
                modifier = Modifier.size(16.dp),
            )
        }
        Text(
            text = label,
            fontSize = if (compact) 12.5.sp else 13.5.sp,
            fontWeight = FontWeight.Medium,
            color = if (expanded) colors.accent else colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Icon(
            imageVector = Icons.Outlined.KeyboardArrowDown,
            contentDescription = null,
            tint = if (expanded) colors.accent else colors.textSecondary,
            modifier = Modifier
                .size(17.dp)
                .graphicsLayer { rotationZ = rotation },
        )
    }
}
