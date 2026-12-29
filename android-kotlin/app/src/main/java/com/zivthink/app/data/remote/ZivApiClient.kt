package com.zivthink.app.data.remote

import com.zivthink.app.BuildConfig
import com.zivthink.app.data.model.ChatStreamRequestDto
import com.zivthink.app.data.model.ExploreArticle
import com.zivthink.app.data.model.RagStepDto
import com.zivthink.app.data.model.ScrapeResponseDto
import com.zivthink.app.data.model.StreamEvent
import com.zivthink.app.data.model.ThinkingStep
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class ZivApiClient(
    private val baseUrl: String = BuildConfig.API_BASE_URL.trimEnd('/'),
    private val apiKey: String = BuildConfig.API_KEY.trim(),
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = false
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .addInterceptor { chain ->
            val req = if (apiKey.isNotBlank()) {
                chain.request().newBuilder()
                    .header("X-API-Key", apiKey)
                    .build()
            } else {
                chain.request()
            }
            chain.proceed(req)
        }
        .build()

    suspend fun checkHealth(): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val request = Request.Builder()
                .url("$baseUrl/api/health")
                .get()
                .build()
            client.newCall(request).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }

    suspend fun fetchExploreArticles(
        category: String? = null,
        lang: String? = null,
        query: String? = null,
    ): Result<List<ExploreArticle>> = withContext(Dispatchers.IO) {
        runCatching {
            val params = buildList {
                if (!category.isNullOrBlank() && category != "All") {
                    add("category=${URLEncoder.encode(category, "UTF-8").replace("+", "%20")}")
                }
                if (!lang.isNullOrBlank()) {
                    add("lang=${URLEncoder.encode(lang, "UTF-8").replace("+", "%20")}")
                }
                if (!query.isNullOrBlank()) {
                    add("q=${URLEncoder.encode(query, "UTF-8").replace("+", "%20")}")
                }
            }
            val url = if (params.isEmpty()) {
                "$baseUrl/api/explore"
            } else {
                "$baseUrl/api/explore?${params.joinToString("&")}"
            }
            val request = Request.Builder().url(url).get().build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    error("Explore API returned HTTP ${response.code}")
                }
                val body = response.body?.string().orEmpty()
                json.decodeFromString<List<ExploreArticle>>(body)
            }
        }
    }

    suspend fun scrapeUrl(url: String): Result<ScrapeResponseDto> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = buildJsonObject { put("url", url.trim()) }.toString()
            val request = Request.Builder()
                .url("$baseUrl/api/scrape")
                .post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            client.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val detail = runCatching {
                        json.parseToJsonElement(raw).jsonObject["detail"]?.jsonPrimitive?.content
                    }.getOrNull()
                    error(detail ?: "Scrape failed (HTTP ${response.code})")
                }
                json.decodeFromString<ScrapeResponseDto>(raw)
            }
        }
    }

    suspend fun ingestDocument(
        id: String,
        title: String,
        text: String,
        sourceType: String = "upload",
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = buildJsonObject {
                put("id", id)
                put("title", title)
                put("text", text.take(40_000))
                put("source_type", sourceType)
            }.toString()
            val request = Request.Builder()
                .url("$baseUrl/api/rag/ingest")
                .post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) error("Could not save document (HTTP ${response.code})")
            }
        }
    }

    suspend fun uploadVectorDocument(
        filename: String,
        mimeType: String,
        bytes: ByteArray,
        documentId: String,
    ): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            val mediaType = mimeType.ifBlank { "application/octet-stream" }.toMediaType()
            val body = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("document_id", documentId)
                .addFormDataPart("file", filename, bytes.toRequestBody(mediaType))
                .build()
            val request = Request.Builder()
                .url("$baseUrl/api/vector/upload")
                .post(body)
                .build()
            client.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val detail = runCatching {
                        json.parseToJsonElement(raw).jsonObject["detail"]?.jsonPrimitive?.content
                    }.getOrNull()
                    error(detail ?: "Upload failed (HTTP ${response.code})")
                }
                runCatching {
                    json.parseToJsonElement(raw).jsonObject["chunk_count"]?.jsonPrimitive?.content?.toIntOrNull()
                }.getOrNull() ?: 0
            }
        }
    }

    suspend fun deleteDocument(docId: String): Result<Boolean> = withContext(Dispatchers.IO) {
        runCatching {
            val safeId = URLEncoder.encode(docId, "UTF-8").replace("+", "%20")
            val request = Request.Builder()
                .url("$baseUrl/api/vector/delete/$safeId")
                .delete()
                .build()
            client.newCall(request).execute().use { response ->
                response.isSuccessful
            }
        }
    }

    fun streamChat(payload: ChatStreamRequestDto): Flow<StreamEvent> = callbackFlow {
        val bodyJson = json.encodeToString(payload)
        val request = Request.Builder()
            .url("$baseUrl/api/chat/stream")
            .header("Accept", "text/event-stream")
            .post(bodyJson.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        val call = client.newCall(request)
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                if (!call.isCanceled()) {
                    trySend(
                        StreamEvent.Error(
                            "Unable to reach Ziv Think right now. Check your internet connection and try again.",
                        ),
                    )
                }
                close()
            }

            override fun onResponse(call: Call, response: Response) {
                response.use { res ->
                    if (!res.isSuccessful) {
                        val errText = runCatching {
                            val raw = res.body?.string().orEmpty()
                            json.parseToJsonElement(raw).jsonObject["detail"]?.jsonPrimitive?.content
                        }.getOrNull()
                        trySend(
                            StreamEvent.Error(
                                errText ?: "Unable to complete request (${res.code}). Please try again.",
                            ),
                        )
                        close()
                        return
                    }

                    val source = res.body?.source()
                    if (source == null) {
                        trySend(StreamEvent.Error("No response received. Please try again."))
                        close()
                        return
                    }

                    var currentEvent = "message"
                    val dataBuilder = StringBuilder()

                    fun flushEvent() {
                        if (dataBuilder.isEmpty()) return
                        val rawData = dataBuilder.toString().trim()
                        dataBuilder.clear()
                        val obj = runCatching { json.parseToJsonElement(rawData).jsonObject }.getOrNull()
                            ?: return
                        when (currentEvent) {
                            "text" -> {
                                val delta = obj["delta"]?.jsonPrimitive?.content.orEmpty()
                                if (delta.isNotEmpty()) trySend(StreamEvent.TextDelta(delta))
                            }
                            "thought" -> {
                                val delta = obj["delta"]?.jsonPrimitive?.content.orEmpty()
                                if (delta.isNotEmpty()) trySend(StreamEvent.ThoughtDelta(delta))
                            }
                            "rag" -> {
                                val stepsJson = obj["steps"]?.jsonArray
                                if (stepsJson != null && stepsJson.isNotEmpty()) {
                                    val parsedSteps = stepsJson.mapIndexedNotNull { idx, elem ->
                                        runCatching {
                                            val dto = json.decodeFromString<RagStepDto>(elem.toString())
                                            ThinkingStep(
                                                id = "rag-$idx",
                                                kind = dto.kind,
                                                label = dto.label,
                                                detail = dto.detail,
                                                duration = dto.duration,
                                                targetFileName = dto.targetFileName,
                                            )
                                        }.getOrNull()
                                    }
                                    if (parsedSteps.isNotEmpty()) {
                                        trySend(StreamEvent.RagSteps(parsedSteps))
                                    }
                                }
                            }
                            "done" -> {
                                val duration = obj["durationSec"]?.jsonPrimitive?.doubleOrNull ?: 0.5
                                val summary = obj["thoughtSummary"]?.jsonPrimitive?.content
                                trySend(StreamEvent.Done(duration, summary))
                            }
                            "error" -> {
                                val msg = obj["error"]?.jsonPrimitive?.content
                                    ?: "Assistant error occurred."
                                trySend(StreamEvent.Error(msg))
                            }
                        }
                        currentEvent = "message"
                    }

                    try {
                        while (!source.exhausted() && !call.isCanceled()) {
                            val line = source.readUtf8Line() ?: break
                            when {
                                line.startsWith("event:") -> {
                                    currentEvent = line.removePrefix("event:").trim()
                                }
                                line.startsWith("data:") -> {
                                    dataBuilder.append(line.removePrefix("data:").trim())
                                }
                                line.isBlank() -> flushEvent()
                            }
                        }
                        flushEvent()
                    } catch (e: IOException) {
                        if (!call.isCanceled()) {
                            trySend(StreamEvent.Error("Stream interrupted. Please try again."))
                        }
                    } finally {
                        close()
                    }
                }
            }
        })

        awaitClose {
            call.cancel()
        }
    }
}
