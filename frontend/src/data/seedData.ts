import type {
  AccentColorName,
  AppSettings,
  ChatThread,
  DeviceSession,
  ExploreArticle,
  LibraryFile,
  LibraryFolder,
  ToolOption,
  UserProfile,
} from '../types';

export const ZIV_LOGO_URL = '/zt_logo.jpg';
export const CLOUD_LOGO_URL =
  'https://raw.githubusercontent.com/pandeeswaran-08/Ziv-Think-AI/main/frontend/public/zt_logo.jpg';

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  email: '',
  plan: 'Member',
  avatarUrl: '',
};

export const INITIAL_DEVICES: DeviceSession[] = [
  {
    id: 'dev-1',
    name: 'This Browser',
    location: 'Current session',
    lastActive: 'Active now',
    isCurrent: true,
  },
];

export const ACCENT_SWATCHES: Array<{ name: AccentColorName; hex: string }> = [
  { name: 'Black', hex: '#111315' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Emerald', hex: '#16A34A' },
  { name: 'Violet', hex: '#7C3AED' },
  { name: 'Amber', hex: '#D97706' },
  { name: 'Rose', hex: '#E11D48' },
];

export const TOOL_OPTIONS: ToolOption[] = [
  { id: 'searchWeb', shortName: 'Search', label: 'Search the web' },
  { id: 'writeCode', shortName: 'Write', label: 'Write or code' },
  { id: 'deepResearch', shortName: 'Deep Search', label: 'Run deep research' },
  { id: 'thinkLonger', shortName: 'Think', label: 'Think for longer' },
];

export const ROBOT_AGENTS = [
  { value: 'ZIV General', label: 'ZIV General Assistant' },
  { value: 'Deep Research Agent', label: 'Deep Research Agent' },
  { value: 'Code Copilot', label: 'Code Copilot' },
  { value: 'Tamil Voice Concierge', label: 'Tamil Voice Concierge' },
  { value: 'Document Summarizer', label: 'Document Summarizer' },
];

export const INITIAL_FOLDERS: LibraryFolder[] = [];
export const INITIAL_FILES: LibraryFile[] = [];
export const INITIAL_ARTICLES: ExploreArticle[] = [];
export const INITIAL_THREADS: ChatThread[] = [];

export const DEFAULT_SETTINGS: AppSettings = {
  personality: 'Balanced',
  responseLength: 'Standard',
  preferredLanguage: 'English + தமிழ்',
  autoDetectTamil: true,
  customAbout: '',
  customStyle: 'Keep answers concise, structured, and easy to scan.',
  defaultModel: 'Ziv-4o (Fast)',
  computeRouting: 'Cloud (Recommended)',
  autoFallback: true,
  temperature: 0.7,
  maxTokens: 4096,
  autonomousPlanning: true,
  requireApproval: true,
  backgroundExecution: false,
  maxAgentSteps: 10,
  stepTimeout: '30 seconds',
  referenceMemories: true,
  documentRag: true,
  temporaryChatDefault: false,
  savedMemories: [],
  theme: 'light',
  accent: 'Black',
  messageDensity: 'Comfortable',
  monospaceCode: true,
  assistantVoice: 'Aria (Warm EN/தமிழ்)',
  speechSpeed: 1.0,
  handsFreeVoice: true,
  readRepliesAloud: false,
  toolWebSearch: true,
  toolPythonSandbox: true,
  toolPdfOcr: true,
  toolMcpBridge: false,
  notifyTaskDone: true,
  notifyApproval: true,
  notifyProductUpdates: false,
  biometricLogin: true,
  improveModel: false,
  chatRetention: 'Keep forever',
};

export const FEEDBACK_REASONS = [
  'Not factually correct',
  "Didn't follow instructions",
  'Too verbose',
  'Incomplete',
  'Other',
];
