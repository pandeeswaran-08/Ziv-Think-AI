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
import androidx.compose.material.icons.automirrored.outlined.DriveFileMove
import androidx.compose.material.icons.automirrored.outlined.Sort
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.data.model.DocCategory
import com.zivthink.app.data.model.LibraryFile
import com.zivthink.app.ui.components.ZivDropdownItem
import com.zivthink.app.ui.components.ZivDropdownMenu
import com.zivthink.app.ui.components.ZivDropdownSelector
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DocumentLibraryScreen(
    state: ZivUiState,
    onOpenDrawer: () -> Unit,
    onUploadClick: () -> Unit,
    onImportUrl: (String, () -> Unit) -> Unit,
    onCreateFolder: (String) -> Unit,
    onRenameFile: (String, String) -> Unit,
    onMoveFile: (String, String?) -> Unit,
    onDeleteFile: (String) -> Unit,
    onAskZiv: (LibraryFile) -> Unit,
    onSyncCloud: () -> Unit = {},
) {
    val colors = LocalZivColors.current
    var query by remember { mutableStateOf("") }
    var activeCategory by remember { mutableStateOf<DocCategory?>(null) }
    var activeFolderId by remember { mutableStateOf<String?>(null) }
    var previewFile by remember { mutableStateOf<LibraryFile?>(null) }
    var actionFile by remember { mutableStateOf<LibraryFile?>(null) }
    var renameTarget by remember { mutableStateOf<LibraryFile?>(null) }
    var renameText by remember { mutableStateOf("") }
    var showNewFolder by remember { mutableStateOf(false) }
    var newFolderName by remember { mutableStateOf("") }
    var showImportUrl by remember { mutableStateOf(false) }
    var importUrlText by remember { mutableStateOf("") }
    var sortMenuOpen by remember { mutableStateOf(false) }
    var sortBy by remember { mutableStateOf("Recent") }

    val visibleFiles = remember(state.files, query, activeCategory, activeFolderId, sortBy) {
        val filtered = state.files.filter { file ->
            val matchCat = activeCategory == null || file.category == activeCategory
            val matchFolder = activeFolderId == null || file.folderId == activeFolderId
            val q = query.trim().lowercase()
            val matchQ = q.isEmpty() || file.name.lowercase().contains(q)
            matchCat && matchFolder && matchQ
        }
        when (sortBy) {
            "Name (A–Z)" -> filtered.sortedBy { it.name.lowercase() }
            "File Type" -> filtered.sortedBy { it.type }
            else -> filtered.sortedBy { it.order }
        }
    }

    Scaffold(
        containerColor = colors.canvas,
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onUploadClick,
                containerColor = colors.accent,
                contentColor = colors.onAccent,
                icon = { Icon(Icons.Outlined.UploadFile, null) },
                text = { Text("Upload") },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                IconButton(onClick = onOpenDrawer) {
                    Icon(Icons.Outlined.Menu, "Menu", tint = colors.textPrimary)
                }
                Text("Document Library", fontWeight = FontWeight.SemiBold, fontSize = 17.sp, color = colors.textPrimary)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box {
                        ZivDropdownSelector(
                            label = sortBy,
                            expanded = sortMenuOpen,
                            leadingIcon = Icons.AutoMirrored.Outlined.Sort,
                            compact = true,
                            onClick = { sortMenuOpen = true },
                        )
                        ZivDropdownMenu(
                            expanded = sortMenuOpen,
                            onDismissRequest = { sortMenuOpen = false },
                            minWidth = 190.dp,
                        ) {
                            listOf(
                                Triple("Recent", "Newest items first", Icons.Outlined.Schedule),
                                Triple("Name (A–Z)", "Alphabetical order", Icons.Outlined.SortByAlpha),
                                Triple("File Type", "Group by extension", Icons.Outlined.Category),
                            ).forEach { (opt, sub, ic) ->
                                ZivDropdownItem(
                                    title = opt,
                                    subtitle = sub,
                                    leadingIcon = ic,
                                    selected = sortBy == opt,
                                    onClick = {
                                        sortBy = opt
                                        sortMenuOpen = false
                                    },
                                )
                            }
                        }
                    }
                    IconButton(
                        onClick = onSyncCloud,
                        enabled = !state.isSyncingCloud,
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.CloudSync,
                            contentDescription = "Sync Cloud Library",
                            tint = if (state.cloudSyncReachable == true) colors.accent else colors.textPrimary,
                        )
                    }
                    IconButton(onClick = { showImportUrl = true }) {
                        Icon(Icons.Outlined.Link, "Import URL", tint = colors.accent)
                    }
                    IconButton(onClick = { showNewFolder = true }) {
                        Icon(Icons.Outlined.CreateNewFolder, "New folder", tint = colors.textPrimary)
                    }
                }
            }

            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search documents...") },
                leadingIcon = { Icon(Icons.Outlined.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = activeCategory == null && activeFolderId == null,
                    onClick = {
                        activeCategory = null
                        activeFolderId = null
                    },
                    label = { Text("All (${state.files.size})") },
                )
                DocCategory.entries.forEach { cat ->
                    FilterChip(
                        selected = activeCategory == cat,
                        onClick = { activeCategory = if (activeCategory == cat) null else cat },
                        label = { Text(cat.label) },
                    )
                }
            }

            if (state.folders.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    state.folders.forEach { folder ->
                        val selected = activeFolderId == folder.id
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (selected) colors.accentSoft else colors.surface)
                                .border(1.dp, if (selected) colors.accent else colors.borderSubtle, RoundedCornerShape(12.dp))
                                .clickable { activeFolderId = if (selected) null else folder.id }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.Folder, null, modifier = Modifier.size(16.dp), tint = colors.accent)
                            Spacer(Modifier.width(6.dp))
                            Text(folder.name, fontSize = 13.sp, color = colors.textPrimary)
                        }
                    }
                }
            }

            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 88.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(visibleFiles, key = { it.id }) { file ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(colors.surface)
                            .border(1.dp, colors.borderSubtle, RoundedCornerShape(14.dp))
                            .clickable { previewFile = file }
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.accentSoft),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(file.type.take(4), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = colors.accent)
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(file.name, fontWeight = FontWeight.Medium, fontSize = 14.sp, color = colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${file.size} · ${file.date} · ${file.source}", fontSize = 12.sp, color = colors.textSecondary)
                        }
                        IconButton(onClick = { actionFile = file }) {
                            Icon(Icons.Outlined.MoreVert, "Actions", tint = colors.textSecondary)
                        }
                    }
                }
            }
        }
    }

    // Preview dialog
    previewFile?.let { file ->
        AlertDialog(
            onDismissRequest = { previewFile = null },
            title = { Text(file.name, fontSize = 16.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("${file.type} · ${file.size} · ${file.date}", fontSize = 12.sp, color = colors.textSecondary)
                    HorizontalDivider(color = colors.borderSubtle)
                    Text(file.previewText, fontSize = 13.sp, lineHeight = 20.sp)
                }
            },
            confirmButton = {
                Button(onClick = {
                    previewFile = null
                    onAskZiv(file)
                }) {
                    Text("Ask ZIV")
                }
            },
            dismissButton = {
                TextButton(onClick = { previewFile = null }) {
                    Text("Close")
                }
            },
        )
    }

    // Actions bottom sheet
    actionFile?.let { file ->
        ModalBottomSheet(onDismissRequest = { actionFile = null }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
                    .navigationBarsPadding(),
            ) {
                Text(file.name, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(8.dp))
                ListItem(
                    headlineContent = { Text("Ask ZIV about this file") },
                    leadingContent = { Icon(Icons.Outlined.AutoAwesome, null) },
                    modifier = Modifier.clickable {
                        actionFile = null
                        onAskZiv(file)
                    },
                )
                ListItem(
                    headlineContent = { Text("Rename") },
                    leadingContent = { Icon(Icons.Outlined.Edit, null) },
                    modifier = Modifier.clickable {
                        renameTarget = file
                        renameText = file.name
                        actionFile = null
                    },
                )
                state.folders.forEach { folder ->
                    ListItem(
                        headlineContent = { Text("Move to ${folder.name}") },
                        leadingContent = { Icon(Icons.AutoMirrored.Outlined.DriveFileMove, null) },
                        modifier = Modifier.clickable {
                            onMoveFile(file.id, folder.id)
                            actionFile = null
                        },
                    )
                }
                ListItem(
                    headlineContent = { Text("Delete", color = MaterialTheme.colorScheme.error) },
                    leadingContent = { Icon(Icons.Outlined.Delete, null, tint = MaterialTheme.colorScheme.error) },
                    modifier = Modifier.clickable {
                        onDeleteFile(file.id)
                        actionFile = null
                    },
                )
                Spacer(Modifier.height(12.dp))
            }
        }
    }

    if (showImportUrl) {
        AlertDialog(
            onDismissRequest = { if (!state.isScrapingUrl) showImportUrl = false },
            title = { Text("Import article from URL") },
            text = {
                OutlinedTextField(
                    value = importUrlText,
                    onValueChange = { importUrlText = it },
                    placeholder = { Text("https://en.wikipedia.org/wiki/...") },
                    singleLine = true,
                    enabled = !state.isScrapingUrl,
                )
            },
            confirmButton = {
                Button(
                    enabled = !state.isScrapingUrl && importUrlText.isNotBlank(),
                    onClick = {
                        onImportUrl(importUrlText) {
                            importUrlText = ""
                            showImportUrl = false
                        }
                    },
                ) {
                    Text(if (state.isScrapingUrl) "Importing..." else "Import")
                }
            },
            dismissButton = {
                TextButton(
                    enabled = !state.isScrapingUrl,
                    onClick = { showImportUrl = false },
                ) { Text("Cancel") }
            },
        )
    }

    if (showNewFolder) {
        AlertDialog(
            onDismissRequest = { showNewFolder = false },
            title = { Text("New folder") },
            text = {
                OutlinedTextField(
                    value = newFolderName,
                    onValueChange = { newFolderName = it },
                    placeholder = { Text("Folder name") },
                    singleLine = true,
                )
            },
            confirmButton = {
                Button(onClick = {
                    onCreateFolder(newFolderName)
                    newFolderName = ""
                    showNewFolder = false
                }) { Text("Create") }
            },
            dismissButton = {
                TextButton(onClick = { showNewFolder = false }) { Text("Cancel") }
            },
        )
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            title = { Text("Rename file") },
            text = {
                OutlinedTextField(
                    value = renameText,
                    onValueChange = { renameText = it },
                    singleLine = true,
                )
            },
            confirmButton = {
                Button(onClick = {
                    onRenameFile(target.id, renameText)
                    renameTarget = null
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) { Text("Cancel") }
            },
        )
    }
}
