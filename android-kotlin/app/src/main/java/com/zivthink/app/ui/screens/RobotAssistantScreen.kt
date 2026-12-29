package com.zivthink.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.data.local.SeedData
import com.zivthink.app.ui.components.RobotMascotCanvas
import com.zivthink.app.ui.components.ZivDropdownItem
import com.zivthink.app.ui.components.ZivDropdownMenu
import com.zivthink.app.ui.components.ZivDropdownSelector
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

@Composable
fun RobotAssistantScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onSelectAgent: (String) -> Unit,
    onToggleVisor: () -> Unit,
    onMicTap: () -> Unit,
    onStopVoice: () -> Unit,
    onQuickPrompt: (String) -> Unit,
    onSpeakText: (String) -> Unit,
) {
    val colors = LocalZivColors.current
    var agentMenuOpen by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        // Voice header with Agent selector
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            IconButton(onClick = onOpenDrawer) {
                Icon(Icons.Outlined.Menu, "Menu", tint = colors.textPrimary)
            }
            Box {
                ZivDropdownSelector(
                    label = state.robotAgent,
                    expanded = agentMenuOpen,
                    leadingIcon = Icons.Outlined.AutoAwesome,
                    compact = true,
                    onClick = { agentMenuOpen = true },
                )
                ZivDropdownMenu(
                    expanded = agentMenuOpen,
                    onDismissRequest = { agentMenuOpen = false },
                    minWidth = 250.dp,
                ) {
                    SeedData.robotAgents.forEach { (value, label) ->
                        val (icon, subtitle) = when (value) {
                            "Deep Research Agent" -> Icons.Outlined.TravelExplore to "Detailed research & synthesis"
                            "Code Copilot" -> Icons.Outlined.Code to "Problem solving & coding help"
                            "Tamil Voice Concierge" -> Icons.Outlined.Translate to "Natural தமிழ் voice replies"
                            "Document Summarizer" -> Icons.Outlined.Description to "Concise notes & takeaways"
                            else -> Icons.Outlined.AutoAwesome to "Balanced everyday assistant"
                        }
                        ZivDropdownItem(
                            title = label,
                            subtitle = subtitle,
                            leadingIcon = icon,
                            selected = state.robotAgent == value,
                            onClick = {
                                onSelectAgent(value)
                                agentMenuOpen = false
                            },
                        )
                    }
                }
            }
            IconButton(onClick = onToggleVisor) {
                Icon(
                    imageVector = if (state.robotVisorOpen) Icons.Outlined.Visibility else Icons.Outlined.VisibilityOff,
                    contentDescription = "Toggle visor",
                    tint = colors.accent,
                )
            }
        }

        // Animated Robot stage
        Column(
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            RobotMascotCanvas(
                visorOpen = state.robotVisorOpen,
                isSpeaking = state.robotIsSpeaking,
                isListening = state.robotIsListening,
                onToggleVisor = onToggleVisor,
            )
            Text(
                text = when {
                    state.robotIsListening -> "Listening in English or தமிழ்..."
                    state.isStreaming -> "Thinking..."
                    state.robotIsSpeaking -> "Speaking reply..."
                    else -> "Tap robot visor or speak below"
                },
                fontSize = 13.sp,
                color = colors.textSecondary,
            )
        }

        // Quick voice prompts
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf("Tamil greeting", "Daily summary").forEach { chip ->
                val prompt = if (chip == "Tamil greeting") {
                    "தமிழில் ஒரு அழகான காலை வணக்கம் சொல்லுங்க."
                } else {
                    "Give me a crisp 2-sentence productivity tip for today."
                }
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = colors.surface,
                    modifier = Modifier
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(12.dp))
                        .clickable { onQuickPrompt(prompt) },
                ) {
                    Text(
                        text = chip,
                        fontSize = 12.sp,
                        color = colors.textPrimary,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                    )
                }
            }
        }

        // Transcript
        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(state.robotTranscript, key = { it.id }) { msg ->
                val isUser = msg.role == "user"
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = if (isUser) Alignment.End else Alignment.Start,
                ) {
                    Box(
                        modifier = Modifier
                            .widthIn(max = 290.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(if (isUser) colors.accentSoft else colors.surface)
                            .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        Column {
                            Text(msg.content.ifBlank { "..." }, fontSize = 14.sp, color = colors.textPrimary)
                            if (!isUser && msg.content.isNotBlank() && !msg.isStreaming) {
                                Spacer(Modifier.height(4.dp))
                                TextButton(
                                    onClick = { onSpeakText(msg.content) },
                                    contentPadding = PaddingValues(0.dp),
                                ) {
                                    Icon(Icons.AutoMirrored.Outlined.VolumeUp, null, modifier = Modifier.size(15.dp), tint = colors.accent)
                                    Spacer(Modifier.width(4.dp))
                                    Text("Listen", fontSize = 12.sp, color = colors.accent)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Voice dock
        HorizontalDivider(color = colors.borderSubtle)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.surface)
                .padding(horizontal = 24.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = onToggleVisor,
                modifier = Modifier.size(48.dp).clip(CircleShape).background(colors.surfaceMuted),
            ) {
                Icon(Icons.Outlined.Face, "Visor", tint = colors.textPrimary)
            }

            IconButton(
                onClick = onMicTap,
                modifier = Modifier
                    .size(64.dp)
                    .clip(CircleShape)
                    .background(if (state.robotIsListening) MaterialTheme.colorScheme.error else colors.accent),
            ) {
                Icon(
                    imageVector = Icons.Outlined.Mic,
                    contentDescription = "Tap to speak",
                    tint = colors.onAccent,
                    modifier = Modifier.size(28.dp),
                )
            }

            IconButton(
                onClick = onStopVoice,
                modifier = Modifier.size(48.dp).clip(CircleShape).background(colors.surfaceMuted),
            ) {
                Icon(Icons.Outlined.Stop, "Stop", tint = colors.textPrimary)
            }
        }
    }
}
