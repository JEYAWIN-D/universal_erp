import { create } from 'zustand';

interface UiState {
  sidebarCollapsed: boolean;
  density: 'comfortable' | 'compact';
  toggleSidebar: () => void;
  setDensity: (density: 'comfortable' | 'compact') => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  density: 'comfortable',
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setDensity: (density) => set({ density }),
}));
