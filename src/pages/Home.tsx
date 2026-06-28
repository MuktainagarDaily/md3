import { useState, useMemo, useRef, useEffect } from 'react';
import { PageSeo } from '@/components/seo/PageSeo';

import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, MapPin, TrendingUp, Store, ShieldCheck, SlidersHorizontal, X, ChevronRight, Sparkles, Check, Phone, MessageCircle } from 'lucide-react';
import { UserMenuDrawer } from '@/components/UserMenuDrawer';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isShopOpen } from '@/lib/shopUtils';
import { RequestListingModal } from '@/components/RequestListingModal';
import { ClaimedBadge } from '@/components/shared/ClaimedBadge';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { SectionIcon, type SectionKey } from '@/components/shared/SectionIcon';
import { ShopImage } from '@/components/shared/ShopImage';
import { BannerPopup } from '@/components/banners/BannerPopup';
import { BannerSlot } from '@/components/banners/BannerSlot';
import logoIcon from '@/assets/logo-icon.png';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { useT } from '@/i18n';
import { useLocalizeCategoryName, useLocalizedShop, useShopTranslations, useCategoryTranslations } from '@/hooks/useTranslationsCache';
import { buildShopFuse, fuzzySearchShops } from '@/lib/fuzzySearch';
import { HighlightedText } from '@/components/shared/HighlightedText';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

function HomeSuggestionRow({ shop: rawShop, query, onPick, localizeCat }: { shop: any; query: string; onPick: (path: string) => void; localizeCat: (id: string | null | undefined, fallback: string) => string }) {
  const shop = useLocalizedShop(rawShop) || rawShop;
  const sc = rawShop.shop_categories?.[0];
  const catLabel = sc?.categories?.name ? localizeCat(sc.category_id, sc.categories.name) : null;
  const shopPath = shop.slug ? `/shop/${shop.slug}` : `/shop/${shop.id}`;
  const areaLine = [shop.area, shop.sub_area].filter(Boolean).join(', ');
  return (
    <div
      onMouseDown={() => onPick(shopPath)}
      className="flex items-center gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-accent/50 transition-colors border-b border-border/50 last:border-b-0"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground truncate">
          <HighlightedText text={shop.name} query={query} />
        </p>
        {areaLine && (
          <p className="text-xs text-muted-foreground truncate">
            <HighlightedText text={areaLine} query={query} />
          </p>
        )}
      </div>
      {catLabel && (
        <span className="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
          <HighlightedText text={catLabel} query={query} />
        </span>
      )}
    </div>
  );
}

type AvailabilityFilter = 'all' | 'open' | 'closed';

function CategorySkeleton() {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="rounded-xl p-3 border border-border skeleton-shimmer h-[88px]" />
      ))}
    </div>
  );
}

