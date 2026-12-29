import { useMemo, useState } from 'react';
import {
  Bookmark,
  Languages,
  Menu,
  Search,
  SearchX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const CATEGORIES = ['All', 'Web', 'Articles', 'Research', 'Guides'] as const;
const LANG_MODES = [
  { value: 'all', label: 'EN / தமிழ்' },
  { value: 'EN', label: 'English' },
  { value: 'TA', label: 'தமிழ்' },
] as const;
const RECENT_TERMS = [
  { label: 'Solar energy', query: 'Solar energy' },
  { label: 'Expo Router', query: 'Expo Router' },
  { label: 'Sangam Literature', query: 'Sangam' },
];

export function ExploreView() {
  const {
    sidebarOpen,
    setSidebarOpen,
    articles,
    toggleArticleSaved,
    launchChatWithPrompt,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState<string>('All');
  const [langIdx, setLangIdx] = useState(0);

  const activeLang = LANG_MODES[langIdx].value;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((art) => {
      const matchCat = activeCat === 'All' || art.category === activeCat;
      const matchLang = activeLang === 'all' || art.lang === activeLang;
      const matchText =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q);
      return matchCat && matchLang && matchText;
    });
  }, [articles, activeCat, activeLang, query]);

  return (
    <div className="flex flex-col min-h-screen w-full bg-app-bg">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-app-bg/95 backdrop-blur-sm px-4 lg:px-8 pt-3 pb-3 flex flex-col gap-3 border-b border-transparent">
        <div className="w-full max-w-4xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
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
              <h1 className="text-[22px] font-bold text-app-text truncate">Explore</h1>
            </div>

            <button
              type="button"
              onClick={() => setLangIdx((i) => (i + 1) % LANG_MODES.length)}
              className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-full bg-app-surface border border-app-border text-app-text hover:bg-app-secondary transition-colors text-[12px] font-medium whitespace-nowrap shrink-0"
            >
              <Languages className="w-4 h-4 text-primary" />
              <span>{LANG_MODES[langIdx].label}</span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative flex items-center">
            <Search className="absolute left-3.5 w-4 h-4 text-app-muted pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topics, guides, articles..."
              className="w-full min-h-11 pl-10 pr-4 rounded-full bg-app-secondary border border-transparent text-[14px] text-app-text placeholder:text-app-muted focus:outline-none focus:border-primary focus:bg-app-surface transition-colors"
            />
          </div>

          {/* Category Filter Tabs */}
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            role="tablist"
            aria-label="Search categories"
          >
            {CATEGORIES.map((cat) => {
              const active = activeCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCat(cat)}
                  className={`shrink-0 min-h-9 px-4 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-app-surface border border-app-border text-app-text hover:bg-app-secondary'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 lg:px-8 pt-2 pb-16 flex justify-center">
        <div className="w-full max-w-4xl flex flex-col gap-5">
          {/* Recent Searches */}
          <section aria-label="Recent searches" className="flex flex-col gap-2">
            <p className="text-[12px] font-medium text-app-muted">Recent</p>
            <div className="flex flex-wrap gap-2">
              {RECENT_TERMS.map((term) => (
                <button
                  key={term.query}
                  type="button"
                  onClick={() => setQuery(term.query)}
                  className="min-h-9 px-3.5 rounded-full bg-app-secondary hover:bg-app-border/70 text-[12px] font-medium text-app-text transition-colors whitespace-nowrap"
                >
                  {term.label}
                </button>
              ))}
            </div>
          </section>

          {/* Results Grid */}
          {filtered.length > 0 ? (
            <section
              aria-label="Search results"
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {filtered.map((art) => (
                <article
                  key={art.id}
                  className="rounded-2xl bg-app-surface border border-app-border p-4 flex flex-col gap-2.5 hover:border-primary/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[12px] text-app-muted">
                      <span className="font-semibold text-app-text">{art.category}</span>
                      <span aria-hidden="true">·</span>
                      {art.lang === 'TA' && (
                        <>
                          <span>தமிழ்</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="tabular-nums">{art.date}</span>
                    </div>

                    <button
                      type="button"
                      aria-label={art.saved ? 'Remove bookmark' : 'Save article'}
                      onClick={() => {
                        toggleArticleSaved(art.id);
                        showToast(art.saved ? 'Removed from saved' : 'Saved topic');
                      }}
                      className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors hover:bg-app-secondary ${
                        art.saved ? 'text-primary' : 'text-app-muted'
                      }`}
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={art.saved ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      launchChatWithPrompt({
                        message: art.promptQuery,
                        tool: 'Search',
                        attachment: null,
                      })
                    }
                    className="text-left flex flex-col gap-1.5 group"
                  >
                    <h2 className="text-[16px] font-semibold text-app-text group-hover:text-primary transition-colors">
                      {art.title}
                    </h2>
                    <p className="text-[13.5px] text-app-muted leading-relaxed text-pretty">
                      {art.summary}
                    </p>
                  </button>
                </article>
              ))}
            </section>
          ) : (
            <div className="rounded-2xl bg-app-surface border border-app-border p-10 text-center flex flex-col items-center gap-2">
              <SearchX className="w-7 h-7 text-app-muted" />
              <p className="text-[16px] font-semibold text-app-text">No matching topics</p>
              <p className="text-[13.5px] text-app-muted">
                Try clearing your search or category filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCat('All');
                  setLangIdx(0);
                }}
                className="mt-2 min-h-9 px-4 rounded-full bg-app-secondary text-[12px] font-medium text-app-text hover:bg-app-border/70 transition-colors"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
