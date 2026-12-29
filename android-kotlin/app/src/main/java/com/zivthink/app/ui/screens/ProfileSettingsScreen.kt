package com.zivthink.app.ui.screens

import androidx.activity.compose.BackHandler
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
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.BuildConfig
import com.zivthink.app.data.model.AccentColorName
import com.zivthink.app.data.model.AppSettings
import com.zivthink.app.data.model.ThemeMode
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

private data class SettingsCategory(
    val id: String,
    val title: String,
    val subtitle: String,
    val icon: ImageVector,
)

private val settingsCategories = listOf(
    SettingsCategory("account", "Account", "Profile, plan & devices", Icons.Outlined.Person),
    SettingsCategory("personalization", "Personalization", "Tone, language & instructions", Icons.Outlined.Tune),
    SettingsCategory("models", "AI Models", "Routing & generation tuning", Icons.Outlined.Memory),
    SettingsCategory("agents", "Agent Settings", "Planning & step guardrails", Icons.Outlined.SmartToy),
    SettingsCategory("memory", "Memory & Knowledge", "Saved facts & document RAG", Icons.Outlined.Psychology),
    SettingsCategory("appearance", "Appearance", "Light/Dark & accent palettes", Icons.Outlined.Palette),
    SettingsCategory("voice", "Voice & Speech", "Voice persona & speed", Icons.Outlined.RecordVoiceOver),
    SettingsCategory("tools", "Tools & Integrations", "Search, Python & OCR", Icons.Outlined.Extension),
    SettingsCategory("notifications", "Notifications", "Task completion & updates", Icons.Outlined.Notifications),
    SettingsCategory("privacy", "Privacy & Security", "Biometrics & chat retention", Icons.Outlined.Lock),
    SettingsCategory("usage", "Usage & Activity", "Threads, files & API status", Icons.Outlined.BarChart),
    SettingsCategory("about", "About & Support", "Version & backend endpoint", Icons.Outlined.Info),
)