/** Compact card used in horizontal scroll rows */
function CompactShopCard({ shop: rawShop }: { shop: any }) {
  const navigate = useNavigate();
  const shop = useLocalizedShop(rawShop) || rawShop;
  const open = isShopOpen(shop);
  const [imgError, setImgError] = useState(false);
  const shopPath = shop.slug ? `/shop/${shop.slug}` : `/shop/${shop.id}`;
  const { locale } = useT();

  const logEngagement = async (type: 'call' | 'whatsapp') => {
    try {
      await supabase.from('shop_engagement').insert({ shop_id: shop.id, event_type: type });
    } catch { /* non-critical — don't block user action */ }
  };

  const waNumber = useMemo(() => {
    const raw = (shop.whatsapp || shop.phone || '').replace(/\D/g, '');
    if (raw.length === 10) return `91${raw}`;
    if (raw.length === 11 && raw.startsWith('0')) return `91${raw.slice(1)}`;
    if (raw.startsWith('91') && raw.length === 12) return raw;
    return raw;
  }, [shop.whatsapp, shop.phone]);

  const allCats = useMemo(() => {
    const from_sc = (shop.shop_categories || [])
      .map((sc: any) => sc.categories)
      .filter(Boolean);
    if (from_sc.length > 0) return from_sc;
    if (shop.categories) return [shop.categories];
    return [];
  }, [shop]);

  const primaryCatName = allCats[0]?.name as string | undefined;

  return (
    <button
      onClick={() => navigate(shopPath)}
      className="flex flex-col bg-card rounded-xl border border-border hover:border-primary/60 shadow-sm hover:shadow-lg transition-all duration-200 active:scale-[0.97] w-[185px] h-[260px] shrink-0 text-left overflow-hidden group"
    >
      {/* Image thumbnail if available */}
      {shop.image_url && !imgError ? (
        <div className="relative w-full overflow-hidden" style={{ aspectRatio: '16/9' }}>
          <ShopImage
            src={shop.image_url}
            alt={shop.name}
            targetWidth={200}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={() => setImgError(true)}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-12 pointer-events-none"
            style={{ background: 'linear-gradient(to top, hsl(var(--card)), hsl(var(--card) / 0.4), transparent)' }}
          />
          <span
            role="img"
            aria-label={open ? 'Open now' : 'Closed'}
            title={open ? 'Open now' : 'Closed'}
            className={`group/dot absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full ring-2 ring-card transition-all ${open ? 'animate-pulse-open' : 'opacity-70'}`}
            style={{ background: open ? 'hsl(var(--success))' : 'hsl(var(--muted-foreground))' }}
          >
            <span className="w-2.5 h-2.5 rounded-full shrink-0" />
            <span
              className="hidden group-hover/dot:inline pr-1.5 text-[9px] font-bold leading-none text-white whitespace-nowrap"
            >
              {open ? 'Open' : 'Closed'}
            </span>
          </span>
        </div>
      ) : (
        <div
          className="relative w-full flex items-center justify-center py-4"
          style={{ background: 'linear-gradient(135deg, hsl(var(--primary) / 0.06), hsl(var(--primary) / 0.02))' }}
        >
          <CategoryIcon name={primaryCatName} className="w-8 h-8 text-primary/80" />
          <span
            role="img"
            aria-label={open ? 'Open now' : 'Closed'}
            title={open ? 'Open now' : 'Closed'}
            className={`group/dot absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full transition-all ${open ? 'animate-pulse-open' : 'opacity-60'}`}
            style={{ background: open ? 'hsl(var(--success))' : 'hsl(var(--muted-foreground))' }}
          >
            <span className="w-2.5 h-2.5 rounded-full shrink-0" />
            <span className="hidden group-hover/dot:inline pr-1.5 text-[9px] font-bold leading-none text-white whitespace-nowrap">
              {open ? 'Open' : 'Closed'}
            </span>
          </span>
        </div>
      )}
      <div className="flex flex-col gap-1.5 p-3 pt-2 flex-1 min-h-0">
        <p className={cn("font-bold text-foreground leading-tight line-clamp-2 w-full", locale === 'mr' ? "text-sm" : "text-xs")}>{shop.name}</p>
        {shop.area && (
          <p className="text-[10px] text-muted-foreground leading-tight flex items-center gap-1">
            <MapPin className="w-2.5 h-2.5 shrink-0" />
            <span className="truncate">{shop.area}</span>
          </p>
        )}
        {(shop.is_verified || shop.is_claimed) && (
          <div className="flex items-center flex-wrap gap-1">
            {shop.is_verified && (
              <span
                className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none w-fit"
                style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}
              >
                <ShieldCheck className="w-2.5 h-2.5" />
                Verified
              </span>
            )}
            {shop.is_claimed && <ClaimedBadge size="sm" />}
          </div>
        )}
        <div className="flex gap-1.5 w-full mt-auto pt-1.5">
          {shop.phone && (
            <a
              href={`tel:${shop.phone}`}
              onClick={(e) => { e.stopPropagation(); logEngagement('call'); }}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-semibold transition-colors hover:opacity-80"
              style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}
            >
              <Phone className="w-3 h-3" /> Call
            </a>
          )}
          {(shop.whatsapp || shop.phone) && (
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.stopPropagation(); logEngagement('whatsapp'); }}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-semibold transition-colors hover:opacity-80"
              style={{ background: 'hsl(var(--whatsapp-soft))', color: 'hsl(var(--whatsapp))' }}
            >
              <MessageCircle className="w-3 h-3" /> WA
            </a>
          )}
        </div>
      </div>
    </button>
  );
}


