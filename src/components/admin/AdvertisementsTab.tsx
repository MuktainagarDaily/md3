import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, ArrowUp, ArrowDown, Loader2, Eye, EyeOff } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Banner, BannerPlacement, PLACEMENT_LABELS } from '@/lib/banners/types';
import { useAllBanners } from '@/hooks/useBanners';
import { removeBanner, toggleActive, reorderBanners, setAllBannersActive } from '@/lib/banners/store';
import { adsState, setRuntimeAdsEnabled, runtimeAdsEnabled } from '@/lib/banners/flags';
import { BannerModal } from './BannerModal';
import { ConfirmTapButton } from './_shared/ConfirmTapButton';
import { EmptyState } from './_shared/EmptyState';
import { useToast } from '@/hooks/use-toast';

const PLACEMENT_ORDER: BannerPlacement[] = [
  'popup',
  'homepage_inline',
  'home_bottom',
  'shops_inline',
  'shops_infeed',
  'category_inline',
  'shop_detail_inline',
  'saved_inline',
];

const PLACEMENT_FALLBACK_HINT: Partial<Record<BannerPlacement, string>> = {
  category_inline: 'Empty — will fall back to "Shops inline" when a single category is selected.',
  shops_infeed: 'Empty — in-feed slot on the Shops list will fall back to "Shops inline".',
  shop_detail_inline: 'Empty — shop detail pages will fall back to "Homepage inline".',
  home_bottom: 'Empty — bottom of home will fall back to "Homepage inline".',
  saved_inline: 'Empty — Saved Shops page will fall back to "Homepage inline".',
};

