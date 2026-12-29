package com.zivthink.app.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class AppScreen {
    HOME,
    CHAT,
    ROBOT,
    EXPLORE,
    LIBRARY,
    SETTINGS,
}

@Serializable
enum class AccentColorName(val label: String, val hex: Long) {
    BLUE("Blue", 0xFF2563EB),
    BLACK("Black", 0xFF0F172A),
    EMERALD("Emerald", 0xFF16A34A),
    VIOLET("Violet", 0xFF7C3AED),
    AMBER("Amber", 0xFFD97706),
    ROSE("Rose", 0xFFE11D48),
}

@Serializable
enum class ThemeMode {
    LIGHT,
    DARK,
}

@Serializable
data class ToolOption(
    val id: String,
    val shortName: String,
    val label: String,
    val badge: String? = null,
)

@Serializable
data class AttachmentItem(
    val id: String,
    val name: String,
    val mimeType: String,
    val sizeLabel: String,
    val isImage: Boolean,
    val base64Data: String? = null,
    val textContent: String? = null,
)

@Serializable
data class ThinkingStep(
    val id: String,
    val kind: String, // "thought" | "file" | "search"
    val label: String,
    val detail: String? = null,
    val duration: String? = null,
    val targetFileName: String? = null,
)

@Serializable
data class ChatMessage(
    val id: String,
    val role: String, // "user" | "assistant"
    val content: String,
    val tool: String? = null,
    val attachmentName: String? = null,
    val thinkingDurationSec: Double? = null,
    val thinkingSteps: List<ThinkingStep> = emptyList(),
    val isStreaming: Boolean = false,
    val isError: Boolean = false,
    val feedback: String? = null, // "up" | "down" | null
    val timestamp: String,
)

@Serializable
data class ChatThread(
    val id: String,
    val title: String,
    val messages: List<ChatMessage>,
    val updatedAt: String,
)

@Serializable
data class LibraryFolder(
    val id: String,
    val name: String,
)

@Serializable
enum class DocCategory(val label: String) {
    DOCUMENTS("Documents"),
    IMAGES("Images"),
    AI_GENERATED("AI Generated"),
    REPORTS("Reports"),
}

@Serializable
data class LibraryFile(
    val id: String,
    val name: String,
    val type: String,
    val size: String,
    val date: String,
    val order: Int,
    val category: DocCategory,
    val source: String,
    val folderId: String? = null,
    val pages: Int? = null,
    val previewText: String,
)

@Serializable
data class ExploreArticle(
    val id: String,
    val title: String,
    val summary: String,
    val category: String,
    val lang: String,
    val date: String,
    val saved: Boolean = false,
    @SerialName("prompt_query") val promptQuery: String,
)

@Serializable
data class UserProfile(
    val name: String,
    val email: String,
    val plan: String,
    val avatarBase64: String? = null,
)

@Serializable
data class DeviceSession(
    val id: String,
    val name: String,
    val location: String,
    val lastActive: String,
    val isCurrent: Boolean,
)

