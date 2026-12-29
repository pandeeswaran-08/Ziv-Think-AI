package com.zivthink.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

@Composable
fun ExploreScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onCycleLanguage: () -> Unit,
    onToggleSave: (String) -> Unit,
    onOpenArticlePrompt: (String) -> Unit,
    onAddRecentSearch: (String) -> Unit,
) {
    val colors = LocalZivColors.current
    var query by remember { mutableStateOf("") }
    var activeCategory by remember { mutableStateOf("All") }
    val categories = listOf("All", "Web", "Articles", "Research", "Guides")

    val filtered = remember(state.articles, query, activeCategory) {
        state.articles.filter { article ->
            val matchCat = activeCategory == "All" || article.category == activeCategory
            val q = query.trim().lowercase()
            val matchQ = q.isEmpty() ||
                article.title.lowercase().contains(q) ||
                article.summary.lowercase().contains(q)
            matchCat && matchQ
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onOpenDrawer) {
                Icon(Icons.Outlined.Menu, "Menu", tint = colors.textPrimary)
            }
            Text(
                "Explore",
                modifier = Modifier.weight(1f).padding(start = 4.dp),
                fontWeight = FontWeight.SemiBold,
                fontSize = 17.sp,
                color = colors.textPrimary,
            )
            TextButton(onClick = onCycleLanguage) {
                Text(
                    text = if (state.settings.preferredLanguage.contains("தமிழ்")) "EN / த" else "EN",
                    fontSize = 12.sp,
                    color = colors.accent,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            placeholder = { Text("Search research, Tamil guides, web...") },
            leadingIcon = { Icon(Icons.Outlined.Search, null) },
            trailingIcon = {
                if (query.isNotEmpty()) {
                    IconButton(onClick = { query = "" }) {
                        Icon(Icons.Outlined.Close, "Clear")
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        )

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            categories.forEach { cat ->
                FilterChip(
                    selected = activeCategory == cat,
                    onClick = { activeCategory = cat },
                    label = { Text(cat) },
                )
            }
        }

        if (state.recentSearches.isNotEmpty() && query.isBlank()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Recent:", fontSize = 12.sp, color = colors.textSecondary)
                state.recentSearches.forEach { item ->
                    Text(
                        text = item,
                        fontSize = 12.sp,
                        color = colors.accent,
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable {
                                query = item
                                onAddRecentSearch(item)
                            }
                            .padding(horizontal = 6.dp, vertical = 4.dp),
                    )
                }
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(filtered, key = { it.id }) { article ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.surface)
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp))
                        .clickable {
                            onAddRecentSearch(query)
                            onOpenArticlePrompt(article.promptQuery)
                        }
                        .padding(16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${article.category} · ${article.lang} · ${article.date}",
                                fontSize = 11.sp,
                                color = colors.textSecondary,
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = article.title,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 15.sp,
                                color = colors.textPrimary,
                            )
                        }
                        IconButton(onClick = { onToggleSave(article.id) }) {
                            Icon(
                                imageVector = if (article.saved) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder,
                                contentDescription = "Save",
                                tint = if (article.saved) colors.accent else colors.textSecondary,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = article.summary,
                        fontSize = 13.sp,
                        lineHeight = 19.sp,
                        color = colors.textSecondary,
                    )
                }
            }
        }
    }
}
