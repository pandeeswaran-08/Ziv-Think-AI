import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Bot,
  Brain,
  Camera,
  ChevronDown,
  ChevronRight,
  Contrast,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LogOut,
  Menu,
  Pencil,
  Puzzle,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ACCENT_SWATCHES, ZIV_LOGO_URL } from '../data/seedData';
import { resizeAvatarToDataUrl } from '../utils/auth';
import type { AccentColorName } from '../types';

type CategoryId =
  | 'account'
  | 'personalization'
  | 'models'
  | 'agent'
  | 'memory'
  | 'appearance'
  | 'voice'
  | 'tools'
  | 'notifications'
  | 'privacy'
  | 'usage'
  | 'about';

interface CategoryMeta {
  id: CategoryId;
  title: string;
  desc: string;
  keywords: string;
  icon: React.ReactNode;
}

function SwitchRow({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-app-text">{label}</p>
        {desc && <p className="text-[12px] text-app-muted">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? 'bg-primary' : 'bg-app-border'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function SelectRow({
  label,
  desc,
  value,
  options,
  onChange,
}: {
  label: string;
  desc?: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
}) {
  return (
    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-app-text">{label}</p>
        {desc && <p className="text-[12px] text-app-muted">{desc}</p>}
      </div>
      <div className="relative inline-flex items-center shrink-0">
        <select
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="appearance-none min-h-9 rounded-xl border border-app-border bg-app-secondary pl-3 pr-8 py-1 text-[12px] font-medium text-app-text cursor-pointer focus:border-primary focus:outline-none"
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 w-4 h-4 text-app-muted" />
      </div>
    </div>
  );
}

function SliderRow({
  id,
  label,
  min,
  max,
  step,
  value,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="px-4 py-3.5 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[14px] font-semibold text-app-text">
          {label}
        </label>
        <span className="text-[12px] font-semibold text-primary tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary cursor-pointer"
      />
    </div>
  );
}

export function ProfileSettingsView() {
  const {
    sidebarOpen,
    setSidebarOpen,
    profile,
    updateProfile,
    devices,
    revokeDevice,
    settings,
    updateSettings,
    resetSettingsCategory,
    threads,
    clearChatHistory,
    showToast,
    openAuthFromSidebar,
    setOpenAuthFromSidebar,
    signOut,
  } = useApp();
  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToDataUrl(file, 256);
      updateProfile({ avatarUrl: dataUrl });
      showToast('Profile photo updated');
    } catch {
      showToast('Could not load that image');
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCat, setActiveCat] = useState<CategoryId | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [authEmail, setAuthEmail] = useState(profile.email);
  const [authPassword, setAuthPassword] = useState('••••••••••');
  const [showPassword, setShowPassword] = useState(false);

  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftEmail, setDraftEmail] = useState(profile.email);
  const [instructionsSheetOpen, setInstructionsSheetOpen] = useState(false);
  const [draftAbout, setDraftAbout] = useState(settings.customAbout);
  const [draftStyle, setDraftStyle] = useState(settings.customStyle);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  useEffect(() => {
    if (openAuthFromSidebar) {
      setShowAuth(true);
      setActiveCat(null);
      setOpenAuthFromSidebar(false);
    }
  }, [openAuthFromSidebar, setOpenAuthFromSidebar]);

  const groups: Array<{ label: string; items: CategoryMeta[] }> = [
    {
      label: 'Core settings',
      items: [
        {
          id: 'account',
          title: 'Account',
          desc: 'Profile, security & devices',
          keywords: 'account profile email password devices delete',
          icon: <User className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'personalization',
          title: 'Personalization',
          desc: 'Tone, language & instructions',
          keywords: 'personalization personality style length language custom instructions',
          icon: <SlidersHorizontal className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'models',
          title: 'AI Models',
          desc: `${settings.defaultModel.split(' ')[0]} · Routing & temperature`,
          keywords: 'ai models provider local cloud temperature tokens fallback',
          icon: <Cpu className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'agent',
          title: 'Agent Settings',
          desc: 'Planning, approvals & limits',
          keywords: 'agent mode planning multi-agent tools approval iterations timeout',
          icon: <Bot className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'memory',
          title: 'Memory & Knowledge',
          desc: 'Saved memories & RAG',
          keywords: 'memory knowledge rag documents temporary chat',
          icon: <Brain className="w-5 h-5 text-app-muted" />,
        },
      ],
    },
    {
      label: 'Experience and tools',
      items: [
        {
          id: 'appearance',
          title: 'Appearance',
          desc: 'Theme, accent color & density',
          keywords: 'appearance light dark theme accent color density code',
          icon: <Contrast className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'voice',
          title: 'Voice & Speech',
          desc: `${settings.assistantVoice.split(' ')[0]} · EN / தமிழ் voice`,
          keywords: 'voice speech tts input speed language detection',
          icon: <Volume2 className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'tools',
          title: 'Tools & Integrations',
          desc: 'Web, Python & MCP servers',
          keywords: 'tools integrations web search pdf python mcp api',
          icon: <Puzzle className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'notifications',
          title: 'Notifications',
          desc: 'Alerts & approval requests',
          keywords: 'notifications push alerts task approval updates',
          icon: <Bell className="w-5 h-5 text-app-muted" />,
        },
      ],
    },
    {
      label: 'Privacy, usage and support',
      items: [
        {
          id: 'privacy',
          title: 'Privacy & Security',
          desc: '2FA, retention & data export',
          keywords: 'privacy security 2fa sessions retention export delete',
          icon: <Shield className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'usage',
          title: 'Usage & Activity',
          desc: `1.42M tokens · ${182 + threads.length} chats`,
          keywords: 'usage activity tokens conversations model history',
          icon: <BarChart3 className="w-5 h-5 text-app-muted" />,
        },
        {
          id: 'about',
          title: 'About & Support',
          desc: 'Help center · v2.4.0',
          keywords: 'about support help feedback report privacy terms version',
          icon: <Info className="w-5 h-5 text-app-muted" />,
        },
      ],
    },
  ];

  const allMeta = groups.flatMap((g) => g.items);
  const currentMeta = allMeta.find((m) => m.id === activeCat) || null;
  const q = searchQuery.trim().toLowerCase();

  const headerTitle = showAuth
    ? isSignUp
      ? 'Create account'
      : 'Sign in'
    : currentMeta
      ? currentMeta.title
      : 'Settings';

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ email: authEmail.trim() || profile.email });
    setShowAuth(false);
    showToast(isSignUp ? 'Account created & signed in' : 'Signed in successfully');
  };

  const renderCategoryContent = (cat: CategoryId) => {
    switch (cat) {
      case 'account': {
        const currentDeviceCount = devices.length;
        const accountInitial = (profile.name || 'A').charAt(0).toUpperCase();
        return (
          <>
            {/* Profile Summary Card */}
            <div className="rounded-2xl bg-app-surface border border-app-border p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarSelected}
                  />
                  <button
                    type="button"
                    title="Change profile photo"
                    onClick={() => avatarInputRef.current?.click()}
                    className="relative w-14 h-14 rounded-full overflow-hidden bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-[18px] border border-app-border shrink-0 group cursor-pointer"
                  >
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt={profile.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{accountInitial}</span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 h-5 bg-black/55 text-white flex items-center justify-center opacity-90 group-hover:opacity-100">
                      <Camera className="w-3 h-3" />
                    </span>
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[15.5px] font-semibold text-app-text truncate">
                        {profile.name}
                      </p>
                      <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[10.5px] font-semibold shrink-0">
                        {profile.plan}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-app-muted truncate">{profile.email}</p>
                    <div className="flex items-center gap-3 mt-1">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="text-[11.5px] font-medium text-primary hover:underline"
                      >
                        {profile.avatarUrl ? 'Change photo' : 'Upload photo'}
                      </button>
                      {profile.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            updateProfile({ avatarUrl: '' });
                            showToast('Profile photo removed');
                          }}
                          className="text-[11.5px] font-medium text-error hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(profile.name);
                    setDraftEmail(profile.email);
                    setProfileSheetOpen(true);
                  }}
                  className="min-h-9 px-4 rounded-full bg-app-secondary text-[12px] font-semibold text-app-text hover:bg-app-border/70 transition-colors shrink-0"
                >
                  Edit
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-app-border text-center">
                <div className="rounded-xl bg-app-secondary/60 py-2 px-2">
                  <p className="text-[15px] font-bold text-app-text tabular-nums">{threads.length}</p>
                  <p className="text-[11px] text-app-muted">Chats</p>
                </div>
                <div className="rounded-xl bg-app-secondary/60 py-2 px-2">
                  <p className="text-[15px] font-bold text-app-text tabular-nums">{currentDeviceCount}</p>
                  <p className="text-[11px] text-app-muted">Devices</p>
                </div>
                <div className="rounded-xl bg-app-secondary/60 py-2 px-2">
                  <p className="text-[15px] font-bold text-primary">{profile.plan}</p>
                  <p className="text-[11px] text-app-muted">Plan</p>
                </div>
              </div>
            </div>

            {/* Security & Sign-in */}
            <div className="flex flex-col gap-1.5">
              <p className="text-[12px] font-semibold text-app-muted px-1">Security</p>
              <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-error-container/30 transition-colors"
                >
                  <div>
                    <p className="text-[14px] font-semibold text-error">Sign out</p>
                    <p className="text-[12px] text-app-muted">End session on this browser</p>
                  </div>
                  <LogOut className="w-4 h-4 text-error shrink-0" />
                </button>
                <SwitchRow
                  label="Biometric / Passkey sign-in"
                  desc="Use device passkey for faster login"
                  checked={settings.biometricLogin}
                  onChange={(v) => {
                    updateSettings({ biometricLogin: v });
                    showToast(`Passkey ${v ? 'enabled' : 'disabled'}`);
                  }}
                />
              </div>
            </div>

            {/* Active Devices */}
            <div className="flex flex-col gap-1.5">
              <p className="text-[12px] font-semibold text-app-muted px-1">
                Active devices ({currentDeviceCount})
              </p>
              <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
                {devices.map((dev) => (
                  <div key={dev.id} className="px-4 py-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-app-text truncate">{dev.name}</p>
                      <p className="text-[12px] text-app-muted truncate">
                        {dev.location} · {dev.lastActive}
                      </p>
                    </div>
                    {dev.isCurrent ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-semibold shrink-0">
                        This device
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => revokeDevice(dev.id)}
                        className="min-h-8 px-3 rounded-full bg-error-container/25 text-[12px] font-semibold text-error hover:bg-error-container/45 transition-colors shrink-0"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Session & Data Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowAuth(true);
                  setActiveCat(null);
                  showToast('Signed out of session');
                }}
                className="w-full min-h-11 rounded-2xl border border-app-border bg-app-surface px-4 inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-app-text hover:bg-app-secondary transition-colors"
              >
                <LogOut className="w-4 h-4 text-app-muted" />
                <span>Sign out</span>
              </button>
              <button
                type="button"
                onClick={() => setClearDialogOpen(true)}
                className="w-full min-h-11 rounded-2xl border border-error/40 bg-error-container/20 px-4 inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-error hover:bg-error-container/40 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear chat history</span>
              </button>
            </div>
          </>
        );
      }

      case 'personalization':
        return (
          <>
            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SelectRow
                label="Base personality"
                desc="Default tone across chats"
                value={settings.personality}
                options={['Balanced', 'Concise', 'Technical', 'Friendly', 'Tutor']}
                onChange={(v) => {
                  updateSettings({ personality: v });
                  showToast(`Base personality: ${v}`);
                }}
              />
              <SelectRow
                label="Response length"
                desc="Detail level for explanations"
                value={settings.responseLength}
                options={['Short', 'Standard', 'Detailed']}
                onChange={(v) => {
                  updateSettings({ responseLength: v });
                  showToast(`Response length: ${v}`);
                }}
              />
              <SelectRow
                label="Preferred language"
                desc="Primary UI and reply language"
                value={settings.preferredLanguage}
                options={['English (US)', 'English + தமிழ்', 'தமிழ் (Tamil)']}
                onChange={(v) => {
                  updateSettings({ preferredLanguage: v });
                  showToast(`Preferred language: ${v}`);
                }}
              />
              <SwitchRow
                label="Auto-detect Tamil / English"
                desc="Match the language you type in"
                checked={settings.autoDetectTamil}
                onChange={(v) => {
                  updateSettings({ autoDetectTamil: v });
                  showToast(`Auto-detect ${v ? 'enabled' : 'disabled'}`);
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftAbout(settings.customAbout);
                setDraftStyle(settings.customStyle);
                setInstructionsSheetOpen(true);
              }}
              className="w-full rounded-2xl bg-app-surface border border-app-border px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-app-secondary/50 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-app-text">Custom instructions</p>
                <p className="text-[12px] text-app-muted truncate">{settings.customStyle}</p>
              </div>
              <Pencil className="w-4 h-4 text-app-muted shrink-0" />
            </button>
          </>
        );

      case 'models':
        return (
          <>
            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SelectRow
                label="Default model"
                desc="Primary assistant engine"
                value={settings.defaultModel}
                options={['Ziv-4o (Fast)', 'Ziv-4.5 Reasoning', 'Ziv-Mini (Lite)']}
                onChange={(v) => {
                  updateSettings({ defaultModel: v });
                  showToast(`Default model: ${v}`);
                }}
              />
              <SelectRow
                label="Compute routing"
                desc="Cloud vs on-device preference"
                value={settings.computeRouting}
                options={['Cloud (Recommended)', 'Hybrid', 'Local Only']}
                onChange={(v) => {
                  updateSettings({ computeRouting: v });
                  showToast(`Compute routing: ${v}`);
                }}
              />
              <SwitchRow
                label="Auto-fallback on rate limit"
                desc="Switch to Ziv-Mini if busy"
                checked={settings.autoFallback}
                onChange={(v) => {
                  updateSettings({ autoFallback: v });
                  showToast(`Auto-fallback ${v ? 'enabled' : 'disabled'}`);
                }}
              />
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SliderRow
                id="temp-slider"
                label="Temperature (Creativity)"
                min={0}
                max={1}
                step={0.1}
                value={settings.temperature}
                unit=""
                onChange={(v) => updateSettings({ temperature: v })}
              />
              <SliderRow
                id="tokens-slider"
                label="Max output tokens"
                min={512}
                max={8192}
                step={512}
                value={settings.maxTokens}
                unit=""
                onChange={(v) => updateSettings({ maxTokens: v })}
              />
            </div>
          </>
        );

      case 'agent':
        return (
          <>
            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SwitchRow
                label="Autonomous planning"
                desc="Break complex goals into steps"
                checked={settings.autonomousPlanning}
                onChange={(v) => {
                  updateSettings({ autonomousPlanning: v });
                  showToast(`Autonomous planning ${v ? 'enabled' : 'disabled'}`);
                }}
              />
              <SwitchRow
                label="Require approval for actions"
                desc="Ask before file edits or external calls"
                checked={settings.requireApproval}
                onChange={(v) => {
                  updateSettings({ requireApproval: v });
                  showToast(`Action approvals ${v ? 'enabled' : 'disabled'}`);
                }}
              />
              <SwitchRow
                label="Background task execution"
                desc="Continue long runs when minimized"
                checked={settings.backgroundExecution}
                onChange={(v) => {
                  updateSettings({ backgroundExecution: v });
                  showToast(`Background execution ${v ? 'enabled' : 'disabled'}`);
                }}
              />
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SliderRow
                id="agent-steps"
                label="Max agent iterations"
                min={3}
                max={25}
                step={1}
                value={settings.maxAgentSteps}
                unit=" steps"
                onChange={(v) => updateSettings({ maxAgentSteps: v })}
              />
              <SelectRow
                label="Step timeout"
                desc="Max wait per tool call"
                value={settings.stepTimeout}
                options={['15 seconds', '30 seconds', '60 seconds']}
                onChange={(v) => {
                  updateSettings({ stepTimeout: v });
                  showToast(`Step timeout: ${v}`);
                }}
              />
            </div>
          </>
        );

      case 'memory':
        return (
          <>
            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SwitchRow
                label="Reference saved memories"
                desc="Personalize replies across sessions"
                checked={settings.referenceMemories}
                onChange={(v) => updateSettings({ referenceMemories: v })}
              />
              <SwitchRow
                label="Document Library RAG"
                desc="Search uploaded PDFs and notes"
                checked={settings.documentRag}
                onChange={(v) => updateSettings({ documentRag: v })}
              />
              <SwitchRow
                label="Temporary chat by default"
                desc="Start new chats without saving memory"
                checked={settings.temporaryChatDefault}
                onChange={(v) => updateSettings({ temporaryChatDefault: v })}
              />
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-semibold text-app-text">Saved memories</p>
                {settings.savedMemories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings({ savedMemories: [] });
                      showToast('Saved memories cleared');
                    }}
                    className="text-[12px] font-semibold text-error hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {settings.savedMemories.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {settings.savedMemories.map((mem, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-app-secondary px-3 py-2.5 text-[13.5px] text-app-text"
                    >
                      {mem}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-5 text-center flex flex-col items-center gap-1">
                  <Brain className="w-6 h-6 text-app-muted" />
                  <p className="text-[12.5px] text-app-muted">No saved memories yet</p>
                </div>
              )}
            </div>
          </>
        );

      case 'appearance':
        return (
          <>
            <div className="rounded-2xl bg-app-surface border border-app-border p-4 flex flex-col gap-3">
              <p className="text-[14px] font-semibold text-app-text">Theme mode</p>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-app-secondary">
                {(['light', 'dark'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      updateSettings({ theme: mode });
                      showToast(`Theme set to ${mode}`);
                    }}
                    className={`px-3 py-2 rounded-full text-[13px] font-medium capitalize transition-colors ${
                      settings.theme === mode
                        ? 'bg-app-surface text-app-text shadow-sm'
                        : 'text-app-muted hover:text-app-text'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border p-4 flex flex-col gap-3">
              <p className="text-[14px] font-semibold text-app-text">Accent color</p>
              <div className="flex items-center gap-3 flex-wrap">
                {ACCENT_SWATCHES.map((swatch) => {
                  const selected = settings.accent === swatch.name;
                  return (
                    <button
                      key={swatch.name}
                      type="button"
                      aria-label={swatch.name}
                      aria-checked={selected}
                      onClick={() => {
                        updateSettings({ accent: swatch.name as AccentColorName });
                        showToast(`Theme color: ${swatch.name}`);
                      }}
                      style={{ backgroundColor: swatch.hex }}
                      className={`w-9 h-9 rounded-full transition-transform active:scale-95 ${
                        selected ? 'ring-2 ring-offset-2 ring-offset-app-surface ring-app-text' : ''
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SelectRow
                label="Message density"
                desc="Spacing between chat bubbles"
                value={settings.messageDensity}
                options={['Comfortable', 'Compact']}
                onChange={(v) =>
                  updateSettings({ messageDensity: v as 'Comfortable' | 'Compact' })
                }
              />
              <SwitchRow
                label="Monospace code blocks"
                desc="Use Source Code Pro for snippets"
                checked={settings.monospaceCode}
                onChange={(v) => updateSettings({ monospaceCode: v })}
              />
            </div>
          </>
        );

      case 'voice':
        return (
          <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
            <SelectRow
              label="Assistant voice"
              desc="Playback persona"
              value={settings.assistantVoice}
              options={['Aria (Warm EN/தமிழ்)', 'Kavi (Tamil Native)', 'Nova (Neutral EN)']}
              onChange={(v) => {
                updateSettings({ assistantVoice: v });
                showToast(`Voice: ${v}`);
              }}
            />
            <SliderRow
              id="voice-speed"
              label="Speech speed"
              min={0.75}
              max={1.5}
              step={0.25}
              value={settings.speechSpeed}
              unit="x"
              onChange={(v) => updateSettings({ speechSpeed: v })}
            />
            <SwitchRow
              label="Hands-free voice mode"
              desc="Auto-send after 1.5s pause"
              checked={settings.handsFreeVoice}
              onChange={(v) => updateSettings({ handsFreeVoice: v })}
            />
            <SwitchRow
              label="Read replies aloud"
              desc="Automatically play TTS responses"
              checked={settings.readRepliesAloud}
              onChange={(v) => updateSettings({ readRepliesAloud: v })}
            />
          </div>
        );

      case 'tools':
        return (
          <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
            <SwitchRow
              label="Web Search"
              desc="Live citations and current facts"
              checked={settings.toolWebSearch}
              onChange={(v) => updateSettings({ toolWebSearch: v })}
            />
            <SwitchRow
              label="Code & Python Sandbox"
              desc="Run data analysis and charts"
              checked={settings.toolPythonSandbox}
              onChange={(v) => updateSettings({ toolPythonSandbox: v })}
            />
            <SwitchRow
              label="PDF & Document OCR"
              desc="Extract tables from scanned files"
              checked={settings.toolPdfOcr}
              onChange={(v) => updateSettings({ toolPdfOcr: v })}
            />
            <SwitchRow
              label="MCP Workspace Bridge"
              desc="Connect local developer tools"
              checked={settings.toolMcpBridge}
              onChange={(v) => updateSettings({ toolMcpBridge: v })}
            />
          </div>
        );

      case 'notifications':
        return (
          <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
            <SwitchRow
              label="Agent task completion"
              desc="Notify when long tasks finish"
              checked={settings.notifyTaskDone}
              onChange={(v) => updateSettings({ notifyTaskDone: v })}
            />
            <SwitchRow
              label="Approval requests"
              desc="Alert when an agent needs confirmation"
              checked={settings.notifyApproval}
              onChange={(v) => updateSettings({ notifyApproval: v })}
            />
            <SwitchRow
              label="Product updates"
              desc="Release notes and new model alerts"
              checked={settings.notifyProductUpdates}
              onChange={(v) => updateSettings({ notifyProductUpdates: v })}
            />
          </div>
        );

      case 'privacy':
        return (
          <>
            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <SwitchRow
                label="Improve model for everyone"
                desc="Allow anonymized chats for training"
                checked={settings.improveModel}
                onChange={(v) => updateSettings({ improveModel: v })}
              />
              <SelectRow
                label="Chat history retention"
                desc="Auto-delete older threads"
                value={settings.chatRetention}
                options={['Keep forever', '90 days', '30 days']}
                onChange={(v) => {
                  updateSettings({ chatRetention: v });
                  showToast(`Retention: ${v}`);
                }}
              />
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              <button
                type="button"
                onClick={() => showToast('Data export requested — check email')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-app-secondary/50 transition-colors"
              >
                <span className="text-[14px] font-semibold text-app-text">Export my data</span>
                <Download className="w-4 h-4 text-app-muted" />
              </button>
              <button
                type="button"
                onClick={() => setClearDialogOpen(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left text-error hover:bg-error-container/30 transition-colors"
              >
                <span className="text-[14px] font-semibold">Clear all chat history</span>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </>
        );

      case 'usage':
        return (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-app-surface border border-app-border p-4">
                <p className="text-[12px] text-app-muted">Tokens used</p>
                <p className="text-[20px] font-bold text-app-text tabular-nums mt-1">1.42M</p>
              </div>
              <div className="rounded-2xl bg-app-surface border border-app-border p-4">
                <p className="text-[12px] text-app-muted">Conversations</p>
                <p className="text-[20px] font-bold text-app-text tabular-nums mt-1">
                  {182 + threads.length}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-app-surface border border-app-border p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-app-text">Pro monthly quota</span>
                <span className="text-[12px] font-semibold text-primary tabular-nums">57%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-app-secondary overflow-hidden">
                <div className="h-full w-[57%] rounded-full bg-primary" />
              </div>
              <p className="text-[12px] text-app-muted">Resets on Jan 1, 2027</p>
            </div>
          </>
        );

      case 'about':
        return (
          <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between">
              <span className="text-[14px] font-semibold text-app-text">Version</span>
              <span className="text-[12px] text-app-muted font-mono tabular-nums">
                v2.4.0 (build 842)
              </span>
            </div>
            <button
              type="button"
              onClick={() => showToast('Opening Help Center')}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-app-secondary/50 transition-colors"
            >
              <span className="text-[14px] font-semibold text-app-text">Help Center</span>
              <ExternalLink className="w-4 h-4 text-app-muted" />
            </button>
            <button
              type="button"
              onClick={() => showToast('Terms & Privacy Policy')}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-app-secondary/50 transition-colors"
            >
              <span className="text-[14px] font-semibold text-app-text">Terms &amp; Privacy</span>
              <ChevronRight className="w-4 h-4 text-app-muted" />
            </button>
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col min-h-screen w-full bg-app-bg">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-app-bg/95 backdrop-blur-sm px-4 lg:px-8 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeCat ? (
            <button
              type="button"
              aria-label="Back to settings categories"
              onClick={() => setActiveCat(null)}
              className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-app-text hover:bg-app-secondary transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : !sidebarOpen ? (
            <button
              type="button"
              aria-label="Open navigation sidebar"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-app-text hover:bg-app-secondary transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          ) : null}
          <h1 className="text-[20px] font-bold text-app-text truncate">{headerTitle}</h1>
        </div>

        {activeCat && !showAuth && (
          <button
            type="button"
            onClick={() => resetSettingsCategory(activeCat)}
            className="min-h-8 px-3.5 rounded-full bg-app-secondary text-[12px] font-medium text-app-text hover:bg-app-border/70 transition-colors shrink-0"
          >
            Reset
          </button>
        )}
      </header>

      <main className="flex-1 px-4 lg:px-8 pt-1 pb-16 flex justify-center">
        <div className="w-full max-w-2xl flex flex-col gap-3.5">
          {showAuth ? (
            /* Sign-in / Sign-up View */
            <section className="pt-4 flex flex-col gap-5">
              <div className="flex flex-col items-center text-center gap-2.5">
                <div className="w-14 h-14 rounded-full bg-white border border-app-border p-1.5 shadow-sm overflow-hidden">
                  <img
                    src={ZIV_LOGO_URL}
                    alt="Ziv Think"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <h2 className="text-[22px] font-bold text-app-text">
                    {isSignUp ? 'Create your account' : 'Welcome back'}
                  </h2>
                  <p className="text-[13.5px] text-app-muted">
                    {isSignUp
                      ? 'Start syncing your chats, files, and Tamil/English workspace.'
                      : 'Sign in to sync your chats, library, and preferences.'}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleAuthSubmit}
                className="rounded-2xl bg-app-surface border border-app-border p-5 flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-email" className="text-[12px] font-medium text-app-muted">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full min-h-11 rounded-xl border border-app-border bg-app-secondary px-3.5 text-[14px] text-app-text focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="text-[12px] font-medium text-app-muted">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => showToast('Password reset link sent to email')}
                      className="text-[12px] font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full min-h-11 rounded-xl border border-app-border bg-app-secondary pl-3.5 pr-11 text-[14px] text-app-text focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-border/40"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-11 rounded-full bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-dark transition-colors"
                >
                  {isSignUp ? 'Create account' : 'Sign in'}
                </button>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-app-border" />
                  <span className="text-[12px] text-app-muted">or</span>
                  <div className="flex-1 h-px bg-app-border" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowAuth(false);
                    showToast('Signed in via Passkey');
                  }}
                  className="w-full min-h-11 rounded-full border border-app-border bg-app-bg px-4 inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-app-text hover:bg-app-secondary transition-colors"
                >
                  <KeyRound className="w-4 h-4 text-primary" />
                  <span>Sign in with Passkey</span>
                </button>
              </form>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSignUp((v) => !v)}
                  className="text-[13px] text-app-muted hover:text-app-text"
                >
                  {isSignUp ? (
                    <>
                      Already have an account?{' '}
                      <span className="text-primary font-semibold">Sign in</span>
                    </>
                  ) : (
                    <>
                      Don&apos;t have an account?{' '}
                      <span className="text-primary font-semibold">Sign up</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAuth(false)}
                  className="text-[12px] text-app-muted hover:underline"
                >
                  Back to Settings
                </button>
              </div>
            </section>
          ) : activeCat && currentMeta ? (
            /* Category Detail Sub-Screen */
            <section className="flex flex-col gap-4">
              <p className="text-[13.5px] text-app-muted">{currentMeta.desc}</p>
              {renderCategoryContent(activeCat)}
            </section>
          ) : (
            /* 12-Category List View */
            <>
              <div className="relative flex items-center">
                <Search className="absolute left-3.5 w-4 h-4 text-app-muted pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search settings..."
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-app-surface border border-app-border text-[14px] text-app-text placeholder:text-app-muted focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              {/* User Identity Row */}
              <button
                type="button"
                onClick={() => setActiveCat('account')}
                className="w-full text-left rounded-2xl bg-app-surface border border-app-border px-4 py-3 flex items-center justify-between gap-3 hover:bg-app-secondary/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-app-border shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[14.5px] font-semibold text-app-text truncate">
                        {profile.name}
                      </h2>
                      <span className="text-[11px] font-semibold text-primary">
                        {profile.plan}
                      </span>
                    </div>
                    <p className="text-[12px] text-app-muted truncate">{profile.email}</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-app-muted shrink-0" />
              </button>

              {groups.map((group) => {
                const visibleItems = group.items.filter(
                  (item) =>
                    !q ||
                    item.title.toLowerCase().includes(q) ||
                    item.desc.toLowerCase().includes(q) ||
                    item.keywords.toLowerCase().includes(q)
                );
                if (visibleItems.length === 0) return null;
                return (
                  <section key={group.label} aria-label={group.label} className="flex flex-col gap-1">
                    <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
                      {visibleItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveCat(item.id)}
                          className="w-full min-h-14 px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-app-secondary/50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="shrink-0">{item.icon}</span>
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-app-text truncate">
                                {item.title}
                              </p>
                              <p className="text-[12px] text-app-muted truncate">
                                {item.desc}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-app-muted shrink-0" />
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setShowAuth(true);
                  showToast('Signed out of session');
                }}
                className="w-full min-h-12 rounded-2xl bg-app-surface border border-app-border px-4 flex items-center gap-3 text-left text-error hover:bg-error-container/30 transition-colors"
              >
                <LogOut className="w-5 h-5" />
                <span className="text-[14px] font-semibold">Log out</span>
              </button>
            </>
          )}
        </div>
      </main>

      {/* Edit Profile Sheet */}
      {profileSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfileSheetOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 dark:bg-slate-950/60"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-app-surface border border-app-border px-5 pt-3 pb-6 flex flex-col gap-4 shadow-xl">
            <div className="w-10 h-1 rounded-full bg-app-border mx-auto sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-app-text">Account</h2>
              <button
                type="button"
                aria-label="Close account sheet"
                onClick={() => setProfileSheetOpen(false)}
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-name-input" className="text-[12px] font-medium text-app-muted">
                Display name
              </label>
              <input
                id="profile-name-input"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-app-border bg-app-secondary px-3.5 text-[14px] text-app-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-email-input" className="text-[12px] font-medium text-app-muted">
                Email address
              </label>
              <input
                id="profile-email-input"
                type="email"
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-11 rounded-xl border border-app-border bg-app-secondary px-3.5 text-[14px] text-app-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-app-secondary flex items-center justify-between">
              <div>
                <p className="text-[14px] font-semibold text-app-text">Ziv Think {profile.plan}</p>
                <p className="text-[12px] text-app-muted">Active workspace plan</p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-semibold">
                Active
              </span>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileSheetOpen(false)}
                className="min-h-10 px-4 rounded-full text-[13px] font-semibold text-app-muted hover:bg-app-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !draftName.trim() ||
                  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draftEmail.trim()) ||
                  (draftName.trim() === profile.name && draftEmail.trim() === profile.email)
                }
                onClick={() => {
                  const nextName = draftName.trim();
                  const nextEmail = draftEmail.trim();
                  if (!nextName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) return;
                  updateProfile({ name: nextName, email: nextEmail });
                  setProfileSheetOpen(false);
                  showToast('Profile updated');
                }}
                className="min-h-10 px-5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-dark disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Instructions Sheet */}
      {instructionsSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInstructionsSheetOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 dark:bg-slate-950/60"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-app-surface border border-app-border px-5 pt-3 pb-6 flex flex-col gap-4 shadow-xl">
            <div className="w-10 h-1 rounded-full bg-app-border mx-auto sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-app-text">Custom instructions</h2>
              <button
                type="button"
                aria-label="Close custom instructions"
                onClick={() => setInstructionsSheetOpen(false)}
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="inst-about" className="text-[12px] font-medium text-app-muted">
                What would you like the assistant to know about you?
              </label>
              <textarea
                id="inst-about"
                rows={2}
                value={draftAbout}
                onChange={(e) => setDraftAbout(e.target.value)}
                className="w-full resize-none rounded-xl border border-app-border bg-app-secondary px-3 py-2 text-[14px] text-app-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="inst-style" className="text-[12px] font-medium text-app-muted">
                How would you like it to respond?
              </label>
              <textarea
                id="inst-style"
                rows={2}
                value={draftStyle}
                onChange={(e) => setDraftStyle(e.target.value)}
                className="w-full resize-none rounded-xl border border-app-border bg-app-secondary px-3 py-2 text-[14px] text-app-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setInstructionsSheetOpen(false)}
                className="min-h-10 px-4 rounded-full text-[13px] font-semibold text-app-muted hover:bg-app-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({
                    customAbout: draftAbout.trim(),
                    customStyle: draftStyle.trim(),
                  });
                  setInstructionsSheetOpen(false);
                  showToast('Custom instructions saved');
                }}
                className="min-h-10 px-5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-dark"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Chat History Dialog */}
      {clearDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setClearDialogOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 dark:bg-slate-950/60 px-4"
        >
          <div className="w-full max-w-xs rounded-2xl bg-app-surface border border-app-border p-5 flex flex-col gap-3.5 shadow-xl">
            <h2 className="text-[16px] font-semibold text-app-text">Clear chat history?</h2>
            <p className="text-[13.5px] text-app-muted">
              All past conversations will be removed from this device.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearDialogOpen(false)}
                className="min-h-9 px-4 rounded-full text-[12px] font-semibold text-app-muted hover:bg-app-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  clearChatHistory();
                  setClearDialogOpen(false);
                }}
                className="min-h-9 px-4 rounded-full bg-error text-white text-[12px] font-semibold hover:opacity-90"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
