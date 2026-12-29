package com.zivthink.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.R
import com.zivthink.app.ui.components.PromptComposer
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

@Composable
fun HomeDashboardScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onOpenRobot: () -> Unit,
    onLaunchPrompt: (String) -> Unit,
    onSelectTool: (com.zivthink.app.data.model.ToolOption?) -> Unit,
    onRemoveAttachment: () -> Unit,
    onAttachClick: () -> Unit,
    onVoiceClick: () -> Unit,
) {
    val colors = LocalZivColors.current
    var draft by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        // Minimal borderless top bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            IconButton(onClick = onOpenDrawer) {
                Icon(Icons.Outlined.Menu, contentDescription = "Open menu", tint = colors.textPrimary)
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color.White)
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(8.dp))
                        .padding(2.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Image(
                        painter = painterResource(R.drawable.zt_logo),
                        contentDescription = "Ziv Think",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                Text("Ziv Think", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = colors.textPrimary)
            }
            IconButton(onClick = onOpenRobot) {
                Icon(Icons.Outlined.SmartToy, contentDescription = "Open ZIV Robot", tint = colors.accent)
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Box(
                modifier = Modifier
                    .size(64.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color.White)
                    .border(1.dp, colors.borderSubtle, RoundedCornerShape(18.dp))
                    .padding(5.dp),
                contentAlignment = Alignment.Center,
            ) {
                Image(
                    painter = painterResource(R.drawable.zt_logo),
                    contentDescription = "Ziv Think",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            }
            Spacer(Modifier.height(18.dp))
            Text(
                text = "What can I help with today?",
                style = MaterialTheme.typography.headlineSmall,
                color = colors.textPrimary,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Ask in English or தமிழ்",
                fontSize = 13.sp,
                color = colors.textSecondary,
                textAlign = TextAlign.Center,
            )

            Spacer(Modifier.height(26.dp))

            val quickActions = listOf(
                Triple("Summarize a doc", Icons.Outlined.Description, "Summarize the key takeaways of my latest report."),
                Triple("Write Tamil email", Icons.Outlined.Translate, "Draft a polite Tamil follow-up email for our product review meeting."),
                Triple("Research a topic", Icons.Outlined.TravelExplore, "Explain how solar power and modern battery storage work together."),
                Triple("Code & write help", Icons.Outlined.Code, "Help me write a clean, well-structured solution with clear error handling."),
            )

            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                quickActions.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        pair.forEach { (label, icon, prompt) ->
                            QuickActionCard(
                                label = label,
                                icon = icon,
                                modifier = Modifier.weight(1f),
                                onClick = { onLaunchPrompt(prompt) },
                            )
                        }
                    }
                }
            }
        }

        PromptComposer(
            value = draft,
            onValueChange = { draft = it },
            placeholder = "Ask Ziv Think anything...",
            selectedTool = state.selectedTool,
            onSelectTool = onSelectTool,
            attachment = state.pendingAttachment,
            onRemoveAttachment = onRemoveAttachment,
            onAttachClick = onAttachClick,
            onVoiceClick = onVoiceClick,
            isStreaming = state.isStreaming,
            onSend = {
                val msg = draft
                draft = ""
                onLaunchPrompt(msg)
            },
            onStop = {},
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
        )
    }
}

@Composable
private fun QuickActionCard(
    label: String,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val colors = LocalZivColors.current
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(colors.surface)
            .border(1.dp, colors.borderSubtle, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(28.dp)
                .clip(CircleShape)
                .background(colors.accentSoft),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, contentDescription = null, tint = colors.accent, modifier = Modifier.size(16.dp))
        }
        Spacer(Modifier.width(8.dp))
        Text(
            label,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            color = colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
