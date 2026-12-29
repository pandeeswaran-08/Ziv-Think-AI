package com.zivthink.app.ui.state

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.zivthink.app.data.local.PreferencesStore
import com.zivthink.app.data.model.*
import com.zivthink.app.data.remote.AuthClient
import com.zivthink.app.data.remote.CloudSyncClient
import com.zivthink.app.data.remote.ZivApiClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

data class ZivUiState(
    val activeScreen: AppScreen = AppScreen.HOME,
    val profile: UserProfile,
    val devices: List<DeviceSession>,
    val settings: AppSettings,
    val threads: List<ChatThread>,
    val activeThreadId: String,
    val folders: List<LibraryFolder>,
    val files: List<LibraryFile>,
    val articles: List<ExploreArticle>,
    val recentSearches: List<String>,
    val selectedTool: ToolOption? = null,
    val pendingAttachment: AttachmentItem? = null,
    val isStreaming: Boolean = false,
    val robotAgent: String = "ZIV General",
    val robotTranscript: List<ChatMessage> = emptyList(),
    val robotVisorOpen: Boolean = false,
    val robotIsListening: Boolean = false,
    val robotIsSpeaking: Boolean = false,
    val authModeOpen: Boolean = false,
    val toastMessage: String? = null,
    val backendReachable: Boolean? = null,
    val isScrapingUrl: Boolean = false,
    val cloudSyncReachable: Boolean? = null,
    val isSyncingCloud: Boolean = false,
    val isAuthenticated: Boolean = false,
    val authToken: String? = null,
    val isAuthSubmitting: Boolean = false,
    val authError: String? = null,
    val authInfo: String? = null,
) {
    val activeThread: ChatThread?
        get() = threads.firstOrNull { it.id == activeThreadId }
}

class ZivViewModel(application: Application) : AndroidViewModel(application) {
    private val store = PreferencesStore(application)
    private val api = ZivApiClient()
    private val cloud = CloudSyncClient()
    private val auth = AuthClient()
    private var streamJob: Job? = null
    private var toastJob: Job? = null

    private val initial = store.load()

    private val _uiState = MutableStateFlow(
        ZivUiState(
            profile = initial.profile,
            devices = initial.devices,
            settings = initial.settings,
            threads = initial.threads,
            activeThreadId = initial.threads.firstOrNull()?.id.orEmpty(),
            folders = initial.folders,
            files = initial.files,
            articles = initial.articles,
            recentSearches = initial.recentSearches,
            isAuthenticated = initial.isAuthenticated,
            authToken = initial.authToken,
            robotTranscript = listOf(
                ChatMessage(
                    id = "r-welcome",
                    role = "assistant",
                    content = "Vanakkam! I am ZIV. Tap the microphone to talk in English or Tamil.",
                    timestamp = nowTime(),
                ),
            ),
        ),
    )
    val uiState: StateFlow<ZivUiState> = _uiState.asStateFlow()

    init {
        refreshBackendStatus()
        refreshExploreArticles()
        syncCloudWorkspace(silent = true)
    }

