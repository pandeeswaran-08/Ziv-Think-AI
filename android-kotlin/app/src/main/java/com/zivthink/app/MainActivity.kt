package com.zivthink.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.zivthink.app.data.model.AppScreen
import com.zivthink.app.data.model.AttachmentItem
import com.zivthink.app.data.model.DocCategory
import com.zivthink.app.data.model.LibraryFile
import com.zivthink.app.ui.components.ZivDrawerContent
import com.zivthink.app.ui.screens.*
import com.zivthink.app.ui.state.ZivViewModel
import com.zivthink.app.ui.theme.LocalZivColors
import com.zivthink.app.ui.theme.ZivThinkTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.util.Locale
import java.util.UUID

private data class PickedFileResult(
    val attachment: AttachmentItem,
    val fullText: String?,
    val rawBytesForUpload: ByteArray?,
)

private const val MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
    private val viewModel: ZivViewModel by viewModels()
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        tts = TextToSpeech(this, this)

        setContent {
            val state by viewModel.uiState.collectAsState()
            val drawerState = rememberDrawerState(DrawerValue.Closed)
            val scope = rememberCoroutineScope()
            val context = LocalContext.current

            val avatarPickerLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument(),
            ) { uri: Uri? ->
                uri?.let { pickedUri ->
                    lifecycleScope.launch {
                        val b64 = encodeAvatarFromUri(pickedUri)
                        if (b64 != null) {
                            viewModel.updateProfileAvatar(b64)
                        } else {
                            viewModel.showToast("Could not load selected photo")
                        }
                    }
                }
            }

            val filePickerLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument(),
            ) { uri: Uri? ->
                uri?.let { pickedUri ->
                    val isLibraryScreen = state.activeScreen == AppScreen.LIBRARY
                    lifecycleScope.launch {
                        val picked = readAttachmentFromUri(pickedUri)
                        if (picked != null) {
                            val att = picked.attachment
                            if (isLibraryScreen) {
                                viewModel.addFile(
                                    file = LibraryFile(
                                        id = att.id,
                                        name = att.name,
                                        type = att.name.substringAfterLast('.', "FILE").uppercase(),
                                        size = att.sizeLabel,
                                        date = ZivViewModel.todayShort(),
                                        order = 0,
                                        category = if (att.isImage) DocCategory.IMAGES else DocCategory.DOCUMENTS,
                                        source = "Uploaded",
                                        previewText = picked.fullText?.take(800)
                                            ?: "Uploaded file (${att.mimeType}). Tap Ask ZIV to analyze it.",
                                    ),
                                    fullTextForRag = picked.fullText,
                                    rawBytesForUpload = picked.rawBytesForUpload,
                                    mimeType = att.mimeType,
                                )
                            } else {
                                viewModel.setPendingAttachment(att)
                                viewModel.showToast("Attached ${att.name}")
                            }
                        } else {
                            viewModel.showToast("Could not read file (max 10 MB)")
                        }
                    }
                }
            }

            var voiceForRobot by rememberSaveable { mutableStateOf(false) }
            var voiceInActiveChat by rememberSaveable { mutableStateOf(false) }

            val speechLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.StartActivityForResult(),
            ) { result ->
                val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                val spoken = matches?.firstOrNull().orEmpty()
                if (result.resultCode == RESULT_OK && spoken.isNotBlank()) {
                    when {
                        voiceForRobot -> viewModel.sendRobotPrompt(spoken) { reply -> speak(reply) }
                        voiceInActiveChat -> viewModel.sendChatMessage(spoken)
                        else -> viewModel.sendFromHomeOrExplore(spoken)
                    }
                } else {
                    viewModel.setRobotListening(false)
                }
            }

            val launchVoice: (Boolean) -> Unit = { forRobot ->
                voiceForRobot = forRobot
                voiceInActiveChat = !forRobot && state.activeScreen == AppScreen.CHAT
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    val locale = if (state.settings.preferredLanguage == "தமிழ் (Tamil)") "ta-IN" else "en-IN"
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak in English or Tamil...")
                }
                if (forRobot) viewModel.setRobotListening(true)
                runCatching { speechLauncher.launch(intent) }.onFailure {
                    viewModel.setRobotListening(false)
                    viewModel.showToast("Speech recognition unavailable. Install Google Speech Services.")
                }
            }

            val audioPermissionLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission(),
            ) { granted ->
                if (granted) launchVoice(voiceForRobot)
                else {
                    viewModel.setRobotListening(false)
                    viewModel.showToast("Microphone permission denied. Enable it in App Settings.")
                }
            }

            val requestVoice: (Boolean) -> Unit = { forRobot ->
                voiceForRobot = forRobot
                voiceInActiveChat = !forRobot && state.activeScreen == AppScreen.CHAT
                val hasPerm = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.RECORD_AUDIO,
                ) == PackageManager.PERMISSION_GRANTED
                if (hasPerm) launchVoice(forRobot)
                else audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            }

            // Back button closes drawer first, then navigates back to Home instead of exiting app
            BackHandler(enabled = drawerState.isOpen || state.activeScreen != AppScreen.HOME) {
                if (drawerState.isOpen) {
                    scope.launch { drawerState.close() }
                } else {
                    viewModel.navigate(AppScreen.HOME)
                }
            }

            ZivThinkTheme(
                themeMode = state.settings.theme,
                accentColor = state.settings.accent,
            ) {
                Box(modifier = Modifier.fillMaxSize()) {
                    if (!state.isAuthenticated) {
                        AuthScreen(
                            isSubmitting = state.isAuthSubmitting,
                            errorMessage = state.authError,
                            infoMessage = state.authInfo,
                            onSignIn = { e, p -> viewModel.signInWithEmail(e, p) },
                            onSignUp = { n, e, p -> viewModel.signUpWithEmail(n, e, p) },
                            onClearFeedback = { viewModel.clearAuthFeedback() },
                        )
                    } else {
                        ModalNavigationDrawer(
                        drawerState = drawerState,
                        drawerContent = {
                            ZivDrawerContent(
                                state = state,
                                onNavigate = { viewModel.navigate(it) },
                                onNewChat = { viewModel.startNewChat() },
                                onOpenThread = { viewModel.openThread(it) },
                                onCycleLanguage = { viewModel.cycleLanguage() },
                                onCloseDrawer = { scope.launch { drawerState.close() } },
                            )
                        },
                    ) {
                        val openDrawer: () -> Unit = { scope.launch { drawerState.open() } }
                        when (state.activeScreen) {
                            AppScreen.HOME -> HomeDashboardScreen(
                                state = state,
                                onOpenDrawer = openDrawer,
                                onOpenRobot = { viewModel.navigate(AppScreen.ROBOT) },
                                onLaunchPrompt = { viewModel.sendFromHomeOrExplore(it) },
                                onSelectTool = { viewModel.selectTool(it) },
                                onRemoveAttachment = { viewModel.setPendingAttachment(null) },
                                onAttachClick = { filePickerLauncher.launch(arrayOf("*/*")) },
                                onVoiceClick = { requestVoice(false) },
                            )
                            AppScreen.CHAT -> AIChatScreen(
                                state = state,
                                onOpenDrawer = openDrawer,
                                onNewChat = { viewModel.startNewChat() },
                                onClearChat = { viewModel.clearActiveChat() },
                                onSendMessage = { viewModel.sendChatMessage(it) },
                                onStopStreaming = { viewModel.stopStreaming() },
                                onSelectTool = { viewModel.selectTool(it) },
                                onRemoveAttachment = { viewModel.setPendingAttachment(null) },
                                onAttachClick = { filePickerLauncher.launch(arrayOf("*/*")) },
                                onVoiceClick = { requestVoice(false) },
                                onSpeakText = { speak(it) },
                                onFeedback = { id, fb -> viewModel.setMessageFeedback(id, fb) },
                                onRegenerateMessage = { id -> viewModel.regenerateMessage(id) },
                                onShowToast = { viewModel.showToast(it) },
                            )
                            AppScreen.ROBOT -> RobotAssistantScreen(
                                state = state,
                                onOpenDrawer = openDrawer,
                                onSelectAgent = { viewModel.setRobotAgent(it) },
                                onToggleVisor = { viewModel.toggleRobotVisor() },
                                onMicTap = { requestVoice(true) },
                                onStopVoice = {
                                    viewModel.stopStreaming()
                                    tts?.stop()
                                    viewModel.setRobotSpeaking(false)
                                    viewModel.setRobotListening(false)
                                },
                                onQuickPrompt = { p -> viewModel.sendRobotPrompt(p) { reply -> speak(reply) } },
                                onSpeakText = { speak(it) },
                            )
                            AppScreen.EXPLORE -> ExploreScreen(
                                state = state,
                                onOpenDrawer = openDrawer,
                                onCycleLanguage = { viewModel.cycleLanguage() },
                                onToggleSave = { viewModel.toggleArticleSaved(it) },
                                onOpenArticlePrompt = { viewModel.sendFromHomeOrExplore(it) },
                                onAddRecentSearch = { viewModel.addRecentSearch(it) },
                            )
                            AppScreen.LIBRARY -> DocumentLibraryScreen(
                                state = state,
                                onOpenDrawer = openDrawer,
                                onUploadClick = { filePickerLauncher.launch(arrayOf("*/*")) },
                                onImportUrl = { url, onDone -> viewModel.importUrlToLibrary(url, onDone) },
                                onCreateFolder = { viewModel.createFolder(it) },
                                onRenameFile = { id, name -> viewModel.renameFile(id, name) },
                                onMoveFile = { id, folderId -> viewModel.moveFileToFolder(id, folderId) },
                                onDeleteFile = { viewModel.deleteFile(it) },
                                onAskZiv = { viewModel.askZivAboutFile(it) },
                                onSyncCloud = { viewModel.syncCloudWorkspace(silent = false) },
                            )
                            AppScreen.SETTINGS -> ProfileSettingsScreen(
                                state = state,
                                onOpenDrawer = openDrawer,
                                onUpdateSettings = { viewModel.updateSettings(it) },
                                onUpdateProfile = { name, email -> viewModel.updateProfile(name, email) },
                                onRemoveDevice = { viewModel.removeDevice(it) },
                                onClearHistory = { viewModel.clearAllHistory() },
                                onRetryService = { viewModel.refreshBackendStatus() },
                                onExportData = {
                                    val exportText = viewModel.buildAccountExportText()
                                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/plain"
                                        putExtra(Intent.EXTRA_SUBJECT, "Ziv Think Account Backup")
                                        putExtra(Intent.EXTRA_TEXT, exportText)
                                    }
                                    runCatching {
                                        context.startActivity(Intent.createChooser(shareIntent, "Export Ziv Think data"))
                                    }.onFailure {
                                        viewModel.showToast("Unable to open share sheet")
                                    }
                                },
                                onAddMemory = { viewModel.addSavedMemory(it) },
                                onRemoveMemory = { viewModel.removeSavedMemory(it) },
                                onSwitchAccount = { name, email -> viewModel.signOutAndResetSession(name, email) },
                                onShowToast = { viewModel.showToast(it) },
                                onSyncCloud = { viewModel.syncCloudWorkspace(silent = false) },
                                onPickAvatar = { avatarPickerLauncher.launch(arrayOf("image/*")) },
                                onRemoveAvatar = { viewModel.updateProfileAvatar(null) },
                                onSignOut = { viewModel.signOut() },
                            )
                        }
                    }
                    }

                    state.toastMessage?.let { msg ->
                        val colors = LocalZivColors.current
                        Surface(
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .navigationBarsPadding()
                                .padding(bottom = 84.dp, start = 20.dp, end = 20.dp),
                            shape = RoundedCornerShape(14.dp),
                            color = colors.textPrimary,
                            shadowElevation = 6.dp,
                        ) {
                            Text(
                                text = msg,
                                color = colors.canvas,
                                fontSize = 13.sp,
                                modifier = Modifier
                                    .background(colors.textPrimary)
                                    .padding(horizontal = 16.dp, vertical = 10.dp),
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
        if (ttsReady) {
            val res = tts?.setLanguage(Locale.forLanguageTag("en-IN")) ?: TextToSpeech.LANG_NOT_SUPPORTED
            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts?.setLanguage(Locale.ENGLISH)
            }
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    viewModel.setRobotSpeaking(true)
                }

                override fun onDone(utteranceId: String?) {
                    viewModel.setRobotSpeaking(false)
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    viewModel.setRobotSpeaking(false)
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    viewModel.setRobotSpeaking(false)
                }
            })
        }
    }

    private fun speak(text: String) {
        if (!ttsReady) {
            viewModel.setRobotSpeaking(false)
            viewModel.showToast("Voice output is initializing or unavailable")
            return
        }
        val hasTamil = text.any { it in '\u0B80'..'\u0BFF' }
        val targetLocale = Locale.forLanguageTag(if (hasTamil) "ta-IN" else "en-IN")
        val langRes = tts?.setLanguage(targetLocale) ?: TextToSpeech.LANG_NOT_SUPPORTED
        if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
            tts?.setLanguage(Locale.ENGLISH)
        }
        tts?.setSpeechRate(viewModel.uiState.value.settings.speechSpeed)
        val result = tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ziv-tts")
        if (result == TextToSpeech.SUCCESS) {
            viewModel.setRobotSpeaking(true)
        } else {
            viewModel.setRobotSpeaking(false)
            viewModel.showToast("Could not play voice reply")
        }
    }

    private suspend fun readAttachmentFromUri(uri: Uri): PickedFileResult? = withContext(Dispatchers.IO) {
        runCatching {
            val mimeType = contentResolver.getType(uri) ?: "application/octet-stream"
            var displayName = "attachment"
            var byteSize = 0L
            contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIdx >= 0) displayName = cursor.getString(nameIdx) ?: displayName
                    if (sizeIdx >= 0) byteSize = cursor.getLong(sizeIdx)
                }
            }
            if (byteSize > MAX_ATTACHMENT_BYTES) return@runCatching null

            // Stream with hard byte cap to avoid OOM on large files with unknown reported size
            val bytes = contentResolver.openInputStream(uri)?.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                var total = 0
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) break
                    total += read
                    if (total > MAX_ATTACHMENT_BYTES) return@runCatching null
                    out.write(buf, 0, read)
                }
                out.toByteArray()
            } ?: return@runCatching null

            val actualSize = if (byteSize > 0) byteSize else bytes.size.toLong()
            val isImage = mimeType.startsWith("image/")
            val lowerName = displayName.lowercase(Locale.US)
            val isText = mimeType.startsWith("text/") ||
                lowerName.endsWith(".md") ||
                lowerName.endsWith(".csv") ||
                lowerName.endsWith(".json") ||
                lowerName.endsWith(".log") ||
                lowerName.endsWith(".html") ||
                lowerName.endsWith(".htm")
            val isBinaryDoc = lowerName.endsWith(".pdf") || lowerName.endsWith(".docx")

            val sizeLabel = when {
                actualSize >= 1_048_576 -> String.format(Locale.US, "%.1f MB", actualSize / 1_048_576.0)
                actualSize >= 1024 -> "${actualSize / 1024} KB"
                else -> "$actualSize B"
            }
            val fullText = if (isText) bytes.toString(Charsets.UTF_8).take(40_000) else null
            val attachment = AttachmentItem(
                id = UUID.randomUUID().toString().take(8),
                name = displayName,
                mimeType = mimeType,
                sizeLabel = sizeLabel,
                isImage = isImage,
                base64Data = if (isImage || mimeType == "application/pdf") {
                    Base64.encodeToString(bytes, Base64.NO_WRAP)
                } else null,
                textContent = fullText?.take(20_000),
            )
            PickedFileResult(
                attachment = attachment,
                fullText = fullText,
                rawBytesForUpload = if (isBinaryDoc) bytes else null,
            )
        }.getOrNull()
    }

    private suspend fun encodeAvatarFromUri(uri: Uri): String? = withContext(Dispatchers.IO) {
        runCatching {
            val raw = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return@runCatching null
            val decoded = BitmapFactory.decodeByteArray(raw, 0, raw.size) ?: return@runCatching null
            val maxDim = 256
            val scale = minOf(1f, maxDim.toFloat() / maxOf(decoded.width, decoded.height).coerceAtLeast(1))
            val targetW = (decoded.width * scale).toInt().coerceAtLeast(1)
            val targetH = (decoded.height * scale).toInt().coerceAtLeast(1)
            val scaled = if (scale < 1f) {
                Bitmap.createScaledBitmap(decoded, targetW, targetH, true)
            } else decoded
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 84, out)
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        }.getOrNull()
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }
}
