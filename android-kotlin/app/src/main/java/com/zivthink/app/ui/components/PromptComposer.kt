package com.zivthink.app.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.AttachFile
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Psychology
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material.icons.outlined.TravelExplore
import androidx.compose.material.icons.outlined.UnfoldMore
import androidx.compose.material3.Icon
import androidx.compose.material3.InputChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.data.local.SeedData
import com.zivthink.app.data.model.AttachmentItem
import com.zivthink.app.data.model.ToolOption
import com.zivthink.app.ui.theme.LocalZivColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private data class ZivPromptMode(
    val id: String,
    val label: String,
    val placeholder: String,
    val icon: ImageVector,
    val tool: ToolOption?,
)

private val zivPromptModes: List<ZivPromptMode> by lazy {
    val byId = SeedData.toolOptions.associateBy { it.id }
    listOf(
        ZivPromptMode(
            id = "ask",
            label = "ZIV Chat",
            placeholder = "Ask Ziv Think...",
            icon = Icons.Outlined.AutoAwesome,
            tool = null,
        ),
        ZivPromptMode(
            id = "searchWeb",
            label = "Web & Wiki",
            placeholder = "Search web & wiki...",
            icon = Icons.Outlined.Public,
            tool = byId["searchWeb"],
        ),
        ZivPromptMode(
            id = "writeCode",
            label = "Write & Code",
            placeholder = "Write or code...",
            icon = Icons.Outlined.Code,
            tool = byId["writeCode"],
        ),
        ZivPromptMode(
            id = "deepResearch",
            label = "Deep Search",
            placeholder = "Deep research topic...",
            icon = Icons.Outlined.TravelExplore,
            tool = byId["deepResearch"],
        ),
        ZivPromptMode(
            id = "thinkLonger",
            label = "Think",
            placeholder = "Think step by step...",
            icon = Icons.Outlined.Psychology,
            tool = byId["thinkLonger"],
        ),
    )
}

/**
 * Staggered letter-by-letter spring reveal inspired by the Morphing InputSwitch component.
 * Uses rotateX + vertical slide + opacity for smooth 60fps rendering across minSdk 26+.
 */
