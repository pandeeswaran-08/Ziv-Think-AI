package com.zivthink.app.ui.components

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zivthink.app.R
import com.zivthink.app.data.model.AppScreen
import com.zivthink.app.ui.state.ZivUiState
import com.zivthink.app.ui.theme.LocalZivColors

@Composable
fun ZivDrawerContent(
    state: ZivUiState,
    onNavigate: (AppScreen) -> Unit,
    onNewChat: () -> Unit,
    onOpenThread: (String) -> Unit,
    onCycleLanguage: () -> Unit,
    onCloseDrawer: () -> Unit,
) {
    val colors = LocalZivColors.current

    ModalDrawerSheet(
        modifier = Modifier.width(292.dp),
        drawerContainerColor = colors.surface,
        drawerContentColor = colors.textPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 18.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White)
                            .border(1.dp, colors.borderSubtle, RoundedCornerShape(10.dp))
                            .padding(3.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            painter = painterResource(R.drawable.zt_logo),
                            contentDescription = "Ziv Think",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text("Ziv Think", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.textPrimary)
                        Text(
                            text = state.settings.preferredLanguage,
                            fontSize = 11.sp,
                            color = colors.textSecondary,
                        )
                    }
                }
                IconButton(onClick = onCycleLanguage) {
                    Icon(Icons.Outlined.Translate, contentDescription = "Switch language", tint = colors.textSecondary)
                }
            }

            Spacer(Modifier.height(12.dp))

            FilledTonalButton(
                onClick = {
                    onNewChat()
                    onCloseDrawer()
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.filledTonalButtonColors(
                    containerColor = colors.accentSoft,
                    contentColor = colors.accent,
                ),
            ) {
                Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("New chat", fontWeight = FontWeight.Medium)
            }

            Spacer(Modifier.height(14.dp))

            DrawerNavRow("Home", Icons.Outlined.Home, state.activeScreen == AppScreen.HOME) {
                onNavigate(AppScreen.HOME)
                onCloseDrawer()
            }
            DrawerNavRow("AI Chat", Icons.Outlined.ChatBubbleOutline, state.activeScreen == AppScreen.CHAT) {
                onNavigate(AppScreen.CHAT)
                onCloseDrawer()
            }
            DrawerNavRow("ZIV Robot", Icons.Outlined.SmartToy, state.activeScreen == AppScreen.ROBOT) {
                onNavigate(AppScreen.ROBOT)
                onCloseDrawer()
            }
            DrawerNavRow("Explore", Icons.Outlined.Explore, state.activeScreen == AppScreen.EXPLORE) {
                onNavigate(AppScreen.EXPLORE)
                onCloseDrawer()
            }
            DrawerNavRow("Document Library", Icons.Outlined.FolderOpen, state.activeScreen == AppScreen.LIBRARY) {
                onNavigate(AppScreen.LIBRARY)
                onCloseDrawer()
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = 14.dp), color = colors.borderSubtle)

            Text(
                text = "Recent chats",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.textSecondary,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            )

            state.threads.take(6).forEach { thread ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(
                            if (state.activeScreen == AppScreen.CHAT && state.activeThreadId == thread.id) {
                                colors.accentSoft
                            } else {
                                colors.surface
                            },
                        )
                        .clickable {
                            onOpenThread(thread.id)
                            onCloseDrawer()
                        }
                        .padding(horizontal = 10.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        Icons.Outlined.History,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = colors.textSecondary,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = thread.title,
                        fontSize = 13.sp,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            Spacer(Modifier.weight(1f))
            HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = colors.borderSubtle)

            DrawerNavRow("Settings", Icons.Outlined.Settings, state.activeScreen == AppScreen.SETTINGS) {
                onNavigate(AppScreen.SETTINGS)
                onCloseDrawer()
            }

            Spacer(Modifier.height(6.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable {
                        onNavigate(AppScreen.SETTINGS)
                        onCloseDrawer()
                    }
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val avatarBmp = remember(state.profile.avatarBase64) {
                    state.profile.avatarBase64?.takeIf { it.isNotBlank() }?.let { b64 ->
                        runCatching {
                            val bytes = Base64.decode(b64, Base64.DEFAULT)
                            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                        }.getOrNull()
                    }
                }
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(colors.accentSoft),
                    contentAlignment = Alignment.Center,
                ) {
                    if (avatarBmp != null) {
                        Image(
                            bitmap = avatarBmp,
                            contentDescription = state.profile.name,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    } else {
                        Text(
                            text = state.profile.name.ifBlank { "U" }.take(1).uppercase(),
                            fontWeight = FontWeight.Bold,
                            color = colors.accent,
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(state.profile.name, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = colors.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("${state.profile.plan} · ${state.profile.email}", fontSize = 11.sp, color = colors.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun DrawerNavRow(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalZivColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) colors.accentSoft else colors.surface)
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            modifier = Modifier.size(19.dp),
            tint = if (selected) colors.accent else colors.textSecondary,
        )
        Spacer(Modifier.width(12.dp))
        Text(
            text = label,
            fontSize = 14.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (selected) colors.accent else colors.textPrimary,
        )
    }
}
