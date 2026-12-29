package com.zivthink.app.data.local

import android.content.Context
import com.zivthink.app.data.model.PersistedAppState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class PreferencesStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    fun load(): PersistedAppState {
        val raw = prefs.getString(KEY_STATE, null) ?: return SeedData.defaultState()
        val loaded = runCatching {
            json.decodeFromString<PersistedAppState>(raw)
        }.getOrElse {
            SeedData.defaultState()
        }
        if (!loaded.isAuthenticated && loaded.profile.email == "arjun.k@zivthink.ai") {
            return SeedData.defaultState()
        }
        // Clear any stale in-flight streaming indicators left over if the app was killed mid-stream
        val cleanedThreads = loaded.threads.map { thread ->
            thread.copy(
                messages = thread.messages.map { msg ->
                    if (msg.isStreaming) {
                        msg.copy(
                            isStreaming = false,
                            content = msg.content.ifBlank { "Response interrupted. Tap regenerate to retry." },
                        )
                    } else msg
                },
            )
        }
        return loaded.copy(threads = cleanedThreads)
    }

    fun save(state: PersistedAppState) {
        val encoded = runCatching { json.encodeToString(state) }.getOrNull() ?: return
        prefs.edit().putString(KEY_STATE, encoded).apply()
    }

    suspend fun saveAsync(state: PersistedAppState) = withContext(Dispatchers.IO) {
        save(state)
    }

    companion object {
        private const val PREFS_NAME = "ziv_think_store"
        private const val KEY_STATE = "app_state_v1"
    }
}
