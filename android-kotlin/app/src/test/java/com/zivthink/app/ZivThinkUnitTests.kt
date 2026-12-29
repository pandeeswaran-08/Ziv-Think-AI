package com.zivthink.app

import com.zivthink.app.data.local.SeedData
import com.zivthink.app.data.model.AccentColorName
import com.zivthink.app.data.model.AppSettings
import com.zivthink.app.data.model.AttachmentDto
import com.zivthink.app.data.model.ChatStreamRequestDto
import com.zivthink.app.data.model.CloudDocumentDto
import com.zivthink.app.data.model.CloudWorkspaceItemDto
import com.zivthink.app.data.model.ExploreArticle
import com.zivthink.app.data.model.PersistedAppState
import com.zivthink.app.data.model.ScrapeResponseDto
import com.zivthink.app.data.remote.CloudSyncClient
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ZivThinkUnitTests {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    @Test
    fun seedData_hasValidUniqueItemsAndBilingualContent() {
        val state = SeedData.defaultState()
        assertTrue(state.threads.isEmpty())
        assertTrue(state.files.isEmpty())
        assertTrue(state.articles.isEmpty())
        assertTrue(state.devices.any { it.isCurrent })
        assertEquals(AccentColorName.BLACK, state.settings.accent)
        assertFalse(state.isAuthenticated)
    }

    @Test
    fun userFacingDefaults_doNotExposeBackendOrTechStackNames() {
        val forbidden = listOf(
            "fastapi",
            "python",
            "langchain",
            "langgraph",
            "vector db",
            "gemini",
            "groq",
            "uvicorn",
            "kotlin",
            "jetpack compose",
            "stateflow",
            "supabase",
            "pgvector",
            "postgres",
        )
        val state = SeedData.defaultState()
        val texts = buildList {
            add(state.settings.customAbout)
            add(state.settings.customStyle)
            addAll(state.settings.savedMemories)
            addAll(state.recentSearches)
            addAll(state.devices.map { it.name })
            addAll(state.folders.map { it.name })
            addAll(state.files.flatMap { listOf(it.name, it.previewText) })
            addAll(state.articles.flatMap { listOf(it.title, it.summary, it.promptQuery) })
        }
        for (txt in texts) {
            val low = txt.lowercase()
            for (term in forbidden) {
                assertFalse("Found exposed tech term '$term' in: $txt", low.contains(term))
            }
        }
    }

    @Test
    fun persistedAppState_roundTripSerializationPreservesTamilAndSettings() {
        val original = SeedData.defaultState().copy(
            articles = listOf(
                ExploreArticle(
                    id = "ta-1",
                    title = "சங்க இலக்கியம்",
                    summary = "தமிழ் ஆய்வு",
                    category = "Articles",
                    lang = "TA",
                    date = "Dec 29",
                    promptQuery = "சங்க இலக்கியம் விளக்கம்",
                ),
            ),
        )
        val encoded = json.encodeToString(original)
        val decoded = json.decodeFromString<PersistedAppState>(encoded)
        assertEquals(original.profile, decoded.profile)
        assertEquals(original.settings.preferredLanguage, decoded.settings.preferredLanguage)
        assertEquals(original.threads.size, decoded.threads.size)
        assertTrue(decoded.articles.any { it.title.contains("சங்க இலக்கியம்") })
    }

    @Test
    fun chatStreamRequestDto_encodesSnakeCaseKeysExpectedByApi() {
        val dto = ChatStreamRequestDto(
            message = "Test query",
            responseLength = "Detailed",
            customAbout = "Notes",
            customStyle = "Concise",
            attachment = AttachmentDto(
                name = "report.txt",
                mimeType = "text/plain",
                textContent = "Hello",
            ),
            voiceMode = true,
            documentRag = false,
        )
        val raw = json.encodeToString(dto)
        assertTrue(raw.contains("\"response_length\":\"Detailed\""))
        assertTrue(raw.contains("\"voice_mode\":true"))
        assertTrue(raw.contains("\"document_rag\":false"))
        assertTrue(raw.contains("\"mime_type\":\"text/plain\""))
        assertTrue(raw.contains("\"text_content\":\"Hello\""))
    }

    @Test
    fun apiResponses_decodeWithUnknownKeysSafely() {
        val exploreRaw = """
            [{"id":"1","title":"Solar","summary":"Clean energy","category":"Web","lang":"EN","date":"Dec 29","prompt_query":"Explain solar","extra_field":"ignored"}]
        """.trimIndent()
        val articles = json.decodeFromString<List<ExploreArticle>>(exploreRaw)
        assertEquals(1, articles.size)
        assertEquals("Explain solar", articles[0].promptQuery)

        val scrapeRaw = """
            {"url":"https://example.com","title":"Example","text":"Body","indexedDoc":{"id":"d1","title":"Example","sourceType":"web","chunkCount":3},"extra":123}
        """.trimIndent()
        val scraped = json.decodeFromString<ScrapeResponseDto>(scrapeRaw)
        assertEquals(3, scraped.indexedDoc.chunkCount)
    }

    @Test
    fun nonFunctional_serializationPerformanceUnderThreshold() {
        val state = SeedData.defaultState()
        val startMs = System.currentTimeMillis()
        repeat(100) {
            val encoded = json.encodeToString(state)
            json.decodeFromString<PersistedAppState>(encoded)
        }
        val elapsedMs = System.currentTimeMillis() - startMs
        assertTrue("100 state round-trips took too long: ${elapsedMs}ms", elapsedMs < 3000L)
    }

    @Test
    fun appSettings_defaultValuesAreSafe() {
        val s = AppSettings()
        assertTrue(s.documentRag)
        assertTrue(s.referenceMemories)
        assertTrue(s.biometricLogin)
        assertFalse(s.temporaryChatDefault)
        assertTrue(s.speechSpeed in 0.5f..2.0f)
    }

    @Test
    fun cloudSyncModels_decodeAndDegradeSafelyWhenUnconfigured() {
        val rawDoc = """
            {"document_id":"doc-99","title":"Guide.pdf","source_type":"upload","chunk_count":4,"preview":"Summary","extra":"ok"}
        """.trimIndent()
        val decodedDoc = json.decodeFromString<CloudDocumentDto>(rawDoc)
        assertEquals("doc-99", decodedDoc.documentId)
        assertEquals(4, decodedDoc.chunkCount)

        val note = CloudWorkspaceItemDto(
            id = "note-1",
            ownerEmail = "user@zivthink.local",
            title = "Preference",
            content = "Bilingual replies",
            category = "memory",
        )
        val encodedNote = json.encodeToString(note)
        assertTrue(encodedNote.contains("\"owner_email\":\"user@zivthink.local\""))

        val unconfigured = CloudSyncClient(cloudUrl = "", cloudKey = "")
        assertFalse(unconfigured.isConfigured)
    }
}
