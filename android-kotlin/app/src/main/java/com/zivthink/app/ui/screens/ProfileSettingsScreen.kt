package com.zivthink.app.ui.screens

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ExitToApp
import androidx.compose.material.icons.automirrored.outlined.ShortText
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.data.model.AccentColorName
import com.zivthink.app.data.model.AppSettings
import com.zivthink.app.data.model.ThemeMode
import com.zivthink.app.ui.components.ZivDropdownItem
import com.zivthink.app.ui.components.ZivDropdownMenu
import com.zivthink.app.ui.components.ZivDropdownSelector
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors
import java.util.Locale

private data class SettingsCategory(
    val id: String,
    val title: String,
    val subtitle: String,
    val icon: ImageVector,
)

private val settingsCategories = listOf(
    SettingsCategory("account", "Account", "Profile, security, export & devices", Icons.Outlined.Person),
    SettingsCategory("personalization", "Personalization", "Tone, language & reply style", Icons.Outlined.Tune),
    SettingsCategory("models", "Assistant Mode", "Speed, routing & generation style", Icons.Outlined.AutoAwesome),
    SettingsCategory("agents", "Assistant Behavior", "Planning & approval preferences", Icons.Outlined.SmartToy),
    SettingsCategory("memory", "Memory & Context", "Saved preferences & smart library", Icons.Outlined.Psychology),
    SettingsCategory("appearance", "Appearance", "Light/Dark, accents & spacing", Icons.Outlined.Palette),
    SettingsCategory("voice", "Voice & Speech", "Voice persona & speech rate", Icons.Outlined.RecordVoiceOver),
    SettingsCategory("tools", "Tools & Capabilities", "Web search & document tools", Icons.Outlined.Extension),
    SettingsCategory("notifications", "Notifications", "Task completion & alerts", Icons.Outlined.Notifications),
    SettingsCategory("privacy", "Privacy & Security", "App lock & chat retention", Icons.Outlined.Lock),
    SettingsCategory("usage", "Usage & Activity", "Conversations, files & status", Icons.Outlined.BarChart),
    SettingsCategory("about", "About & Support", "App info & languages", Icons.Outlined.Info),
)