@Serializable
data class AppSettings(
    val personality: String = "Balanced",
    val responseLength: String = "Standard",
    val preferredLanguage: String = "English + தமிழ்",
    val autoDetectTamil: Boolean = true,
    val customAbout: String = "Product builder exploring bilingual AI workflows.",
    val customStyle: String = "Keep answers concise, structured, and easy to scan.",
    val defaultModel: String = "Ziv-4o (Fast)",
    val computeRouting: String = "Cloud (Recommended)",
    val autoFallback: Boolean = true,
    val temperature: Float = 0.7f,
    val maxTokens: Int = 4096,
    val autonomousPlanning: Boolean = true,
    val requireApproval: Boolean = true,
    val backgroundExecution: Boolean = false,
    val maxAgentSteps: Int = 10,
    val stepTimeout: String = "30 seconds",
    val referenceMemories: Boolean = true,
    val documentRag: Boolean = true,
    val temporaryChatDefault: Boolean = false,
    val savedMemories: List<String> = listOf(
        "Prefers clear, structured explanations in English and தமிழ்.",
        "Focuses on mobile productivity, research notes, and clean writing.",
    ),
    val theme: ThemeMode = ThemeMode.LIGHT,
    val accent: AccentColorName = AccentColorName.BLACK,
    val messageDensity: String = "Comfortable",
    val monospaceCode: Boolean = true,
    val assistantVoice: String = "Aria (Warm EN/தமிழ்)",
    val speechSpeed: Float = 1.0f,
    val handsFreeVoice: Boolean = true,
    val readRepliesAloud: Boolean = false,
    val toolWebSearch: Boolean = true,
    val toolPythonSandbox: Boolean = true,
    val toolPdfOcr: Boolean = true,
    val toolMcpBridge: Boolean = false,
    val notifyTaskDone: Boolean = true,
    val notifyApproval: Boolean = true,
    val notifyProductUpdates: Boolean = false,
    val biometricLogin: Boolean = true,
    val improveModel: Boolean = false,
    val chatRetention: String = "Keep forever",
)

@Serializable
data class PersistedAppState(
    val profile: UserProfile,
    val devices: List<DeviceSession>,
    val settings: AppSettings,
    val threads: List<ChatThread>,
    val folders: List<LibraryFolder>,
    val files: List<LibraryFile>,
    val articles: List<ExploreArticle>,
    val recentSearches: List<String> = emptyList(),
    val isAuthenticated: Boolean = false,
    val authToken: String? = null,
)

// API payloads
@Serializable
data class HistoryMessageDto(
    val role: String,
    val content: String,
)

@Serializable
data class AttachmentDto(
    val name: String,
    @SerialName("mime_type") val mimeType: String,
    val data: String? = null,
    @SerialName("text_content") val textContent: String? = null,
)

@Serializable
data class ChatStreamRequestDto(
    val message: String,
    val history: List<HistoryMessageDto> = emptyList(),
    val tool: String? = null,
    val agent: String? = null,
    val personality: String? = null,
    @SerialName("response_length") val responseLength: String? = null,
    val language: String? = null,
    @SerialName("custom_about") val customAbout: String? = null,
    @SerialName("custom_style") val customStyle: String? = null,
    val attachment: AttachmentDto? = null,
    @SerialName("voice_mode") val voiceMode: Boolean = false,
    val provider: String = "auto",
    @SerialName("document_rag") val documentRag: Boolean = true,
)

@Serializable
data class RagStepDto(
    val kind: String = "search",
    val label: String = "",
    val detail: String? = null,
    val duration: String? = null,
    val targetFileName: String? = null,
)

@Serializable
data class IndexedDocDto(
    val id: String,
    val title: String,
    val sourceType: String,
    val url: String? = null,
    val chunkCount: Int = 0,
    val preview: String = "",
)

@Serializable
data class ScrapeResponseDto(
    val url: String,
    val title: String,
    val text: String,
    val indexedDoc: IndexedDocDto,
)

sealed interface StreamEvent {
    data class TextDelta(val delta: String) : StreamEvent
    data class ThoughtDelta(val delta: String) : StreamEvent
    data class RagSteps(val steps: List<ThinkingStep>) : StreamEvent
    data class Done(val durationSec: Double, val thoughtSummary: String?) : StreamEvent
    data class Error(val message: String) : StreamEvent
}

@Serializable
data class CloudDocumentDto(
    @SerialName("document_id") val documentId: String,
    val title: String,
    @SerialName("source_type") val sourceType: String = "upload",
    @SerialName("source_url") val sourceUrl: String? = null,
    @SerialName("chunk_count") val chunkCount: Int = 0,
    val preview: String = "",
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null,
)

@Serializable
data class CloudWorkspaceItemDto(
    val id: String,
    @SerialName("owner_email") val ownerEmail: String,
    val title: String,
    val content: String = "",
    val category: String = "note",
    @SerialName("updated_at") val updatedAt: String? = null,
)