    fun syncCloudWorkspace(silent: Boolean = false) {
        if (!cloud.isConfigured) {
            _uiState.update { it.copy(cloudSyncReachable = false, isSyncingCloud = false) }
            if (!silent) showToast("Cloud workspace is not configured")
            return
        }
        if (_uiState.value.isSyncingCloud) return
        _uiState.update { it.copy(isSyncingCloud = true) }
        viewModelScope.launch {
            val docsResult = cloud.fetchCloudDocuments()
            val ownerEmail = _uiState.value.profile.email.trim().lowercase()
            val notesResult = cloud.fetchWorkspaceItems(ownerEmail)

            if (docsResult.isSuccess || notesResult.isSuccess) {
                val remoteDocs = docsResult.getOrNull().orEmpty()
                val remoteNotes = notesResult.getOrNull().orEmpty()
                _uiState.update { state ->
                    val existingIds = state.files.map { it.id }.toSet()
                    val existingNames = state.files.map { it.name.lowercase() }.toSet()
                    val mappedRemoteFiles = remoteDocs
                        .filter { it.documentId !in existingIds && it.title.lowercase() !in existingNames }
                        .mapIndexed { idx, doc ->
                            val ext = doc.title.substringAfterLast('.', "DOC").uppercase().take(6)
                            LibraryFile(
                                id = doc.documentId,
                                name = doc.title,
                                type = ext,
                                size = "${doc.chunkCount.coerceAtLeast(1)} parts",
                                date = todayShort(),
                                order = state.files.size + idx,
                                category = DocCategory.DOCUMENTS,
                                source = "Cloud",
                                previewText = doc.preview.ifBlank { "Indexed cloud library document (${doc.chunkCount} sections)." },
                            )
                        }

                    val existingMemories = state.settings.savedMemories
                    val mergedMemories = (existingMemories + remoteNotes.map { it.content })
                        .filter { it.isNotBlank() }
                        .distinct()
                        .take(30)

                    state.copy(
                        files = state.files + mappedRemoteFiles,
                        settings = state.settings.copy(savedMemories = mergedMemories),
                        cloudSyncReachable = true,
                        isSyncingCloud = false,
                    )
                }
                persist()
                if (!silent) {
                    val syncedCount = docsResult.getOrNull()?.size ?: 0
                    showToast("Cloud library synced ($syncedCount items)")
                }
            } else {
                _uiState.update { it.copy(cloudSyncReachable = false, isSyncingCloud = false) }
                if (!silent) {
                    showToast("Cloud workspace unreachable")
                }
            }
        }
    }

    fun refreshBackendStatus() {
        viewModelScope.launch {
            val ok = api.checkHealth()
            _uiState.update { it.copy(backendReachable = ok) }
        }
    }

    fun refreshExploreArticles(lang: String? = null) {
        viewModelScope.launch {
            api.fetchExploreArticles(lang = lang).onSuccess { remoteArticles ->
                if (remoteArticles.isNotEmpty()) {
                    _uiState.update { state ->
                        val savedIds = state.articles.filter { it.saved }.map { it.id }.toSet()
                        val merged = remoteArticles.map { art ->
                            art.copy(saved = savedIds.contains(art.id))
                        }
                        state.copy(articles = merged)
                    }
                    persist()
                }
            }
        }
    }

    private fun persist() {
        val s = _uiState.value
        val snapshot = PersistedAppState(
            profile = s.profile,
            devices = s.devices,
            settings = s.settings,
            threads = s.threads,
            folders = s.folders,
            files = s.files,
            articles = s.articles,
            recentSearches = s.recentSearches,
            isAuthenticated = s.isAuthenticated,
            authToken = s.authToken,
        )
        viewModelScope.launch(Dispatchers.IO) {
            store.saveAsync(snapshot)
        }
    }

    fun showToast(message: String) {
        toastJob?.cancel()
        _uiState.update { it.copy(toastMessage = message) }
        toastJob = viewModelScope.launch {
            delay(2600)
            _uiState.update { it.copy(toastMessage = null) }
        }
    }

    fun navigate(screen: AppScreen) {
        _uiState.update { it.copy(activeScreen = screen, authModeOpen = false) }
    }

    fun openThread(threadId: String) {
        _uiState.update { it.copy(activeThreadId = threadId, activeScreen = AppScreen.CHAT) }
    }

    fun startNewChat() {
        val newId = "thread-${UUID.randomUUID().toString().take(8)}"
        val fresh = ChatThread(
            id = newId,
            title = "New conversation",
            messages = emptyList(),
            updatedAt = todayShort(),
        )
        _uiState.update {
            it.copy(
                threads = listOf(fresh) + it.threads,
                activeThreadId = newId,
                activeScreen = AppScreen.CHAT,
                pendingAttachment = null,
                selectedTool = null,
            )
        }
        persist()
    }

    fun selectTool(tool: ToolOption?) {
        _uiState.update { it.copy(selectedTool = tool) }
    }

