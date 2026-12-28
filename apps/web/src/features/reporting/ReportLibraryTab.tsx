import React, { useMemo, useState } from 'react';
import { Button } from '@custom-erp/ui';
import {
  Search,
  Star,
  Play,
  SlidersHorizontal,
  Factory,
  Package,
  ShoppingCart,
  TrendingUp,
  ShieldCheck,
  Wrench,
  Truck,
  Landmark,
  Users,
  ShieldAlert,
  GitBranch,
  FileSpreadsheet,
} from 'lucide-react';
import type { DatasetDef } from './reportingTypes.js';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Production: Factory,
  Inventory: Package,
  Purchase: ShoppingCart,
  Sales: TrendingUp,
  Quality: ShieldCheck,
  Maintenance: Wrench,
  Dispatch: Truck,
  Finance: Landmark,
  HRMS: Users,
  'Gate & Security': ShieldAlert,
  Traceability: GitBranch,
};

export function ReportLibraryTab({
  datasets,
  favorites,
  onToggleFavorite,
  onOpenReport,
  onCustomizeReport,
}: {
  datasets: DatasetDef[];
  favorites: string[];
  onToggleFavorite: (key: string) => void;
  onOpenReport: (datasetKey: string) => void;
  onCustomizeReport: (datasetKey: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(datasets.map((d) => d.category)));
    return ['ALL', ...cats];
  }, [datasets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return datasets.filter((d) => {
      if (selectedCategory !== 'ALL' && d.category !== selectedCategory) return false;
      if (onlyFavorites && !favorites.includes(d.key)) return false;
      if (q && !`${d.label} ${d.description} ${d.category} ${d.key}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [datasets, search, selectedCategory, onlyFavorites, favorites]);

  return (
    <div className="space-y-4">
      {/* Search & Category Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A8C84]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search manufacturing, inventory, finance, HRMS, or traceability reports..."
              className="w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] py-2 pl-9 pr-3 text-sm text-[#14241E] placeholder:text-[#7A8C84]"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              onlyFavorites
                ? 'border-[#B8652B] bg-[#FDF4EC] text-[#9A4D1A]'
                : 'border-[#E5DDD0] bg-[#FAF7F2] text-[#465952] hover:bg-[#F4EFE6]'
            }`}
          >
            <Star className="h-3.5 w-3.5" fill={onlyFavorites ? 'currentColor' : 'none'} />
            <span>Favorites ({favorites.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#064E3B] text-[#FAF7F2]'
                  : 'bg-[#F4EFE6] text-[#465952] hover:bg-[#FDF4EC] hover:text-[#9A4D1A]'
              }`}
            >
              {cat === 'ALL' ? `All Categories (${datasets.length})` : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Report Catalog Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-8 text-center text-sm text-[#465952]">
          No authorized reports match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((ds) => {
            const Icon = CATEGORY_ICONS[ds.category] ?? FileSpreadsheet;
            const isFav = favorites.includes(ds.key);
            return (
              <div
                key={ds.key}
                className="flex flex-col justify-between rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs transition-all hover:border-[#B8652B]/60 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#065F46] ring-1 ring-emerald-700/15">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="inline-block rounded-full bg-[#FDF4EC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#9A4D1A]">
                          {ds.category}
                        </span>
                        <h3 className="mt-0.5 text-sm font-semibold text-[#14241E]">{ds.label}</h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ds.key)}
                      aria-label={isFav ? `Remove ${ds.label} from favorites` : `Favorite ${ds.label}`}
                      className={`rounded p-1 ${isFav ? 'text-[#B8652B]' : 'text-[#D8C5B0] hover:text-[#B8652B]'}`}
                    >
                      <Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-[#465952]">{ds.description}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#7A8C84]">
                    <span className="rounded bg-[#FAF7F2] px-2 py-0.5 border border-[#E5DDD0]">
                      {ds.fields.length} Fields
                    </span>
                    <span className="rounded bg-[#FAF7F2] px-2 py-0.5 border border-[#E5DDD0]">
                      Live DB Connected
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-[#E5DDD0]/70 pt-3">
                  <Button variant="primary" size="sm" className="flex-1" onClick={() => onOpenReport(ds.key)}>
                    <Play className="h-3.5 w-3.5" />
                    <span>Open Report</span>
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onCustomizeReport(ds.key)}>
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Builder</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
