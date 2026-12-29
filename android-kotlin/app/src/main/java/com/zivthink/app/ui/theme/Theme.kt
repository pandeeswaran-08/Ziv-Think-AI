package com.zivthink.app.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.zivthink.app.data.model.AccentColorName
import com.zivthink.app.data.model.ThemeMode

@Immutable
data class ZivExtendedColors(
    val canvas: Color,
    val surface: Color,
    val surfaceMuted: Color,
    val borderSubtle: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val accent: Color,
    val accentSoft: Color,
    val onAccent: Color,
)

val LocalZivColors = staticCompositionLocalOf {
    ZivExtendedColors(
        canvas = Color(0xFFFAFAFB),
        surface = Color(0xFFFFFFFF),
        surfaceMuted = Color(0xFFF1F3F5),
        borderSubtle = Color(0xFFE2E5E9),
        textPrimary = Color(0xFF111315),
        textSecondary = Color(0xFF5F6672),
        accent = Color(0xFF111315),
        accentSoft = Color(0xFFECEEF2),
        onAccent = Color.White,
    )
}

private fun accentPalette(accent: AccentColorName, isDark: Boolean): Triple<Color, Color, Color> {
    return when (accent) {
        AccentColorName.BLUE -> if (isDark) {
            Triple(Color(0xFF60A5FA), Color(0xFF172554), Color(0xFF0F172A))
        } else {
            Triple(Color(0xFF2563EB), Color(0xFFEFF6FF), Color.White)
        }
        AccentColorName.BLACK -> if (isDark) {
            Triple(Color(0xFFF8FAFC), Color(0xFF232830), Color(0xFF111315))
        } else {
            Triple(Color(0xFF111315), Color(0xFFECEEF2), Color.White)
        }
        AccentColorName.EMERALD -> if (isDark) {
            Triple(Color(0xFF4ADE80), Color(0xFF052E16), Color(0xFF052E16))
        } else {
            Triple(Color(0xFF16A34A), Color(0xFFECFDF5), Color.White)
        }
        AccentColorName.VIOLET -> if (isDark) {
            Triple(Color(0xFFA78BFA), Color(0xFF2E1065), Color(0xFF1E1B4B))
        } else {
            Triple(Color(0xFF7C3AED), Color(0xFFF5F3FF), Color.White)
        }
        AccentColorName.AMBER -> if (isDark) {
            Triple(Color(0xFFFBBF24), Color(0xFF451A03), Color(0xFF451A03))
        } else {
            Triple(Color(0xFFD97706), Color(0xFFFFFBEB), Color.White)
        }
        AccentColorName.ROSE -> if (isDark) {
            Triple(Color(0xFFFB7185), Color(0xFF4C0519), Color(0xFF4C0519))
        } else {
            Triple(Color(0xFFE11D48), Color(0xFFFFF1F2), Color.White)
        }
    }
}

private val ZivTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.5).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
)

@Composable
fun ZivThinkTheme(
    themeMode: ThemeMode,
    accentColor: AccentColorName,
    content: @Composable () -> Unit,
) {
    val isDark = themeMode == ThemeMode.DARK
    val (accent, accentSoft, onAccent) = accentPalette(accentColor, isDark)

    val extended = if (isDark) {
        ZivExtendedColors(
            canvas = Color(0xFF0B0D10),
            surface = Color(0xFF14171C),
            surfaceMuted = Color(0xFF1E2229),
            borderSubtle = Color(0xFF2A2F38),
            textPrimary = Color(0xFFF8FAFC),
            textSecondary = Color(0xFF9BA3B0),
            accent = accent,
            accentSoft = accentSoft,
            onAccent = onAccent,
        )
    } else {
        ZivExtendedColors(
            canvas = Color(0xFFFAFAFB),
            surface = Color(0xFFFFFFFF),
            surfaceMuted = Color(0xFFF1F3F5),
            borderSubtle = Color(0xFFE2E5E9),
            textPrimary = Color(0xFF111315),
            textSecondary = Color(0xFF5F6672),
            accent = accent,
            accentSoft = accentSoft,
            onAccent = onAccent,
        )
    }

    val colorScheme: ColorScheme = if (isDark) {
        darkColorScheme(
            primary = accent,
            onPrimary = onAccent,
            primaryContainer = accentSoft,
            background = extended.canvas,
            surface = extended.surface,
            onBackground = extended.textPrimary,
            onSurface = extended.textPrimary,
            onSurfaceVariant = extended.textSecondary,
            outlineVariant = extended.borderSubtle,
        )
    } else {
        lightColorScheme(
            primary = accent,
            onPrimary = onAccent,
            primaryContainer = accentSoft,
            background = extended.canvas,
            surface = extended.surface,
            onBackground = extended.textPrimary,
            onSurface = extended.textPrimary,
            onSurfaceVariant = extended.textSecondary,
            outlineVariant = extended.borderSubtle,
        )
    }

    CompositionLocalProvider(LocalZivColors provides extended) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = ZivTypography,
            content = content,
        )
    }
}
