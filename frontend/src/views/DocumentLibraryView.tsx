import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FolderX,
  Grid2x2,
  Home,
  Image as ImageIcon,
  Link2,
  List,
  ListFilter,
  Menu,
  MessageSquare,
  Minus,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LibraryFile } from '../types';
import {
  deleteVectorDocument,
  formatFileSize,
  ingestRagDocument,
  scrapeUrlToLibrary,
  uploadVectorFile,
} from '../utils/api';
import { VectorIndexPanel } from '../components/VectorIndexPanel';

const FORMAT_OPTIONS = ['ALL', 'PDF', 'DOCX', 'TXT', 'CSV'] as const;
const LIB_TABS = [
  { id: 'all', label: 'All Files' },
  { id: 'documents', label: 'Documents' },
  { id: 'images', label: 'Images' },
  { id: 'ai_generated', label: 'AI Generated' },
  { id: 'reports', label: 'Research Reports' },
  { id: 'recent', label: 'Recent' },
] as const;

function FileTypeIcon({ type, className = 'w-4 h-4' }: { type: string; className?: string }) {
  if (['PNG', 'JPG', 'JPEG', 'WEBP'].includes(type)) return <ImageIcon className={className} />;
  if (['CSV', 'XLSX'].includes(type)) return <FileSpreadsheet className={className} />;
  return <FileText className={className} />;
}

