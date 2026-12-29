package com.zivthink.app.ui.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.ui.theme.LocalZivColors

@Composable
fun RobotMascotCanvas(
    visorOpen: Boolean,
    isSpeaking: Boolean,
    isListening: Boolean,
    onToggleVisor: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalZivColors.current
    val textMeasurer = rememberTextMeasurer()

    val infinite = rememberInfiniteTransition(label = "robot")
    val breatheY by infinite.animateFloat(
        initialValue = 0f,
        targetValue = -8f,
        animationSpec = infiniteRepeatable(
            animation = tween(2200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "breathe",
    )
    val waveAngle by infinite.animateFloat(
        initialValue = -6f,
        targetValue = 16f,
        animationSpec = infiniteRepeatable(
            animation = tween(1600, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "wave",
    )
    val eyeScaleY by infinite.animateFloat(
        initialValue = 1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = keyframes {
                durationMillis = 4200
                1f at 0
                1f at 3800
                0.12f at 3960
                1f at 4120
            },
        ),
        label = "blink",
    )
    val visorLift by animateFloatAsState(
        targetValue = if (visorOpen) -52f else 0f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "visor",
    )

    val shellColor = colors.surfaceMuted
    val shellBorder = colors.borderSubtle
    val screenColor = Color(0xFF0F172A)
    val eyeColor = when {
        isListening -> Color(0xFF38BDF8)
        isSpeaking -> Color(0xFF34D399)
        else -> Color(0xFFFBBF24)
    }

    Canvas(
        modifier = modifier
            .size(210.dp)
            .semantics {
                contentDescription = if (visorOpen) "Close ZIV robot visor" else "Open ZIV robot visor"
                role = Role.Button
            }
            .clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
                onClick = onToggleVisor,
            ),
    ) {
        val w = size.width
        val h = size.height
        val cx = w / 2f

        // Ground shadow
        drawOval(
            color = Color.Black.copy(alpha = 0.08f),
            topLeft = Offset(cx - w * 0.24f, h * 0.87f),
            size = Size(w * 0.48f, h * 0.06f),
        )

        val bodyTop = h * 0.56f + breatheY
        val headTop = h * 0.16f + breatheY

        // Antenna
        drawLine(
            color = shellBorder,
            start = Offset(cx, headTop - h * 0.07f),
            end = Offset(cx, headTop),
            strokeWidth = 6f,
        )
        drawCircle(
            color = colors.accent,
            radius = 9f,
            center = Offset(cx, headTop - h * 0.08f),
        )

        // Left arm
        drawRoundRect(
            color = shellColor,
            topLeft = Offset(cx - w * 0.29f, bodyTop + 10f),
            size = Size(w * 0.09f, h * 0.19f),
            cornerRadius = CornerRadius(24f, 24f),
        )

        // Right waving arm
        rotate(
            degrees = -waveAngle,
            pivot = Offset(cx + w * 0.24f, bodyTop + 18f),
        ) {
            drawRoundRect(
                color = shellColor,
                topLeft = Offset(cx + w * 0.20f, bodyTop + 10f),
                size = Size(w * 0.09f, h * 0.19f),
                cornerRadius = CornerRadius(24f, 24f),
            )
        }

        // Torso
        drawRoundRect(
            color = shellColor,
            topLeft = Offset(cx - w * 0.20f, bodyTop),
            size = Size(w * 0.40f, h * 0.25f),
            cornerRadius = CornerRadius(42f, 42f),
        )
        drawCircle(
            color = colors.accent.copy(alpha = 0.85f),
            radius = 12f,
            center = Offset(cx, bodyTop + h * 0.11f),
        )

        // Head base
        val headWidth = w * 0.56f
        val headHeight = h * 0.36f
        val headLeft = cx - headWidth / 2f
        drawRoundRect(
            color = shellColor,
            topLeft = Offset(headLeft, headTop),
            size = Size(headWidth, headHeight),
            cornerRadius = CornerRadius(52f, 52f),
        )

        // Inner screen (revealed when visor lifts)
        val visorLeft = headLeft + headWidth * 0.10f
        val visorTop = headTop + headHeight * 0.18f
        val visorWidth = headWidth * 0.80f
        val visorHeight = headHeight * 0.64f
        drawRoundRect(
            color = screenColor,
            topLeft = Offset(visorLeft, visorTop),
            size = Size(visorWidth, visorHeight),
            cornerRadius = CornerRadius(32f, 32f),
        )

        if (visorOpen) {
            val layout = textMeasurer.measure(
                text = "ZIV\nASSISTANT",
                style = TextStyle(
                    color = Color(0xFF38BDF8),
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                ),
            )
            drawText(
                textLayoutResult = layout,
                topLeft = Offset(
                    cx - layout.size.width / 2f,
                    visorTop + (visorHeight - layout.size.height) / 2f,
                ),
            )
        }

        // Liftable faceplate visor with capsule eyes
        val eyeY = visorTop + visorHeight * 0.5f + visorLift
        drawRoundRect(
            color = Color(0xFF1E293B),
            topLeft = Offset(visorLeft, visorTop + visorLift),
            size = Size(visorWidth, visorHeight),
            cornerRadius = CornerRadius(32f, 32f),
        )

        val eyeW = visorWidth * 0.17f
        val eyeH = (visorHeight * 0.34f) * eyeScaleY
        drawRoundRect(
            color = eyeColor,
            topLeft = Offset(cx - visorWidth * 0.27f, eyeY - eyeH / 2f),
            size = Size(eyeW, eyeH),
            cornerRadius = CornerRadius(eyeW, eyeW),
        )
        drawRoundRect(
            color = eyeColor,
            topLeft = Offset(cx + visorWidth * 0.10f, eyeY - eyeH / 2f),
            size = Size(eyeW, eyeH),
            cornerRadius = CornerRadius(eyeW, eyeW),
        )
    }
}
