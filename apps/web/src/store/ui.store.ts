import { create } from 'zustand';

interface UiState {
  sidebarCollapsed: boolean;
  density: 'comfortable' | 'compact';
  theme: 'light' | 'dark';
  language: 'en' | 'ta';
  activeCompanyId: string;
  activeBranchId: string;
  favorites: string[];
  recentViews: string[];
  toggleSidebar: () => void;
  setDensity: (density: 'comfortable' | 'compact') => void;
  toggleTheme: () => void;
  toggleLanguage: () => void;
  setActiveCompanyId: (id: string) => void;
  setActiveBranchId: (id: string) => void;
  toggleFavorite: (view: string) => void;
  recordRecentView: (view: string) => void;
}

function readStoredList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeStoredList(key: string, items: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  density: 'comfortable',
  theme: (typeof localStorage !== 'undefined' && localStorage.getItem('erp_theme') === 'dark') ? 'dark' : 'light',
  language: (typeof localStorage !== 'undefined' && localStorage.getItem('erp_lang') === 'ta') ? 'ta' : 'en',
  activeCompanyId: '',
  activeBranchId: '',
  favorites: readStoredList('erp_favorites'),
  recentViews: readStoredList('erp_recent_views'),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setDensity: (density) => set({ density }),
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem('erp_theme', next);
      } catch {
        // ignore
      }
      return { theme: next };
    }),
  toggleLanguage: () =>
    set((s) => {
      const next = s.language === 'en' ? 'ta' : 'en';
      try {
        localStorage.setItem('erp_lang', next);
      } catch {
        // ignore
      }
      return { language: next };
    }),
  setActiveCompanyId: (activeCompanyId) => set({ activeCompanyId, activeBranchId: '' }),
  setActiveBranchId: (activeBranchId) => set({ activeBranchId }),
  toggleFavorite: (view) =>
    set((s) => {
      const next = s.favorites.includes(view)
        ? s.favorites.filter((v) => v !== view)
        : [...s.favorites, view];
      writeStoredList('erp_favorites', next);
      return { favorites: next };
    }),
  recordRecentView: (view) =>
    set((s) => {
      const next = [view, ...s.recentViews.filter((v) => v !== view)].slice(0, 5);
      writeStoredList('erp_recent_views', next);
      return { recentViews: next };
    }),
}));