export function DocumentLibraryView() {
  const {
    sidebarOpen,
    setSidebarOpen,
    folders,
    setFolders,
    files,
    setFiles,
    selectedLibraryFileId,
    setSelectedLibraryFileId,
    launchChatWithPrompt,
    showToast,
  } = useApp();

  const [activeFormat, setActiveFormat] = useState<string>('ALL');
  const [sortMode, setSortMode] = useState<'recent' | 'name'>('recent');
  const [activeTab, setActiveTab] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);

  // Dropdown menus
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  // Modals / Sheets
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [actionsFileId, setActionsFileId] = useState<string | null>(null);
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [isScrapingUrl, setIsScrapingUrl] = useState(false);
  const [nameModal, setNameModal] = useState<{ mode: 'create-folder' | 'rename-file'; targetId?: string; value: string } | null>(null);
  const [deleteFileId, setDeleteFileId] = useState<string | null>(null);
  const [vectorPanelOpen, setVectorPanelOpen] = useState(false);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Open file if navigated from sidebar
  useEffect(() => {
    if (selectedLibraryFileId) {
      setPreviewFileId(selectedLibraryFileId);
      setPreviewPage(1);
      setPreviewZoom(100);
      setSelectedLibraryFileId(null);
    }
  }, [selectedLibraryFileId, setSelectedLibraryFileId]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setFormatMenuOpen(false);
        setNewMenuOpen(false);
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = files.filter((f) => {
      if (activeFolderId && f.folderId !== activeFolderId) return false;
      if (activeTab === 'documents' && !['PDF', 'DOCX', 'TXT', 'MD', 'CSV', 'XLSX', 'PPTX'].includes(f.type)) {
        return false;
      }
      if (activeTab === 'images' && !['PNG', 'JPG', 'JPEG', 'WEBP'].includes(f.type)) return false;
      if (activeTab === 'ai_generated' && f.source === 'Uploaded') return false;
      if (activeTab === 'reports' && f.category !== 'reports') return false;
      if (activeTab === 'recent' && f.order > 4) return false;
      if (activeFormat !== 'ALL' && f.type !== activeFormat) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.type.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sortMode === 'name' ? a.name.localeCompare(b.name) : a.order - b.order
    );
  }, [files, activeFolderId, activeTab, activeFormat, searchQuery, sortMode]);

  const activeFolder = folders.find((f) => f.id === activeFolderId) || null;
  const previewFile = files.find((f) => f.id === previewFileId) || null;
  const actionsFile = files.find((f) => f.id === actionsFileId) || null;

  const addUploadedFiles = (fileList: File[]) => {
    if (!fileList.length) return;
    setUploadSheetOpen(false);

    fileList.forEach((file) => {
      const ext = (file.name.split('.').pop() || 'TXT').toUpperCase();
      const isImg = ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(ext);
      const isText = /\.(txt|md|csv|json|html|htm|log)$/i.test(file.name) || file.type.startsWith('text/');
      const isIndexableDoc = /\.(pdf|docx|txt|md|csv|json|html|htm|log)$/i.test(file.name);
      const newId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const pushRecord = (patch: Partial<LibraryFile>) => {
        const record: LibraryFile = {
          id: newId,
          name: file.name,
          type: ext,
          size: formatFileSize(file.size),
          date: 'Just now',
          order: 0,
          category: isImg ? 'images' : 'documents',
          source: 'Uploaded',
          folderId: activeFolderId,
          previewText: 'Uploaded file ready for preview and ZIV chat.',
          ...patch,
        };
        setFiles((prev) => [record, ...prev]);
      };

      if (isImg) {
        const reader = new FileReader();
        reader.onload = () => {
          pushRecord({ imageSrc: typeof reader.result === 'string' ? reader.result : undefined });
        };
        reader.readAsDataURL(file);
      } else if (isIndexableDoc && !isText) {
        void uploadVectorFile(file, { documentId: newId })
          .then((res) => {
            pushRecord({
              pages: res.page_count,
              previewText: res.preview || `Indexed ${res.chunk_count} chunk(s) into local Vector DB.`,
            });
            showToast(`Indexed ${file.name} (${res.chunk_count} chunks)`);
          })
          .catch(() => {
            pushRecord({});
          });
      } else if (isText) {
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : 'Text file loaded.';
          pushRecord({ previewText: text });
          if (typeof reader.result === 'string' && reader.result.trim()) {
            void ingestRagDocument({
              id: newId,
              title: file.name,
              text: reader.result,
              sourceType: 'upload',
            });
          }
        };
        reader.readAsText(file);
      } else {
        pushRecord({});
      }
    });

    showToast(fileList.length === 1 ? `Added ${fileList[0].name}` : `${fileList.length} files added`);
  };

  const addQuickSample = (ext: string) => {
    setUploadSheetOpen(false);
    const fileName = `New_Upload.${ext.toLowerCase()}`;
    const record: LibraryFile = {
      id: `sample-${Date.now()}`,
      name: fileName,
      type: ext,
      size: '512 KB',
      date: 'Just now',
      order: 0,
      category: ['PNG', 'JPG'].includes(ext) ? 'images' : 'documents',
      source: 'Uploaded',
      folderId: activeFolderId,
      previewText: `Sample ${ext} document added to your Ziv Think library and ready for Q&A.`,
    };
    setFiles((prev) => [record, ...prev]);
    showToast(`Added ${fileName}`);
  };

  const handleImportUrl = async () => {
    const raw = importUrl.trim();
    if (!raw || isScrapingUrl) return;
    setIsScrapingUrl(true);
    try {
      const scraped = await scrapeUrlToLibrary(raw);
      const safeName = `${scraped.title.replace(/[^\p{L}\p{N}_\- ]+/gu, '').trim().slice(0, 48) || 'web_article'}.txt`;
      const record: LibraryFile = {
        id: scraped.indexedDoc.id,
        name: safeName,
        type: 'TXT',
        size: formatFileSize(new Blob([scraped.text]).size),
        date: 'Just now',
        order: 0,
        category: 'documents',
        source: 'Uploaded',
        folderId: activeFolderId,
        previewText: `${scraped.url}\n\n${scraped.text}`,
      };
      setFiles((prev) => [record, ...prev]);
      setImportUrl('');
      setUploadSheetOpen(false);
      showToast(`Scraped & indexed ${scraped.indexedDoc.chunkCount} chunks`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to scrape that URL');
    } finally {
      setIsScrapingUrl(false);
    }
  };

  const handleNameSubmit = () => {
    if (!nameModal) return;
    const val = nameModal.value.trim();
    if (!val) return;
    if (nameModal.mode === 'create-folder') {
      setFolders((prev) => [...prev, { id: `f-${Date.now()}`, name: val }]);
      showToast('Folder created');
    } else if (nameModal.targetId) {
      setFiles((prev) =>
        prev.map((f) => (f.id === nameModal.targetId ? { ...f, name: val } : f))
      );
      showToast('File renamed');
    }
    setNameModal(null);
  };

  const handleExportMarkdown = (file: LibraryFile) => {
    const md = `# ${file.name}\n\n- Type: ${file.type}\n- Size: ${file.size}\n- Source: ${file.source}\n\n${file.previewText}`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file.name.replace(/\.[^.]+$/, '')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported to Markdown');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setActiveFormat('ALL');
    setActiveTab('all');
    setActiveFolderId(null);
  };

  return (
    <div className="flex flex-col min-h-screen w-full bg-app-bg">
      {/* Header & Compact Toolbar */}
      <header className="sticky top-0 z-30 bg-app-bg/95 backdrop-blur-sm px-4 lg:px-8 pt-3 pb-2.5 flex flex-col gap-3">
        <div className="w-full max-w-5xl mx-auto flex flex-col gap-3">
          <div className="flex items-center gap-2">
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
            <h1 className="text-[22px] font-bold text-app-text">Library</h1>
            <button
              type="button"
              onClick={() => setVectorPanelOpen(true)}
              className="ml-auto h-9 px-3.5 rounded-full bg-app-secondary border border-app-border text-[12px] font-semibold text-app-text hover:bg-app-border/60 inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-primary" />
              <span>Search Index</span>
            </button>
          </div>

          {/* Toolbar */}
          <div ref={toolbarRef} className="flex items-center gap-2 w-full">
            {/* Format Filter */}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={formatMenuOpen}
                aria-label="Filter by file format"
                onClick={(e) => {
                  e.stopPropagation();
                  setFormatMenuOpen((v) => !v);
                  setNewMenuOpen(false);
                  setSortMenuOpen(false);
                }}
                className={`relative w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors ${
                  activeFormat !== 'ALL'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-app-secondary text-app-text hover:bg-app-border/60'
                }`}
              >
                <ListFilter className="w-4 h-4" />
              </button>

              {formatMenuOpen && (
                <div
                  role="menu"
                  className="absolute top-full left-0 mt-1.5 z-50 w-44 rounded-2xl bg-app-surface border border-app-border p-1.5 shadow-lg flex flex-col gap-0.5"
                >
                  {FORMAT_OPTIONS.map((fmt) => {
                    const selected = activeFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          setActiveFormat(fmt);
                          setFormatMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors ${
                          selected ? 'bg-app-secondary text-app-text' : 'text-app-text hover:bg-app-secondary'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {fmt === 'ALL' ? (
                            <FolderOpen className="w-4 h-4 text-app-muted" />
                          ) : (
                            <FileTypeIcon type={fmt} className="w-4 h-4 text-app-muted" />
                          )}
                          <span>{fmt === 'ALL' ? 'All formats' : fmt}</span>
                        </span>
                        {selected && <Check className="w-4 h-4 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Search Input */}
            <div className="relative flex-1 min-w-0 flex items-center">
              <Search className="absolute left-3.5 w-4 h-4 text-app-muted pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full h-10 pl-10 pr-8 rounded-full bg-app-surface border border-app-border text-[14px] text-app-text placeholder:text-app-muted focus:border-primary focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 w-6 h-6 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* New Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={newMenuOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setNewMenuOpen((v) => !v);
                  setFormatMenuOpen(false);
                  setSortMenuOpen(false);
                }}
                className="h-10 px-4 rounded-full bg-app-text text-app-bg hover:opacity-90 inline-flex items-center gap-1 text-[12px] font-semibold transition-opacity whitespace-nowrap"
              >
                <span>New</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {newMenuOpen && (
                <div
                  role="menu"
                  className="absolute top-full right-0 mt-1.5 z-50 w-44 rounded-2xl bg-app-surface border border-app-border p-1.5 shadow-lg flex flex-col gap-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setNewMenuOpen(false);
                      setUploadSheetOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-app-text hover:bg-app-secondary transition-colors"
                  >
                    <Upload className="w-4 h-4 text-app-muted" />
                    <span>Upload file</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setNewMenuOpen(false);
                      setUploadSheetOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-app-text hover:bg-app-secondary transition-colors"
                  >
                    <Link2 className="w-4 h-4 text-app-muted" />
                    <span>Import from URL</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={sortMenuOpen}
                aria-label="Sort and display options"
                onClick={(e) => {
                  e.stopPropagation();
                  setSortMenuOpen((v) => !v);
                  setFormatMenuOpen(false);
                  setNewMenuOpen(false);
                }}
                className="w-10 h-10 rounded-full bg-app-secondary text-app-text hover:bg-app-border/60 inline-flex items-center justify-center transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              {sortMenuOpen && (
                <div
                  role="menu"
                  className="absolute top-full right-0 mt-1.5 z-50 w-40 rounded-2xl bg-app-surface border border-app-border p-1.5 shadow-lg flex flex-col gap-0.5"
                >
                  {(
                    [
                      { id: 'recent', label: 'Recent' },
                      { id: 'name', label: 'Name (A–Z)' },
                    ] as const
                  ).map((opt) => {
                    const selected = sortMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          setSortMode(opt.id);
                          setSortMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors ${
                          selected ? 'bg-app-secondary text-app-text' : 'text-app-text hover:bg-app-secondary'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {selected && <Check className="w-4 h-4 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Horizontal Category Tabs */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
            role="tablist"
            aria-label="Library categories"
          >
            {LIB_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-8 px-3.5 rounded-full text-[12px] font-medium shrink-0 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-app-text text-app-bg'
                      : 'bg-app-secondary text-app-text hover:bg-app-border/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 lg:px-8 pt-2 pb-28 flex justify-center">
        <div className="w-full max-w-5xl flex flex-col gap-3.5">
          {/* Breadcrumbs + View Toggle */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-1 min-w-0 text-[12px] font-medium">
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className="text-app-text hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Library</span>
              </button>
              {activeFolder && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-app-muted shrink-0" />
                  <span className="text-primary truncate">{activeFolder.name}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <p className="text-[12px] text-app-muted tabular-nums">
                {filteredFiles.length} {filteredFiles.length === 1 ? 'file' : 'files'}
              </p>
              <button
                type="button"
                aria-label="Switch between grid and list view"
                onClick={() => setViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
                className="w-9 h-9 rounded-full bg-app-secondary text-app-text inline-flex items-center justify-center hover:bg-app-border/70 transition-colors"
              >
                {viewMode === 'list' ? <Grid2x2 className="w-4 h-4" /> : <List className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2">
              {activeFormat !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setActiveFormat('ALL')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container text-[12px] font-medium"
                >
                  <span>{activeFormat}</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setNameModal({ mode: 'create-folder', value: '' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-app-secondary text-app-text text-[12px] font-medium hover:bg-app-border/70 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>New folder</span>
              </button>
            </div>
            <span className="text-[12px] text-app-muted">
              {sortMode === 'recent' ? 'Recent' : 'A–Z'}
            </span>
          </div>

          {/* Folders Strip (when at root) */}
          {!activeFolderId && folders.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {folders.map((folder) => {
                const count = files.filter((f) => f.folderId === folder.id).length;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setActiveFolderId(folder.id)}
                    className="rounded-2xl bg-app-surface border border-app-border px-3 py-2.5 flex items-center gap-2.5 text-left hover:bg-app-secondary/60 transition-colors"
                  >
                    <span className="w-9 h-9 rounded-xl bg-app-secondary text-primary inline-flex items-center justify-center shrink-0">
                      <Folder className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-app-text truncate">
                        {folder.name}
                      </p>
                      <p className="text-[11px] text-app-muted tabular-nums">
                        {count} {count === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* File List / Grid / Empty */}
          {filteredFiles.length === 0 ? (
            <div className="rounded-2xl bg-app-surface border border-app-border p-10 flex flex-col items-center text-center gap-2.5">
              <span className="w-11 h-11 rounded-full bg-app-secondary text-app-muted inline-flex items-center justify-center">
                <FolderX className="w-5 h-5" />
              </span>
              <p className="text-[15px] font-semibold text-app-text">
                {files.length === 0
                  ? 'No files yet'
                  : activeFolderId
                    ? 'This folder is empty'
                    : 'No matching files'}
              </p>
              <p className="text-[13.5px] text-app-muted max-w-sm">
                Upload your first document or save AI-generated content to your library.
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setUploadSheetOpen(true)}
                  className="min-h-9 px-4 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:bg-primary-dark transition-colors"
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-9 px-4 rounded-full bg-app-secondary text-app-text text-[12px] font-medium hover:bg-app-border/70 transition-colors"
                >
                  Clear filters
                </button>
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <div className="rounded-2xl bg-app-surface border border-app-border divide-y divide-app-border overflow-hidden">
              {filteredFiles.map((file) => (
                <article
                  key={file.id}
                  className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-app-secondary/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewFileId(file.id);
                      setPreviewPage(1);
                      setPreviewZoom(100);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span className="w-10 h-10 rounded-full bg-app-secondary text-primary inline-flex items-center justify-center shrink-0">
                      <FileTypeIcon type={file.type} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <h2 className="text-[14px] font-semibold text-app-text truncate">
                        {file.name}
                      </h2>
                      <p className="text-[12px] text-app-muted tabular-nums truncate">
                        {file.size} · {file.date} · {file.source}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`More options for ${file.name}`}
                    onClick={() => setActionsFileId(file.id)}
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary transition-colors shrink-0"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredFiles.map((file) => (
                <article
                  key={file.id}
                  className="rounded-2xl bg-app-surface border border-app-border p-3 flex flex-col gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewFileId(file.id);
                      setPreviewPage(1);
                      setPreviewZoom(100);
                    }}
                    className="w-full h-24 rounded-xl bg-app-secondary/70 flex items-center justify-center overflow-hidden"
                  >
                    {file.imageSrc ? (
                      <img
                        src={file.imageSrc}
                        alt={file.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FileTypeIcon type={file.type} className="w-7 h-7 text-primary" />
                    )}
                  </button>

                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewFileId(file.id);
                        setPreviewPage(1);
                        setPreviewZoom(100);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-[13px] font-semibold text-app-text truncate">
                        {file.name}
                      </p>
                      <p className="text-[11px] text-app-muted tabular-nums truncate">
                        {file.type} · {file.size}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Actions for ${file.name}`}
                      onClick={() => setActionsFileId(file.id)}
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary shrink-0"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Floating Upload CTA */}
      <button
        type="button"
        aria-label="Upload file"
        onClick={() => setUploadSheetOpen(true)}
        className="fixed bottom-6 right-5 z-30 h-12 px-5 rounded-full bg-primary text-on-primary shadow-lg inline-flex items-center gap-2 text-[13px] font-semibold hover:bg-primary-dark active:scale-95 transition-all"
      >
        <Upload className="w-4 h-4" />
        <span>Upload</span>
      </button>

      {/* File Preview Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-modal-title"
          className="fixed inset-0 z-50 bg-app-bg flex flex-col"
        >
          <div className="px-4 lg:px-6 h-14 border-b border-app-border flex items-center justify-between gap-2 bg-app-surface shrink-0">
            <button
              type="button"
              aria-label="Close preview"
              onClick={() => setPreviewFileId(null)}
              className="w-10 h-10 -ml-2 rounded-full inline-flex items-center justify-center text-app-text hover:bg-app-secondary"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 id="preview-modal-title" className="text-[15px] font-semibold text-app-text truncate">
                {previewFile.name}
              </h2>
              <p className="text-[12px] text-app-muted truncate">
                {previewFile.type} · {previewFile.size} · {previewFile.source}
              </p>
            </div>
            <button
              type="button"
              aria-label="Download file"
              onClick={() => handleExportMarkdown(previewFile)}
              className="w-10 h-10 rounded-full inline-flex items-center justify-center text-app-text hover:bg-app-secondary"
            >
              <Download className="w-5 h-5" />
            </button>
          </div>

          <div className="px-4 lg:px-6 py-2 border-b border-app-border bg-app-secondary/50 flex items-center justify-between shrink-0">
            {previewFile.type === 'PDF' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded-full bg-app-surface border border-app-border inline-flex items-center justify-center text-app-text"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[12px] font-medium tabular-nums text-app-text">
                  {previewPage} / {previewFile.pages || 1}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() =>
                    setPreviewPage((p) => Math.min(previewFile.pages || 1, p + 1))
                  }
                  className="w-8 h-8 rounded-full bg-app-surface border border-app-border inline-flex items-center justify-center text-app-text"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <span className="text-[12px] text-app-muted">{previewFile.date}</span>
            )}

            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setPreviewZoom((z) => Math.max(80, z - 10))}
                className="w-8 h-8 rounded-full bg-app-surface border border-app-border inline-flex items-center justify-center text-app-text"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[12px] font-medium tabular-nums w-11 text-center text-app-text">
                {previewZoom}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setPreviewZoom((z) => Math.min(140, z + 10))}
                className="w-8 h-8 rounded-full bg-app-surface border border-app-border inline-flex items-center justify-center text-app-text"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 lg:p-8 flex justify-center">
            <div className="w-full max-w-3xl flex flex-col gap-3">
              <div className="rounded-xl bg-app-secondary/60 px-3.5 py-2.5 text-[12px] text-app-muted flex justify-between">
                <span>{previewFile.source}</span>
                <span>{previewFile.date}</span>
              </div>
              {previewFile.imageSrc ? (
                <div className="rounded-2xl border border-app-border bg-white p-4 flex items-center justify-center overflow-hidden">
                  <img
                    src={previewFile.imageSrc}
                    alt={previewFile.name}
                    referrerPolicy="no-referrer"
                    style={{ transform: `scale(${previewZoom / 100})` }}
                    className="max-h-[460px] rounded-xl object-contain transition-transform"
                  />
                </div>
              ) : (
                <div
                  style={{ fontSize: `${Math.round((14.5 * previewZoom) / 100)}px` }}
                  className="rounded-2xl border border-app-border bg-app-surface p-6 leading-relaxed whitespace-pre-wrap text-app-text"
                >
                  {previewFile.type === 'PDF' ? `[Page ${previewPage}]\n\n` : ''}
                  {previewFile.previewText}
                </div>
              )}
            </div>
          </div>

          <div className="px-4 lg:px-6 py-3 border-t border-app-border bg-app-surface flex justify-center shrink-0">
            <div className="w-full max-w-3xl flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = previewFile;
                  setPreviewFileId(null);
                  launchChatWithPrompt({
                    message: `Summarize and explain the key points from ${target.name}.`,
                    tool: null,
                    attachment: {
                      id: target.id,
                      name: target.name,
                      mimeType: target.type === 'PNG' ? 'image/png' : 'text/plain',
                      sizeLabel: target.size,
                      isImage: Boolean(target.imageSrc),
                      previewUrl: target.imageSrc,
                      textContent: target.previewText,
                    },
                  });
                }}
                className="flex-1 min-h-11 rounded-full bg-primary text-on-primary text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-primary-dark transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Ask ZIV</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportMarkdown(previewFile)}
                className="min-h-11 px-5 rounded-full border border-app-border text-[13px] font-semibold text-app-text hover:bg-app-secondary transition-colors"
              >
                Export
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Actions Bottom Sheet */}
      {actionsFile && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActionsFileId(null);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 dark:bg-slate-950/60"
        >
          <div className="w-full sm:max-w-sm bg-app-surface rounded-t-3xl sm:rounded-2xl border border-app-border px-4 pt-3 pb-6 flex flex-col gap-1 shadow-xl">
            <div className="w-10 h-1 rounded-full bg-app-border mx-auto mb-2 sm:hidden" aria-hidden="true" />
            <p className="text-[15px] font-semibold text-app-text px-2 pb-2 truncate">
              {actionsFile.name}
            </p>
            <button
              type="button"
              onClick={() => {
                setPreviewFileId(actionsFile.id);
                setPreviewPage(1);
                setPreviewZoom(100);
                setActionsFileId(null);
              }}
              className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-app-text hover:bg-app-secondary text-left"
            >
              <Eye className="w-4 h-4 text-app-muted" />
              <span>Open &amp; Preview</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNameModal({
                  mode: 'rename-file',
                  targetId: actionsFile.id,
                  value: actionsFile.name,
                });
                setActionsFileId(null);
              }}
              className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-app-text hover:bg-app-secondary text-left"
            >
              <Pencil className="w-4 h-4 text-app-muted" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextFolder = actionsFile.folderId ? null : folders[0]?.id || null;
                setFiles((prev) =>
                  prev.map((f) =>
                    f.id === actionsFile.id ? { ...f, folderId: nextFolder } : f
                  )
                );
                setActionsFileId(null);
                showToast(
                  nextFolder
                    ? `Moved to ${folders[0]?.name || 'folder'}`
                    : 'Moved to Library root'
                );
              }}
              className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-app-text hover:bg-app-secondary text-left"
            >
              <FolderInput className="w-4 h-4 text-app-muted" />
              <span>Move to folder</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleExportMarkdown(actionsFile);
                setActionsFileId(null);
              }}
              className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-app-text hover:bg-app-secondary text-left"
            >
              <Download className="w-4 h-4 text-app-muted" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(actionsFile.name).catch(() => {});
                setActionsFileId(null);
                showToast('Share link copied');
              }}
              className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-app-text hover:bg-app-secondary text-left"
            >
              <Share2 className="w-4 h-4 text-app-muted" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteFileId(actionsFile.id);
                setActionsFileId(null);
              }}
              className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-error hover:bg-error-container/30 text-left"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Upload Sheet */}
      {uploadSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setUploadSheetOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 dark:bg-slate-950/60"
        >
          <div className="w-full sm:max-w-md bg-app-surface rounded-t-3xl sm:rounded-2xl border border-app-border px-5 pt-3 pb-6 flex flex-col gap-4 shadow-xl">
            <div className="w-10 h-1 rounded-full bg-app-border mx-auto sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-app-text">Add to library</h2>
              <button
                type="button"
                aria-label="Close upload sheet"
                onClick={() => setUploadSheetOpen(false)}
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.csv,.xlsx,.pptx,.png,.jpg,.jpeg,.webp"
              onChange={(e) => {
                addUploadedFiles(Array.from(e.target.files || []));
                e.target.value = '';
              }}
              hidden
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addUploadedFiles(Array.from(e.dataTransfer.files || []));
              }}
              className="w-full rounded-2xl border border-dashed border-app-border bg-app-secondary/50 px-4 py-6 flex flex-col items-center justify-center gap-1.5 text-center hover:border-primary transition-colors"
            >
              <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center">
                <CloudUpload className="w-5 h-5" />
              </span>
              <span className="text-[14px] font-semibold text-app-text">
                Choose files from device
              </span>
              <span className="text-[11px] text-app-muted">
                PDF, DOCX, TXT, MD, CSV, XLSX, PPTX, PNG, JPG, WEBP
              </span>
            </button>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <Link2 className="absolute left-3.5 w-4 h-4 text-app-muted pointer-events-none" />
                <input
                  type="url"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleImportUrl();
                  }}
                  placeholder="Paste article or doc URL..."
                  className="w-full min-h-10 pl-10 pr-3 rounded-full bg-app-secondary border border-transparent text-[13.5px] text-app-text placeholder:text-app-muted focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                disabled={isScrapingUrl}
                onClick={() => void handleImportUrl()}
                className="min-h-10 px-4 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:bg-primary-dark disabled:opacity-60 shrink-0"
              >
                {isScrapingUrl ? 'Scraping...' : 'Import'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-app-border">
              <span className="text-[12px] text-app-muted shrink-0">Quick sample</span>
              <div className="flex items-center gap-1.5">
                {['PDF', 'DOCX', 'MD', 'PNG'].map((ext) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => addQuickSample(ext)}
                    className="min-h-8 px-2.5 rounded-full bg-app-secondary text-[11px] font-semibold text-app-text hover:bg-app-border/70 transition-colors"
                  >
                    {ext}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rename / New Folder Modal */}
      {nameModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNameModal(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 dark:bg-slate-950/60 px-4"
        >
          <div className="w-full max-w-xs rounded-2xl bg-app-surface border border-app-border p-5 flex flex-col gap-3.5 shadow-xl">
            <h2 className="text-[16px] font-semibold text-app-text">
              {nameModal.mode === 'create-folder' ? 'New folder' : 'Rename file'}
            </h2>
            <input
              type="text"
              autoFocus
              value={nameModal.value}
              onChange={(e) =>
                setNameModal((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleNameSubmit();
              }}
              placeholder="Enter name..."
              className="w-full min-h-10 rounded-xl border border-app-border bg-app-secondary px-3 text-[14px] text-app-text focus:border-primary focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNameModal(null)}
                className="min-h-9 px-4 rounded-full text-[12px] font-semibold text-app-muted hover:bg-app-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleNameSubmit}
                className="min-h-9 px-4 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:bg-primary-dark"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteFileId && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteFileId(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 dark:bg-slate-950/60 px-4"
        >
          <div className="w-full max-w-xs rounded-2xl bg-app-surface border border-app-border p-5 flex flex-col gap-3.5 shadow-xl">
            <h2 className="text-[16px] font-semibold text-app-text">Remove file?</h2>
            <p className="text-[13.5px] text-app-muted">
              This will permanently remove this file from your library.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteFileId(null)}
                className="min-h-9 px-4 rounded-full text-[12px] font-semibold text-app-muted hover:bg-app-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToDelete = deleteFileId;
                  setFiles((prev) => prev.filter((f) => f.id !== idToDelete));
                  setDeleteFileId(null);
                  void deleteVectorDocument(idToDelete).catch(() => {});
                  showToast('File removed');
                }}
                className="min-h-9 px-4 rounded-full bg-error text-white text-[12px] font-semibold hover:opacity-90"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Vector DB Management Panel */}
      <VectorIndexPanel
        open={vectorPanelOpen}
        onClose={() => setVectorPanelOpen(false)}
        onToast={showToast}
      />
    </div>
  );
}
