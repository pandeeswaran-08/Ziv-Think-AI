/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Sidebar } from './components/Sidebar';
import { AppProvider, useApp } from './context/AppContext';
import { AIChatView } from './views/AIChatView';
import { AuthView } from './views/AuthView';
import { DocumentLibraryView } from './views/DocumentLibraryView';
import { ExploreView } from './views/ExploreView';
import { HomeDashboard } from './views/HomeDashboard';
import { ProfileSettingsView } from './views/ProfileSettingsView';
import { RobotAssistantView } from './views/RobotAssistantView';

function AppShell() {
  const { activeView, toastMessage, isAuthenticated } = useApp();

  if (!isAuthenticated) {
    return (
      <>
        <AuthView />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-app-text text-app-bg shadow-md text-[12.5px] font-medium whitespace-nowrap toast-animate pointer-events-none"
          >
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text flex">
      <Sidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        {activeView === 'home' && <HomeDashboard />}
        {activeView === 'chat' && <AIChatView />}
        {activeView === 'robot' && <RobotAssistantView />}
        {activeView === 'explore' && <ExploreView />}
        {activeView === 'library' && <DocumentLibraryView />}
        {activeView === 'settings' && <ProfileSettingsView />}
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-app-text text-app-bg shadow-md text-[12.5px] font-medium whitespace-nowrap toast-animate pointer-events-none"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