@Composable
private fun AnimatedMorphPlaceholder(
    text: String,
    modifier: Modifier = Modifier,
) {
    val colors = LocalZivColors.current
    val letters = remember(text) { text.toList() }

    Row(
        modifier = modifier.clipToBounds(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        letters.forEachIndexed { index, ch ->
            val progress = remember(text, index) { Animatable(0f) }
            LaunchedEffect(text, index) {
                delay(index * 15L)
                launch {
                    progress.animateTo(
                        targetValue = 1f,
                        animationSpec = spring(
                            dampingRatio = 0.65f,
                            stiffness = 280f,
                        ),
                    )
                }
            }
            val p = progress.value
            Text(
                text = if (ch == ' ') "\u00A0" else ch.toString(),
                fontSize = 14.sp,
                color = colors.textSecondary,
                maxLines = 1,
                modifier = Modifier.graphicsLayer {
                    alpha = p.coerceIn(0f, 1f)
                    rotationX = (1f - p) * 80f
                    translationY = (1f - p) * 8.dp.toPx()
                    cameraDistance = 12f * density
                },
            )
        }
    }
}

@Composable
fun PromptComposer(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    selectedTool: ToolOption?,
    onSelectTool: (ToolOption?) -> Unit,
    attachment: AttachmentItem?,
    onRemoveAttachment: () -> Unit,
    onAttachClick: () -> Unit,
    onVoiceClick: () -> Unit,
    isStreaming: Boolean,
    onSend: () -> Unit,
    onStop: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalZivColors.current
    val modes = remember { zivPromptModes }
    val activeIndex = remember(selectedTool) {
        modes.indexOfFirst { it.tool?.id == selectedTool?.id }.takeIf { it >= 0 } ?: 0
    }
    val currentMode = modes[activeIndex]
    val displayPlaceholder = if (selectedTool == null && placeholder.isNotBlank()) {
        if (placeholder.length <= 24) placeholder else currentMode.placeholder
    } else {
        currentMode.placeholder
    }

    val switchInteraction = remember { MutableInteractionSource() }
    val switchPressed by switchInteraction.collectIsPressedAsState()
    val switchScale by animateFloatAsState(
        targetValue = if (switchPressed) 0.90f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMedium),
        label = "switchScale",
    )

    val sendInteraction = remember { MutableInteractionSource() }
    val sendPressed by sendInteraction.collectIsPressedAsState()
    val sendScale by animateFloatAsState(
        targetValue = if (sendPressed) 0.94f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMedium),
        label = "sendScale",
    )

    val canSend = value.isNotBlank() || attachment != null
    var modeDropdownOpen by remember { mutableStateOf(false) }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Optional attachment chip above the morphing pill
        if (attachment != null) {
            InputChip(
                selected = true,
                onClick = onRemoveAttachment,
                label = {
                    Text(
                        attachment.name,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        fontSize = 12.sp,
                    )
                },
                leadingIcon = {
                    Icon(Icons.Outlined.Description, contentDescription = null, modifier = Modifier.size(16.dp))
                },
                trailingIcon = {
                    Icon(Icons.Outlined.Close, contentDescription = "Remove attachment", modifier = Modifier.size(14.dp))
                },
            )
        }

        // Main Morphing InputSwitch Pill
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(30.dp))
                .background(colors.surfaceMuted)
                .border(1.dp, colors.borderSubtle, RoundedCornerShape(30.dp))
                .padding(horizontal = 5.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            // Left Mode-Switch Pill Button
            Surface(
                shape = CircleShape,
                color = colors.canvas,
                shadowElevation = 2.dp,
                modifier = Modifier
                    .graphicsLayer {
                        scaleX = switchScale
                        scaleY = switchScale
                    }
                    .heightIn(min = 44.dp)
                    .clip(CircleShape)
                    .semantics {
                        contentDescription = "Switch Ziv Think mode, current: ${currentMode.label}"
                        role = Role.Button
                    }
                    .clickable(
                        interactionSource = switchInteraction,
                        indication = null,
                    ) {
                        val nextMode = modes[(activeIndex + 1) % modes.size]
                        onSelectTool(nextMode.tool)
                    },
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 11.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    AnimatedContent(
                        targetState = currentMode,
                        transitionSpec = {
                            (fadeIn(tween(260)) + scaleIn(tween(260), initialScale = 0.82f)) togetherWith
                                (fadeOut(tween(180)) + scaleOut(tween(180), targetScale = 0.82f))
                        },
                        label = "modeIcon",
                    ) { mode ->
                        Icon(
                            imageVector = mode.icon,
                            contentDescription = null,
                            tint = if (mode.tool != null) colors.accent else colors.textPrimary,
                            modifier = Modifier.size(19.dp),
                        )
                    }
                    Icon(
                        imageVector = Icons.Outlined.UnfoldMore,
                        contentDescription = null,
                        tint = colors.textSecondary,
                        modifier = Modifier.size(14.dp),
                    )
                }
            }

            // Center Transparent Input + Animated Morphing Placeholder
            Box(
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 40.dp, max = 120.dp)
                    .padding(horizontal = 4.dp, vertical = 8.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (value.isEmpty()) {
                    AnimatedMorphPlaceholder(
                        text = displayPlaceholder,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    textStyle = TextStyle(
                        color = colors.textPrimary,
                        fontSize = 14.5.sp,
                        lineHeight = 20.sp,
                    ),
                    cursorBrush = SolidColor(colors.accent),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            // Right Send / Stop Pill Button
            Surface(
                shape = CircleShape,
                color = when {
                    isStreaming -> colors.textPrimary
                    canSend -> colors.accent
                    else -> colors.canvas
                },
                shadowElevation = 2.dp,
                modifier = Modifier
                    .graphicsLayer {
                        scaleX = sendScale
                        scaleY = sendScale
                    }
                    .size(44.dp)
                    .clip(CircleShape)
                    .semantics {
                        contentDescription = if (isStreaming) "Stop generation" else "Send prompt"
                        role = Role.Button
                    }
                    .clickable(
                        enabled = isStreaming || canSend,
                        interactionSource = sendInteraction,
                        indication = null,
                        onClick = if (isStreaming) onStop else onSend,
                    ),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (isStreaming) Icons.Outlined.Stop else Icons.AutoMirrored.Outlined.ArrowForward,
                        contentDescription = null,
                        tint = when {
                            isStreaming -> colors.canvas
                            canSend -> colors.onAccent
                            else -> colors.textSecondary
                        },
                        modifier = Modifier.size(19.dp),
                    )
                }
            }
        }

        // Subtle utility bar below the pill keeping Attach, Voice & active mode accessible (48dp touch height)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .clip(RoundedCornerShape(50))
                        .clickable(onClick = onAttachClick)
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        Icons.Outlined.AttachFile,
                        contentDescription = "Attach file",
                        tint = colors.textSecondary,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = "Attach",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.textSecondary,
                    )
                }

                Row(
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .clip(RoundedCornerShape(50))
                        .clickable(onClick = onVoiceClick)
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        Icons.Outlined.Mic,
                        contentDescription = "Voice input",
                        tint = colors.textSecondary,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = "Voice",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.textSecondary,
                    )
                }
            }

            Box {
                Row(
                    modifier = Modifier
                        .heightIn(min = 32.dp)
                        .clip(RoundedCornerShape(50))
                        .background(if (currentMode.tool != null || modeDropdownOpen) colors.accentSoft else colors.surfaceMuted)
                        .border(
                            width = 1.dp,
                            color = if (modeDropdownOpen) colors.accent else colors.borderSubtle,
                            shape = RoundedCornerShape(50),
                        )
                        .clickable { modeDropdownOpen = true }
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(if (currentMode.tool != null) colors.accent else colors.textSecondary),
                    )
                    Text(
                        text = currentMode.label,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Medium,
                        color = if (currentMode.tool != null) colors.accent else colors.textSecondary,
                    )
                    Icon(
                        imageVector = Icons.Outlined.KeyboardArrowDown,
                        contentDescription = "Choose assistant mode",
                        tint = if (currentMode.tool != null) colors.accent else colors.textSecondary,
                        modifier = Modifier.size(14.dp),
                    )
                }

                ZivDropdownMenu(
                    expanded = modeDropdownOpen,
                    onDismissRequest = { modeDropdownOpen = false },
                    minWidth = 230.dp,
                ) {
                    modes.forEach { mode ->
                        ZivDropdownItem(
                            title = mode.label,
                            subtitle = mode.placeholder,
                            leadingIcon = mode.icon,
                            selected = mode.id == currentMode.id,
                            badge = mode.tool?.badge,
                            onClick = {
                                onSelectTool(mode.tool)
                                modeDropdownOpen = false
                            },
                        )
                    }
                }
            }
        }
    }
}
