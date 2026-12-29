package com.zivthink.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.ui.theme.LocalZivColors

private sealed interface MdSegment {
    data class TextBlock(val text: String) : MdSegment
    data class CodeBlock(val lang: String, val code: String) : MdSegment
}

private sealed interface MdBlock {
    data class Heading(val level: Int, val text: String) : MdBlock
    data object Hr : MdBlock
    data class Quote(val lines: List<String>) : MdBlock
    data class BulletList(val items: List<String>) : MdBlock
    data class NumberList(val items: List<Pair<String, String>>) : MdBlock
    data class Paragraph(val text: String) : MdBlock
}

@Composable
fun MarkdownResponseText(
    content: String,
    isError: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val colors = LocalZivColors.current
    val baseColor = if (isError) MaterialTheme.colorScheme.error else colors.textPrimary
    val segments = splitCodeFences(content)

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        segments.forEach { seg ->
            when (seg) {
                is MdSegment.CodeBlock -> CodeCard(lang = seg.lang, code = seg.code)
                is MdSegment.TextBlock -> {
                    val blocks = parseBlocks(seg.text)
                    blocks.forEach { blk ->
                        when (blk) {
                            is MdBlock.Hr -> HorizontalDivider(
                                color = colors.borderSubtle,
                                modifier = Modifier.padding(vertical = 2.dp),
                            )
                            is MdBlock.Heading -> {
                                val size = when (blk.level) {
                                    1 -> 17.sp
                                    2 -> 15.5.sp
                                    else -> 14.5.sp
                                }
                                Text(
                                    text = formatInline(blk.text, colors.surfaceMuted),
                                    fontSize = size,
                                    fontWeight = FontWeight.SemiBold,
                                    lineHeight = 22.sp,
                                    color = baseColor,
                                    modifier = Modifier.padding(top = 4.dp),
                                )
                            }
                            is MdBlock.Quote -> {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 2.dp),
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .width(3.dp)
                                            .heightIn(min = 20.dp)
                                            .background(colors.accent.copy(alpha = 0.6f), RoundedCornerShape(2.dp)),
                                    )
                                    Spacer(Modifier.width(10.dp))
                                    Text(
                                        text = formatInline(blk.lines.joinToString("\n"), colors.surfaceMuted),
                                        fontSize = 14.sp,
                                        lineHeight = 21.sp,
                                        color = colors.textSecondary,
                                    )
                                }
                            }
                            is MdBlock.BulletList -> {
                                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    blk.items.forEach { item ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth().padding(start = 4.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Text(
                                                text = "•",
                                                fontSize = 15.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = colors.textSecondary,
                                                modifier = Modifier.width(16.dp),
                                            )
                                            Text(
                                                text = formatInline(item, colors.surfaceMuted),
                                                fontSize = 14.5.sp,
                                                lineHeight = 22.sp,
                                                color = baseColor,
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            }
                            is MdBlock.NumberList -> {
                                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    blk.items.forEach { (num, item) ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth().padding(start = 4.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Text(
                                                text = num,
                                                fontSize = 14.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = colors.textSecondary,
                                                modifier = Modifier.widthIn(min = 22.dp),
                                            )
                                            Spacer(Modifier.width(4.dp))
                                            Text(
                                                text = formatInline(item, colors.surfaceMuted),
                                                fontSize = 14.5.sp,
                                                lineHeight = 22.sp,
                                                color = baseColor,
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            }
                            is MdBlock.Paragraph -> {
                                Text(
                                    text = formatInline(blk.text, colors.surfaceMuted),
                                    fontSize = 14.5.sp,
                                    lineHeight = 22.5.sp,
                                    color = baseColor,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CodeCard(lang: String, code: String) {
    val colors = LocalZivColors.current
    val clipboard = LocalClipboardManager.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(colors.surfaceMuted)
            .border(1.dp, colors.borderSubtle, RoundedCornerShape(12.dp)),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = lang.ifBlank { "code" }.uppercase(),
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.textSecondary,
            )
            IconButton(
                onClick = { clipboard.setText(AnnotatedString(code)) },
                modifier = Modifier.size(32.dp),
            ) {
                Icon(
                    imageVector = Icons.Outlined.ContentCopy,
                    contentDescription = "Copy code",
                    tint = colors.textSecondary,
                    modifier = Modifier.size(15.dp),
                )
            }
        }
        HorizontalDivider(color = colors.borderSubtle)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(12.dp),
        ) {
            Text(
                text = code,
                fontFamily = FontFamily.Monospace,
                fontSize = 12.5.sp,
                lineHeight = 19.sp,
                color = colors.textPrimary,
            )
        }
    }
}

private fun splitCodeFences(raw: String): List<MdSegment> {
    val result = mutableListOf<MdSegment>()
    val regex = Regex("```([\\w+-]*)\\n?([\\s\\S]*?)```")
    var last = 0
    for (m in regex.findAll(raw)) {
        if (m.range.first > last) {
            result.add(MdSegment.TextBlock(raw.substring(last, m.range.first)))
        }
        result.add(MdSegment.CodeBlock(m.groupValues[1], m.groupValues[2].trimEnd('\n')))
        last = m.range.last + 1
    }
    if (last < raw.length) {
        result.add(MdSegment.TextBlock(raw.substring(last)))
    }
    return result
}

private fun parseBlocks(raw: String): List<MdBlock> {
    val lines = raw.replace("\r\n", "\n").split('\n')
    val blocks = mutableListOf<MdBlock>()
    var i = 0
    val headingRx = Regex("^(#{1,4})\\s+(.+)$")
    val bulletRx = Regex("^[-*•]\\s+(.+)$")
    val numRx = Regex("^(\\d+[.)])\\s+(.+)$")
    val hrRx = Regex("^([-*_])\\1{2,}$")

    while (i < lines.size) {
        val trimmed = lines[i].trim()
        if (trimmed.isEmpty()) {
            i++
            continue
        }
        if (hrRx.matches(trimmed)) {
            blocks.add(MdBlock.Hr)
            i++
            continue
        }
        val hMatch = headingRx.find(trimmed)
        if (hMatch != null) {
            blocks.add(MdBlock.Heading(hMatch.groupValues[1].length, hMatch.groupValues[2].trim()))
            i++
            continue
        }
        if (trimmed.startsWith(">")) {
            val q = mutableListOf<String>()
            while (i < lines.size && lines[i].trim().startsWith(">")) {
                q.add(lines[i].trim().removePrefix(">").trimStart())
                i++
            }
            blocks.add(MdBlock.Quote(q))
            continue
        }
        if (bulletRx.matches(trimmed)) {
            val items = mutableListOf<String>()
            while (i < lines.size) {
                val m = bulletRx.find(lines[i].trim()) ?: break
                items.add(m.groupValues[1])
                i++
            }
            blocks.add(MdBlock.BulletList(items))
            continue
        }
        if (numRx.matches(trimmed)) {
            val items = mutableListOf<Pair<String, String>>()
            while (i < lines.size) {
                val m = numRx.find(lines[i].trim()) ?: break
                items.add(m.groupValues[1] to m.groupValues[2])
                i++
            }
            blocks.add(MdBlock.NumberList(items))
            continue
        }
        val para = mutableListOf(trimmed)
        i++
        while (i < lines.size) {
            val next = lines[i].trim()
            if (next.isEmpty() ||
                headingRx.matches(next) ||
                bulletRx.matches(next) ||
                numRx.matches(next) ||
                hrRx.matches(next) ||
                next.startsWith(">")
            ) {
                break
            }
            para.add(next)
            i++
        }
        blocks.add(MdBlock.Paragraph(para.joinToString("\n")))
    }
    return blocks
}

private fun formatInline(text: String, codeBg: Color): AnnotatedString {
    val rx = Regex("(\\*\\*[^*]+\\*\\*|`[^`]+`|\\*[^*\\n]+\\*)")
    return buildAnnotatedString {
        var last = 0
        for (m in rx.findAll(text)) {
            if (m.range.first > last) {
                append(text.substring(last, m.range.first))
            }
            val raw = m.value
            when {
                raw.startsWith("**") && raw.endsWith("**") && raw.length > 4 -> {
                    pushStyle(SpanStyle(fontWeight = FontWeight.SemiBold))
                    append(raw.substring(2, raw.length - 2))
                    pop()
                }
                raw.startsWith("`") && raw.endsWith("`") && raw.length > 2 -> {
                    pushStyle(SpanStyle(fontFamily = FontFamily.Monospace, background = codeBg))
                    append(" ${raw.substring(1, raw.length - 1)} ")
                    pop()
                }
                raw.startsWith("*") && raw.endsWith("*") && raw.length > 2 -> {
                    pushStyle(SpanStyle(fontStyle = FontStyle.Italic))
                    append(raw.substring(1, raw.length - 1))
                    pop()
                }
                else -> append(raw)
            }
            last = m.range.last + 1
        }
        if (last < text.length) {
            append(text.substring(last))
        }
    }
}