@Composable
fun ProfileSettingsScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onUpdateProfile: (String, String) -> Unit,
    onRemoveDevice: (String) -> Unit,
    onClearHistory: () -> Unit,
    onRetryService: () -> Unit,
    onExportData: () -> Unit,
    onAddMemory: (String) -> Unit,
    onRemoveMemory: (String) -> Unit,
    onSwitchAccount: (String, String) -> Unit,
    onShowToast: (String) -> Unit,
    onSyncCloud: () -> Unit = {},
    onPickAvatar: () -> Unit = {},
    onRemoveAvatar: () -> Unit = {},
    onSignOut: () -> Unit = {},
) {
    val colors = LocalZivColors.current
    var selectedCategory by remember { mutableStateOf<String?>(null) }
    var search by remember { mutableStateOf("") }
    var showEditProfile by remember { mutableStateOf(false) }
    var showPasswordDialog by remember { mutableStateOf(false) }
    var showSwitchAccountDialog by remember { mutableStateOf(false) }
    var confirmClear by remember { mutableStateOf(false) }
    var newMemoryDraft by remember { mutableStateOf("") }

    BackHandler(enabled = selectedCategory != null) {
        selectedCategory = null
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = {
                    if (selectedCategory != null) selectedCategory = null else onOpenDrawer()
                },
            ) {
                Icon(
                    imageVector = if (selectedCategory != null) Icons.AutoMirrored.Outlined.ArrowBack else Icons.Outlined.Menu,
                    contentDescription = "Back or Menu",
                    tint = colors.textPrimary,
                )
            }
            Text(
                text = settingsCategories.firstOrNull { it.id == selectedCategory }?.title ?: "Profile & Settings",
                fontWeight = FontWeight.SemiBold,
                fontSize = 17.sp,
                color = colors.textPrimary,
            )
        }

        if (selectedCategory == null) {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search settings...") },
                leadingIcon = { Icon(Icons.Outlined.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
            )
            val filtered = settingsCategories.filter {
                val q = search.trim().lowercase()
                q.isEmpty() || it.title.lowercase().contains(q) || it.subtitle.lowercase().contains(q)
            }
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(filtered, key = { it.id }) { cat ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(colors.surface)
                            .border(1.dp, colors.borderSubtle, RoundedCornerShape(14.dp))
                            .clickable { selectedCategory = cat.id }
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(cat.icon, null, tint = colors.accent, modifier = Modifier.size(21.dp))
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(cat.title, fontWeight = FontWeight.Medium, fontSize = 15.sp, color = colors.textPrimary)
                            Text(cat.subtitle, fontSize = 12.sp, color = colors.textSecondary)
                        }
                        Icon(Icons.Outlined.ChevronRight, null, tint = colors.textSecondary)
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    when (selectedCategory) {
                        "appearance" -> {
                            Text("Theme", fontWeight = FontWeight.SemiBold, color = colors.textPrimary)
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                ThemeMode.entries.forEach { mode ->
                                    FilterChip(
                                        selected = state.settings.theme == mode,
                                        onClick = { onUpdateSettings { it.copy(theme = mode) } },
                                        label = { Text(mode.name.lowercase().replaceFirstChar { it.uppercase() }) },
                                    )
                                }
                            }
                            Spacer(Modifier.height(16.dp))
                            Text("Accent color", fontWeight = FontWeight.SemiBold, color = colors.textPrimary)
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                AccentColorName.entries.forEach { accent ->
                                    val selected = state.settings.accent == accent
                                    Box(
                                        modifier = Modifier
                                            .size(38.dp)
                                            .clip(CircleShape)
                                            .background(Color(accent.hex))
                                            .border(
                                                width = if (selected) 3.dp else 1.dp,
                                                color = if (selected) colors.textPrimary else colors.borderSubtle,
                                                shape = CircleShape,
                                            )
                                            .clickable { onUpdateSettings { it.copy(accent = accent) } },
                                    )
                                }
                            }
                            Spacer(Modifier.height(16.dp))
                            SettingDropdownRow(
                                label = "Message spacing",
                                value = state.settings.messageDensity,
                                options = listOf("Comfortable", "Compact"),
                                leadingIcon = Icons.Outlined.ViewAgenda,
                                onSelect = { v -> onUpdateSettings { it.copy(messageDensity = v) } },
                            )
                            SettingToggleRow("Clean code formatting", state.settings.monospaceCode) { v ->
                                onUpdateSettings { it.copy(monospaceCode = v) }
                            }
                        }

                        "account" -> {
                            val initial = state.profile.name.trim().firstOrNull()?.uppercase() ?: "U"
                            val avatarBmp = remember(state.profile.avatarBase64) {
                                state.profile.avatarBase64?.takeIf { it.isNotBlank() }?.let { b64 ->
                                    runCatching {
                                        val bytes = Base64.decode(b64, Base64.DEFAULT)
                                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                                    }.getOrNull()
                                }
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                // Profile Summary Card
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = colors.surface,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp)),
                                ) {
                                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(56.dp)
                                                    .clip(CircleShape)
                                                    .background(colors.accentSoft)
                                                    .border(1.5.dp, colors.accent.copy(alpha = 0.4f), CircleShape)
                                                    .clickable(onClick = onPickAvatar),
                                                contentAlignment = Alignment.Center,
                                            ) {
                                                if (avatarBmp != null) {
                                                    Image(
                                                        bitmap = avatarBmp,
                                                        contentDescription = state.profile.name,
                                                        contentScale = ContentScale.Crop,
                                                        modifier = Modifier.fillMaxSize(),
                                                    )
                                                } else {
                                                    Text(
                                                        text = initial,
                                                        fontSize = 20.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = colors.accent,
                                                    )
                                                }
                                                Box(
                                                    modifier = Modifier
                                                        .align(Alignment.BottomCenter)
                                                        .fillMaxWidth()
                                                        .background(Color.Black.copy(alpha = 0.55f))
                                                        .padding(vertical = 2.dp),
                                                    contentAlignment = Alignment.Center,
                                                ) {
                                                    Icon(
                                                        Icons.Outlined.PhotoCamera,
                                                        contentDescription = "Change photo",
                                                        tint = Color.White,
                                                        modifier = Modifier.size(12.dp),
                                                    )
                                                }
                                            }
                                            Column(modifier = Modifier.weight(1f)) {
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                ) {
                                                    Text(state.profile.name.ifBlank { "Member" }, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = colors.textPrimary)
                                                    Text(
                                                        text = state.profile.plan,
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = colors.accent,
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(50))
                                                            .background(colors.accentSoft)
                                                            .padding(horizontal = 8.dp, vertical = 2.dp),
                                                    )
                                                }
                                                Text(state.profile.email, color = colors.textSecondary, fontSize = 12.5.sp)
                                                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                                    Text(
                                                        text = if (avatarBmp != null) "Change photo" else "Upload photo",
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.Medium,
                                                        color = colors.accent,
                                                        modifier = Modifier.clickable(onClick = onPickAvatar).padding(top = 2.dp),
                                                    )
                                                    if (avatarBmp != null) {
                                                        Text(
                                                            text = "Remove",
                                                            fontSize = 12.sp,
                                                            fontWeight = FontWeight.Medium,
                                                            color = MaterialTheme.colorScheme.error,
                                                            modifier = Modifier.clickable(onClick = onRemoveAvatar).padding(top = 2.dp),
                                                        )
                                                    }
                                                }
                                            }
                                            OutlinedButton(onClick = { showEditProfile = true }) {
                                                Text("Edit")
                                            }
                                        }

                                        HorizontalDivider(color = colors.borderSubtle)

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceEvenly,
                                        ) {
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                Text("${state.threads.size}", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = colors.textPrimary)
                                                Text("Chats", fontSize = 11.sp, color = colors.textSecondary)
                                            }
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                Text("${state.files.size}", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = colors.textPrimary)
                                                Text("Files", fontSize = 11.sp, color = colors.textSecondary)
                                            }
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                Text("${state.devices.size}", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = colors.textPrimary)
                                                Text("Devices", fontSize = 11.sp, color = colors.textSecondary)
                                            }
                                        }
                                    }
                                }

                                // Security & Account Actions
                                Text(
                                    "Account Security & Data",
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 13.sp,
                                    color = colors.textSecondary,
                                )
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = colors.surface,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp)),
                                ) {
                                    Column(Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                                        AccountActionRow(
                                            icon = Icons.Outlined.Key,
                                            title = "Change password",
                                            subtitle = "Update sign-in security",
                                            onClick = { showPasswordDialog = true },
                                        )
                                        HorizontalDivider(color = colors.borderSubtle)
                                        SettingToggleRow("Biometric app lock", state.settings.biometricLogin) { v ->
                                            onUpdateSettings { it.copy(biometricLogin = v) }
                                        }
                                        HorizontalDivider(color = colors.borderSubtle)
                                        SettingToggleRow("Remember my preferences", state.settings.referenceMemories) { v ->
                                            onUpdateSettings { it.copy(referenceMemories = v) }
                                        }
                                        HorizontalDivider(color = colors.borderSubtle)
                                        AccountActionRow(
                                            icon = Icons.Outlined.CloudSync,
                                            title = "Cloud workspace sync",
                                            subtitle = when {
                                                state.isSyncingCloud -> "Syncing library & preferences..."
                                                state.cloudSyncReachable == true -> "Connected · Tap to refresh"
                                                else -> "Sync saved preferences & files"
                                            },
                                            onClick = onSyncCloud,
                                        )
                                        HorizontalDivider(color = colors.borderSubtle)
                                        AccountActionRow(
                                            icon = Icons.Outlined.IosShare,
                                            title = "Export my data",
                                            subtitle = "Share backup of chats & notes",
                                            onClick = onExportData,
                                        )
                                        HorizontalDivider(color = colors.borderSubtle)
                                        AccountActionRow(
                                            icon = Icons.AutoMirrored.Outlined.ExitToApp,
                                            title = "Sign out",
                                            subtitle = "Return to login screen",
                                            onClick = onSignOut,
                                        )
                                    }
                                }

                                // Active devices card
                                Text(
                                    "Active devices (${state.devices.size})",
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 13.sp,
                                    color = colors.textSecondary,
                                )
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = colors.surface,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp)),
                                ) {
                                    Column(Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                                        state.devices.forEachIndexed { idx, dev ->
                                            val devIcon = if (dev.name.contains("Phone", true) || dev.name.contains("Pixel", true) || dev.name.contains("Android", true)) {
                                                Icons.Outlined.Smartphone
                                            } else {
                                                Icons.Outlined.LaptopMac
                                            }
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(vertical = 10.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            ) {
                                                Icon(devIcon, null, tint = colors.accent, modifier = Modifier.size(20.dp))
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(dev.name, fontWeight = FontWeight.Medium, fontSize = 14.sp, color = colors.textPrimary)
                                                    Text("${dev.location} · ${dev.lastActive}", fontSize = 12.sp, color = colors.textSecondary)
                                                }
                                                if (dev.isCurrent) {
                                                    Text(
                                                        "This device",
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = colors.accent,
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(50))
                                                            .background(colors.accentSoft)
                                                            .padding(horizontal = 8.dp, vertical = 3.dp),
                                                    )
                                                } else {
                                                    TextButton(onClick = { onRemoveDevice(dev.id) }) {
                                                        Text("Revoke", color = MaterialTheme.colorScheme.error)
                                                    }
                                                }
                                            }
                                            if (idx < state.devices.lastIndex) {
                                                HorizontalDivider(color = colors.borderSubtle)
                                            }
                                        }
                                    }
                                }

                                OutlinedButton(
                                    onClick = { confirmClear = true },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                                ) {
                                    Text("Clear all chat history")
                                }
                            }
                        }

                        "personalization" -> {
                            SettingDropdownRow(
                                label = "Preferred language",
                                value = state.settings.preferredLanguage,
                                options = listOf("English + தமிழ்", "English", "தமிழ் (Tamil)"),
                                leadingIcon = Icons.Outlined.Translate,
                                onSelect = { lang -> onUpdateSettings { it.copy(preferredLanguage = lang) } },
                            )
                            SettingDropdownRow(
                                label = "Tone",
                                value = state.settings.personality,
                                options = listOf("Balanced", "Concise", "Friendly", "Detailed", "Tutor"),
                                leadingIcon = Icons.Outlined.RecordVoiceOver,
                                onSelect = { p -> onUpdateSettings { it.copy(personality = p) } },
                            )
                            SettingDropdownRow(
                                label = "Response length",
                                value = state.settings.responseLength,
                                options = listOf("Short", "Standard", "Detailed"),
                                leadingIcon = Icons.AutoMirrored.Outlined.ShortText,
                                onSelect = { len -> onUpdateSettings { it.copy(responseLength = len) } },
                            )
                            SettingToggleRow("Auto-detect Tamil", state.settings.autoDetectTamil) { v ->
                                onUpdateSettings { it.copy(autoDetectTamil = v) }
                            }
                        }

                        "models" -> {
                            SettingDropdownRow(
                                label = "Assistant profile",
                                value = state.settings.defaultModel,
                                options = listOf("Ziv-4o (Fast)", "Ziv-4.5 Reasoning", "Ziv-Mini (Lite)"),
                                leadingIcon = Icons.Outlined.AutoAwesome,
                                onSelect = { m -> onUpdateSettings { it.copy(defaultModel = m) } },
                            )
                            SettingDropdownRow(
                                label = "Processing mode",
                                value = state.settings.computeRouting,
                                options = listOf("Cloud (Recommended)", "Balanced", "Fast"),
                                leadingIcon = Icons.Outlined.Speed,
                                onSelect = { r -> onUpdateSettings { it.copy(computeRouting = r) } },
                            )
                            SettingToggleRow("Auto fallback when busy", state.settings.autoFallback) { v ->
                                onUpdateSettings { it.copy(autoFallback = v) }
                            }
                        }

                        "agents" -> {
                            SettingToggleRow("Autonomous planning", state.settings.autonomousPlanning) { v ->
                                onUpdateSettings { it.copy(autonomousPlanning = v) }
                            }
                            SettingToggleRow("Ask before making changes", state.settings.requireApproval) { v ->
                                onUpdateSettings { it.copy(requireApproval = v) }
                            }
                            SettingToggleRow("Background tasks", state.settings.backgroundExecution) { v ->
                                onUpdateSettings { it.copy(backgroundExecution = v) }
                            }
                        }

                        "memory" -> {
                            SettingToggleRow("Remember personal preferences", state.settings.referenceMemories) { v ->
                                onUpdateSettings { it.copy(referenceMemories = v) }
                            }
                            SettingToggleRow("Smart Document Context", state.settings.documentRag) { v ->
                                onUpdateSettings { it.copy(documentRag = v) }
                            }
                            Spacer(Modifier.height(10.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                OutlinedTextField(
                                    value = newMemoryDraft,
                                    onValueChange = { newMemoryDraft = it },
                                    placeholder = { Text("Add a preference...") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f),
                                )
                                Button(
                                    enabled = newMemoryDraft.isNotBlank(),
                                    onClick = {
                                        onAddMemory(newMemoryDraft)
                                        newMemoryDraft = ""
                                    },
                                ) {
                                    Text("Save")
                                }
                            }
                            Spacer(Modifier.height(10.dp))
                            state.settings.savedMemories.forEach { fact ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 4.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(colors.surface)
                                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(12.dp))
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(fact, fontSize = 13.sp, color = colors.textPrimary, modifier = Modifier.weight(1f))
                                    IconButton(onClick = { onRemoveMemory(fact) }) {
                                        Icon(Icons.Outlined.Close, "Remove preference", tint = colors.textSecondary, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }

                        "voice" -> {
                            SettingDropdownRow(
                                label = "Assistant voice",
                                value = state.settings.assistantVoice,
                                options = listOf("Aria (Warm EN/தமிழ்)", "Kavi (Tamil Native)", "Nova (Neutral EN)"),
                                leadingIcon = Icons.Outlined.RecordVoiceOver,
                                onSelect = { v -> onUpdateSettings { it.copy(assistantVoice = v) } },
                            )
                            SettingToggleRow("Hands-free voice", state.settings.handsFreeVoice) { v ->
                                onUpdateSettings { it.copy(handsFreeVoice = v) }
                            }
                            SettingToggleRow("Read replies aloud", state.settings.readRepliesAloud) { v ->
                                onUpdateSettings { it.copy(readRepliesAloud = v) }
                            }
                            Text("Speech speed: ${String.format(Locale.US, "%.1fx", state.settings.speechSpeed)}", fontSize = 13.sp)
                            Slider(
                                value = state.settings.speechSpeed,
                                onValueChange = { speed -> onUpdateSettings { it.copy(speechSpeed = speed) } },
                                valueRange = 0.7f..1.5f,
                            )
                        }

                        "tools" -> {
                            SettingToggleRow("Web Search", state.settings.toolWebSearch) { v ->
                                onUpdateSettings { it.copy(toolWebSearch = v) }
                            }
                            SettingToggleRow("Code Runner", state.settings.toolPythonSandbox) { v ->
                                onUpdateSettings { it.copy(toolPythonSandbox = v) }
                            }
                            SettingToggleRow("Document Reader", state.settings.toolPdfOcr) { v ->
                                onUpdateSettings { it.copy(toolPdfOcr = v) }
                            }
                            SettingToggleRow("Connected Apps", state.settings.toolMcpBridge) { v ->
                                onUpdateSettings { it.copy(toolMcpBridge = v) }
                            }
                        }

                        "notifications" -> {
                            SettingToggleRow("Task completed", state.settings.notifyTaskDone) { v ->
                                onUpdateSettings { it.copy(notifyTaskDone = v) }
                            }
                            SettingToggleRow("Approval requested", state.settings.notifyApproval) { v ->
                                onUpdateSettings { it.copy(notifyApproval = v) }
                            }
                            SettingToggleRow("Product updates", state.settings.notifyProductUpdates) { v ->
                                onUpdateSettings { it.copy(notifyProductUpdates = v) }
                            }
                        }

                        "privacy" -> {
                            SettingToggleRow("Biometric lock", state.settings.biometricLogin) { v ->
                                onUpdateSettings { it.copy(biometricLogin = v) }
                            }
                            SettingToggleRow("Help improve Ziv Think", state.settings.improveModel) { v ->
                                onUpdateSettings { it.copy(improveModel = v) }
                            }
                            SettingDropdownRow(
                                label = "Chat history retention",
                                value = state.settings.chatRetention,
                                options = listOf("Keep forever", "90 days", "30 days"),
                                leadingIcon = Icons.Outlined.History,
                                onSelect = { r -> onUpdateSettings { it.copy(chatRetention = r) } },
                            )
                            Spacer(Modifier.height(10.dp))
                            OutlinedButton(
                                onClick = { confirmClear = true },
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                            ) {
                                Text("Clear all chat history")
                            }
                        }

                        "usage" -> {
                            SettingLabelValue("Saved threads", "${state.threads.size}")
                            SettingLabelValue("Library files", "${state.files.size}")
                            SettingLabelValue("Bookmarked articles", "${state.articles.count { it.saved }}")
                            SettingLabelValue(
                                "Assistant service",
                                when (state.backendReachable) {
                                    true -> "Online"
                                    false -> "Offline"
                                    null -> "Checking..."
                                },
                            )
                            Spacer(Modifier.height(8.dp))
                            OutlinedButton(onClick = onRetryService) {
                                Text("Refresh status")
                            }
                        }

                        "about" -> {
                            SettingLabelValue("App", "Ziv Think")
                            SettingLabelValue("Version", "1.0.0")
                            SettingLabelValue("Languages", "English & தமிழ்")
                            SettingLabelValue(
                                "Service status",
                                when (state.backendReachable) {
                                    true -> "Online"
                                    false -> "Offline"
                                    null -> "Checking..."
                                },
                            )
                        }
                    }
                }
            }
        }
    }

    if (showEditProfile) {
        var name by remember { mutableStateOf(state.profile.name) }
        var email by remember { mutableStateOf(state.profile.email) }
        val emailValid = android.util.Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()
        val canSave = name.isNotBlank() && emailValid
        AlertDialog(
            onDismissRequest = { showEditProfile = false },
            title = { Text("Edit profile") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text("Name") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("Email") },
                        singleLine = true,
                        isError = email.isNotBlank() && !emailValid,
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = canSave,
                    onClick = {
                        onUpdateProfile(name.trim(), email.trim())
                        showEditProfile = false
                    },
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showEditProfile = false }) { Text("Cancel") } },
        )
    }

    if (showPasswordDialog) {
        var newPass by remember { mutableStateOf("") }
        var confirmPass by remember { mutableStateOf("") }
        val passOk = newPass.length >= 6 && newPass == confirmPass
        AlertDialog(
            onDismissRequest = { showPasswordDialog = false },
            title = { Text("Change password") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = newPass,
                        onValueChange = { newPass = it },
                        label = { Text("New password (min 6 chars)") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = confirmPass,
                        onValueChange = { confirmPass = it },
                        label = { Text("Confirm password") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        isError = confirmPass.isNotEmpty() && newPass != confirmPass,
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = passOk,
                    onClick = {
                        showPasswordDialog = false
                        onShowToast("Password updated")
                    },
                ) { Text("Update") }
            },
            dismissButton = { TextButton(onClick = { showPasswordDialog = false }) { Text("Cancel") } },
        )
    }

    if (showSwitchAccountDialog) {
        var nextName by remember { mutableStateOf(state.profile.name) }
        var nextEmail by remember { mutableStateOf("") }
        val emailValid = android.util.Patterns.EMAIL_ADDRESS.matcher(nextEmail.trim()).matches()
        AlertDialog(
            onDismissRequest = { showSwitchAccountDialog = false },
            title = { Text("Switch account") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = nextName,
                        onValueChange = { nextName = it },
                        label = { Text("Full name") },
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = nextEmail,
                        onValueChange = { nextEmail = it },
                        label = { Text("Account email") },
                        placeholder = { Text("name@example.com") },
                        singleLine = true,
                        isError = nextEmail.isNotBlank() && !emailValid,
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = nextName.isNotBlank() && emailValid,
                    onClick = {
                        onSwitchAccount(nextName.trim(), nextEmail.trim())
                        showSwitchAccountDialog = false
                    },
                ) { Text("Switch") }
            },
            dismissButton = { TextButton(onClick = { showSwitchAccountDialog = false }) { Text("Cancel") } },
        )
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Clear all history?") },
            text = { Text("All saved conversations on this device will be permanently removed.") },
            confirmButton = {
                Button(
                    onClick = {
                        confirmClear = false
                        onClearHistory()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                ) { Text("Clear") }
            },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun AccountActionRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    val colors = LocalZivColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(icon, null, tint = colors.accent, modifier = Modifier.size(20.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = colors.textPrimary)
            Text(subtitle, fontSize = 12.sp, color = colors.textSecondary)
        }
        Icon(Icons.Outlined.ChevronRight, null, tint = colors.textSecondary)
    }
}

@Composable
private fun SettingDropdownRow(
    label: String,
    value: String,
    options: List<String>,
    leadingIcon: ImageVector,
    onSelect: (String) -> Unit,
) {
    val colors = LocalZivColors.current
    var expanded by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, fontSize = 14.sp, color = colors.textPrimary, modifier = Modifier.weight(1f))
        Box {
            ZivDropdownSelector(
                label = value,
                expanded = expanded,
                leadingIcon = leadingIcon,
                compact = true,
                onClick = { expanded = true },
            )
            ZivDropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false },
                minWidth = 210.dp,
            ) {
                options.forEach { opt ->
                    ZivDropdownItem(
                        title = opt,
                        selected = opt == value,
                        onClick = {
                            onSelect(opt)
                            expanded = false
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun SettingToggleRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    val colors = LocalZivColors.current
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, fontSize = 14.sp, color = colors.textPrimary, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun SettingLabelValue(label: String, value: String) {
    val colors = LocalZivColors.current
    Column(modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
        Text(label, fontSize = 12.sp, color = colors.textSecondary)
        Text(value, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = colors.textPrimary)
    }
}
