package com.zivthink.app.data.remote

import com.zivthink.app.BuildConfig
import com.zivthink.app.data.model.CloudDocumentDto
import com.zivthink.app.data.model.CloudWorkspaceItemDto
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Order
import io.ktor.client.engine.okhttp.OkHttp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Cloud persistence & workspace sync client backed by supabase-kt (Postgrest).
 * Safely degrades when cloud keys are not configured in BuildConfig.
 */
class CloudSyncClient(
    private val cloudUrl: String = BuildConfig.SUPABASE_URL.trim().trimEnd('/'),
    private val cloudKey: String = BuildConfig.SUPABASE_KEY.trim(),
) {
    val isConfigured: Boolean = cloudUrl.isNotBlank() && cloudKey.isNotBlank()

    private val client: SupabaseClient? by lazy {
        if (!isConfigured) {
            null
        } else {
            createSupabaseClient(
                supabaseUrl = cloudUrl,
                supabaseKey = cloudKey,
            ) {
                install(Postgrest)
                httpEngine = OkHttp.create()
            }
        }
    }

    suspend fun checkCloudConnection(): Boolean = withContext(Dispatchers.IO) {
        val active = client ?: return@withContext false
        runCatching {
            active.from("ziv_documents")
                .select {
                    limit(1)
                }
            true
        }.getOrDefault(false)
    }

    suspend fun fetchCloudDocuments(limit: Int = 50): Result<List<CloudDocumentDto>> =
        withContext(Dispatchers.IO) {
            val active = client ?: return@withContext Result.failure(
                IllegalStateException("Cloud workspace sync is not configured"),
            )
            runCatching {
                active.from("ziv_documents")
                    .select {
                        order("updated_at", Order.DESCENDING)
                        limit(limit.toLong())
                    }
                    .decodeList<CloudDocumentDto>()
            }
        }

    suspend fun fetchWorkspaceItems(
        ownerEmail: String,
        limit: Int = 50,
    ): Result<List<CloudWorkspaceItemDto>> = withContext(Dispatchers.IO) {
        val active = client ?: return@withContext Result.failure(
            IllegalStateException("Cloud workspace sync is not configured"),
        )
        runCatching {
            active.from("ziv_workspace_items")
                .select {
                    filter {
                        eq("owner_email", ownerEmail.trim().lowercase())
                    }
                    order("updated_at", Order.DESCENDING)
                    limit(limit.toLong())
                }
                .decodeList<CloudWorkspaceItemDto>()
        }
    }

    suspend fun upsertWorkspaceItem(item: CloudWorkspaceItemDto): Result<Unit> =
        withContext(Dispatchers.IO) {
            val active = client ?: return@withContext Result.failure(
                IllegalStateException("Cloud workspace sync is not configured"),
            )
            runCatching {
                active.from("ziv_workspace_items").upsert(item)
                Unit
            }
        }

    suspend fun deleteWorkspaceItem(id: String): Result<Unit> = withContext(Dispatchers.IO) {
        val active = client ?: return@withContext Result.failure(
            IllegalStateException("Cloud workspace sync is not configured"),
        )
        runCatching {
            active.from("ziv_workspace_items").delete {
                filter {
                    eq("id", id)
                }
            }
            Unit
        }
    }
}
