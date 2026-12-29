import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronsUpDown,
  Compass,
  FileText,
  FolderOpen,
  Home,
  Languages,
  LogOut,
  MessageSquare,
  MessagesSquare,
  Settings,
  SquarePen,
  Upload,
  UserCircle,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ZIV_LOGO_URL } from '../data/seedData';
import type { AppView } from '../types';

export function Sidebar() {
  const {
    activeView,
    setActiveView,
    sidebarOpen,
    setSidebarOpen,
    profile,
    threads,
    setActiveThreadId,
    files,
    setSelectedLibraryFileId,
    createNewThread,
    setOpenAuthFromSidebar,
    signOut,
  } = useApp();

  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const orgRef = useRef<HTMLDivElement>(null);
  const accRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) {
        setOrgMenuOpen(false);
      }
      if (accRef.current && !accRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const navigate = (view: AppView) => {
    setActiveView(view);
    setOrgMenuOpen(false);
    setAccountMenuOpen(false);
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const handleOpenThread = (threadId: string) => {
    setActiveThreadId(threadId);
    navigate('chat');
  };

  const handleOpenDoc = (fileId: string) => {
    setSelectedLibraryFileId(fileId);
    navigate('library');
  };

  const handleSignOut = () => {
    setAccountMenuOpen(false);
    void signOut();
  };

  const navItemClass = (isActive: boolean) =>
    `flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors duration-150 whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-primary-container text-on-primary-container font-semibold'
        : 'text-app-muted hover:bg-app-secondary hover:text-app-text font-medium'
    }`;

  const recentChats = threads.slice(0, 3);
  const recentFiles = files.slice(0, 2);
  const userInitial = (profile.name || 'A').charAt(0).toUpperCase();

  return (
    <>
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/35 dark:bg-slate-950/60 backdrop-blur-[1px] lg:hidden"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-app-surface border-r border-app-border flex flex-col transition-transform duration-200 ease-out shadow-xl lg:shadow-none lg:sticky lg:top-0 lg:h-dvh lg:z-20 shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
      >
        {/* Top Workspace Switcher */}
        <div
          ref={orgRef}
          className="relative flex h-14 w-full shrink-0 items-center justify-between border-b border-app-border px-2.5"
        >
          <button
            type="button"
            aria-expanded={orgMenuOpen}
            onClick={(e) => {
              e.stopPropagation();
              setOrgMenuOpen((v) => !v);
              setAccountMenuOpen(false);
            }}
            className="flex flex-1 min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-app-secondary transition-colors"
          >
            <img
              src={ZIV_LOGO_URL}
              alt="Ziv Think"
              className="w-6 h-6 rounded-md object-contain bg-white border border-app-border p-0.5 shrink-0"
            />
            <span className="text-[14px] font-semibold text-app-text truncate">
              Ziv Think
            </span>
            <ChevronsUpDown className="w-4 h-4 text-app-muted ml-auto shrink-0" />
          </button>

          <button
            type="button"
            aria-label="Close navigation sidebar"
            onClick={() => setSidebarOpen(false)}
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary hover:text-app-text transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>

          {orgMenuOpen && (
            <div className="absolute top-full left-2.5 right-2.5 mt-1 z-50 rounded-xl bg-app-surface border border-app-border p-1.5 shadow-lg flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  createNewThread(true);
                  setOrgMenuOpen(false);
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-app-text hover:bg-app-secondary text-left transition-colors"
              >
                <SquarePen className="w-4 h-4 text-app-muted" />
                <span>New chat</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('library')}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-app-text hover:bg-app-secondary text-left transition-colors"
              >
                <Upload className="w-4 h-4 text-app-muted" />
                <span>Upload document</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-app-text hover:bg-app-secondary text-left transition-colors"
              >
                <Languages className="w-4 h-4 text-app-muted" />
                <span>EN / தமிழ்</span>
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-1">
          <button
            type="button"
            aria-current={activeView === 'home' ? 'page' : undefined}
            onClick={() => navigate('home')}
            className={navItemClass(activeView === 'home')}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span className="truncate">Home</span>
          </button>

          <button
            type="button"
            aria-current={activeView === 'chat' ? 'page' : undefined}
            onClick={() => navigate('chat')}
            className={navItemClass(activeView === 'chat')}
          >
            <MessagesSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">AI Chat</span>
            <span className="ml-auto text-[11px] font-medium opacity-75">EN/தமிழ்</span>
          </button>

          <button
            type="button"
            aria-current={activeView === 'robot' ? 'page' : undefined}
            onClick={() => navigate('robot')}
            className={navItemClass(activeView === 'robot')}
          >
            <Bot className="w-4 h-4 shrink-0" />
            <span className="truncate">ZIV Robot</span>
          </button>

          <button
            type="button"
            aria-current={activeView === 'explore' ? 'page' : undefined}
            onClick={() => navigate('explore')}
            className={navItemClass(activeView === 'explore')}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate">Explore</span>
          </button>

          <div className="my-2 border-t border-app-border" aria-hidden="true" />

          <button
            type="button"
            aria-current={activeView === 'library' ? 'page' : undefined}
            onClick={() => navigate('library')}
            className={navItemClass(activeView === 'library')}
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">Document Library</span>
          </button>

          <div className="my-2 border-t border-app-border" aria-hidden="true" />

          <div className="flex items-center justify-between px-2.5 pt-0.5 pb-1">
            <span className="text-[12px] font-medium text-app-muted">Recent chats</span>
            <button
              type="button"
              onClick={() => navigate('chat')}
              className="text-[12px] font-medium text-primary hover:underline"
            >
              See all
            </button>
          </div>

          {recentChats.map((thread) => (
            <button
              key={thread.id}
              type="button"
              onClick={() => handleOpenThread(thread.id)}
              className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-app-text hover:bg-app-secondary text-[13px] transition-colors text-left"
            >
              <MessageSquare className="w-3.5 h-3.5 text-app-muted shrink-0" />
              <span className="truncate">{thread.title}</span>
            </button>
          ))}

          {recentFiles.map((file) => (
            <button
              key={file.id}
              type="button"
              onClick={() => handleOpenDoc(file.id)}
              className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-app-text hover:bg-app-secondary text-[13px] transition-colors text-left"
            >
              <FileText className="w-3.5 h-3.5 text-app-muted shrink-0" />
              <span className="truncate">{file.name}</span>
            </button>
          ))}
        </nav>

        {/* Bottom Settings & Account */}
        <div
          ref={accRef}
          className="relative border-t border-app-border p-2.5 flex flex-col gap-1"
        >
          <button
            type="button"
            aria-current={activeView === 'settings' ? 'page' : undefined}
            onClick={() => {
              setOpenAuthFromSidebar(false);
              navigate('settings');
            }}
            className={navItemClass(activeView === 'settings')}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">Settings</span>
          </button>

          <button
            type="button"
            aria-expanded={accountMenuOpen}
            onClick={(e) => {
              e.stopPropagation();
              setAccountMenuOpen((v) => !v);
              setOrgMenuOpen(false);
            }}
            className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-app-text hover:bg-app-secondary text-[13px] font-medium transition-colors"
          >
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="w-6 h-6 rounded-full object-cover shrink-0 border border-app-border"
              />
            ) : (
              <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center text-[12px] font-semibold shrink-0">
                {userInitial}
              </span>
            )}
            <span className="truncate flex-1">{profile.name.split(' ')[0] || 'Account'}</span>
            <span className="text-[10.5px] font-semibold text-primary bg-primary-container px-1.5 py-0.5 rounded-full shrink-0">
              {profile.plan}
            </span>
            <ChevronsUpDown className="w-4 h-4 text-app-muted shrink-0" />
          </button>

          {accountMenuOpen && (
            <div className="absolute bottom-full left-2.5 right-2.5 mb-1.5 z-50 rounded-xl bg-app-surface border border-app-border p-1.5 shadow-lg flex flex-col gap-0.5">
              <div className="flex items-center gap-2.5 px-2 py-2">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    className="w-8 h-8 rounded-full object-cover shrink-0 bg-app-secondary border border-app-border"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center text-[13px] font-semibold shrink-0">
                    {userInitial}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-app-text truncate">
                    {profile.name}
                  </p>
                  <p className="text-[11px] text-app-muted truncate">{profile.email}</p>
                </div>
              </div>
              <div className="my-1 border-t border-app-border" aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  setOpenAuthFromSidebar(false);
                  navigate('settings');
                }}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-app-text hover:bg-app-secondary text-left transition-colors"
              >
                <UserCircle className="w-4 h-4 text-app-muted" />
                <span>Profile</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-error hover:bg-error-container/40 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