export default function Home() {
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  // Open the "List a new shop" modal when arriving with a pending flag
  // (set by the profile drawer / post-signin redirect) or legacy ?list-shop=1.
  useEffect(() => {
    const fromFlag = sessionStorage.getItem('pendingOpenListShop') === '1';
    const fromQuery = searchParams.get('list-shop') === '1';
    if (fromFlag || fromQuery) {
      sessionStorage.removeItem('pendingOpenListShop');
      setShowRequestModal(true);
      if (fromQuery) {
        const next = new URLSearchParams(searchParams);
        next.delete('list-shop');
        setSearchParams(next, { replace: true });
      }
    }
  }, [searchParams, setSearchParams]);

  // Allow the profile drawer to (re)open the modal even when URL doesn't change.
  useEffect(() => {
    const handler = () => setShowRequestModal(true);
    window.addEventListener('open-list-shop-modal', handler);
    return () => window.removeEventListener('open-list-shop-modal', handler);
  }, []);
  const [filterOpen, setFilterOpen] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);
  const CATS_PER_PAGE = 6;
  const [areaSearch, setAreaSearch] = useState('');

  // Applied filter state
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // Temporary sheet state (synced on open)
  const [sheetAvailability, setSheetAvailability] = useState<AvailabilityFilter>('all');
  const [sheetAreas, setSheetAreas] = useState<string[]>([]);
  const [sheetCategories, setSheetCategories] = useState<string[]>([]);
  const [sheetVerifiedOnly, setSheetVerifiedOnly] = useState(false);

  const navigate = useNavigate();
  const { t, locale } = useT();
  const localizeCat = useLocalizeCategoryName();
  const searchRef = useRef<HTMLInputElement>(null);
  const categorySectionRef = useRef<HTMLElement>(null);
  // Track scroll animation frame so rapid toggles don't stack competing scrolls
  const scrollRafRef = useRef<number | null>(null);

  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: ['categories'],
    placeholderData: (previousData) => previousData,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('name');
      if (error) throw error;
      return data;
    },
  });

  const { data: shops = [] } = useQuery({
    queryKey: ['shops', 'all'],
    placeholderData: (previousData) => previousData,
    queryFn: async () => {
      // B1 — slim select: only columns this page renders + the join shape used downstream.
      // Reads from shops_with_claim view to get is_claimed without exposing shop_owners.
      const { data, error } = await (supabase as any)
        .from('shops_with_claim')
        .select(
          'id, name, slug, area, sub_area, address, image_url, phone, whatsapp, opening_time, closing_time, is_open, is_verified, is_claimed, description, keywords, latitude, longitude, created_at, shop_categories(category_id, categories(name, icon, is_active))'
        )
        .eq('is_active', true);
      if (error) throw error;
      return data;
    },
  });

  const openNowCount = useMemo(() => shops.filter((s) => isShopOpen(s)).length, [shops]);
  const verifiedCount = useMemo(() => shops.filter((s: any) => s.is_verified).length, [shops]);

  // Marathi overlays power bilingual + typo-tolerant search.
  const { data: shopTrMap } = useShopTranslations();
  const { data: catTrMap } = useCategoryTranslations();
  const homeFuse = useMemo(
    () => buildShopFuse((shops as any[]) ?? [], shopTrMap, catTrMap),
    [shops, shopTrMap, catTrMap],
  );

  // Autocomplete suggestions — top 5 fuzzy matches (typo-tolerant, EN+MR)
  // Debounce the query: rapid typing was running fuzzy search and re-rendering
  // the suggestion list on every keystroke. 250 ms keeps it snappy while
  // collapsing bursts.
  const debouncedSearch = useDebouncedValue(search, 250);
  const searchSuggestions = useMemo(() => {
    if (!searchFocused || debouncedSearch.trim().length < 2) return [];
    return fuzzySearchShops(homeFuse, shops as any[], debouncedSearch, shopTrMap, catTrMap, 5);
  }, [homeFuse, shops, debouncedSearch, searchFocused, shopTrMap, catTrMap]);

  const catShopCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    shops.forEach((shop) => {
      (shop as any).shop_categories?.forEach((sc: any) => {
        if (sc.category_id) counts[sc.category_id] = (counts[sc.category_id] || 0) + 1;
      });
    });
    return counts;
  }, [shops]);

  // Category counts by name (for filter drawer)
  const catNameCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (shops as any[]).forEach((s) => {
      s.shop_categories?.forEach((sc: any) => {
        const name = sc.categories?.name;
        if (name) counts[name] = (counts[name] || 0) + 1;
      });
    });
    return counts;
  }, [shops]);

  const areaShopCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (shops as any[]).forEach((s) => {
      const a = s.area?.trim();
      if (a) counts[a] = (counts[a] || 0) + 1;
    });
    return counts;
  }, [shops]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => {
      const diff = (catShopCounts[b.id] || 0) - (catShopCounts[a.id] || 0);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    }),
    [categories, catShopCounts]
  );

  const visibleCategories = useMemo(
    () => (showAllCats ? sortedCategories : sortedCategories.slice(0, CATS_PER_PAGE)),
    [sortedCategories, showAllCats, CATS_PER_PAGE]
  );
  const canExpandCats = sortedCategories.length > CATS_PER_PAGE;

  const recentShops = useMemo(
    () =>
      [...(shops as any[])]
        .filter((s) => s.name && s.phone && s.area)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 4),
    [shops]
  );

  // Derive area and category options from loaded shops
  const areaOptions = useMemo(() => {
    const seen = new Set<string>();
    (shops as any[]).forEach((s) => { const a = s.area?.trim(); if (a) seen.add(a); });
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [shops]);

  const categoryOptions = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; icon: string }>();
    (shops as any[]).forEach((s) => {
      s.shop_categories?.forEach((sc: any) => {
        const cat = sc.categories;
        const id = sc.category_id;
        if (cat?.name && cat.is_active !== false && !seen.has(cat.name)) {
          seen.set(cat.name, { id, name: cat.name, icon: cat.icon || '' });
        }
      });
    });
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [shops]);


  // Top 3 categories for quick chips
  const topCategories = useMemo(() => {
    return [...categoryOptions]
      .sort((a, b) => (catNameCounts[b.name] || 0) - (catNameCounts[a.name] || 0))
      .slice(0, 3);
  }, [categoryOptions, catNameCounts]);

  const applyFilters = (s: any, avail: AvailabilityFilter, areas: string[], cats: string[], verified: boolean) => {
    if (avail === 'open' && !isShopOpen(s)) return false;
    if (avail === 'closed' && isShopOpen(s)) return false;
    if (areas.length > 0 && !areas.includes(s.area?.trim() || '')) return false;
    if (cats.length > 0) {
      const shopCatNames = (s.shop_categories || []).map((sc: any) => sc.categories?.name).filter(Boolean);
      if (!cats.some((c) => shopCatNames.includes(c))) return false;
    }
    if (verified && !s.is_verified) return false;
    return true;
  };

  const sheetPreviewCount = useMemo(
    () => (shops as any[]).filter((s) => applyFilters(s, sheetAvailability, sheetAreas, sheetCategories, sheetVerifiedOnly)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shops, sheetAvailability, sheetAreas, sheetCategories, sheetVerifiedOnly]
  );

  const activeFilterCount =
    (availability !== 'all' ? 1 : 0) + selectedAreas.length + selectedCategories.length + (verifiedOnly ? 1 : 0);

  const handleOpenFilter = () => {
    setSheetAvailability(availability);
    setSheetAreas(selectedAreas);
    setSheetCategories(selectedCategories);
    setSheetVerifiedOnly(verifiedOnly);
    setAreaSearch('');
    setFilterOpen(true);
  };

  const handleClearAll = () => {
    setSheetAvailability('all');
    setSheetAreas([]);
    setSheetCategories([]);
    setSheetVerifiedOnly(false);
  };

  const toggleSheetArea = (area: string) =>
    setSheetAreas((prev) => prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]);

  const toggleSheetCategory = (cat: string) =>
    setSheetCategories((prev) => prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]);

  const removeFilter = (type: 'availability' | 'area' | 'category' | 'verified', value?: string) => {
    if (type === 'availability') setAvailability('all');
    if (type === 'area' && value) setSelectedAreas((prev) => prev.filter((a) => a !== value));
    if (type === 'category' && value) setSelectedCategories((prev) => prev.filter((c) => c !== value));
    if (type === 'verified') setVerifiedOnly(false);
  };

  // Build a Shops URL from a filter set
  const buildShopsUrl = (
    avail: AvailabilityFilter,
    areas: string[],
    cats: string[],
    verified: boolean,
    searchText: string,
  ) => {
    const params = new URLSearchParams();
    if (searchText.trim()) params.set('search', searchText.trim());
    if (verified) params.set('filter', 'verified');
    else if (avail === 'open') params.set('filter', 'open');
    else if (avail === 'closed') params.set('filter', 'closed');
    areas.forEach((a) => params.append('area', a));
    cats.forEach((c) => params.append('category', c));
    const qs = params.toString();
    return `/shops${qs ? `?${qs}` : ''}`;
  };

  // Quick chip toggles — navigate immediately so the filter actually takes effect
  const toggleQuickCategory = (catName: string) => {
    const nextCats = selectedCategories.includes(catName)
      ? selectedCategories.filter((c) => c !== catName)
      : [...selectedCategories, catName];
    setSelectedCategories(nextCats);
    if (nextCats.length > 0) {
      navigate(buildShopsUrl(availability, selectedAreas, nextCats, verifiedOnly, search));
    }
  };

  const handleApplyAndNavigate = () => {
    setAvailability(sheetAvailability);
    setSelectedAreas(sheetAreas);
    setSelectedCategories(sheetCategories);
    setVerifiedOnly(sheetVerifiedOnly);
    setFilterOpen(false);
    navigate(buildShopsUrl(sheetAvailability, sheetAreas, sheetCategories, sheetVerifiedOnly, search));
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (!q) { navigate('/shops'); return; }
    // If query exactly matches a category name (case-insensitive), filter by category
    const matchedCat = categories.find(
      (c) => c.name.toLowerCase() === q.toLowerCase()
    );
    if (matchedCat) {
      toast.message(t('home.openingCategory', { name: matchedCat.name }));
      navigate(`/shops?category=${encodeURIComponent(matchedCat.name)}`);
    } else {
      toast.message(t('home.searching', { q }));
      navigate(`/shops?search=${encodeURIComponent(q)}`);
    }
  };

  const scrollToCategories = () => {
    categorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const availabilityLabel: Record<AvailabilityFilter, string> = {
    all: 'All Shops', open: 'Open Now', closed: 'Closed Now',
  };

  // Filtered areas for drawer search
  const filteredAreaOptions = useMemo(() => {
    if (!areaSearch.trim()) return areaOptions;
    const q = areaSearch.trim().toLowerCase();
    return areaOptions.filter((a) => a.toLowerCase().includes(q));
  }, [areaOptions, areaSearch]);

  return (
    <div className="min-h-screen bg-background">
      <BannerPopup />
      <PageSeo
        title="Muktainagar Daily — Local Business Directory"
        description="Find local shops and services in Muktainagar. Browse grocery, medical, restaurants and more — call, WhatsApp or get directions in one tap."
        path="/"
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Muktainagar Daily',
            url: 'https://muktainagar-daily.lovable.app',
            potentialAction: {
              '@type': 'SearchAction',
              target: 'https://muktainagar-daily.lovable.app/shops?search={search_term_string}',
              'query-input': 'required name=search_term_string',
            },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'Muktainagar Daily',
            url: 'https://muktainagar-daily.lovable.app',
            logo: 'https://muktainagar-daily.lovable.app/icons/icon-512.png',
            areaServed: {
              '@type': 'City',
              name: 'Muktainagar',
              containedInPlace: { '@type': 'AdministrativeArea', name: 'Jalgaon, Maharashtra, India' },
            },
          },
        ]}
      />

      {/* Hero Header */}
      <header
        className="text-primary-foreground px-4 pt-12 sm:pt-7 pb-6 relative"
        style={{
          background: 'linear-gradient(145deg, hsl(var(--primary)) 0%, hsl(214 85% 28%) 60%, hsl(215 90% 22%) 100%)',
        }}
      >
        {/* Decorative blobs/grid — clipped by their own wrapper so the header itself
            does not clip the autocomplete dropdown that extends below it. */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div
            className="absolute top-0 right-0 w-56 h-56 rounded-full opacity-[0.08]"
            style={{ background: 'radial-gradient(circle, white, transparent)', transform: 'translate(35%, -35%)' }}
          />
          <div
            className="absolute bottom-0 left-0 w-36 h-36 rounded-full opacity-[0.07]"
            style={{ background: 'radial-gradient(circle, hsl(var(--secondary)), transparent)', transform: 'translate(-35%, 35%)' }}
          />
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: 'linear-gradient(hsl(var(--primary-foreground)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary-foreground)) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
        </div>

        {/* Language switcher — pinned to the very top-right corner. */}
        <div className="absolute top-2 right-3 sm:top-3 sm:right-4 z-30">
          <LanguageSwitcher />
        </div>
        {/* User menu — moved down to the right of the brand row so it never
            collides with the language switcher above it. Reserved spacing on
            the brand title block (pr-12) guarantees no overlap on any width. */}
        <div className="absolute right-3 sm:right-4 top-[58px] sm:top-[72px] z-30">
          <UserMenuDrawer />
        </div>

        <div className="max-w-lg mx-auto relative z-10">
          {/* Brand Row — logo + title centered. `pr-12` reserves space on the
              right so the absolutely-positioned UserMenuDrawer never overlaps
              the title text, regardless of screen width. */}
          <div className="relative flex flex-wrap items-center justify-center gap-2 sm:gap-3 mb-1 pr-12 sm:pr-14">
            <div className="shrink-0 drop-shadow-md animate-[logo-enter_0.6s_cubic-bezier(0.34,1.56,0.64,1)_both]">
              <img
                src={logoIcon}
                alt="Muktainagar Daily Logo"
                className="w-11 h-11 sm:w-16 sm:h-16 md:w-20 md:h-20 rounded-2xl border-2 border-primary-foreground/20 shadow-lg"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight leading-tight text-primary-foreground truncate">
                Muktainagar Daily
                <span className="sr-only"> — Local Business Directory for Muktainagar, Jalgaon</span>
              </h1>
              <span
                className="text-[9px] sm:text-[10px] md:text-[11px] font-semibold tracking-widest uppercase leading-none mt-0.5 truncate"
                style={{ color: 'hsl(var(--secondary))' }}
              >
                Local Business Directory
              </span>
            </div>
          </div>

          <p className="text-primary-foreground/80 text-xs sm:text-sm text-center mb-0.5">
            आपल्या गावातील सर्व दुकाने एकाच ठिकाणी
          </p>
          <p className="text-primary-foreground/70 text-[10px] sm:text-xs text-center mb-4 font-medium tracking-wide">
            MUKTAINAGAR · JALGAON DISTRICT · MAHARASHTRA
          </p>

          {/* Search Bar */}
          <form onSubmit={handleSearch} className="relative mb-3">
            <Search
              className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none transition-colors ${
                searchFocused ? 'text-primary' : 'text-muted-foreground'
              }`}
            />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              placeholder={t('home.search.placeholder')}
              className="w-full pl-10 pr-[88px] py-3.5 rounded-xl text-foreground bg-card text-sm shadow-xl focus:outline-none focus:ring-2 focus:ring-primary/50 transition-shadow"
              autoComplete="off"
            />
            <button
              type="submit"
              aria-label={t('shops.searchSubmit')}
              className="absolute right-2 top-1/2 -translate-y-1/2 font-semibold text-xs sm:text-sm px-3 py-2 rounded-lg transition-colors active:scale-95 whitespace-nowrap"
              style={{ background: 'hsl(var(--secondary))', color: 'hsl(var(--secondary-foreground))' }}
            >
              {t('shops.searchSubmit')}
            </button>

            {/* Autocomplete suggestions dropdown */}
            {searchFocused && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-card border border-border rounded-xl shadow-2xl z-[999] overflow-hidden max-h-[320px] overflow-y-auto">
                {searchSuggestions.map((shop: any) => (
                  <HomeSuggestionRow
                    key={shop.id}
                    shop={shop}
                    query={search}
                    localizeCat={localizeCat}
                    onPick={(p) => {
                      toast.message(t('home.openingCategory', { name: shop.name }));
                      navigate(p);
                    }}
                  />
                ))}
              </div>
            )}
          </form>

          {/* Compact stats ribbon — single scannable line, tappable */}
          {shops.length > 0 && (
            // Trust strip — bumped contrast: solid primary-foreground text
            // (no 75-85% opacity wash), brighter separators, and stronger
            // accent chips for the live "Open now" and "Verified" counts so
            // they stay legible in both light and dark themes.
            <div className="flex items-center gap-2.5 overflow-x-auto whitespace-nowrap scrollbar-none text-[11px] font-semibold pt-0.5 text-primary-foreground">
              <button
                onClick={() => navigate('/shops')}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 hover:bg-primary-foreground/15 transition-colors"
                style={{ background: 'hsl(var(--primary-foreground) / 0.08)' }}
              >
                <Store className="w-3 h-3" />
                <span className="font-bold tabular-nums">{shops.length}</span>
                <span>{t('home.stats.shops', { count: shops.length }).replace(/^\S+\s*/, '')}</span>
              </button>
              <span className="w-1 h-1 rounded-full bg-primary-foreground/50 shrink-0" />
              <button
                onClick={() => navigate('/shops?filter=open')}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 transition-opacity hover:opacity-90"
                style={{ background: 'hsl(var(--success) / 0.18)', color: 'hsl(var(--success))' }}
              >
                <span className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse-open" style={{ background: 'hsl(var(--success))' }} />
                <span className="font-bold tabular-nums">{openNowCount}</span>
                <span>{t('home.stats.openNow', { count: openNowCount }).replace(/^\S+\s*/, '')}</span>
              </button>
              <span className="w-1 h-1 rounded-full bg-primary-foreground/50 shrink-0" />
              <button
                onClick={scrollToCategories}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 hover:bg-primary-foreground/15 transition-colors"
                style={{ background: 'hsl(var(--primary-foreground) / 0.08)' }}
              >
                <TrendingUp className="w-3 h-3" />
                <span className="font-bold tabular-nums">{categories.length}</span>
                <span>{t('home.stats.categories', { count: categories.length }).replace(/^\S+\s*/, '')}</span>
              </button>
              {verifiedCount > 0 && verifiedCount < shops.length && (
                <>
                  <span className="w-1 h-1 rounded-full bg-primary-foreground/50 shrink-0" />
                  <button
                    onClick={() => navigate('/shops?filter=verified')}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 transition-opacity hover:opacity-90"
                    style={{ background: 'hsl(var(--secondary) / 0.20)', color: 'hsl(var(--secondary))' }}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span className="font-bold">{t('home.stats.verified', { count: verifiedCount }).replace(/^\d+\s*/, '')}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>


      <main className="max-w-lg mx-auto px-3 sm:px-4 py-5 pb-16">
        {/* Homepage inline banner */}
        <BannerSlot placement="homepage_inline" className="mb-5" />

        {/* Homepage bottom banner — falls back to homepage_inline */}
        <BannerSlot placement="home_bottom" fallback="homepage_inline" className="mb-5" />


        {/* Recently Added */}
        {recentShops.length >= 3 && (
          <section className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-foreground">{t('home.recentlyAdded')}</h2>
              <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{t('home.recentlyAdded.badge')}</span>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none -mx-1 px-1 snap-x snap-mandatory">
              {recentShops.map((shop) => (
                <div key={shop.id} className="snap-start">
                  <CompactShopCard shop={shop} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Browse by Section — hub for all content types (shops, bus, schools, …) */}
        <section className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base sm:text-lg font-bold text-foreground">{t('home.browseSection')}</h2>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {([
              { k: 'shops',     to: '/shops' },
              { k: 'bus',       to: '/bus-timetable' },
              { k: 'schools',   to: '/sections/schools' },
              { k: 'banks',     to: '/sections/banks' },
              { k: 'gov',       to: '/sections/government' },
              { k: 'hospitals', to: '/sections/hospitals' },
              { k: 'lostfound', to: '/sections/lost-found' },
              { k: 'news',      to: '/sections/news' },
            ] as { k: SectionKey; to: string }[]).map((s) => {
              const live = s.k === 'shops' || s.k === 'bus';
              return (
                <button
                  key={s.k}
                  onClick={() => navigate(s.to)}
                  className="group relative flex flex-col items-center gap-1.5 bg-card rounded-xl p-2.5 sm:p-3 border border-border hover:border-primary/50 hover:shadow-md transition-all duration-200 active:scale-[0.96]"
                >
                  {!live && (
                    <span
                      className="absolute top-1 right-1 text-[8px] sm:text-[9px] font-bold px-1 sm:px-1.5 py-0.5 rounded-full leading-none"
                      style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}
                    >
                      {t('home.soon')}
                    </span>
                  )}
                  <div
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-primary group-hover:scale-110 transition-transform duration-200"
                    style={{ background: 'linear-gradient(135deg, hsl(var(--primary) / 0.12), hsl(var(--primary) / 0.04))' }}
                  >
                    <SectionIcon name={s.k} className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.75} />
                  </div>
                  <span className={cn("font-semibold text-foreground text-center leading-tight line-clamp-2 w-full", locale === 'mr' ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs")}>
                    {t(`home.sections.${s.k}`)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Browse by Shop Category (existing — demoted under the Section hub) */}
        <section id="category-section" ref={categorySectionRef}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-foreground">{t('home.browseShopCategory')}</h2>
            </div>
            {canExpandCats && (
              <button
                onClick={() => {
                  setShowAllCats((prev) => {
                    const next = !prev;
                    if (!next) {
                      // collapsing — debounce: cancel any in-flight scroll request
                      if (scrollRafRef.current !== null) {
                        cancelAnimationFrame(scrollRafRef.current);
                        scrollRafRef.current = null;
                      }
                      // wait for DOM to shrink (double rAF) then scroll precisely
                      scrollRafRef.current = requestAnimationFrame(() => {
                        scrollRafRef.current = requestAnimationFrame(() => {
                          scrollRafRef.current = null;
                          const el = categorySectionRef.current;
                          if (el) {
                            const top = el.getBoundingClientRect().top + window.scrollY - 8;
                            window.scrollTo({ top, behavior: 'smooth' });
                          } else {
                            // fallback: section ref unavailable — locate by id, else top
                            const fallback = document.getElementById('category-section');
                            if (fallback) {
                              const top = fallback.getBoundingClientRect().top + window.scrollY - 8;
                              window.scrollTo({ top, behavior: 'smooth' });
                            } else {
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }
                          }
                        });
                      });
                    }
                    return next;
                  });
                }}
                className="text-xs font-semibold text-primary hover:underline shrink-0 flex items-center gap-0.5"
              >
                {showAllCats ? t('home.showLess') : t('home.viewAll')} <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>

          {catsLoading ? (
            <CategorySkeleton />
          ) : sortedCategories.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">{t('home.noCategories')}</div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                {visibleCategories.map((cat) => {
                  const count = catShopCounts[cat.id] || 0;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => {
                        toast.message(t('home.openingCategory', { name: cat.name }));
                        navigate(`/shops?category=${encodeURIComponent(cat.name)}`);
                      }}
                      className="group relative flex flex-col items-center gap-1.5 bg-card rounded-xl p-2.5 sm:p-3 border border-border hover:border-primary/50 hover:shadow-md transition-all duration-200 active:scale-[0.96]"
                    >
                      {count > 0 && (
                        <span
                          className="absolute top-1 right-1 text-[9px] sm:text-[10px] font-bold min-w-[18px] text-center px-1 sm:px-1.5 py-0.5 rounded-full leading-none"
                          style={{ background: 'hsl(var(--secondary))', color: 'hsl(var(--secondary-foreground))' }}
                        >
                          {count}
                        </span>
                      )}
                      <div
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-primary group-hover:scale-110 transition-transform duration-200"
                        style={{ background: 'linear-gradient(135deg, hsl(var(--primary) / 0.12), hsl(var(--primary) / 0.04))' }}
                      >
                        <CategoryIcon name={cat.name} className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.75} />
                      </div>
                      <span className={cn("font-semibold text-foreground text-center leading-tight line-clamp-2 w-full", locale === 'mr' ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs")}>
                        {localizeCat(cat.id, cat.name)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* All Shops CTA */}
        <section className="mt-5">
          <button
            onClick={() => navigate('/shops')}
            className="w-full py-4 rounded-xl font-bold text-sm sm:text-base transition-all duration-200 active:scale-[0.97] flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
            style={{ background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(214 85% 30%))', color: 'hsl(var(--primary-foreground))' }}
          >
            <Store className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span>{shops.length > 0 ? t('home.viewAllShops', { count: shops.length }) : t('home.viewAllShopsShort')}</span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>
        </section>


      </main>

      <footer className="text-center text-[11px] text-muted-foreground py-5 border-t border-border px-4">
        {t('home.footer')}
      </footer>

      {showRequestModal && (
        <RequestListingModal onClose={() => {
          setShowRequestModal(false);
          if (searchParams.get('list-shop')) {
            const next = new URLSearchParams(searchParams);
            next.delete('list-shop');
            setSearchParams(next, { replace: true });
          }
        }} />
      )}

      {/* Filter Bottom Sheet */}
      <Drawer open={filterOpen} onOpenChange={setFilterOpen}>
        <DrawerContent className="max-h-[85vh]">
          <DrawerHeader className="flex items-center justify-between px-5 pt-4 pb-2">
            <DrawerTitle className="text-base font-bold">{t('filters.title')}</DrawerTitle>
            <DrawerDescription className="sr-only">{t('shops.filtersDrawerDesc')}</DrawerDescription>
            {(sheetAvailability !== 'all' || sheetAreas.length > 0 || sheetCategories.length > 0 || sheetVerifiedOnly) && (
              <button onClick={handleClearAll} className="text-sm text-primary font-semibold hover:opacity-70">
                {t('filters.clearAll')}
              </button>
            )}
          </DrawerHeader>

          <div className="overflow-y-auto px-5 pb-6 space-y-6">
            {/* Availability */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5">{t('filters.availability')}</p>
              <div className="flex gap-2">
                {(['all', 'open', 'closed'] as AvailabilityFilter[]).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setSheetAvailability(opt)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                      sheetAvailability === opt
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-card text-foreground border-border hover:border-primary/40'
                    }`}
                  >
                    <span className="inline-flex items-center justify-center gap-1.5">
                      {opt === 'open' && <span className="w-2 h-2 rounded-full bg-success shrink-0" />}
                      {opt === 'closed' && <span className="w-2 h-2 rounded-full bg-destructive shrink-0" />}
                      {opt === 'all' ? t('shops.filter.all') : opt === 'open' ? t('shops.filter.open') : t('shops.filter.closed')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Area / Locality */}
            {areaOptions.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('filters.areaLocality')}
                    {sheetAreas.length > 0 && (
                      <span className="ml-1.5 bg-primary text-primary-foreground rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {sheetAreas.length}
                      </span>
                    )}
                  </p>
                  {sheetAreas.length > 0 && (
                    <button onClick={() => setSheetAreas([])} className="text-xs text-primary font-semibold hover:opacity-70">{t('filters.clear')}</button>
                  )}
                </div>
                {/* Area search — shown when 6+ areas */}
                {areaOptions.length >= 6 && (
                  <div className="relative mb-2">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      value={areaSearch}
                      onChange={(e) => setAreaSearch(e.target.value)}
                      placeholder={t('filters.searchAreas')}
                      className="w-full pl-8 pr-3 py-2 rounded-lg text-sm border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary/50"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {filteredAreaOptions.map((area) => {
                    const active = sheetAreas.includes(area);
                    const count = areaShopCounts[area] || 0;
                    return (
                      <button
                        key={area}
                        onClick={() => toggleSheetArea(area)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm border transition-all text-left ${
                          active
                            ? 'bg-primary/10 text-primary border-primary/40 font-semibold'
                            : 'bg-card text-foreground border-border hover:border-primary/30'
                        }`}
                      >
                        <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-all ${
                          active ? 'bg-primary border-primary' : 'border-muted-foreground/40'
                        }`}>
                          {active && <Check className="w-3 h-3 text-primary-foreground" />}
                        </span>
                        <span className="truncate flex-1">{area}</span>
                        {count > 0 && (
                          <span className="text-[10px] text-muted-foreground shrink-0">({count})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Category — with sub-category placeholder row */}
            {categoryOptions.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('filters.category')}
                    {sheetCategories.length > 0 && (
                      <span className="ml-1.5 bg-primary text-primary-foreground rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {sheetCategories.length}
                      </span>
                    )}
                  </p>
                  {sheetCategories.length > 0 && (
                    <button onClick={() => setSheetCategories([])} className="text-xs text-primary font-semibold hover:opacity-70">{t('filters.clear')}</button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {categoryOptions.map((cat) => {
                    const active = sheetCategories.includes(cat.name);
                    const count = catNameCounts[cat.name] || 0;
                    return (
                      <button
                        key={cat.name}
                        onClick={() => toggleSheetCategory(cat.name)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm border transition-all font-medium ${
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-card text-foreground border-border hover:border-primary/40'
                        }`}
                      >
                        <CategoryIcon name={cat.name} className="w-3.5 h-3.5" />
                        <span>{localizeCat(cat.id, cat.name)}</span>
                        {count > 0 && (
                          <span className={`text-[10px] ${active ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                            ({count})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Verified Only */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5">{t('filters.trust')}</p>
              <button
                onClick={() => setSheetVerifiedOnly((v) => !v)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                  sheetVerifiedOnly
                    ? 'bg-primary/10 border-primary/40 text-primary'
                    : 'bg-card border-border text-foreground hover:border-primary/30'
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold">
                  <span className="text-base">✅</span>
                  {t('filters.verifiedOnly')}
                </span>
                <span className={`w-11 h-6 rounded-full flex items-center transition-all duration-200 px-0.5 ${
                  sheetVerifiedOnly ? 'bg-primary justify-end' : 'bg-muted justify-start'
                }`}>
                  <span className="w-5 h-5 rounded-full bg-background shadow-sm" />
                </span>
              </button>
            </div>
          </div>

          {/* Apply CTA — navigates to Shops page with filters pre-applied */}
          <div className="px-5 pb-8 pt-2 border-t border-border">
            <button
              onClick={handleApplyAndNavigate}
              className="w-full py-3.5 bg-primary text-primary-foreground rounded-xl font-bold text-sm active:scale-[0.98] transition-all"
            >
              {t('filters.showResults', { count: sheetPreviewCount })}
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function StatPill({
  icon,
  label,
  highlight,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  highlight?: boolean;
  onClick?: () => void;
}) {
  const base = `flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold shrink-0 transition-all duration-200 ${
    highlight
      ? 'bg-success/20 text-success border border-success/30'
      : 'bg-primary-foreground/15 text-primary-foreground border border-primary-foreground/10'
  }`;

  if (onClick) {
    return (
      <button
        onClick={onClick}
        className={`${base} hover:bg-primary-foreground/25 active:scale-95 cursor-pointer`}
      >
        {icon}
        <span>{label}</span>
        <ChevronRight className="w-2.5 h-2.5 opacity-50" />
      </button>
    );
  }

  return (
    <div className={base}>
      {icon}
      <span>{label}</span>
    </div>
  );
}