    fun setPendingAttachment(attachment: AttachmentItem?) {
        _uiState.update { it.copy(pendingAttachment = attachment) }
    }

    fun sendFromHomeOrExplore(prompt: String, attachment: AttachmentItem? = null) {
        if (prompt.isBlank() && attachment == null) return
        val newId = "thread-${UUID.randomUUID().toString().take(8)}"
        val title = prompt.trim().take(36).ifBlank { attachment?.name ?: "New chat" }
        val fresh = ChatThread(
            id = newId,
            title = title,
            messages = emptyList(),
            updatedAt = todayShort(),
        )
        _uiState.update {
            it.copy(
                threads = listOf(fresh) + it.threads,
                activeThreadId = newId,
                activeScreen = AppScreen.CHAT,
                pendingAttachment = null,
            )
        }
        sendChatMessage(prompt = prompt, attachmentOverride = attachment)
    }

    fun stopStreaming() {
        streamJob?.cancel()
        streamJob = null
        _uiState.update { state ->
            val updatedThreads = state.threads.map { thread ->
                if (thread.id != state.activeThreadId) thread
                else thread.copy(
                    messages = thread.messages.map { msg ->
                        if (msg.isStreaming) msg.copy(isStreaming = false) else msg
                    },
                )
            }
            state.copy(threads = updatedThreads, isStreaming = false)
        }
        persist()
    }

    fun sendChatMessage(
        prompt: String,
        attachmentOverride: AttachmentItem? = null,
    ) {
        val current = _uiState.value
        val trimmed = prompt.trim()
        val attachment = attachmentOverride ?: current.pendingAttachment
        if (trimmed.isEmpty() && attachment == null) return
        if (current.isStreaming) return

        val threadId = current.activeThreadId.ifBlank {
            startNewChat()
            _uiState.value.activeThreadId
        }
        val activeTool = current.selectedTool?.shortName

        val userMsg = ChatMessage(
            id = "u-${UUID.randomUUID().toString().take(8)}",
            role = "user",
            content = trimmed.ifEmpty { "Summarize the attached file: ${attachment?.name}" },
            tool = activeTool,
            attachmentName = attachment?.name,
            timestamp = nowTime(),
        )
        val assistantMsgId = "a-${UUID.randomUUID().toString().take(8)}"
        val assistantPlaceholder = ChatMessage(
            id = assistantMsgId,
            role = "assistant",
            content = "",
            isStreaming = true,
            timestamp = nowTime(),
        )

        val history = current.activeThread?.messages.orEmpty()
            .filter { !it.isError && it.content.isNotBlank() }
            .takeLast(10)
            .map { HistoryMessageDto(role = it.role, content = it.content) }

        _uiState.update { state ->
            val nextThreads = state.threads.map { thread ->
                if (thread.id != threadId) thread
                else {
                    val nextTitle = if (thread.messages.isEmpty()) {
                        trimmed.take(36).ifBlank { attachment?.name ?: "New chat" }
                    } else thread.title
                    thread.copy(
                        title = nextTitle,
                        updatedAt = todayShort(),
                        messages = thread.messages + userMsg + assistantPlaceholder,
                    )
                }
            }
            state.copy(
                threads = nextThreads,
                pendingAttachment = null,
                isStreaming = true,
            )
        }
        persist()

        val payload = ChatStreamRequestDto(
            message = trimmed,
            history = history,
            tool = activeTool,
            personality = current.settings.personality,
            responseLength = current.settings.responseLength,
            language = current.settings.preferredLanguage,
            customAbout = current.settings.customAbout,
            customStyle = current.settings.customStyle,
            attachment = attachment?.let {
                AttachmentDto(
                    name = it.name,
                    mimeType = it.mimeType,
                    data = it.base64Data,
                    textContent = it.textContent,
                )
            },
            voiceMode = false,
            documentRag = current.settings.documentRag,
        )

        streamJob?.cancel()
        streamJob = viewModelScope.launch {
            val thoughtBuffer = StringBuilder()
            api.streamChat(payload).collect { event ->
                when (event) {
                    is StreamEvent.TextDelta -> {
                        updateMessage(threadId, assistantMsgId) { msg ->
                            msg.copy(content = msg.content + event.delta)
                        }
                    }
                    is StreamEvent.ThoughtDelta -> {
                        thoughtBuffer.append(event.delta)
                        updateMessage(threadId, assistantMsgId) { msg ->
                            val existingRag = msg.thinkingSteps.filter { it.id.startsWith("rag-") }
                            val thoughtStep = ThinkingStep(
                                id = "live-thought",
                                kind = "thought",
                                label = "Thought process",
                                detail = thoughtBuffer.toString(),
                            )
                            msg.copy(thinkingSteps = listOf(thoughtStep) + existingRag)
                        }
                    }
                    is StreamEvent.RagSteps -> {
                        updateMessage(threadId, assistantMsgId) { msg ->
                            val existing = msg.thinkingSteps.filterNot { it.id.startsWith("rag-") }
                            msg.copy(thinkingSteps = existing + event.steps)
                        }
                    }
                    is StreamEvent.Done -> {
                        updateMessage(threadId, assistantMsgId) { msg ->
                            val existingRag = msg.thinkingSteps.filter { it.id.startsWith("rag-") }
                            val finalSteps = if (!event.thoughtSummary.isNullOrBlank()) {
                                listOf(
                                    ThinkingStep(
                                        id = "done-thought",
                                        kind = "thought",
                                        label = "Thought process",
                                        duration = "${event.durationSec}s",
                                        detail = event.thoughtSummary,
                                    ),
                                ) + existingRag
                            } else msg.thinkingSteps
                            msg.copy(
                                isStreaming = false,
                                thinkingDurationSec = event.durationSec,
                                thinkingSteps = finalSteps,
                            )
                        }
                        _uiState.update { it.copy(isStreaming = false, backendReachable = true) }
                        persist()
                    }
                    is StreamEvent.Error -> {
                        updateMessage(threadId, assistantMsgId) { msg ->
                            msg.copy(
                                content = event.message,
                                isStreaming = false,
                                isError = true,
                            )
                        }
                        _uiState.update { it.copy(isStreaming = false) }
                        persist()
                    }
                }
            }
        }
    }

