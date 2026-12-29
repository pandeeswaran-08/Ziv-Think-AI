import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearAuthSession,
  readAuthSession,
  signInWithEmail,
  signOutSession,
  signUpWithEmail,
  type AuthSession,
} from '../utils/auth';
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  INITIAL_ARTICLES,
  INITIAL_DEVICES,
  INITIAL_FILES,
  INITIAL_FOLDERS,
  INITIAL_THREADS,
} from '../data/seedData';
import type {
  AppSettings,
  AppView,
  AttachmentItem,
  ChatThread,
  DeviceSession,
  ExploreArticle,
  LibraryFile,
  LibraryFolder,
  UserProfile,
} from '../types';

export interface PendingChatLaunch {
  message: string;
  tool?: string | null;
  attachment?: AttachmentItem | null;
}

interface AppContextValue {
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  // Auth state (required login)
  authSession: AuthSession | null;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;

  // Profile & devices
  profile: UserProfile;
  updateProfile: (patch: Partial<UserProfile>) => void;
  devices: DeviceSession[];
  revokeDevice: (id: string) => void;

  // Settings (persisted in localStorage)
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettingsCategory: (category: string) => void;

  // Chat state
  threads: ChatThread[];
  activeThreadId: string;
  setActiveThreadId: (id: string) => void;
  setThreads: React.Dispatch<React.SetStateAction<ChatThread[]>>;
  createNewThread: (switchToChat?: boolean) => string;
  clearChatHistory: () => void;
  pendingLaunch: PendingChatLaunch | null;
  consumePendingLaunch: () => PendingChatLaunch | null;
  launchChatWithPrompt: (launch: PendingChatLaunch) => void;

  // Document Library state
  folders: LibraryFolder[];
  setFolders: React.Dispatch<React.SetStateAction<LibraryFolder[]>>;
  files: LibraryFile[];
  setFiles: React.Dispatch<React.SetStateAction<LibraryFile[]>>;
  selectedLibraryFileId: string | null;
  setSelectedLibraryFileId: (id: string | null) => void;

  // Explore state
  articles: ExploreArticle[];
  toggleArticleSaved: (id: string) => void;

