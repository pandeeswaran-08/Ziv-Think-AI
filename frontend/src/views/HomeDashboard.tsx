import { Compass, FileText, Languages, Menu, MessageSquare } from 'lucide-react';
import { PromptComposer } from '../components/PromptComposer';
import { useApp } from '../context/AppContext';
import { ZIV_LOGO_URL } from '../data/seedData';
import type { AttachmentItem } from '../types';

export function HomeDashboard() {
  const {
    profile,
    sidebarOpen,
    setSidebarOpen,
    setActiveView,
    createNewThread,
    launchChatWithPrompt,
  } = useApp();

  const firstName = (profile.name || '').trim().split(' ')[0] || 'there';

  const handleSend = (payload: {
    text: string;
    tool: string | null;
    attachment: AttachmentItem | null;
  }) => {
    launchChatWithPrompt({
      message: payload.text,
      tool: payload.tool,
      attachment: payload.attachment,
    });
  };

  return (
    <div className="flex flex-col min-h-screen w-full bg-app-bg">
      {/* Borderless Header */}
      <header className="sticky top-0 z-30 bg-app-bg/95 backdrop-blur-sm px-4 lg:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {!sidebarOpen && (
            <button
              type="button"
              aria-label="Open navigation sidebar"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-app-text hover:bg-app-secondary transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="w-9 h-9 rounded-full overflow-hidden bg-white border border-app-border p-1 shrink-0 flex items-center justify-center">
            <img
              src={ZIV_LOGO_URL}
              alt="Ziv Think"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="text-[15px] font-semibold text-app-text whitespace-nowrap">
            Ziv Think
          </span>
        </div>
      </header>

      {/* Main Centered Stage */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 lg:px-8 pb-16 sm:pb-24 pt-6">
        <div className="w-full max-w-2xl flex flex-col items-center text-center gap-7">
          <div className="flex flex-col items-center gap-1.5">
            <p className="text-[13px] font-medium text-app-muted">
              Good morning, {firstName}
            </p>
            <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-app-text leading-tight">
              What can I help with?
            </h1>
          </div>

          {/* Quick Suggestion Actions */}
          <div
            className="flex flex-wrap justify-center gap-2.5 max-w-md mx-auto"
            aria-label="Quick suggestions"
          >
            <button
              type="button"
              onClick={() => createNewThread(true)}
              className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-app-surface border border-app-border text-app-text hover:bg-app-secondary hover:border-primary/60 transition-all text-[13px] font-medium active:scale-[0.98]"
            >
              <MessageSquare className="w-4 h-4 text-primary" />
              <span>New chat</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('library')}
              className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-app-surface border border-app-border text-app-text hover:bg-app-secondary hover:border-primary/60 transition-all text-[13px] font-medium active:scale-[0.98]"
            >
              <FileText className="w-4 h-4 text-primary" />
              <span>Summarize file</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('explore')}
              className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-app-surface border border-app-border text-app-text hover:bg-app-secondary hover:border-primary/60 transition-all text-[13px] font-medium active:scale-[0.98]"
            >
              <Compass className="w-4 h-4 text-primary" />
              <span>Explore topics</span>
            </button>
            <button
              type="button"
              onClick={() =>
                launchChatWithPrompt({
                  message: 'Translate this sentence into natural Tamil: "Welcome to our weekly product review meeting."',
                  tool: 'Write',
                  attachment: null,
                })
              }
              className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-app-surface border border-app-border text-app-text hover:bg-app-secondary hover:border-primary/60 transition-all text-[13px] font-medium active:scale-[0.98]"
            >
              <Languages className="w-4 h-4 text-primary" />
              <span>Translate</span>
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Docked PromptBox */}
      <div className="sticky bottom-0 z-20 bg-gradient-to-t from-app-bg via-app-bg to-transparent px-4 lg:px-8 pt-3 pb-4 flex justify-center">
        <div className="w-full max-w-2xl">
          <PromptComposer placeholder="Ask anything..." onSend={handleSend} />
        </div>
      </div>
    </div>
  );
}