    fun sendRobotPrompt(spokenText: String, onCompleteSpeak: (String) -> Unit) {
        val trimmed = spokenText.trim()
        if (trimmed.isEmpty() || _uiState.value.isStreaming) return
        val current = _uiState.value
        val userMsg = ChatMessage(
            id = "ru-${UUID.randomUUID().toString().take(8)}",
            role = "user",
            content = trimmed,
            timestamp = nowTime(),
        )
        val aiId = "ra-${UUID.randomUUID().toString().take(8)}"
        val aiPlaceholder = ChatMessage(
            id = aiId,
            role = "assistant",
            content = "",
            isStreaming = true,
            timestamp = nowTime(),
        )
        val history = current.robotTranscript
            .filter { !it.isError && it.content.isNotBlank() }
            .takeLast(8)
            .map { HistoryMessageDto(it.role, it.content) }

        _uiState.update {
            it.copy(
                robotTranscript = it.robotTranscript + userMsg + aiPlaceholder,
                robotIsListening = false,
                isStreaming = true,
            )
        }

        val payload = ChatStreamRequestDto(
            message = trimmed,
            history = history,
            agent = current.robotAgent,
            personality = current.settings.personality,
            language = if (current.robotAgent == "Tamil Voice Concierge") {
                "தமிழ் (Tamil)"
            } else {
                current.settings.preferredLanguage
            },
            voiceMode = true,
        )

        val replyBuffer = StringBuilder()
        streamJob?.cancel()
        streamJob = viewModelScope.launch {
            api.streamChat(payload).collect { event ->
                when (event) {
                    is StreamEvent.TextDelta -> {
                        replyBuffer.append(event.delta)
                        _uiState.update { state ->
                            state.copy(
                                robotTranscript = state.robotTranscript.map { msg ->
                                    if (msg.id == aiId) msg.copy(content = msg.content + event.delta)
                                    else msg
                                },
                            )
                        }
                    }
                    is StreamEvent.Done -> {
                        _uiState.update { state ->
                            state.copy(
                                isStreaming = false,
                                robotTranscript = state.robotTranscript.map { msg ->
                                    if (msg.id == aiId) msg.copy(isStreaming = false) else msg
                                },
                            )
                        }
                        if (replyBuffer.isNotBlank()) {
                            onCompleteSpeak(replyBuffer.toString())
                        }
                    }
                    is StreamEvent.Error -> {
                        _uiState.update { state ->
                            state.copy(
                                isStreaming = false,
                                robotTranscript = state.robotTranscript.map { msg ->
                                    if (msg.id == aiId) {
                                        msg.copy(content = event.message, isStreaming = false, isError = true)
                                    } else msg
                                },
                            )
                        }
                    }
                    is StreamEvent.ThoughtDelta, is StreamEvent.RagSteps -> Unit
                }
            }
        }
    }