  // Toast notifications
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Auth view trigger from sidebar / settings
  openAuthFromSidebar: boolean;
  setOpenAuthFromSidebar: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 1024;
  });

  const [authSession, setAuthSession] = useState<AuthSession | null>(() => readAuthSession());
  const isAuthenticated = Boolean(authSession?.accessToken);

  const [profile, setProfile] = useState<UserProfile>(() => {
    const saved = safeReadStorage<UserProfile>('ziv_profile', DEFAULT_PROFILE);
    const sess = readAuthSession();
    if (sess && (!saved.email || saved.email === 'arjun.k@zivthink.ai')) {
      return { ...saved, name: sess.name, email: sess.email };
    }
    return saved;
  });
  const [devices, setDevices] = useState<DeviceSession[]>(INITIAL_DEVICES);

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = safeReadStorage<Partial<AppSettings>>('ziv_settings', {});
    let theme = saved.theme ?? DEFAULT_SETTINGS.theme;
    let accent = saved.accent ?? DEFAULT_SETTINGS.accent;
    try {
      const legacyTheme = localStorage.getItem('kp_theme');
      if (legacyTheme === 'dark' || legacyTheme === 'light') theme = legacyTheme;
      const legacyAccent = localStorage.getItem('kp_accent') as AppSettings['accent'] | null;
      if (legacyAccent && ['Blue', 'Black', 'Emerald', 'Violet', 'Amber', 'Rose'].includes(legacyAccent)) {
        accent = legacyAccent;
      }
    } catch {
      // ignore storage errors
    }
    return { ...DEFAULT_SETTINGS, ...saved, theme, accent };
  });

  const [threads, setThreads] = useState<ChatThread[]>(() =>
    safeReadStorage<ChatThread[]>('ziv_threads', INITIAL_THREADS)
  );
  const [activeThreadId, setActiveThreadId] = useState<string>(
    () => safeReadStorage<ChatThread[]>('ziv_threads', INITIAL_THREADS)[0]?.id ?? ''
  );
  const [pendingLaunch, setPendingLaunch] = useState<PendingChatLaunch | null>(null);

  const [folders, setFolders] = useState<LibraryFolder[]>(() =>
    safeReadStorage<LibraryFolder[]>('ziv_folders', INITIAL_FOLDERS)
  );
  const [files, setFiles] = useState<LibraryFile[]>(() =>
    safeReadStorage<LibraryFile[]>('ziv_files', INITIAL_FILES)
  );
  const [selectedLibraryFileId, setSelectedLibraryFileId] = useState<string | null>(null);

  const [articles, setArticles] = useState<ExploreArticle[]>(() =>
    safeReadStorage<ExploreArticle[]>('ziv_articles', INITIAL_ARTICLES)
  );

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [openAuthFromSidebar, setOpenAuthFromSidebar] = useState(false);

  // Sync theme and accent to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    if (settings.accent === 'Black') {
      root.removeAttribute('data-accent');
    } else {
      root.setAttribute('data-accent', settings.accent);
    }
    try {
      localStorage.setItem('kp_theme', settings.theme);
      localStorage.setItem('kp_accent', settings.accent);
      localStorage.setItem('ziv_settings', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('ziv_profile', JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem('ziv_threads', JSON.stringify(threads));
    } catch {
      // ignore
    }
  }, [threads]);

  useEffect(() => {
    try {
      localStorage.setItem('ziv_folders', JSON.stringify(folders));
      localStorage.setItem('ziv_files', JSON.stringify(files));
    } catch {
      // ignore
    }
  }, [folders, files]);

  useEffect(() => {
    try {
      localStorage.setItem('ziv_articles', JSON.stringify(articles));
    } catch {
      // ignore
    }
  }, [articles]);

  // Toast timer
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const revokeDevice = useCallback((id: string) => {
    setDevices((prev) => prev.filter((d) => d.id !== id));
    showToast('Device session revoked');
  }, [showToast]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettingsCategory = useCallback(
    (category: string) => {
      const patches: Record<string, Partial<AppSettings>> = {
        personalization: {
          personality: DEFAULT_SETTINGS.personality,
          responseLength: DEFAULT_SETTINGS.responseLength,
          preferredLanguage: DEFAULT_SETTINGS.preferredLanguage,
          autoDetectTamil: DEFAULT_SETTINGS.autoDetectTamil,
          customAbout: DEFAULT_SETTINGS.customAbout,
          customStyle: DEFAULT_SETTINGS.customStyle,
        },
        models: {
          defaultModel: DEFAULT_SETTINGS.defaultModel,
          computeRouting: DEFAULT_SETTINGS.computeRouting,
          autoFallback: DEFAULT_SETTINGS.autoFallback,
          temperature: DEFAULT_SETTINGS.temperature,
          maxTokens: DEFAULT_SETTINGS.maxTokens,
        },
        agent: {
          autonomousPlanning: DEFAULT_SETTINGS.autonomousPlanning,
          requireApproval: DEFAULT_SETTINGS.requireApproval,
          backgroundExecution: DEFAULT_SETTINGS.backgroundExecution,
          maxAgentSteps: DEFAULT_SETTINGS.maxAgentSteps,
          stepTimeout: DEFAULT_SETTINGS.stepTimeout,
        },
        memory: {
          referenceMemories: DEFAULT_SETTINGS.referenceMemories,
          documentRag: DEFAULT_SETTINGS.documentRag,
          temporaryChatDefault: DEFAULT_SETTINGS.temporaryChatDefault,
          savedMemories: DEFAULT_SETTINGS.savedMemories,
        },
        appearance: {
          theme: DEFAULT_SETTINGS.theme,
          accent: DEFAULT_SETTINGS.accent,
          messageDensity: DEFAULT_SETTINGS.messageDensity,
          monospaceCode: DEFAULT_SETTINGS.monospaceCode,
        },
        voice: {
          assistantVoice: DEFAULT_SETTINGS.assistantVoice,
          speechSpeed: DEFAULT_SETTINGS.speechSpeed,
          handsFreeVoice: DEFAULT_SETTINGS.handsFreeVoice,
          readRepliesAloud: DEFAULT_SETTINGS.readRepliesAloud,
        },
        tools: {
          toolWebSearch: DEFAULT_SETTINGS.toolWebSearch,
          toolPythonSandbox: DEFAULT_SETTINGS.toolPythonSandbox,
          toolPdfOcr: DEFAULT_SETTINGS.toolPdfOcr,
          toolMcpBridge: DEFAULT_SETTINGS.toolMcpBridge,
        },
        notifications: {
          notifyTaskDone: DEFAULT_SETTINGS.notifyTaskDone,
          notifyApproval: DEFAULT_SETTINGS.notifyApproval,
          notifyProductUpdates: DEFAULT_SETTINGS.notifyProductUpdates,
        },
        privacy: {
          improveModel: DEFAULT_SETTINGS.improveModel,
          chatRetention: DEFAULT_SETTINGS.chatRetention,
        },
      };
      if (patches[category]) {
        setSettings((prev) => ({ ...prev, ...patches[category] }));
      }
      showToast('Category reset to defaults');
    },
    [showToast]
  );

  const createNewThread = useCallback((switchToChat = true) => {
    const newId = `thread-${Date.now()}`;
    const newThread: ChatThread = {
      id: newId,
      title: 'New chat',
      messages: [],
      updatedAt: 'Just now',
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newId);
    if (switchToChat) setActiveView('chat');
    return newId;
  }, []);

  const clearChatHistory = useCallback(() => {
    const freshId = `thread-${Date.now()}`;
    setThreads([
      { id: freshId, title: 'New chat', messages: [], updatedAt: 'Just now' },
    ]);
    setActiveThreadId(freshId);
    showToast('Chat history cleared');
  }, [showToast]);

  const launchChatWithPrompt = useCallback((launch: PendingChatLaunch) => {
    const newId = `thread-${Date.now()}`;
    const titleBase = (launch.message || launch.attachment?.name || 'New chat').trim();
    const title = titleBase.length > 36 ? `${titleBase.slice(0, 36)}…` : titleBase;
    setThreads((prev) => [
      { id: newId, title, messages: [], updatedAt: 'Just now' },
      ...prev,
    ]);
    setActiveThreadId(newId);
    setPendingLaunch(launch);
    setActiveView('chat');
  }, []);

  const consumePendingLaunch = useCallback(() => {
    const current = pendingLaunch;
    if (current) setPendingLaunch(null);
    return current;
  }, [pendingLaunch]);

  const toggleArticleSaved = useCallback((id: string) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, saved: !a.saved } : a))
    );
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const session = await signInWithEmail(email, password);
      setAuthSession(session);
      setProfile((prev) => ({
        ...prev,
        name: prev.name && prev.email === session.email ? prev.name : session.name,
        email: session.email,
      }));
      showToast(`Signed in as ${session.email}`);
    },
    [showToast]
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await signUpWithEmail(name, email, password);
      if (res.session) {
        setAuthSession(res.session);
        setProfile((prev) => ({
          ...prev,
          name: res.session!.name,
          email: res.session!.email,
        }));
        showToast('Account created & signed in');
      }
      return { needsConfirmation: res.needsConfirmation };
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    await signOutSession(authSession?.accessToken);
    clearAuthSession();
    setAuthSession(null);
    setActiveView('home');
    showToast('Signed out');
  }, [authSession?.accessToken, showToast]);

  return (
    <AppContext.Provider
      value={{
        activeView,
        setActiveView,
        sidebarOpen,
        setSidebarOpen,
        authSession,
        isAuthenticated,
        signIn,
        signUp,
        signOut,
        profile,
        updateProfile,
        devices,
        revokeDevice,
        settings,
        updateSettings,
        resetSettingsCategory,
        threads,
        activeThreadId,
        setActiveThreadId,
        setThreads,
        createNewThread,
        clearChatHistory,
        pendingLaunch,
        consumePendingLaunch,
        launchChatWithPrompt,
        folders,
        setFolders,
        files,
        setFiles,
        selectedLibraryFileId,
        setSelectedLibraryFileId,
        articles,
        toggleArticleSaved,
        toastMessage,
        showToast,
        openAuthFromSidebar,
        setOpenAuthFromSidebar,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
