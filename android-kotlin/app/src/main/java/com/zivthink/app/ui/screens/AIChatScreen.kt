package com.zivthink.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.R
import com.zivthink.app.data.local.SeedData
import com.zivthink.app.data.model.ChatMessage
import com.zivthink.app.data.model.ToolOption
import com.zivthink.app.ui.components.MarkdownResponseText
import com.zivthink.app.ui.components.PromptComposer
import com.zivthink.app.ui.components.ZivDropdownItem
import com.zivthink.app.ui.components.ZivDropdownMenu
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AIChatScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onNewChat: () -> Unit,
    onClearChat: () -> Unit,
    onSendMessage: (String) -> Unit,
    onStopStreaming: () -> Unit,
    onSelectTool: (ToolOption?) -> Unit,
    onRemoveAttachment: () -> Unit,
    onAttachClick: () -> Unit,
    onVoiceClick: () -> Unit,
    onSpeakText: (String) -> Unit,
    onFeedback: (String, String?) -> Unit,
    onRegenerateMessage: (String) -> Unit,
    onShowToast: (String) -> Unit,
) {
    val colors = LocalZivColors.current
    val clipboard = LocalClipboardManager.current
    var draft by remember { mutableStateOf("") }
    var menuExpanded by remember { mutableStateOf(false) }
    var feedbackTargetId by remember { mutableStateOf<String?>(null) }
    val messages = state.activeThread?.messages.orEmpty()
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size, messages.lastOrNull()?.content?.length) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onOpenDrawer) {
                Icon(Icons.Outlined.Menu, contentDescription = "Menu", tint = colors.textPrimary)
            }
            Text(
                text = state.activeThread?.title ?: "AI Chat",
                modifier = Modifier.weight(1f),
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            IconButton(onClick = onNewChat) {
                Icon(Icons.Outlined.EditNote, contentDescription = "New chat", tint = colors.textPrimary)
            }
            Box {
                IconButton(onClick = { menuExpanded = true }) {
                    Icon(Icons.Outlined.MoreVert, contentDescription = "More", tint = colors.textPrimary)
                }
                ZivDropdownMenu(
                    expanded = menuExpanded,
                    onDismissRequest = { menuExpanded = false },
                    minWidth = 220.dp,
                ) {
                    ZivDropdownItem(
                        title = "Copy last reply",
                        subtitle = "Copy assistant response",
                        leadingIcon = Icons.Outlined.ContentCopy,
                        onClick = {
                            menuExpanded = false
                            val last = messages.lastOrNull { it.role == "assistant" }?.content.orEmpty()
                            if (last.isNotBlank()) {
                                clipboard.setText(AnnotatedString(last))
                                onShowToast("Copied response")
                            } else {
                                onShowToast("No reply to copy yet")
                            }
                        },
                    )
                    ZivDropdownItem(
                        title = "New conversation",
                        subtitle = "Start a fresh chat",
                        leadingIcon = Icons.Outlined.EditNote,
                        onClick = {
                            menuExpanded = false
                            onNewChat()
                        },
                    )
                    HorizontalDivider(
                        color = colors.borderSubtle,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                    ZivDropdownItem(
                        title = "Clear chat",
                        subtitle = "Remove messages in this thread",
                        leadingIcon = Icons.Outlined.DeleteOutline,
                        destructive = true,
                        onClick = {
                            menuExpanded = false
                            onClearChat()
                        },
                    )
                }
            }
        }

        HorizontalDivider(color = colors.borderSubtle)

        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (messages.isEmpty()) {
                item {
                    Box(
                        modifier = Modifier.fillMaxWidth().padding(top = 80.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = "Start a conversation in English or தமிழ்",
                            color = colors.textSecondary,
                            fontSize = 14.sp,
                        )
                    }
                }
            }
            items(messages, key = { it.id }) { msg ->
                ChatMessageBubble(
                    message = msg,
                    onCopy = {
                        clipboard.setText(AnnotatedString(msg.content))
                        onShowToast("Copied to clipboard")
                    },
                    onSpeak = { onSpeakText(msg.content) },
                    onThumbsUp = { onFeedback(msg.id, if (msg.feedback == "up") null else "up") },
                    onThumbsDown = {
                        onFeedback(msg.id, "down")
                        feedbackTargetId = msg.id
                    },
                    onRegenerate = {
                        onRegenerateMessage(msg.id)
                    },
                )
            }
        }

        PromptComposer(
            value = draft,
            onValueChange = { draft = it },
            placeholder = "Message Ziv Think...",
            selectedTool = state.selectedTool,
            onSelectTool = onSelectTool,
            attachment = state.pendingAttachment,
            onRemoveAttachment = onRemoveAttachment,
            onAttachClick = onAttachClick,
            onVoiceClick = onVoiceClick,
            isStreaming = state.isStreaming,
            onSend = {
                val text = draft
                draft = ""
                onSendMessage(text)
            },
            onStop = onStopStreaming,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
        )
    }

    if (feedbackTargetId != null) {
        ModalBottomSheet(onDismissRequest = { feedbackTargetId = null }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 8.dp)
                    .navigationBarsPadding(),
            ) {
                Text("What went wrong?", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                Spacer(Modifier.height(12.dp))
                SeedData.feedbackReasons.forEach { reason ->
                    OutlinedButton(
                        onClick = {
                            feedbackTargetId = null
                            onShowToast("Feedback saved: $reason")
                        },
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text(reason, modifier = Modifier.fillMaxWidth())
                    }
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}

@Composable
private fun ChatMessageBubble(
    message: ChatMessage,
    onCopy: () -> Unit,
    onSpeak: () -> Unit,
    onThumbsUp: () -> Unit,
    onThumbsDown: () -> Unit,
    onRegenerate: () -> Unit,
) {
    val colors = LocalZivColors.current
    var showThoughts by remember { mutableStateOf(false) }

    if (message.role == "user") {
        Column(modifier = Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
            Box(
                modifier = Modifier
                    .widthIn(max = 290.dp)
                    .clip(RoundedCornerShape(20.dp, 20.dp, 6.dp, 20.dp))
                    .background(colors.accentSoft)
                    .padding(horizontal = 14.dp, vertical = 10.dp),
            ) {
                Column {
                    if (!message.attachmentName.isNullOrBlank()) {
                        Text(
                            text = "Attached: ${message.attachmentName}",
                            fontSize = 11.sp,
                            color = colors.accent,
                            fontWeight = FontWeight.Medium,
                        )
                        Spacer(Modifier.height(4.dp))
                    }
                    Text(message.content, color = colors.textPrimary, fontSize = 15.sp, lineHeight = 22.sp)
                }
            }
        }
    } else {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(18.dp),
            color = colors.surface,
            border = androidx.compose.foundation.BorderStroke(1.dp, colors.borderSubtle),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                horizontalAlignment = Alignment.Start,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(bottom = 8.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(24.dp)
                            .clip(CircleShape)
                            .background(Color.White)
                            .border(1.dp, colors.borderSubtle, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            painter = painterResource(R.drawable.zt_logo),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    Text(
                        text = "Ziv Think",
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.textPrimary,
                    )
                    if (message.timestamp.isNotBlank()) {
                        Text(
                            text = "· ${message.timestamp}",
                            fontSize = 11.sp,
                            color = colors.textSecondary,
                        )
                    }
                }

                if (message.thinkingSteps.isNotEmpty() || message.thinkingDurationSec != null) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { showThoughts = !showThoughts }
                            .padding(vertical = 4.dp, horizontal = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Psychology,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(16.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (message.thinkingDurationSec != null) {
                                "Thought for ${message.thinkingDurationSec}s"
                            } else {
                                "Thinking process"
                            },
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = colors.textSecondary,
                        )
                        Icon(
                            imageVector = if (showThoughts) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                            contentDescription = null,
                            tint = colors.textSecondary,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                    AnimatedVisibility(visible = showThoughts) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = 6.dp, bottom = 8.dp)
                                .border(1.dp, colors.borderSubtle, RoundedCornerShape(12.dp))
                                .background(colors.surfaceMuted, RoundedCornerShape(12.dp))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            message.thinkingSteps.forEach { step ->
                                Text(
                                    text = listOfNotNull(step.label, step.targetFileName, step.detail, step.duration)
                                        .joinToString(" · "),
                                    fontSize = 12.sp,
                                    color = colors.textSecondary,
                                )
                            }
                        }
                    }
                }

                if (message.isStreaming && message.content.isEmpty()) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = colors.accent)
                        Text("Thinking...", fontSize = 14.sp, color = colors.textSecondary)
                    }
                } else {
                    MarkdownResponseText(
                        content = message.content,
                        isError = message.isError,
                    )
                }

                if (!message.isStreaming && message.content.isNotBlank()) {
                    Row(
                        modifier = Modifier.padding(top = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(onClick = onCopy, modifier = Modifier.size(40.dp)) {
                            Icon(Icons.Outlined.ContentCopy, "Copy", tint = colors.textSecondary, modifier = Modifier.size(17.dp))
                        }
                        IconButton(onClick = onSpeak, modifier = Modifier.size(40.dp)) {
                            Icon(Icons.AutoMirrored.Outlined.VolumeUp, "Read aloud", tint = colors.textSecondary, modifier = Modifier.size(17.dp))
                        }
                        IconButton(onClick = onThumbsUp, modifier = Modifier.size(40.dp)) {
                            Icon(
                                Icons.Outlined.ThumbUp,
                                "Helpful",
                                tint = if (message.feedback == "up") colors.accent else colors.textSecondary,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                        IconButton(onClick = onThumbsDown, modifier = Modifier.size(40.dp)) {
                            Icon(
                                Icons.Outlined.ThumbDown,
                                "Needs improvement",
                                tint = if (message.feedback == "down") MaterialTheme.colorScheme.error else colors.textSecondary,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                        IconButton(onClick = onRegenerate, modifier = Modifier.size(40.dp)) {
                            Icon(Icons.Outlined.Refresh, "Regenerate", tint = colors.textSecondary, modifier = Modifier.size(17.dp))
                        }
                    }
                }
            }
        }
    }
}