    private fun updateMessage(
        threadId: String,
        messageId: String,
        transform: (ChatMessage) -> ChatMessage,
    ) {
        _uiState.update { state ->
            state.copy(
                threads = state.threads.map { thread ->
                    if (thread.id != threadId) thread
                    else thread.copy(
                        messages = thread.messages.map { msg ->
                            if (msg.id == messageId) transform(msg) else msg
                        },
                    )
                },
            )
        }
    }

    fun setMessageFeedback(messageId: String, feedback: String?) {
        val threadId = _uiState.value.activeThreadId
        updateMessage(threadId, messageId) { it.copy(feedback = feedback) }
        persist()
    }

    fun regenerateMessage(assistantMessageId: String) {
        val current = _uiState.value
        if (current.isStreaming) return
        val thread = current.activeThread ?: return
        val idx = thread.messages.indexOfFirst { it.id == assistantMessageId }
        if (idx <= 0) return

        val precedingUser = thread.messages.subList(0, idx).lastOrNull { it.role == "user" } ?: return
        val trimmedMessages = thread.messages.subList(0, idx).filterNot { it.id == precedingUser.id }
        val userIndex = thread.messages.indexOf(precedingUser)
        val priorMessages = if (userIndex >= 0) thread.messages.subList(0, userIndex) else trimmedMessages

        _uiState.update { state ->
            state.copy(
                threads = state.threads.map { t ->
                    if (t.id == thread.id) t.copy(messages = priorMessages) else t
                },
            )
        }
        sendChatMessage(prompt = precedingUser.content)
    }

    fun clearActiveChat() {
        val threadId = _uiState.value.activeThreadId
        _uiState.update { state ->
            state.copy(
                threads = state.threads.map {
                    if (it.id == threadId) it.copy(messages = emptyList(), title = "New conversation")
                    else it
                },
            )
        }
        persist()
        showToast("Conversation cleared")
    }

    fun toggleRobotVisor() {
        _uiState.update { it.copy(robotVisorOpen = !it.robotVisorOpen) }
    }

    fun setRobotAgent(agent: String) {
        _uiState.update { it.copy(robotAgent = agent) }
        showToast("Switched to $agent")
    }

    fun setRobotListening(active: Boolean) {
        _uiState.update { it.copy(robotIsListening = active) }
    }

    fun setRobotSpeaking(active: Boolean) {
        _uiState.update { it.copy(robotIsSpeaking = active) }
    }

    fun toggleArticleSaved(articleId: String) {
        _uiState.update { state ->
            state.copy(
                articles = state.articles.map {
                    if (it.id == articleId) it.copy(saved = !it.saved) else it
                },
            )
        }
        persist()
    }

    fun addRecentSearch(query: String) {
        val clean = query.trim()
        if (clean.isEmpty()) return
        _uiState.update { state ->
            val updated = (listOf(clean) + state.recentSearches.filterNot { it.equals(clean, true) })
                .take(5)
            state.copy(recentSearches = updated)
        }
        persist()
    }