export function AdvertisementsTab() {
  const banners = useAllBanners();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState<Banner | null | undefined>(undefined);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reorderingPlacement, setReorderingPlacement] = useState<BannerPlacement | null>(null);
  const [bulkBusy, setBulkBusy] = useState<'pause' | 'resume' | null>(null);
  // Single bulk toggle: when any banner is active, the button pauses all;
  // when none are active, the same button resumes all. Avoids two buttons
  // that are mostly mutually-disabled.
  const [runtimeOn, setRuntimeOn] = useState<boolean>(() => runtimeAdsEnabled());
  const state = adsState();
  const offReason: 'build' | 'runtime' | null = state.on === false ? state.reason : null;
  useEffect(() => {
    const h = (e: Event) => setRuntimeOn((e as CustomEvent<boolean>).detail);
    window.addEventListener('md_ads_runtime_change', h as EventListener);
    return () => window.removeEventListener('md_ads_runtime_change', h as EventListener);
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<BannerPlacement, Banner[]>();
    for (const p of PLACEMENT_ORDER) map.set(p, []);
    for (const b of banners) {
      const list = map.get(b.placement) ?? [];
      list.push(b);
      map.set(b.placement, list);
    }
    // Each list is already sorted by sort_order via store query
    return map;
  }, [banners]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['banners'] });

  const handleToggle = async (b: Banner) => {
    setBusyId(b.id);
    try {
      await toggleActive(b.id, b.is_active);
      await invalidate();
    } catch (e: any) {
      toast({ title: 'Could not update', description: e?.message, variant: 'destructive' });
    } finally { setBusyId(null); }
  };

  const handleDelete = async (b: Banner) => {
    setBusyId(b.id);
    try {
      await removeBanner(b.id, b.image_url);
      await invalidate();
      toast({ title: 'Banner deleted' });
    } catch (e: any) {
      toast({ title: 'Could not delete', description: e?.message, variant: 'destructive' });
    } finally { setBusyId(null); }
  };

  const handleMove = async (placement: BannerPlacement, index: number, dir: -1 | 1) => {
    const list = grouped.get(placement) ?? [];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const next = list.slice();
    [next[index], next[target]] = [next[target], next[index]];
    setReorderingPlacement(placement);
    try {
      await reorderBanners(next.map((b) => b.id));
      await invalidate();
    } catch (e: any) {
      toast({ title: 'Could not reorder', description: e?.message, variant: 'destructive' });
    } finally { setReorderingPlacement(null); }
  };

  const total = banners.length;
  const activeCount = banners.filter((b) => b.is_active).length;

  const handleBulk = async (mode: 'pause' | 'resume') => {
    setBulkBusy(mode);
    try {
      const changed = await setAllBannersActive(mode === 'resume');
      await invalidate();
      toast({
        title: mode === 'pause' ? 'All banners paused' : 'All banners resumed',
        description: `${changed} banner${changed === 1 ? '' : 's'} updated.`,
      });
    } catch (e: any) {
      toast({ title: 'Bulk action failed', description: e?.message, variant: 'destructive' });
    } finally { setBulkBusy(null); }
  };

  return (
    <div className="space-y-4">
      {/* Global ad-visibility panel — keeps the trusted editorial directory
          and paid placements clearly separated for both admins and users. */}
      <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Ad visibility (Sponsored content)
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Banners are <strong>paid placements</strong> shown with a “Sponsored” label, separate from the curated directory.
            </p>
          </div>
          <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${
            state.on
              ? 'bg-success/15 text-success border-success/30'
              : 'bg-muted text-muted-foreground border-border'
          }`}>
            {state.on ? 'Ads ON' : offReason === 'build' ? 'Ads OFF (build)' : 'Ads OFF (admin)'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRuntimeAdsEnabled(!runtimeOn)}
            disabled={offReason === 'build'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-border bg-card hover:bg-muted disabled:opacity-50"
            title={offReason === 'build' ? 'Disabled at build time via VITE_ADS_ENABLED=false' : ''}
          >
            {runtimeOn ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {runtimeOn ? 'Hide ads for me' : 'Show ads for me'}
          </button>
          {(() => {
            const mode: 'pause' | 'resume' = activeCount > 0 ? 'pause' : 'resume';
            const disabled =
              bulkBusy !== null ||
              total === 0 ||
              (mode === 'resume' && total - activeCount === 0);
            return (
              <button
                type="button"
                onClick={() => handleBulk(mode)}
                disabled={disabled}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-border bg-card hover:bg-muted disabled:opacity-50"
                title={mode === 'pause' ? 'Set every active banner to inactive' : 'Set every inactive banner to active'}
              >
                {bulkBusy !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {mode === 'pause'
                  ? `Pause all banners (${activeCount})`
                  : `Resume all banners (${total - activeCount})`}
              </button>
            );
          })()}
        </div>
        <p className="text-[10px] text-muted-foreground">
          “Hide ads for me” is a per-admin preview only (stored locally). To take ads off the live directory, use <em>Pause all banners</em> or set individual banners inactive.
        </p>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{total} banner{total === 1 ? '' : 's'} · {activeCount} active</p>
        <button
          onClick={() => setEditing(null)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" /> New banner
        </button>
      </div>

      {total === 0 ? (
        <EmptyState
          icon="📣"
          title="No banners yet"
          hint="Create your first banner to promote shops, festivals or local notices."
        />
      ) : (
        <div className="space-y-5">
          {PLACEMENT_ORDER.map((p) => {
            const list = grouped.get(p) ?? [];
            const busyGroup = reorderingPlacement === p;
            return (
              <section key={p} className="space-y-2">
                <header className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {PLACEMENT_LABELS[p]} <span className="text-foreground/70">({list.length})</span>
                  </h3>
                  {busyGroup && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
                </header>
                {list.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic px-1">
                    {PLACEMENT_FALLBACK_HINT[p] ?? 'No banners in this slot yet.'}
                  </p>
                ) : (
                <div className="space-y-2">
                  {list.map((b, i) => (
                    <article
                      key={b.id}
                      className="bg-card rounded-xl border border-border p-3 flex gap-3"
                    >
                      {/* Up/Down */}
                      <div className="flex flex-col items-center justify-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMove(p, i, -1)}
                          disabled={i === 0 || busyGroup}
                          aria-label="Move up"
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-border hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[10px] font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleMove(p, i, +1)}
                          disabled={i === list.length - 1 || busyGroup}
                          aria-label="Move down"
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-border hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="w-20 h-20 rounded-lg overflow-hidden bg-muted shrink-0 border border-border">
                        {b.image_url ? (
                          <img
                            src={b.image_url}
                            alt={b.title}
                            width={80}
                            height={80}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xl">🖼️</div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-foreground truncate">{b.title}</h4>
                          <button
                            onClick={() => handleToggle(b)}
                            disabled={busyId === b.id}
                            className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${
                              b.is_active
                                ? 'bg-success/15 text-success border border-success/30'
                                : 'bg-muted text-muted-foreground border border-border'
                            } disabled:opacity-60`}
                          >
                            {b.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate" title={b.target_url}>
                          → {b.target_url}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                            <span><strong className="text-foreground">{b.view_count}</strong> views</span>
                            <span><strong className="text-foreground">{b.click_count}</strong> clicks</span>
                            {(b.start_date || b.end_date) && (
                              <span>📅 {b.start_date || '…'} → {b.end_date || '…'}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setEditing(b)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-foreground border border-border hover:bg-muted"
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                            <ConfirmTapButton
                              onConfirm={() => handleDelete(b)}
                              className="px-2 py-1.5 rounded-lg text-xs font-semibold border border-destructive/30 text-destructive hover:bg-destructive/10"
                              confirmClassName="px-2 py-1.5 rounded-lg text-xs font-bold bg-destructive text-destructive-foreground"
                              confirmLabel="Tap to delete"
                            >
                              Delete
                            </ConfirmTapButton>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {editing !== undefined && (
        <BannerModal
          banner={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
