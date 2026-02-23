'use client';

import { useState, useEffect, useMemo } from 'react';
import { 
  Plus, Rss, Trash2, Loader2, ExternalLink, ChevronRight, 
  BookOpen, Clock, LayoutGrid, List as ListIcon, Search, 
  Star, CheckCircle2, FolderPlus, Sparkles, Languages, 
  BrainCircuit, Smile, Meh, Frown, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { GoogleGenAI } from "@google/genai";
import { useCallback } from 'react';

// Helper for localStorage with safety
const safeStorage = {
  get: (key: string) => {
    try {
      return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
    } catch (e) {
      console.error('Error reading from localStorage', e);
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      if (typeof window !== 'undefined') localStorage.setItem(key, value);
    } catch (e) {
      console.error('Error writing to localStorage', e);
    }
  }
};

interface FeedItem {
  title: string;
  link: string;
  pubDate: string;
  content: string;
  contentSnippet: string;
  creator?: string;
  guid: string;
  thumbnail?: string;
  feedTitle?: string;
  feedId?: string;
}

interface Highlight {
  id: string;
  text: string;
  articleGuid: string;
  createdAt: number;
}

interface AppSettings {
  aiEnabled: boolean;
  customApiKey: string;
  refreshInterval: number; // in minutes
  theme: 'light' | 'dark' | 'sepia';
  fontSize: number;
  viewMode: 'grid' | 'list';
}

interface Feed {
  id: string;
  url: string;
  title: string;
  description?: string;
  items: FeedItem[];
  lastUpdated: number;
  category?: string;
}

interface AIState {
  summary?: string;
  sentiment?: 'positive' | 'neutral' | 'negative';
  translation?: string;
  isLoading: boolean;
}

export default function RSSAggregator() {
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [newUrl, setNewUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFeedId, setSelectedFeedId] = useState<string | 'all' | 'favorites' | 'later'>('all');
  const [selectedArticle, setSelectedArticle] = useState<FeedItem | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  
  // New States
  const [searchQuery, setSearchQuery] = useState('');
  const [readArticles, setReadArticles] = useState<Set<string>>(new Set());
  const [favoriteArticles, setFavoriteArticles] = useState<Set<string>>(new Set());
  const [readLaterArticles, setReadLaterArticles] = useState<Set<string>>(new Set());
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [aiState, setAiState] = useState<Record<string, AIState>>({});

  // New Features States
  const [theme, setTheme] = useState<'light' | 'dark' | 'sepia'>('light');
  const [fontSize, setFontSize] = useState<number>(18);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(true);

  // Admin/Settings States
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({
    aiEnabled: true,
    customApiKey: '',
    refreshInterval: 30,
    theme: 'light',
    fontSize: 18,
    viewMode: 'list'
  });
  const [settingsTab, setSettingsTab] = useState<'general' | 'feeds' | 'ai' | 'appearance'>('general');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

  // Group feeds by category
  const groupedFeeds = useMemo(() => {
    const groups: Record<string, Feed[]> = {};
    feeds.forEach(f => {
      const cat = f.category || 'Geral';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(f);
    });
    return groups;
  }, [feeds]);

  const toggleCategory = (cat: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const refreshFeeds = useCallback(async () => {
    setIsLoading(true);
    const updatedFeeds = await Promise.all(
      feeds.map(async (feed) => {
        try {
          const res = await fetch(`/api/rss?url=${encodeURIComponent(feed.url)}`);
          if (!res.ok) return feed;
          const data = await res.json();
          return {
            ...feed,
            title: data.title || feed.title,
            items: data.items.map((item: any) => ({
              ...item,
              guid: item.guid || item.link || Math.random().toString()
            })),
            lastUpdated: Date.now(),
          };
        } catch (e) {
          return feed;
        }
      })
    );
    setFeeds(updatedFeeds);
    setIsLoading(false);
  }, [feeds]);

  // Load data from localStorage on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const savedFeeds = safeStorage.get('rss-feeds');
        const savedRead = safeStorage.get('rss-read');
        const savedFavs = safeStorage.get('rss-favs');
        const savedLater = safeStorage.get('rss-later');
        const savedCats = safeStorage.get('rss-categories');
        const savedHighlights = safeStorage.get('rss-highlights');
        const savedSettings = safeStorage.get('rss-settings');

        if (savedSettings && typeof savedSettings === 'string') {
          try {
            const parsed = JSON.parse(savedSettings);
            if (parsed && typeof parsed === 'object') {
              setSettings(prev => ({ ...prev, ...parsed }));
              if (parsed.theme) setTheme(parsed.theme);
              if (parsed.fontSize) setFontSize(parsed.fontSize);
              if (parsed.viewMode) setViewMode(parsed.viewMode);
            }
          } catch (e) { console.error('Error parsing settings', e); }
        }
        
        if (savedHighlights && typeof savedHighlights === 'string') {
          try { setHighlights(JSON.parse(savedHighlights)); } catch (e) {}
        }
        if (savedRead && typeof savedRead === 'string') {
          try { setReadArticles(new Set(JSON.parse(savedRead))); } catch (e) {}
        }
        if (savedFavs && typeof savedFavs === 'string') {
          try { setFavoriteArticles(new Set(JSON.parse(savedFavs))); } catch (e) {}
        }
        if (savedLater && typeof savedLater === 'string') {
          try { setReadLaterArticles(new Set(JSON.parse(savedLater))); } catch (e) {}
        }
        if (savedCats && typeof savedCats === 'string') {
          try { setCategories(JSON.parse(savedCats)); } catch (e) {}
        }

        if (savedFeeds && typeof savedFeeds === 'string') {
          try { setFeeds(JSON.parse(savedFeeds)); } catch (e) {}
        }
      } catch (e) {
        console.error('Global error loading data:', e);
      }
    };

    loadData();
  }, []);

  // Persistence
  useEffect(() => { safeStorage.set('rss-feeds', JSON.stringify(feeds)); }, [feeds]);
  useEffect(() => { safeStorage.set('rss-read', JSON.stringify(Array.from(readArticles))); }, [readArticles]);
  useEffect(() => { safeStorage.set('rss-favs', JSON.stringify(Array.from(favoriteArticles))); }, [favoriteArticles]);
  useEffect(() => { safeStorage.set('rss-later', JSON.stringify(Array.from(readLaterArticles))); }, [readLaterArticles]);
  useEffect(() => { safeStorage.set('rss-categories', JSON.stringify(categories)); }, [categories]);
  useEffect(() => { safeStorage.set('rss-highlights', JSON.stringify(highlights)); }, [highlights]);
  useEffect(() => { 
    const newSettings = { ...settings, theme, fontSize, viewMode };
    safeStorage.set('rss-settings', JSON.stringify(newSettings));
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme, fontSize, viewMode, settings]);

  // Auto-refresh logic
  useEffect(() => {
    if (settings.refreshInterval <= 0) return;
    
    const interval = setInterval(() => {
      refreshFeeds();
    }, settings.refreshInterval * 60 * 1000);

    return () => clearInterval(interval);
  }, [settings.refreshInterval, refreshFeeds]);

  const addFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl) return;

    setIsLoading(true);
    try {
      const res = await fetch(`/api/rss?url=${encodeURIComponent(newUrl)}`);
      if (!res.ok) throw new Error('Falha ao buscar feed');
      
      const data = await res.json();
      
      const newFeed: Feed = {
        id: Math.random().toString(36).substr(2, 9),
        url: newUrl,
        title: data.title || 'Feed sem título',
        description: data.description,
        category: 'Geral',
        items: data.items.map((item: any) => ({
          ...item,
          guid: item.guid || item.link || Math.random().toString()
        })),
        lastUpdated: Date.now(),
      };

      setFeeds(prev => [...prev, newFeed]);
      setNewUrl('');
    } catch (err) {
      alert('Erro ao adicionar feed. Verifique a URL.');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleRead = (guid: string) => {
    setReadArticles(prev => {
      const next = new Set(prev);
      if (next.has(guid)) next.delete(guid);
      else next.add(guid);
      return next;
    });
  };

  const toggleFavorite = (guid: string) => {
    setFavoriteArticles(prev => {
      const next = new Set(prev);
      if (next.has(guid)) next.delete(guid);
      else next.add(guid);
      return next;
    });
  };

  const toggleReadLater = (guid: string) => {
    setReadLaterArticles(prev => {
      const next = new Set(prev);
      if (next.has(guid)) next.delete(guid);
      else next.add(guid);
      return next;
    });
  };

  const updateFeedCategory = (feedId: string, category: string) => {
    setFeeds(prev => prev.map(f => f.id === feedId ? { ...f, category } : f));
  };

  const addHighlight = () => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !selectedArticle) return;
    
    const text = selection.toString().trim();
    if (!text) return;

    const newHighlight: Highlight = {
      id: Math.random().toString(36).substr(2, 9),
      text,
      articleGuid: selectedArticle.guid,
      createdAt: Date.now()
    };

    setHighlights(prev => [...prev, newHighlight]);
    selection.removeAllRanges();
  };

  const removeHighlight = (id: string) => {
    setHighlights(prev => prev.filter(h => h.id !== id));
  };

  // Gemini AI Logic
  const processWithAI = useCallback(async (article: FeedItem, type: 'summary' | 'sentiment' | 'translate') => {
    if (!settings.aiEnabled) {
      alert('Funcionalidades de IA estão desativadas nas configurações.');
      return;
    }

    const apiKey = settings.customApiKey || process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    
    if (!apiKey) {
      alert('API Key do Gemini não encontrada. Configure-a no painel de configurações.');
      setShowSettings(true);
      setSettingsTab('ai');
      return;
    }

    const ai = new GoogleGenAI({ apiKey });

    setAiState(prev => ({ 
      ...prev, 
      [article.guid]: { ...prev[article.guid], isLoading: true } 
    }));

    try {
      let prompt = "";
      if (type === 'summary') {
        prompt = `Resuma este artigo em 3 pontos-chave curtos e diretos em português:\n\nTítulo: ${article.title}\nConteúdo: ${article.contentSnippet || article.content}`;
      } else if (type === 'sentiment') {
        prompt = `Analise o sentimento deste artigo. Responda APENAS com uma das palavras: positive, neutral ou negative.\n\nTítulo: ${article.title}\nConteúdo: ${article.contentSnippet}`;
      } else if (type === 'translate') {
        prompt = `Traduza o título e o resumo deste artigo para o português do Brasil. Mantenha o tom original.\n\nTítulo: ${article.title}\nConteúdo: ${article.contentSnippet}`;
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      const result = response.text;

      setAiState(prev => {
        const current = prev[article.guid] || { isLoading: false };
        if (type === 'summary') return { ...prev, [article.guid]: { ...current, summary: result, isLoading: false } };
        if (type === 'sentiment') return { ...prev, [article.guid]: { ...current, sentiment: result?.trim().toLowerCase() as any, isLoading: false } };
        if (type === 'translate') return { ...prev, [article.guid]: { ...current, translation: result, isLoading: false } };
        return prev;
      });
    } catch (e) {
      console.error('AI Error:', e);
      setAiState(prev => ({ ...prev, [article.guid]: { ...prev[article.guid], isLoading: false } }));
    }
  }, [settings.aiEnabled, settings.customApiKey]);

  const allArticles = useMemo(() => {
    return feeds.flatMap(f => f.items.map(item => ({ 
      ...item, 
      feedTitle: f.title, 
      feedId: f.id,
      category: f.category 
    })))
    .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime());
  }, [feeds]);

  const filteredArticles = useMemo(() => {
    let articles = allArticles;

    if (selectedFeedId === 'favorites') {
      articles = articles.filter(a => favoriteArticles.has(a.guid));
    } else if (selectedFeedId === 'later') {
      articles = articles.filter(a => readLaterArticles.has(a.guid));
    } else if (selectedFeedId !== 'all') {
      articles = articles.filter(a => a.feedId === selectedFeedId);
    }

    if (selectedCategory) {
      articles = articles.filter(a => a.category === selectedCategory);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      articles = articles.filter(a => 
        a.title.toLowerCase().includes(query) || 
        a.contentSnippet?.toLowerCase().includes(query)
      );
    }

    return articles;
  }, [allArticles, selectedFeedId, selectedCategory, searchQuery, favoriteArticles, readLaterArticles]);

  return (
    <div className="flex h-screen bg-bg-primary text-text-primary font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 bg-bg-secondary border-r border-border-primary flex flex-col shadow-sm z-20">
        <div className="p-6 border-b border-border-primary">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-text-primary rounded-xl flex items-center justify-center shadow-lg shadow-text-primary/10">
              <Rss className="w-6 h-6 text-bg-secondary" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">RSS Flow</h1>
              <p className="text-[10px] font-medium text-text-secondary uppercase tracking-widest">Premium Reader</p>
            </div>
          </div>

          <form onSubmit={addFeed} className="relative">
            <input
              type="url"
              placeholder="Adicionar URL do feed..."
              className="w-full pl-3 pr-10 py-2.5 bg-bg-primary border-none rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-primary/20 transition-all"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
            />
            <button 
              type="submit"
              disabled={isLoading}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary transition-colors"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            </button>
          </form>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1 custom-scrollbar">
          <button
            onClick={() => { setSelectedFeedId('all'); setSelectedCategory(null); }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
              selectedFeedId === 'all' && !selectedCategory ? 'bg-text-primary text-bg-secondary shadow-lg shadow-text-primary/10' : 'hover:bg-text-primary/5 text-text-secondary'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Todos os Artigos</span>
            <span className="ml-auto opacity-60 text-xs">{allArticles.length}</span>
          </button>

          <button
            onClick={() => { setSelectedFeedId('favorites'); setSelectedCategory(null); }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
              selectedFeedId === 'favorites' ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/20' : 'hover:bg-text-primary/5 text-text-secondary'
            }`}
          >
            <Star className="w-4 h-4" />
            <span>Favoritos</span>
            <span className="ml-auto opacity-60 text-xs">{favoriteArticles.size}</span>
          </button>

          <button
            onClick={() => { setSelectedFeedId('later'); setSelectedCategory(null); }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
              selectedFeedId === 'later' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'hover:bg-text-primary/5 text-text-secondary'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Ler Depois</span>
            <span className="ml-auto opacity-60 text-xs">{readLaterArticles.size}</span>
          </button>

          <div className="pt-6 pb-2 px-4 text-[10px] font-bold uppercase tracking-widest text-text-secondary/50">
            Meus Feeds
          </div>

          <div className="space-y-2">
            {feeds.length > 0 && categories.length === 0 ? (
              <div className="space-y-1">
                {feeds.map(feed => (
                  <button
                    key={feed.id}
                    onClick={() => { setSelectedFeedId(feed.id); setSelectedCategory(null); }}
                    className={`w-full flex items-center gap-3 px-4 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                      selectedFeedId === feed.id ? 'bg-text-primary text-bg-secondary shadow-lg shadow-text-primary/10' : 'hover:bg-text-primary/5 text-text-secondary'
                    }`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full ${selectedFeedId === feed.id ? 'bg-bg-secondary' : 'bg-emerald-500'}`} />
                    <span className="truncate flex-1">{feed.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              Object.entries(groupedFeeds).map(([category, categoryFeeds]) => (
                <div key={category} className="space-y-1">
                  <button
                    onClick={() => toggleCategory(category)}
                    className="w-full flex items-center gap-2 px-4 py-2 text-xs font-bold text-text-secondary hover:text-text-primary transition-colors"
                  >
                    <ChevronRight className={`w-3 h-3 transition-transform ${expandedCategories.has(category) ? 'rotate-90' : ''}`} />
                    <span className="uppercase tracking-wider">{category}</span>
                    <span className="ml-auto opacity-40">{categoryFeeds.length}</span>
                  </button>
                  
                  <AnimatePresence>
                    {expandedCategories.has(category) && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden pl-4 space-y-1"
                      >
                        {categoryFeeds.map(feed => (
                          <button
                            key={feed.id}
                            onClick={() => { setSelectedFeedId(feed.id); setSelectedCategory(null); }}
                            className={`w-full flex items-center gap-3 px-4 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                              selectedFeedId === feed.id ? 'bg-text-primary text-bg-secondary shadow-lg shadow-text-primary/10' : 'hover:bg-text-primary/5 text-text-secondary'
                            }`}
                          >
                            <div className={`w-1.5 h-1.5 rounded-full ${selectedFeedId === feed.id ? 'bg-bg-secondary' : 'bg-emerald-500'}`} />
                            <span className="truncate flex-1">{feed.title}</span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))
            )}
          </div>
        </nav>

        <div className="p-4 border-t border-border-primary bg-bg-primary/50 space-y-2">
          <button 
            onClick={() => setShowSettings(true)}
            className="w-full py-2.5 bg-bg-secondary border border-border-primary rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary flex items-center justify-center gap-2 transition-all shadow-sm"
          >
            <Search className="w-3.5 h-3.5" />
            Configurações
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-20 bg-bg-secondary border-b border-border-primary flex items-center justify-between px-10 shadow-sm z-10">
          <div className="flex items-center gap-6 flex-1">
            <h2 className="text-xl font-bold tracking-tight min-w-max">
              {selectedCategory ? selectedCategory : (selectedFeedId === 'all' ? 'Todos os Artigos' : (selectedFeedId === 'favorites' ? 'Favoritos' : (selectedFeedId === 'later' ? 'Ler Depois' : feeds.find(f => f.id === selectedFeedId)?.title)))}
            </h2>
            
            <div className="relative max-w-md w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary/50" />
              <input 
                type="text"
                placeholder="Pesquisar artigos..."
                className="w-full pl-10 pr-4 py-2.5 bg-bg-primary border-none rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-primary/10 transition-all"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex bg-bg-primary p-1 rounded-xl">
              <button 
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-bg-secondary shadow-md text-text-primary' : 'text-text-secondary/50'}`}
              >
                <ListIcon className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-bg-secondary shadow-md text-text-primary' : 'text-text-secondary/50'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar bg-bg-primary">
          <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8' : 'max-w-5xl mx-auto space-y-6'}>
            <AnimatePresence mode="popLayout">
              {filteredArticles.map((article) => (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  key={article.guid}
                  onClick={() => { setSelectedArticle(article); toggleRead(article.guid); }}
                  className={`bg-bg-secondary border border-border-primary rounded-3xl cursor-pointer transition-all hover:shadow-2xl hover:-translate-y-1 group relative overflow-hidden ${
                    viewMode === 'list' ? 'p-6 flex gap-8 items-start' : 'flex flex-col h-full'
                  } ${readArticles.has(article.guid) ? 'opacity-60' : ''}`}
                >
                  {/* Thumbnail for Grid Mode */}
                  {viewMode === 'grid' && article.thumbnail && (
                    <div className="w-full h-48 overflow-hidden">
                      <img 
                        src={article.thumbnail} 
                        alt={article.title}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                    </div>
                  )}

                  <div className={`flex-1 min-w-0 ${viewMode === 'grid' ? 'p-6' : ''}`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 bg-emerald-500/10 px-2.5 py-1 rounded-lg">
                          {article.feedTitle}
                        </span>
                        <span className="text-[10px] font-medium text-text-secondary/50 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDistanceToNow(new Date(article.pubDate), { addSuffix: true, locale: ptBR })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={(e) => { e.stopPropagation(); toggleFavorite(article.guid); }}
                          className={`p-1.5 rounded-lg transition-all ${favoriteArticles.has(article.guid) ? 'text-amber-500 bg-amber-500/10' : 'text-text-secondary/30 hover:text-amber-500 hover:bg-amber-500/10'}`}
                        >
                          <Star className={`w-4 h-4 ${favoriteArticles.has(article.guid) ? 'fill-current' : ''}`} />
                        </button>
                        {readArticles.has(article.guid) && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        )}
                      </div>
                    </div>

                    <h3 className="text-lg font-bold leading-tight mb-3 group-hover:text-emerald-600 transition-colors line-clamp-2">
                      {article.title}
                    </h3>
                    <p className="text-sm text-text-secondary line-clamp-3 mb-5 leading-relaxed">
                      {article.contentSnippet || 'Sem descrição disponível.'}
                    </p>

                    <div className="flex items-center justify-between mt-auto">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-text-secondary/50 uppercase tracking-widest">
                        Ler Artigo
                        <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                      </div>
                      
                      {/* AI Sentiment Badge */}
                      {aiState[article.guid]?.sentiment && (
                        <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${
                          aiState[article.guid].sentiment === 'positive' ? 'bg-emerald-500/10 text-emerald-600' :
                          aiState[article.guid].sentiment === 'negative' ? 'bg-red-500/10 text-red-600' : 'bg-text-secondary/10 text-text-secondary'
                        }`}>
                          {aiState[article.guid].sentiment === 'positive' ? <Smile className="w-3 h-3" /> :
                           aiState[article.guid].sentiment === 'negative' ? <Frown className="w-3 h-3" /> : <Meh className="w-3 h-3" />}
                          {aiState[article.guid].sentiment}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {filteredArticles.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-32 text-text-secondary/20">
                <div className="w-20 h-20 bg-text-secondary/5 rounded-full flex items-center justify-center mb-6">
                  <Search className="w-10 h-10" />
                </div>
                <h3 className="text-xl font-bold mb-2">Nenhum artigo encontrado</h3>
                <p className="text-sm">Tente ajustar seus filtros ou pesquisar por outro termo.</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Article Reader Overlay */}
      <AnimatePresence>
        {selectedArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-md"
            onClick={() => { setSelectedArticle(null); setShowOriginal(true); }}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 200 }}
              className="w-full max-w-3xl h-full bg-bg-secondary shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 bg-bg-secondary/90 backdrop-blur-xl border-b border-border-primary px-10 py-6 flex items-center justify-between z-10">
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => { setSelectedArticle(null); setShowOriginal(true); }}
                    className="w-10 h-10 flex items-center justify-center bg-bg-primary hover:bg-bg-primary/80 rounded-full transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <div className="h-8 w-px bg-border-primary" />
                  <div className="flex items-center gap-2">
                    {settings.aiEnabled && (
                      <>
                        <button 
                          onClick={() => processWithAI(selectedArticle, 'summary')}
                          disabled={aiState[selectedArticle.guid]?.isLoading}
                          className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-600 rounded-xl text-xs font-bold hover:bg-emerald-500/20 transition-all disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Resumir
                        </button>
                        <button 
                          onClick={() => {
                            if (!aiState[selectedArticle.guid]?.translation) {
                              processWithAI(selectedArticle, 'translate');
                            }
                            setShowOriginal(!showOriginal);
                          }}
                          disabled={aiState[selectedArticle.guid]?.isLoading}
                          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-50 ${
                            !showOriginal ? 'bg-blue-500 text-white' : 'bg-blue-500/10 text-blue-600 hover:bg-blue-500/20'
                          }`}
                        >
                          <Languages className="w-3.5 h-3.5" />
                          {showOriginal ? 'Traduzir (IA)' : 'Original'}
                        </button>
                      </>
                    )}
                    <a 
                      href={`https://translate.google.com/translate?sl=auto&tl=pt&u=${encodeURIComponent(selectedArticle.link)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-4 py-2 bg-text-primary/5 text-text-primary rounded-xl text-xs font-bold hover:bg-text-primary/10 transition-all"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Google Translate
                    </a>
                    <button 
                      onClick={addHighlight}
                      className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 text-amber-600 rounded-xl text-xs font-bold hover:bg-amber-500/20 transition-all"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Grifar
                    </button>
                  </div>
                </div>
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => toggleReadLater(selectedArticle.guid)}
                      className={`p-2.5 rounded-xl transition-all ${readLaterArticles.has(selectedArticle.guid) ? 'text-blue-500 bg-blue-500/10' : 'text-text-secondary/20 hover:text-blue-500 hover:bg-blue-500/10'}`}
                      title="Ler Depois"
                    >
                      <Clock className={`w-5 h-5 ${readLaterArticles.has(selectedArticle.guid) ? 'fill-current' : ''}`} />
                    </button>
                    <div className="flex items-center gap-2 bg-bg-primary px-3 py-1.5 rounded-xl">
                      <button onClick={() => setFontSize(Math.max(12, fontSize - 2))} className="text-xs font-bold">-</button>
                      <span className="text-[10px] font-bold w-4 text-center">{fontSize}</span>
                      <button onClick={() => setFontSize(Math.min(32, fontSize + 2))} className="text-xs font-bold">+</button>
                    </div>
                    <button 
                      onClick={() => toggleFavorite(selectedArticle.guid)}
                      className={`p-2.5 rounded-xl transition-all ${favoriteArticles.has(selectedArticle.guid) ? 'text-amber-500 bg-amber-500/10' : 'text-text-secondary/20 hover:text-amber-500 hover:bg-amber-500/10'}`}
                      title="Favorito"
                    >
                      <Star className={`w-5 h-5 ${favoriteArticles.has(selectedArticle.guid) ? 'fill-current' : ''}`} />
                    </button>
                  </div>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar">
                <article className="px-12 py-16 max-w-2xl mx-auto">
                  {/* AI Insights Section */}
                  <AnimatePresence>
                    {(aiState[selectedArticle.guid]?.summary || aiState[selectedArticle.guid]?.isLoading) && (
                      <motion.div 
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mb-12 p-8 bg-gradient-to-br from-emerald-500/5 to-blue-500/5 rounded-[2rem] border border-accent-primary/10 shadow-sm"
                      >
                        <div className="flex items-center gap-2 mb-6 text-accent-primary">
                          <Sparkles className="w-5 h-5" />
                          <h4 className="font-bold text-sm uppercase tracking-widest">Resumo da IA</h4>
                          {aiState[selectedArticle.guid]?.isLoading && <Loader2 className="w-4 h-4 animate-spin ml-auto" />}
                        </div>
                        
                        {aiState[selectedArticle.guid]?.summary && (
                          <div className="text-text-primary text-sm leading-relaxed whitespace-pre-line font-medium">
                            {aiState[selectedArticle.guid].summary}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Highlights Section */}
                  {highlights.filter(h => h.articleGuid === selectedArticle.guid).length > 0 && (
                    <div className="mb-12 p-6 bg-amber-500/5 rounded-2xl border border-amber-500/10">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-amber-600 mb-4">Seus Grifos</h4>
                      <div className="space-y-3">
                        {highlights.filter(h => h.articleGuid === selectedArticle.guid).map(h => (
                          <div key={h.id} className="flex gap-3 group">
                            <div className="w-1 bg-amber-500 rounded-full" />
                            <p className="text-sm italic text-text-secondary flex-1">{h.text}</p>
                            <button onClick={() => removeHighlight(h.id)} className="opacity-0 group-hover:opacity-100 text-red-500 transition-all">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <header className="mb-12">
                    <div className="flex items-center gap-3 mb-6">
                      <span className="text-xs font-bold uppercase tracking-widest text-emerald-600 bg-emerald-500/10 px-3 py-1 rounded-lg">
                        {selectedArticle.feedTitle}
                      </span>
                      <span className="text-xs font-medium text-text-secondary/50">
                        {new Date(selectedArticle.pubDate).toLocaleDateString('pt-BR', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric'
                        })}
                      </span>
                    </div>
                    <h1 className="text-4xl font-black tracking-tight leading-[1.1] mb-6">
                      {!showOriginal && aiState[selectedArticle.guid]?.translation ? 'Artigo Traduzido' : selectedArticle.title}
                    </h1>
                  </header>

                  {selectedArticle.thumbnail && (
                    <div className="mb-12 rounded-[2rem] overflow-hidden shadow-2xl shadow-black/10">
                      <img 
                        src={selectedArticle.thumbnail} 
                        alt={selectedArticle.title}
                        className="w-full h-auto"
                      />
                    </div>
                  )}

                  <div 
                    className="prose prose-lg max-w-none prose-img:rounded-[2rem] prose-a:text-accent-primary prose-headings:font-black prose-p:leading-relaxed"
                    style={{ 
                      fontSize: `${fontSize}px`, 
                      color: 'var(--text-primary)',
                      fontFamily: theme === 'sepia' ? 'Georgia, serif' : 'inherit'
                    }}
                  >
                    {!showOriginal && aiState[selectedArticle.guid]?.translation ? (
                      <div className="whitespace-pre-line">{aiState[selectedArticle.guid].translation}</div>
                    ) : (
                      <div dangerouslySetInnerHTML={{ __html: selectedArticle.content || selectedArticle.contentSnippet }} />
                    )}
                  </div>
                </article>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings / Admin Modal */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-md p-6"
            onClick={() => setShowSettings(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-5xl h-[80vh] bg-bg-secondary rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col border border-border-primary"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex-1 flex overflow-hidden">
                {/* Modal Sidebar */}
                <aside className="w-64 bg-bg-primary/50 border-r border-border-primary p-8 flex flex-col gap-2">
                  <h3 className="text-lg font-black mb-6 px-2">Admin Panel</h3>
                  {[
                    { id: 'general', label: 'Geral', icon: LayoutGrid },
                    { id: 'feeds', label: 'Feeds & Grupos', icon: Rss },
                    { id: 'ai', label: 'Inteligência Artificial', icon: Sparkles },
                    { id: 'appearance', label: 'Aparência', icon: Smile },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setSettingsTab(tab.id as any)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all text-left w-full ${
                        settingsTab === tab.id ? 'bg-text-primary text-bg-secondary shadow-lg' : 'hover:bg-text-primary/5 text-text-secondary'
                      }`}
                    >
                      <tab.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  ))}
                  <div className="mt-auto p-4 bg-amber-500/10 rounded-2xl border border-amber-500/20">
                    <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Dica de Segurança</p>
                    <p className="text-[9px] text-amber-700 leading-relaxed">Suas chaves de API são salvas localmente no seu navegador. Nunca as compartilhe.</p>
                  </div>
                </aside>

                {/* Modal Content */}
                <main className="flex-1 overflow-y-auto p-12 custom-scrollbar">
                  <div className="max-w-2xl">
                    {settingsTab === 'general' && (
                      <div className="space-y-8">
                        <section>
                          <h4 className="text-xl font-black mb-2">Configurações Gerais</h4>
                          <p className="text-sm text-text-secondary mb-6">Controle o comportamento básico do seu agregador.</p>
                          
                          <div className="space-y-6">
                            <div className="flex items-center justify-between p-6 bg-bg-primary rounded-3xl border border-border-primary">
                              <div>
                                <p className="font-bold text-sm">Frequência de Atualização</p>
                                <p className="text-xs text-text-secondary">Intervalo para buscar novas notícias automaticamente.</p>
                              </div>
                              <select 
                                value={settings.refreshInterval}
                                onChange={(e) => setSettings({...settings, refreshInterval: parseInt(e.target.value)})}
                                className="bg-bg-secondary border border-border-primary rounded-xl px-4 py-2 text-sm font-bold focus:ring-2 focus:ring-accent-primary/20 outline-none"
                              >
                                <option value={0}>Manual</option>
                                <option value={5}>5 minutos</option>
                                <option value={15}>15 minutos</option>
                                <option value={30}>30 minutos</option>
                                <option value={60}>1 hora</option>
                              </select>
                            </div>

                            <div className="flex items-center justify-between p-6 bg-bg-primary rounded-3xl border border-border-primary">
                              <div>
                                <p className="font-bold text-sm">Sincronização de Feeds</p>
                                <p className="text-xs text-text-secondary">Buscar novos artigos agora mesmo.</p>
                              </div>
                              <button 
                                onClick={(e) => { e.preventDefault(); refreshFeeds(); }}
                                disabled={isLoading}
                                className="px-6 py-2.5 bg-text-primary text-bg-secondary rounded-xl text-xs font-bold hover:scale-105 transition-all flex items-center gap-2"
                              >
                                <Loader2 className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                                Sincronizar Agora
                              </button>
                            </div>

                            <div className="p-6 bg-bg-primary rounded-3xl border border-border-primary">
                              <p className="font-bold text-sm mb-4">Backup de Dados</p>
                              <div className="flex gap-4">
                                <button 
                                  onClick={(e) => {
                                    e.preventDefault();
                                    const data = { feeds, categories, settings, highlights, readArticles: Array.from(readArticles), favoriteArticles: Array.from(favoriteArticles) };
                                    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `rss-flow-backup-${new Date().toISOString().split('T')[0]}.json`;
                                    a.click();
                                  }}
                                  className="flex-1 py-3 bg-bg-secondary border border-border-primary rounded-xl text-xs font-bold hover:bg-text-primary/5 transition-all"
                                >
                                  Exportar Configurações
                                </button>
                                <button 
                                  onClick={(e) => {
                                    e.preventDefault();
                                    const input = document.createElement('input');
                                    input.type = 'file';
                                    input.accept = '.json';
                                    input.onchange = (ev: any) => {
                                      const file = ev.target.files[0];
                                      if (!file) return;
                                      const reader = new FileReader();
                                      reader.onload = (re) => {
                                        try {
                                          const result = re.target?.result;
                                          if (typeof result !== 'string') return;
                                          const data = JSON.parse(result);
                                          if (data.feeds) setFeeds(data.feeds);
                                          if (data.categories) setCategories(data.categories);
                                          if (data.settings) setSettings(data.settings);
                                          if (data.highlights) setHighlights(data.highlights);
                                          if (data.readArticles) setReadArticles(new Set(data.readArticles));
                                          if (data.favoriteArticles) setFavoriteArticles(new Set(data.favoriteArticles));
                                          alert('Dados importados com sucesso!');
                                        } catch (err) { alert('Erro ao importar arquivo.'); }
                                      };
                                      reader.readAsText(file);
                                    };
                                    input.click();
                                  }}
                                  className="flex-1 py-3 bg-bg-secondary border border-border-primary rounded-xl text-xs font-bold hover:bg-text-primary/5 transition-all"
                                >
                                  Importar Backup
                                </button>
                              </div>
                            </div>
                          </div>
                        </section>
                      </div>
                    )}

                    {settingsTab === 'feeds' && (
                      <div className="space-y-8">
                        <section>
                          <h4 className="text-xl font-black mb-2">Gestão de Grupos</h4>
                          <p className="text-sm text-text-secondary mb-6">Crie e edite as categorias para organizar seus feeds.</p>
                          
                          <div className="flex gap-2 mb-6">
                            <input 
                              type="text" 
                              placeholder="Nova categoria..."
                              className="flex-1 px-4 py-2.5 bg-bg-primary rounded-xl text-sm border-none focus:ring-2 focus:ring-accent-primary/20"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const val = e.currentTarget.value.trim();
                                  if (val && !categories.includes(val)) {
                                    setCategories([...categories, val]);
                                    e.currentTarget.value = '';
                                  }
                                }
                              }}
                            />
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {categories.map(cat => (
                              <div key={cat} className="flex items-center gap-2 px-4 py-2 bg-bg-primary rounded-xl border border-border-primary group">
                                <span className="text-xs font-bold">{cat}</span>
                                <button 
                                  onClick={() => setCategories(categories.filter(c => c !== cat))}
                                  className="text-text-secondary hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </section>

                        <section>
                          <h4 className="text-xl font-black mb-2">Meus Feeds</h4>
                          <div className="space-y-3 mt-6">
                            {feeds.map(feed => (
                              <div key={feed.id} className="p-4 bg-bg-primary rounded-2xl border border-border-primary flex items-center justify-between">
                                <div className="min-w-0 flex-1 mr-4">
                                  <p className="font-bold text-sm truncate">{feed.title}</p>
                                  <p className="text-[10px] text-text-secondary truncate">{feed.url}</p>
                                </div>
                                <div className="flex items-center gap-3">
                                  <select 
                                    value={feed.category}
                                    onChange={(e) => updateFeedCategory(feed.id, e.target.value)}
                                    className="text-[10px] font-bold bg-bg-secondary border border-border-primary rounded-lg px-2 py-1"
                                  >
                                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                                  </select>
                                  <button 
                                    onClick={() => setFeeds(feeds.filter(f => f.id !== feed.id))}
                                    className="p-2 hover:text-red-500 transition-all"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      </div>
                    )}

                    {settingsTab === 'ai' && (
                      <div className="space-y-8">
                        <section>
                          <h4 className="text-xl font-black mb-2">Inteligência Artificial</h4>
                          <p className="text-sm text-text-secondary mb-8">Configure como o Gemini AI auxilia sua leitura.</p>
                          
                          <div className="space-y-6">
                            <div className="flex items-center justify-between p-6 bg-bg-primary rounded-3xl border border-border-primary">
                              <div>
                                <p className="font-bold text-sm">Habilitar Funcionalidades de IA</p>
                                <p className="text-xs text-text-secondary">Ativa resumos, traduções e análise de sentimento.</p>
                              </div>
                              <button 
                                onClick={() => setSettings({...settings, aiEnabled: !settings.aiEnabled})}
                                className={`w-12 h-6 rounded-full transition-all relative ${settings.aiEnabled ? 'bg-emerald-500' : 'bg-text-secondary/20'}`}
                              >
                                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.aiEnabled ? 'left-7' : 'left-1'}`} />
                              </button>
                            </div>

                            <div className={`p-6 bg-bg-primary rounded-3xl border border-border-primary transition-all ${!settings.aiEnabled ? 'opacity-50 pointer-events-none' : ''}`}>
                              <p className="font-bold text-sm mb-2">Chave de API do Gemini (Opcional)</p>
                              <p className="text-xs text-text-secondary mb-4">Se deixado em branco, o sistema tentará usar a chave padrão do servidor.</p>
                              <input 
                                type="password" 
                                placeholder="Insira sua API Key..."
                                className="w-full px-4 py-3 bg-bg-secondary rounded-xl text-sm border border-border-primary focus:ring-2 focus:ring-accent-primary/20 outline-none"
                                value={settings.customApiKey}
                                onChange={(e) => setSettings({...settings, customApiKey: e.target.value})}
                              />
                            </div>
                          </div>
                        </section>
                      </div>
                    )}

                    {settingsTab === 'appearance' && (
                      <div className="space-y-8">
                        <section>
                          <h4 className="text-xl font-black mb-2">Personalização Visual</h4>
                          <p className="text-sm text-text-secondary mb-8">Ajuste a estética para o seu conforto.</p>
                          
                          <div className="grid grid-cols-3 gap-4 mb-8">
                            {(['light', 'dark', 'sepia'] as const).map(t => (
                              <button
                                key={t}
                                onClick={() => setTheme(t)}
                                className={`p-6 rounded-3xl border-2 transition-all flex flex-col items-center gap-3 ${
                                  theme === t ? 'border-accent-primary bg-accent-primary/5' : 'border-border-primary bg-bg-primary'
                                }`}
                              >
                                <div className={`w-10 h-10 rounded-full shadow-md ${t === 'light' ? 'bg-white' : t === 'dark' ? 'bg-slate-800' : 'bg-[#F4ECD8]'}`} />
                                <span className="text-xs font-bold capitalize">{t}</span>
                              </button>
                            ))}
                          </div>

                          <div className="p-6 bg-bg-primary rounded-3xl border border-border-primary">
                            <p className="font-bold text-sm mb-4">Tamanho da Fonte de Leitura</p>
                            <div className="flex items-center gap-6">
                              <input 
                                type="range" 
                                min="12" 
                                max="32" 
                                value={fontSize}
                                onChange={(e) => setFontSize(parseInt(e.target.value))}
                                className="flex-1 h-2 bg-bg-secondary rounded-lg appearance-none cursor-pointer accent-accent-primary"
                              />
                              <span className="text-lg font-black w-8">{fontSize}px</span>
                            </div>
                          </div>
                        </section>
                      </div>
                    )}
                  </div>
                </main>
              </div>

              <div className="p-8 bg-bg-primary border-t border-border-primary flex justify-end gap-4">
                <button 
                  onClick={() => setShowSettings(false)}
                  className="px-8 py-3 bg-text-primary text-bg-secondary rounded-2xl font-bold text-sm shadow-xl shadow-text-primary/20 hover:scale-105 transition-all"
                >
                  Salvar e Fechar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: var(--border-primary);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: var(--text-secondary);
        }
        ::selection {
          background: var(--accent-primary);
          color: white;
        }
      `}</style>
    </div>
  );
}