    fun createFolder(name: String) {
        val clean = name.trim()
        if (clean.isEmpty()) return
        val folder = LibraryFolder(id = "f-${UUID.randomUUID().toString().take(6)}", name = clean)
        _uiState.update { it.copy(folders = it.folders + folder) }
        persist()
        showToast("Created folder $clean")
    }

    fun addFile(
        file: LibraryFile,
        fullTextForRag: String? = null,
        rawBytesForUpload: ByteArray? = null,
        mimeType: String? = null,
    ) {
        _uiState.update { it.copy(files = listOf(file) + it.files) }
        persist()
        showToast("Added ${file.name}")

        val indexText = (fullTextForRag ?: file.previewText).trim()
        val isBinaryDoc = file.type.lowercase() in setOf("pdf", "docx")
        viewModelScope.launch {
            if (isBinaryDoc && rawBytesForUpload != null) {
                api.uploadVectorDocument(
                    filename = file.name,
                    mimeType = mimeType ?: "application/octet-stream",
                    bytes = rawBytesForUpload,
                    documentId = file.id,
                ).onSuccess { chunks ->
                    showToast("Indexed ${file.name} ($chunks parts)")
                }.onFailure { err ->
                    showToast(err.message ?: "Saved to device library")
                }
            } else if (indexText.isNotBlank()) {
                api.ingestDocument(
                    id = file.id,
                    title = file.name,
                    text = indexText,
                    sourceType = "upload",
                ).onFailure {
                    showToast("Saved to device library")
                }
            }
        }
    }

