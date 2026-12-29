package com.zivthink.app.data.local

import com.zivthink.app.data.model.*

object SeedData {
    val defaultProfile = UserProfile(
        name = "",
        email = "",
        plan = "Member",
        avatarBase64 = null,
    )

    val initialDevices = listOf(
        DeviceSession(
            id = "dev-1",
            name = "This Android Device",
            location = "Current session",
            lastActive = "Active now",
            isCurrent = true,
        ),
    )

    val toolOptions = listOf(
        ToolOption("searchWeb", "Search", "Search the web"),
        ToolOption("writeCode", "Write", "Write or code"),
        ToolOption("deepResearch", "Deep Search", "Run deep research"),
        ToolOption("thinkLonger", "Think", "Think for longer"),
    )

    val robotAgents = listOf(
        "ZIV General" to "ZIV General Assistant",
        "Deep Research Agent" to "Deep Research Agent",
        "Code Copilot" to "Code Copilot",
        "Tamil Voice Concierge" to "Tamil Voice Concierge",
        "Document Summarizer" to "Document Summarizer",
    )

    val feedbackReasons = listOf(
        "Not factually correct",
        "Didn't follow instructions",
        "Too verbose",
        "Incomplete",
        "Other",
    )

    val initialFolders: List<LibraryFolder> = emptyList()
    val initialFiles: List<LibraryFile> = emptyList()
    val initialArticles: List<ExploreArticle> = emptyList()
    val initialThreads: List<ChatThread> = emptyList()

    fun defaultState(): PersistedAppState = PersistedAppState(
        profile = defaultProfile,
        devices = initialDevices,
        settings = AppSettings(),
        threads = initialThreads,
        folders = initialFolders,
        files = initialFiles,
        articles = initialArticles,
        recentSearches = emptyList(),
        isAuthenticated = false,
        authToken = null,
    )
}
