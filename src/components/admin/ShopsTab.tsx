import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Plus, Pencil, Trash2, Eye, EyeOff, Search, Filter, Loader2, ShieldCheck, ShieldOff,
  Upload, Download, ExternalLink, Zap, MoreHorizontal, Phone as PhoneIcon, ScanLine,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { downloadCsv } from '@/lib/csvUtils';
import { QuickFilters } from './_shared/QuickFilters';
import { AdminFab } from './_shared/AdminFab';
import { EmptyState } from './_shared/EmptyState';
import { ConfirmTapButton } from './_shared/ConfirmTapButton';
import { optimizedImage } from '@/lib/uxUtils';
import { verifyImageUrl } from '@/lib/imageVerify';
import { SafeImage } from '@/components/SafeImage';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

type QuickFilter = 'all' | 'active' | 'hidden' | 'verified' | 'unverified' | 'noimage';

interface ShopsTabProps {
  onEdit: (shop: any) => void;
  onImport: () => void;
  onSpeedAdd: () => void;
}

export function ShopsTab({ onEdit, onImport, onSpeedAdd }: ShopsTabProps) {
  const qc = useQueryClient();
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [quick, setQuick] = useState<QuickFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [scanning, setScanning] = useState(false);

  // Debounce search so rapid typing doesn't refetch every keystroke.
  const debouncedSearch = useDebouncedValue(searchText, 300);

  // Infinite scroll — fetch shops in pages so the admin list doesn't load
  // the entire `shops` table at once. Filters/search are pushed into the
  // Postgres query so the "No image" / verified / category / search
  // filters apply across the whole table, not just the loaded pages.
  const PAGE_SIZE = 40;
  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['admin-shops', { quick, search: debouncedSearch.trim(), categoryFilter }],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const from = (pageParam as number) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      // When a category filter is active we need an INNER join so the
      // filter actually restricts the parent rows.
      const select = categoryFilter
        ? '*, shop_categories!inner(categories(id, name, icon))'
        : '*, shop_categories(categories(id, name, icon))';
      let q = supabase
        .from('shops')
        .select(select, { count: 'estimated' })
        .order('created_at', { ascending: false });
      if (quick === 'active') q = q.eq('is_active', true);
      else if (quick === 'hidden') q = q.eq('is_active', false);
      else if (quick === 'verified') q = q.eq('is_verified', true);
      else if (quick === 'unverified') q = q.eq('is_verified', false);
      else if (quick === 'noimage') {
        // A shop is "no image" when:
        //   • image_url is NULL or empty, OR
        //   • the last verification scan marked it broken
        //     (image_broken_at IS NOT NULL).
        q = q.or('image_url.is.null,image_url.eq.,image_broken_at.not.is.null');
      }
      if (categoryFilter) {
        q = q.eq('shop_categories.category_id', categoryFilter);
      }
      const term = debouncedSearch.trim();
      if (term) {
        const esc = term.replace(/[%,()]/g, ' ').trim();
        const digits = term.replace(/\D/g, '');
        const ors = [
          `name.ilike.%${esc}%`,
          `area.ilike.%${esc}%`,
          `address.ilike.%${esc}%`,
        ];
        if (digits.length >= 3) {
          ors.push(`phone.ilike.%${digits}%`, `whatsapp.ilike.%${digits}%`);
        }
        q = q.or(ors.join(','));
      }
      const { data, error, count } = await q.range(from, to);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0, page: pageParam as number };
    },
    getNextPageParam: (last) =>
      (last.rows?.length ?? 0) === PAGE_SIZE ? (last.page as number) + 1 : undefined,
  });
  const shops = useMemo(() => (data?.pages ?? []).flatMap((p: any) => p.rows ?? []), [data]);
  const totalEstimate = data?.pages?.[0]?.count ?? shops.length;

  // Sentinel for IntersectionObserver-driven "load more on scroll".
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const allCategories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; icon: string }>();
    shops.forEach((s: any) => {
      s.shop_categories?.forEach((sc: any) => {
        if (sc.categories) map.set(sc.categories.id, sc.categories);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [shops]);

  // Filtering happens server-side now; `filtered` is kept as an alias so
  // the rest of the render code stays unchanged.
  const filtered = shops;

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('shops').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-shops'] }),
  });

  const toggleVerified = useMutation({
    mutationFn: async ({ id, is_verified }: { id: string; is_verified: boolean }) => {
      const { error } = await supabase.from('shops').update({ is_verified }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-shops'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
    },
  });

  const deleteShop = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('shops').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Shop deleted');
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['admin-shops'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: () => {
      toast.error('Failed to delete shop');
    },
  });

  const exportCsv = useCallback(() => {
    const headers = [
      'name', 'phone', 'whatsapp', 'area', 'sub_area', 'address',
      'description', 'keywords', 'opening_time', 'closing_time',
      'latitude', 'longitude', 'category', 'is_active', 'is_verified', 'is_open',
      'amenities', 'image_url', 'slug',
    ];
    const rows = filtered.map((s: any) => {
      const cats = (s.shop_categories || [])
        .map((sc: any) => sc.categories?.name)
        .filter(Boolean)
        .join(' | ');
      const amenities = Array.isArray(s.amenities)
        ? s.amenities.join('|')
        : (typeof s.amenities === 'string' ? s.amenities : '');
      return [
        s.name ?? '', s.phone ?? '', s.whatsapp ?? '', s.area ?? '',
        s.sub_area ?? '', s.address ?? '', s.description ?? '', s.keywords ?? '',
        s.opening_time ?? '', s.closing_time ?? '',
        s.latitude ?? '', s.longitude ?? '',
        cats,
        s.is_active ? 'true' : 'false',
        s.is_verified ? 'true' : 'false',
        s.is_open ? 'true' : 'false',
        amenities,
        s.image_url ?? '',
        s.slug ?? '',
      ];
    });
    downloadCsv('muktainagar-shops', headers, rows);
  }, [filtered]);

  /* ── Scan & clean broken image URLs ───────────────────────────────
     A shop can have a non-null `image_url` pointing at a file that was
     later removed from storage (or an external URL that 404s). The
     "No image" filter is a pure DB check, so those rows hide there
     even though they render as broken thumbnails. This scan HEADs
     every shop's image_url and clears the column when the file no
     longer resolves — then the row naturally falls into "No image". */
  const scanBrokenImages = useCallback(async () => {
    if (scanning) return;
    setScanning(true);
    const t = toast.loading('Scanning shop images…');
    try {
      // Re-check rows that either have never been verified or whose last
      // successful check is older than this freshness window. Rows already
      // marked broken (image_broken_at IS NOT NULL) are also re-checked
      // so admins can confirm a fix without forcing a full rescan.
      const FRESH_DAYS = 7;
      const freshCutoff = new Date(Date.now() - FRESH_DAYS * 86400_000).toISOString();
      const { data: rows, error } = await supabase
        .from('shops')
        .select('id, image_url, image_checked_at, image_broken_at')
        .not('image_url', 'is', null)
        .neq('image_url', '')
        .or(`image_checked_at.is.null,image_checked_at.lt.${freshCutoff},image_broken_at.not.is.null`);
      if (error) throw error;
      const list = (rows ?? []) as { id: string; image_url: string }[];
      if (list.length === 0) {
        toast.success('All image links already verified recently — nothing to scan', { id: t });
        return;
      }
      const broken: string[] = [];
      const ok: string[] = [];
      const CONCURRENCY = 8;
      let i = 0;
      let done = 0;
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, list.length) }, async () => {
          while (i < list.length) {
            const row = list[i++];
            // verifyImageUrl falls back through HEAD → ranged GET → <img>
            // probe so CORS-blocked fetches never produce false positives.
            const result = await verifyImageUrl(row.image_url);
            if (result === 'broken') broken.push(row.id);
            else ok.push(row.id);
            done++;
            if (done % 10 === 0) {
              toast.loading(`Scanning shop images… ${done}/${list.length}`, { id: t });
            }
          }
        }),
      );
      const now = new Date().toISOString();
      // Persist outcomes so the No-image filter doesn't need to re-scan
      // on every visit. Broken rows also get image_url cleared so the
      // public UI immediately stops requesting the dead file.
      if (broken.length > 0) {
        const { error: upErr } = await supabase
          .from('shops')
          .update({
            image_url: null,
            image_broken_at: now,
            image_checked_at: now,
          })
          .in('id', broken);
        if (upErr) throw upErr;
      }
      if (ok.length > 0) {
        const { error: okErr } = await supabase
          .from('shops')
          .update({ image_broken_at: null, image_checked_at: now })
          .in('id', ok);
        if (okErr) throw okErr;
      }
      toast.success(
        broken.length
          ? `Cleared ${broken.length} broken image link${broken.length === 1 ? '' : 's'} (of ${list.length} checked)`
          : `All ${list.length} image links are valid`,
        { id: t },
      );
      qc.invalidateQueries({ queryKey: ['admin-shops'] });
    } catch (e: any) {
      toast.error(e?.message ?? 'Image scan failed', { id: t });
    } finally {
      setScanning(false);
    }
  }, [scanning, qc]);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-lg sm:text-xl font-bold text-foreground">
          Shops <span className="text-muted-foreground font-medium text-sm">
            ({filtered.length}/{shops.length}
            {hasNextPage ? ` of ~${totalEstimate}` : ''})
          </span>
        </h2>
        <div className="hidden md:flex flex-wrap gap-2">
          <button onClick={onImport} className="flex items-center gap-2 bg-card border border-border text-foreground px-3 py-2 rounded-lg font-semibold text-sm hover:bg-muted">
            <Upload className="w-4 h-4" /> Import
          </button>
          <button onClick={exportCsv} className="flex items-center gap-2 bg-card border border-border text-foreground px-3 py-2 rounded-lg font-semibold text-sm hover:bg-muted">
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={onSpeedAdd} className="flex items-center gap-2 bg-secondary text-secondary-foreground px-3 py-2 rounded-lg font-semibold text-sm hover:bg-secondary/90">
            <Zap className="w-4 h-4" /> Speed Add
          </button>
          <button onClick={() => onEdit({})} className="flex items-center gap-2 bg-primary text-primary-foreground px-3 py-2 rounded-lg font-semibold text-sm hover:bg-primary/90">
            <Plus className="w-4 h-4" /> Add Shop
          </button>
        </div>

        {/* Mobile overflow */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label="More actions" className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-card border border-border">
              <MoreHorizontal className="w-5 h-5 text-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onSpeedAdd}><Zap className="w-4 h-4 mr-2" /> Speed Add</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onImport}><Upload className="w-4 h-4 mr-2" /> Import CSV</DropdownMenuItem>
            <DropdownMenuItem onClick={exportCsv}><Download className="w-4 h-4 mr-2" /> Export CSV</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Search + filter */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search name, area, phone…"
            className="w-full pl-9 pr-3 h-10 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        {allCategories.length > 0 && (
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="pl-9 pr-2 h-10 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring appearance-none cursor-pointer max-w-[140px]"
            >
              <option value="">All cats</option>
              {allCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Quick filter chips */}
      <div className="mb-3">
        <QuickFilters<QuickFilter>
          value={quick}
          onChange={setQuick}
          options={[
            { value: 'all', label: 'All', count: totalEstimate },
            { value: 'active', label: 'Active' },
            { value: 'hidden', label: 'Hidden' },
            { value: 'verified', label: 'Verified' },
            { value: 'unverified', label: 'Unverified' },
            { value: 'noimage', label: 'No image' },
          ]}
        />
      </div>

      {quick === 'noimage' && (
        <div className="mb-3 flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-border bg-muted/40">
          <p className="text-xs text-muted-foreground">
            Some shops may still have an <code>image_url</code> that points to a deleted file.
            Scan to verify each link and clear broken ones — they'll then appear in this list.
          </p>
          <button
            type="button"
            onClick={scanBrokenImages}
            disabled={scanning}
            className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-3 h-8 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
            {scanning ? 'Scanning…' : 'Scan broken images'}
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => <div key={i} className="bg-card rounded-xl border border-border skeleton-shimmer h-20" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title={searchText || categoryFilter || quick !== 'all' ? 'No shops match current filters' : 'No shops yet'}
          hint={searchText || categoryFilter || quick !== 'all' ? 'Try clearing filters.' : 'Add your first shop to get started.'}
          cta={!searchText && !categoryFilter && quick === 'all' ? { label: 'Add Shop', onClick: () => onEdit({}) } : undefined}
        />
      ) : (
        <>
          {/* Mobile: card list */}
          <div className="md:hidden space-y-2">
            {filtered.map((shop: any) => (
              <ShopMobileCard
                key={shop.id}
                shop={shop}
                onEdit={() => onEdit(shop)}
                onDelete={() => setDeleteTarget({ id: shop.id, name: shop.name })}
                onToggleActive={() => toggleActive.mutate({ id: shop.id, is_active: !shop.is_active })}
                onToggleVerified={() => toggleVerified.mutate({ id: shop.id, is_verified: !shop.is_verified })}
              />
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden md:block bg-card rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-muted/60 border-b border-border">
                  <th className="text-left px-4 py-3 font-semibold text-foreground">Shop</th>
                  <th className="text-left px-4 py-3 font-semibold text-foreground hidden sm:table-cell">Categories</th>
                  <th className="text-left px-4 py-3 font-semibold text-foreground hidden md:table-cell">Area</th>
                  <th className="text-left px-4 py-3 font-semibold text-foreground">Status</th>
                  <th className="text-left px-4 py-3 font-semibold text-foreground hidden lg:table-cell">Verified</th>
                  <th className="text-right px-4 py-3 font-semibold text-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((shop: any) => {
                  const cats = shop.shop_categories?.map((sc: any) => sc.categories).filter(Boolean) || [];
                  return (
                    <tr key={shop.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          {shop.name}
                          {shop.is_verified && <span title="Verified"><ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" /></span>}
                        </div>
                        {shop.phone && (
                          <a href={`tel:${shop.phone}`} className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1 mt-0.5">
                            <PhoneIcon className="w-3 h-3" /> {shop.phone}
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {cats.length > 0 ? cats.map((c: any, i: number) => (
                            <span key={i} className="text-xs px-2 py-0.5 rounded-full font-medium"
                              style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}>
                              {c.icon} {c.name}
                            </span>
                          )) : <span className="text-muted-foreground text-xs">—</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground hidden md:table-cell text-sm">{shop.area || '—'}</td>
                      <td className="px-4 py-3">
                        <ConfirmTapButton
                          onConfirm={() => toggleActive.mutate({ id: shop.id, is_active: !shop.is_active })}
                          title={shop.is_active ? 'Hide from public' : 'Make public'}
                          confirmClassName="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-secondary text-secondary-foreground"
                          confirmLabel="Tap to confirm"
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                            shop.is_active
                              ? 'bg-success/10 text-success border border-success/30'
                              : 'bg-muted text-muted-foreground border border-border'
                          }`}
                        >
                          {shop.is_active ? <><Eye className="w-3 h-3" /> Active</> : <><EyeOff className="w-3 h-3" /> Hidden</>}
                        </ConfirmTapButton>
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        <ConfirmTapButton
                          onConfirm={() => toggleVerified.mutate({ id: shop.id, is_verified: !shop.is_verified })}
                          title={shop.is_verified ? 'Click to unverify' : 'Click to verify'}
                          confirmClassName="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-secondary text-secondary-foreground"
                          confirmLabel="Tap to confirm"
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                            shop.is_verified
                              ? 'bg-primary/10 text-primary border border-primary/30'
                              : 'bg-muted text-muted-foreground border border-border hover:border-primary/40'
                          }`}
                        >
                          {shop.is_verified
                            ? <><ShieldCheck className="w-3 h-3" /> Verified</>
                            : <><ShieldOff className="w-3 h-3" /> Unverified</>}
                        </ConfirmTapButton>
                      </td>
                      <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                          <a aria-label="Preview public page"
                            href={`/shop/${shop.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                            title="Preview public page"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button aria-label="Edit shop" onClick={() => onEdit(shop)} className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button aria-label="Delete shop" onClick={() => setDeleteTarget({ id: shop.id, name: shop.name })} className="p-1.5 text-destructive hover:bg-destructive/10 rounded-lg transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      {/* Infinite-scroll sentinel + manual fallback */}
      {!isLoading && shops.length > 0 && (
        <div ref={sentinelRef} className="flex items-center justify-center py-4">
          {isFetchingNextPage ? (
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading more shops…
            </span>
          ) : hasNextPage ? (
            <button
              type="button"
              onClick={() => void fetchNextPage()}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted"
            >
              Load more
            </button>
          ) : (
            <span className="text-[11px] text-muted-foreground">All shops loaded ({shops.length})</span>
          )}
        </div>
      )}

      <AdminFab onClick={() => onEdit({})} icon={<Plus className="w-5 h-5" />} label="Add Shop" />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleteTarget?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this shop and all its data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteShop.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteShop.mutate(deleteTarget.id)}
              disabled={deleteShop.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteShop.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Deleting...</> : 'Delete Shop'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─── Mobile card ──────────────────────────────────────────────── */
function ShopMobileCard({
  shop, onEdit, onDelete, onToggleActive, onToggleVerified,
}: {
  shop: any;
  onEdit: () => void;
  onDelete: () => void;
  onToggleActive: () => void;
  onToggleVerified: () => void;
}) {
  const cats = shop.shop_categories?.map((sc: any) => sc.categories).filter(Boolean) || [];
  const thumb = optimizedImage(shop.image_url, { width: 96 });
  return (
    <div className="bg-card rounded-xl border border-border p-3 flex gap-3">
      <SafeImage
        src={thumb}
        alt={shop.name}
        className="w-16 h-16 shrink-0 rounded-lg"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-foreground truncate flex items-center gap-1">
              {shop.name}
              {shop.is_verified && <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />}
            </p>
            {shop.area && <p className="text-[11px] text-muted-foreground truncate">{shop.area}</p>}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="Shop actions" className="-mr-1 -mt-1 p-1.5 rounded-lg hover:bg-muted">
                <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}><Pencil className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`/shop/${shop.id}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4 mr-2" /> Preview
                </a>
              </DropdownMenuItem>
              {shop.phone && (
                <DropdownMenuItem asChild>
                  <a href={`tel:${shop.phone}`}>
                    <PhoneIcon className="w-4 h-4 mr-2" /> Call
                  </a>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 className="w-4 h-4 mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {cats.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {cats.slice(0, 2).map((c: any, i: number) => (
              <span key={i} className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-primary/10 text-primary">
                {c.icon} {c.name}
              </span>
            ))}
            {cats.length > 2 && <span className="text-[10px] text-muted-foreground">+{cats.length - 2}</span>}
          </div>
        )}

        <div className="flex items-center gap-1.5 mt-2">
          <ConfirmTapButton
            onConfirm={onToggleActive}
            confirmClassName="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold bg-secondary text-secondary-foreground"
            confirmLabel="Confirm"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold ${
              shop.is_active
                ? 'bg-success/10 text-success border border-success/30'
                : 'bg-muted text-muted-foreground border border-border'
            }`}
          >
            {shop.is_active ? <><Eye className="w-3 h-3" /> Active</> : <><EyeOff className="w-3 h-3" /> Hidden</>}
          </ConfirmTapButton>
          <ConfirmTapButton
            onConfirm={onToggleVerified}
            confirmClassName="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold bg-secondary text-secondary-foreground"
            confirmLabel="Confirm"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold ${
              shop.is_verified
                ? 'bg-primary/10 text-primary border border-primary/30'
                : 'bg-muted text-muted-foreground border border-border'
            }`}
          >
            {shop.is_verified ? <><ShieldCheck className="w-3 h-3" /> Verified</> : <><ShieldOff className="w-3 h-3" /> Unverified</>}
          </ConfirmTapButton>
        </div>
      </div>
    </div>
  );
}
