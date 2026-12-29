package com.zivthink.app.data.remote

import com.zivthink.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

data class AuthResult(
    val accessToken: String?,
    val email: String,
    val name: String,
    val needsConfirmation: Boolean = false,
)

class AuthClient(
    private val authBaseUrl: String = BuildConfig.SUPABASE_URL.trim().trimEnd('/'),
    private val apiKey: String = BuildConfig.SUPABASE_KEY.trim(),
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    val isConfigured: Boolean = authBaseUrl.isNotBlank() && apiKey.isNotBlank()

    suspend fun signIn(email: String, password: String): Result<AuthResult> = withContext(Dispatchers.IO) {
        if (!isConfigured) {
            return@withContext Result.failure(IllegalStateException("Authentication service is not configured"))
        }
        runCatching {
            val payload = buildJsonObject {
                put("email", email.trim())
                put("password", password)
            }.toString().toRequestBody("application/json".toMediaType())

            val req = Request.Builder()
                .url("$authBaseUrl/auth/v1/token?grant_type=password")
                .header("apikey", apiKey)
                .post(payload)
                .build()

            client.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val obj = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull()
                if (!res.isSuccessful) {
                    val err = obj?.get("error_description")?.jsonPrimitive?.content
                        ?: obj?.get("msg")?.jsonPrimitive?.content
                        ?: obj?.get("error")?.jsonPrimitive?.content
                        ?: "Invalid email or password"
                    if (res.code == 429 || err.contains("rate limit", ignoreCase = true)) {
                        error("Too many login attempts. Please wait a minute and try again.")
                    }
                    error(err)
                }
                val token = obj?.get("access_token")?.jsonPrimitive?.content
                    ?: error("Missing session token")
                val userObj = obj["user"]?.jsonObject
                val resolvedEmail = userObj?.get("email")?.jsonPrimitive?.content ?: email.trim()
                val metaName = userObj?.get("user_metadata")?.jsonObject?.get("full_name")?.jsonPrimitive?.content
                val resolvedName = metaName?.takeIf { it.isNotBlank() } ?: resolvedEmail.substringBefore('@')
                AuthResult(accessToken = token, email = resolvedEmail, name = resolvedName)
            }
        }
    }

    suspend fun signUp(name: String, email: String, password: String): Result<AuthResult> = withContext(Dispatchers.IO) {
        if (!isConfigured) {
            return@withContext Result.failure(IllegalStateException("Authentication service is not configured"))
        }
        runCatching {
            val cleanEmail = email.trim()
            val cleanName = name.trim().ifBlank { cleanEmail.substringBefore('@') }
            val payload = buildJsonObject {
                put("email", cleanEmail)
                put("password", password)
                put("data", buildJsonObject { put("full_name", cleanName) })
            }.toString().toRequestBody("application/json".toMediaType())

            val req = Request.Builder()
                .url("$authBaseUrl/auth/v1/signup")
                .header("apikey", apiKey)
                .post(payload)
                .build()

            client.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val obj = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull()
                if (!res.isSuccessful) {
                    val err = obj?.get("error_description")?.jsonPrimitive?.content
                        ?: obj?.get("msg")?.jsonPrimitive?.content
                        ?: obj?.get("error")?.jsonPrimitive?.content
                        ?: "Unable to create account"
                    if (res.code == 429 || err.contains("rate limit", ignoreCase = true)) {
                        error("Email signup rate limit reached. Try Sign in if your account exists, or turn off Confirm Email in Auth settings.")
                    }
                    error(err)
                }
                val token = obj?.get("access_token")?.jsonPrimitive?.content
                AuthResult(
                    accessToken = token,
                    email = cleanEmail,
                    name = cleanName,
                    needsConfirmation = token.isNullOrBlank(),
                )
            }
        }
    }

    suspend fun signOut(accessToken: String?) = withContext(Dispatchers.IO) {
        if (!isConfigured || accessToken.isNullOrBlank()) return@withContext
        runCatching {
            val req = Request.Builder()
                .url("$authBaseUrl/auth/v1/logout")
                .header("apikey", apiKey)
                .header("Authorization", "Bearer $accessToken")
                .post("".toRequestBody(null))
                .build()
            client.newCall(req).execute().close()
        }
    }
}