@Composable
fun ProfileSettingsScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onUpdateProfile: (String, String) -> Unit,
    onRemoveDevice: (String) -> Unit,
    onClearHistory: () -> Unit,
    onRetryBackend: () -> Unit,
) {
    val colors = LocalZivColors.current
    var selectedCategory by remember { mutableStateOf<String?>(null) }
    var search by remember { mutableStateOf("") }
    var showEditProfile by remember { mutableStateOf(false) }
    var confirmClear by remember { mutableStateOf(false) }

    BackHandler(enabled = selectedCategory != null) {
        selectedCategory = null
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding(),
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
                            SettingToggleRow("Monospace code blocks", state.settings.monospaceCode) { v ->
                                onUpdateSettings { it.copy(monospaceCode = v) }
                            }
                        }
                        "account" -> {
                            val initial = state.profile.name.trim().firstOrNull()?.uppercase() ?: "A"
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                // Profile summary card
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
                                                    .size(48.dp)
                                                    .clip(CircleShape)
                                                    .background(colors.accentSoft),
                                                contentAlignment = Alignment.Center,
                                            ) {
                                                Text(
                                                    text = initial,
                                                    fontSize = 19.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = colors.accent,
                                                )
                                            }
                                            Column(modifier = Modifier.weight(1f)) {
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                ) {
                                                    Text(state.profile.name, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = colors.textPrimary)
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
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(vertical = 10.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                            ) {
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
                            SettingLabelValue("Preferred language", state.settings.preferredLanguage)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf("English", "தமிழ் (Tamil)", "English + தமிழ்").forEach { lang ->
                                    FilterChip(
                                        selected = state.settings.preferredLanguage == lang,
                                        onClick = { onUpdateSettings { it.copy(preferredLanguage = lang) } },
                                        label = { Text(lang, fontSize = 12.sp) },
                                    )
                                }
                            }
                            Spacer(Modifier.height(12.dp))
                            SettingToggleRow("Auto-detect Tamil", state.settings.autoDetectTamil) { v ->
                                onUpdateSettings { it.copy(autoDetectTamil = v) }
                            }
                            SettingLabelValue("Tone", state.settings.personality)
                            SettingLabelValue("Response length", state.settings.responseLength)
                        }
                        "models" -> {
                            SettingLabelValue("Default model", state.settings.defaultModel)
                            SettingLabelValue("Compute routing", state.settings.computeRouting)
                            SettingToggleRow("Auto fallback", state.settings.autoFallback) { v ->
                                onUpdateSettings { it.copy(autoFallback = v) }
                            }
                        }
                        "agents" -> {
                            SettingToggleRow("Autonomous planning", state.settings.autonomousPlanning) { v ->
                                onUpdateSettings { it.copy(autonomousPlanning = v) }
                            }
                            SettingToggleRow("Require approval before mutations", state.settings.requireApproval) { v ->
                                onUpdateSettings { it.copy(requireApproval = v) }
                            }
                            SettingToggleRow("Background execution", state.settings.backgroundExecution) { v ->
                                onUpdateSettings { it.copy(backgroundExecution = v) }
                            }
                        }
                        "memory" -> {
                            SettingToggleRow("Reference memories", state.settings.referenceMemories) { v ->
                                onUpdateSettings { it.copy(referenceMemories = v) }
                            }
                            SettingToggleRow("Document RAG", state.settings.documentRag) { v ->
                                onUpdateSettings { it.copy(documentRag = v) }
                            }
                            Spacer(Modifier.height(8.dp))
                            state.settings.savedMemories.forEach { fact ->
                                Text("• $fact", fontSize = 13.sp, color = colors.textSecondary, modifier = Modifier.padding(vertical = 3.dp))
                            }
                        }
                        "voice" -> {
                            SettingLabelValue("Assistant voice", state.settings.assistantVoice)
                            SettingToggleRow("Hands-free voice", state.settings.handsFreeVoice) { v ->
                                onUpdateSettings { it.copy(handsFreeVoice = v) }
                            }
                            SettingToggleRow("Read replies aloud", state.settings.readRepliesAloud) { v ->
                                onUpdateSettings { it.copy(readRepliesAloud = v) }
                            }
                            Text("Speech speed: ${String.format("%.1fx", state.settings.speechSpeed)}", fontSize = 13.sp)
                            Slider(
                                value = state.settings.speechSpeed,
                                onValueChange = { speed -> onUpdateSettings { it.copy(speechSpeed = speed) } },
                                valueRange = 0.7f..1.5f,
                            )
                        }
                        "tools" -> {
                            SettingToggleRow("Web search", state.settings.toolWebSearch) { v ->
                                onUpdateSettings { it.copy(toolWebSearch = v) }
                            }
                            SettingToggleRow("Python sandbox", state.settings.toolPythonSandbox) { v ->
                                onUpdateSettings { it.copy(toolPythonSandbox = v) }
                            }
                            SettingToggleRow("PDF OCR", state.settings.toolPdfOcr) { v ->
                                onUpdateSettings { it.copy(toolPdfOcr = v) }
                            }
                            SettingToggleRow("MCP bridge", state.settings.toolMcpBridge) { v ->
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
                            SettingToggleRow("Allow model improvement", state.settings.improveModel) { v ->
                                onUpdateSettings { it.copy(improveModel = v) }
                            }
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
                                "Python backend",
                                when (state.backendReachable) {
                                    true -> "Connected (${BuildConfig.API_BASE_URL})"
                                    false -> "Unreachable (${BuildConfig.API_BASE_URL})"
                                    null -> "Checking..."
                                },
                            )
                            Spacer(Modifier.height(8.dp))
                            OutlinedButton(onClick = onRetryBackend) {
                                Text("Retry connection")
                            }
                        }
                        "about" -> {
                            SettingLabelValue("App", "Ziv Think Android (Kotlin + Jetpack Compose)")
                            SettingLabelValue("Version", "1.0.0")
                            SettingLabelValue("Backend", "Python FastAPI + LangChain + LangGraph + Vector DB")
                            SettingLabelValue("API Endpoint", BuildConfig.API_BASE_URL)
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