    fun importUrlToLibrary(rawUrl: String, onSuccess: () -> Unit = {}) {
        val clean = rawUrl.trim()
        if (clean.isEmpty() || _uiState.value.isScrapingUrl) return
        _uiState.update { it.copy(isScrapingUrl = true) }
        viewModelScope.launch {
            api.scrapeUrl(clean)
                .onSuccess { scraped ->
                    val safeName = scraped.title
                        .replace(Regex("[^\\p{L}\\p{N}_\\- ]+"), "")
                        .trim()
                        .take(48)
                        .ifEmpty { "web_article" } + ".txt"
                    val sizeKb = (scraped.text.toByteArray().size / 1024).coerceAtLeast(1)
                    val record = LibraryFile(
                        id = scraped.indexedDoc.id,
                        name = safeName,
                        type = "TXT",
                        size = "$sizeKb KB",
                        date = todayShort(),
                        order = 0,
                        category = DocCategory.DOCUMENTS,
                        source = "Uploaded",
                        previewText = "${scraped.url}\n\n${scraped.text}",
                    )
                    _uiState.update {
                        it.copy(
                            files = listOf(record) + it.files,
                            isScrapingUrl = false,
                        )
                    }
                    persist()
                    showToast("Scraped & indexed ${scraped.indexedDoc.chunkCount} chunks")
                    onSuccess()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isScrapingUrl = false) }
                    showToast(err.message ?: "Unable to scrape that URL")
                }
        }
    }

    fun renameFile(fileId: String, newName: String) {
        val clean = newName.trim()
        if (clean.isEmpty()) return
        _uiState.update { state ->
            state.copy(files = state.files.map { if (it.id == fileId) it.copy(name = clean) else it })
        }
        persist()
        showToast("Renamed file")
    }

    fun moveFileToFolder(fileId: String, folderId: String?) {
        _uiState.update { state ->
            state.copy(files = state.files.map { if (it.id == fileId) it.copy(folderId = folderId) else it })
        }
        persist()
        showToast("Moved file")
    }

    fun deleteFile(fileId: String) {
        _uiState.update { state ->
            state.copy(files = state.files.filterNot { it.id == fileId })
        }
        persist()
        viewModelScope.launch {
            api.deleteDocument(fileId)
        }
        showToast("File deleted")
    }

    fun askZivAboutFile(file: LibraryFile) {
        sendFromHomeOrExplore(
            prompt = "Summarize and highlight key takeaways from ${file.name}.",
            attachment = AttachmentItem(
                id = file.id,
                name = file.name,
                mimeType = "text/plain",
                sizeLabel = file.size,
                isImage = false,
                textContent = file.previewText,
            ),
        )
    }

    fun updateSettings(transform: (AppSettings) -> AppSettings) {
        _uiState.update { it.copy(settings = transform(it.settings)) }
        persist()
    }

    fun cycleLanguage() {
        updateSettings { s ->
            val next = when (s.preferredLanguage) {
                "English" -> "தமிழ் (Tamil)"
                "தமிழ் (Tamil)" -> "English + தமிழ்"
                else -> "English"
            }
            s.copy(preferredLanguage = next)
        }
        val activeLang = _uiState.value.settings.preferredLanguage
        val apiLang = when (activeLang) {
            "தமிழ் (Tamil)" -> "TA"
            "English" -> "EN"
            else -> null
        }
        refreshExploreArticles(lang = apiLang)
        showToast("Language: $activeLang")
    }

    fun updateProfile(name: String, email: String) {
        _uiState.update { state ->
            state.copy(
                profile = state.profile.copy(
                    name = name.trim().ifBlank { state.profile.name },
                    email = email.trim().ifBlank { state.profile.email },
                ),
            )
        }
        persist()
        showToast("Profile updated")
    }

    fun updateProfileAvatar(base64: String?) {
        _uiState.update { state ->
            state.copy(profile = state.profile.copy(avatarBase64 = base64))
        }
        persist()
        showToast(if (base64.isNullOrBlank()) "Profile photo removed" else "Profile photo updated")
    }

    fun clearAuthFeedback() {
        _uiState.update { it.copy(authError = null, authInfo = null) }
    }

    fun signInWithEmail(email: String, password: String) {
        val cleanEmail = email.trim()
        if (!cleanEmail.contains("@")) {
            _uiState.update { it.copy(authError = "Enter a valid email address") }
            return
        }
        if (password.length < 6) {
            _uiState.update { it.copy(authError = "Password must be at least 6 characters") }
            return
        }
        _uiState.update { it.copy(isAuthSubmitting = true, authError = null, authInfo = null) }
        viewModelScope.launch {
            auth.signIn(cleanEmail, password)
                .onSuccess { res ->
                    _uiState.update { state ->
                        state.copy(
                            isAuthenticated = true,
                            authToken = res.accessToken,
                            isAuthSubmitting = false,
                            authError = null,
                            profile = state.profile.copy(
                                name = state.profile.name.ifBlank { res.name },
                                email = res.email,
                            ),
                        )
                    }
                    persist()
                    syncCloudWorkspace(silent = true)
                    showToast("Signed in as ${res.email}")
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isAuthSubmitting = false,
                            authError = err.message ?: "Unable to sign in",
                        )
                    }
                }
        }
    }

    fun signUpWithEmail(name: String, email: String, password: String) {
        val cleanEmail = email.trim()
        if (!cleanEmail.contains("@")) {
            _uiState.update { it.copy(authError = "Enter a valid email address") }
            return
        }
        if (password.length < 6) {
            _uiState.update { it.copy(authError = "Password must be at least 6 characters") }
            return
        }
        _uiState.update { it.copy(isAuthSubmitting = true, authError = null, authInfo = null) }
        viewModelScope.launch {
            auth.signUp(name, cleanEmail, password)
                .onSuccess { res ->
                    if (res.needsConfirmation || res.accessToken.isNullOrBlank()) {
                        _uiState.update {
                            it.copy(
                                isAuthSubmitting = false,
                                authInfo = "Account created! Please confirm your email, then sign in.",
                            )
                        }
                    } else {
                        _uiState.update { state ->
                            state.copy(
                                isAuthenticated = true,
                                authToken = res.accessToken,
                                isAuthSubmitting = false,
                                profile = state.profile.copy(
                                    name = res.name,
                                    email = res.email,
                                ),
                            )
                        }
                        persist()
                        showToast("Account created & signed in")
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isAuthSubmitting = false,
                            authError = err.message ?: "Unable to create account",
                        )
                    }
                }
        }
    }

    fun signOut() {
        val token = _uiState.value.authToken
        viewModelScope.launch {
            auth.signOut(token)
        }
        _uiState.update { state ->
            state.copy(
                isAuthenticated = false,
                authToken = null,
                activeScreen = AppScreen.HOME,
                authError = null,
                authInfo = null,
            )
        }
        persist()
        showToast("Signed out")
    }

    fun removeDevice(deviceId: String) {
        _uiState.update { state ->
            state.copy(devices = state.devices.filterNot { it.id == deviceId && !it.isCurrent })
        }
        persist()
        showToast("Signed out device")
    }

    fun clearAllHistory() {
        val newId = "thread-${UUID.randomUUID().toString().take(8)}"
        val blank = ChatThread(newId, "New conversation", emptyList(), todayShort())
        _uiState.update { state ->
            state.copy(threads = listOf(blank), activeThreadId = newId)
        }
        persist()
        showToast("All chat history cleared")
    }

    fun addSavedMemory(fact: String) {
        val clean = fact.trim()
        if (clean.isEmpty()) return
        updateSettings { s ->
            if (s.savedMemories.any { it.equals(clean, ignoreCase = true) }) s
            else s.copy(savedMemories = listOf(clean) + s.savedMemories)
        }
        if (cloud.isConfigured) {
            val email = _uiState.value.profile.email.trim().lowercase()
            val noteId = "mem-${UUID.randomUUID().toString().take(8)}"
            viewModelScope.launch {
                cloud.upsertWorkspaceItem(
                    CloudWorkspaceItemDto(
                        id = noteId,
                        ownerEmail = email,
                        title = clean.take(48),
                        content = clean,
                        category = "memory",
                    ),
                )
            }
        }
        showToast("Preference saved")
    }

    fun removeSavedMemory(fact: String) {
        updateSettings { s ->
            s.copy(savedMemories = s.savedMemories.filterNot { it == fact })
        }
        showToast("Removed saved preference")
    }

    fun buildAccountExportText(): String {
        val s = _uiState.value
        val sb = StringBuilder()
        sb.appendLine("Ziv Think Account Export")
        sb.appendLine("========================")
        sb.appendLine("Name: ${s.profile.name}")
        sb.appendLine("Email: ${s.profile.email}")
        sb.appendLine("Plan: ${s.profile.plan}")
        sb.appendLine("Preferred Language: ${s.settings.preferredLanguage}")
        sb.appendLine()
        sb.appendLine("Saved Preferences (${s.settings.savedMemories.size}):")
        s.settings.savedMemories.forEach { sb.appendLine("- $it") }
        sb.appendLine()
        sb.appendLine("Library Files (${s.files.size}):")
        s.files.forEach { sb.appendLine("- ${it.name} (${it.type}, ${it.size})") }
        sb.appendLine()
        sb.appendLine("Conversations (${s.threads.size}):")
        s.threads.forEach { t ->
            sb.appendLine("## ${t.title} (${t.updatedAt})")
            t.messages.forEach { m ->
                sb.appendLine("[${m.role}] ${m.content}")
            }
            sb.appendLine()
        }
        return sb.toString()
    }

    fun signOutAndResetSession(newName: String? = null, newEmail: String? = null) {
        _uiState.update { state ->
            state.copy(
                profile = state.profile.copy(
                    name = newName?.trim()?.ifBlank { null } ?: state.profile.name,
                    email = newEmail?.trim()?.ifBlank { null } ?: state.profile.email,
                ),
                devices = state.devices.filter { it.isCurrent },
            )
        }
        persist()
        showToast(if (!newEmail.isNullOrBlank()) "Signed in as ${newEmail.trim()}" else "Signed out of other sessions")
    }

    fun openAuthView(open: Boolean) {
        _uiState.update { it.copy(authModeOpen = open) }
    }

    companion object {
        fun nowTime(): String = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
        fun todayShort(): String = SimpleDateFormat("MMM d", Locale.getDefault()).format(Date())
    }
}
