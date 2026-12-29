import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

val localProps = Properties().apply {
    val lp = rootProject.file("local.properties")
    if (lp.exists()) lp.inputStream().use { load(it) }
}

android {
    namespace = "com.zivthink.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.zivthink.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "1.0.2"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        val configuredApiBaseUrl = (
            (project.findProperty("ZIV_API_BASE_URL") as? String)
                ?: localProps.getProperty("ZIV_API_BASE_URL")
                ?: "https://ziv-think-ai.onrender.com"
            ).trim().trimEnd('/').replace("\"", "\\\"")
        buildConfigField("String", "API_BASE_URL", "\"$configuredApiBaseUrl\"")
        val configuredApiKey = (
            (project.findProperty("ZIV_API_KEY") as? String)
                ?: localProps.getProperty("ZIV_API_KEY")
                ?: ""
            ).trim().replace("\"", "\\\"")
        buildConfigField("String", "API_KEY", "\"$configuredApiKey\"")

        val configuredSupabaseUrl = (
            (project.findProperty("ZIV_SUPABASE_URL") as? String)
                ?: localProps.getProperty("ZIV_SUPABASE_URL")
                ?: ""
            ).trim().trimEnd('/').replace("\"", "\\\"")
        val configuredSupabaseKey = (
            (project.findProperty("ZIV_SUPABASE_KEY") as? String)
                ?: localProps.getProperty("ZIV_SUPABASE_KEY")
                ?: ""
            ).trim().replace("\"", "\\\"")
        buildConfigField("String", "SUPABASE_URL", "\"$configuredSupabaseUrl\"")
        buildConfigField("String", "SUPABASE_KEY", "\"$configuredSupabaseKey\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Production HTTPS Render backend URL
            buildConfigField("String", "API_BASE_URL", "\"https://ziv-think-ai.onrender.com\"")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.okhttp)
    implementation(platform(libs.supabase.bom))
    implementation(libs.supabase.postgrest)
    implementation(libs.ktor.client.core)
    implementation(libs.ktor.client.okhttp)

    debugImplementation(libs.androidx.compose.ui.tooling)
    testImplementation(libs.junit)
}
