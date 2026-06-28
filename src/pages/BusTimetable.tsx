import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Search, Bus, Clock, AlertTriangle, ArrowRight, Phone, MapPin, RefreshCw, X, Inbox, WifiOff } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { PageSeo } from '@/components/seo/PageSeo';
import { UserMenuDrawer } from '@/components/UserMenuDrawer';
import { useT } from '@/i18n';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { canDialTel } from '@/lib/engagement';
import { cn } from '@/lib/utils';
import { readBusCache, writeBusCache, formatCacheAge } from '@/lib/pwa/busCache';

interface Row {
  id: string;
  destination: string;
  destination_mr: string | null;
  departure_times: string[];
  notes: string | null;
  sort_order: number;
  is_active: boolean;
}

interface UpcomingDeparture {
  rowId: string;
  destination: string;
  time: string;
  minutes: number;
  minutesUntil: number;
}

function toMinutes(hhmm: string): number | null {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function formatTime(hhmm: string): string {
  const mins = toMinutes(hhmm);
  if (mins == null) return hhmm;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${m.toString().padStart(2, '0')} ${ampm}`;
}

/**
 * Marathi label with safe English fallback.
 * Treats null, empty, and whitespace-only `destination_mr` as missing so
 * the row never renders a blank label when a translation hasn't been
 * backfilled yet.
 */
function localizedDestination(
  row: { destination: string; destination_mr: string | null },
  locale: string,
): string {
  if (locale === 'mr' && row.destination_mr && row.destination_mr.trim() !== '') {
    return row.destination_mr;
  }
  return row.destination;
}

function formatNowLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${m.toString().padStart(2, '0')} ${ampm}`;
}

const ALPHABET = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z'];

export default function BusTimetable() {
  const navigate = useNavigate();
  const { t, locale } = useT();
  const online = useOnlineStatus();
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 200);
  const listRef = useRef<HTMLUListElement | null>(null);
  // aria-live announcement string; replaced on every jump so AT users
  // hear "Jumped to Akola — next bus at 7:30 AM" even though the
  // scroll itself is silent.
  const [liveMsg, setLiveMsg] = useState('');

  const [nowMin, setNowMin] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Seed both queries from localStorage so the page paints instantly with
  // last-seen data when offline / on a flaky connection. React Query
  // revalidates in the background and writeBusCache refreshes the cache
  // on every successful fetch.
  const cachedRowsPayload = useMemo(() => readBusCache<Row[]>('rows'), []);
  const cachedStandPayload = useMemo(() =>
    readBusCache<{ phone: string | null; address: string | null; maps_url: string | null } | null>('stand'),
  []);
  const [cachedAt, setCachedAt] = useState<number | null>(cachedRowsPayload?.at ?? null);

  const {
    data: rows = [],
    isLoading,
    isError: rowsError,
    refetch: refetchRows,
    isFetching: rowsFetching,
    dataUpdatedAt: rowsUpdatedAt,
  } = useQuery({
    queryKey: ['bus_timetable_public'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bus_timetable')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('destination', { ascending: true });
      if (error) throw error;
      return (data || []) as Row[];
    },
    initialData: cachedRowsPayload?.data,
    initialDataUpdatedAt: cachedRowsPayload?.at,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  // Persist whenever a fresh network result lands (dataUpdatedAt increments).
  useEffect(() => {
    if (!rowsFetching && rows.length > 0 && rowsUpdatedAt > (cachedRowsPayload?.at ?? 0)) {
      writeBusCache('rows', rows);
      setCachedAt(rowsUpdatedAt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsUpdatedAt, rowsFetching]);


  // Admin-editable bus stand info (table: bus_stand_info, single row id=1).
  // We track loading/error explicitly so the sticky header never flashes
  // empty action buttons or shows stale data after a failed refetch.
  const {
    data: standInfo,
    isLoading: standLoading,
    isError: standError,
    refetch: refetchStand,
    isFetching: standFetching,
    dataUpdatedAt: standUpdatedAt,
  } = useQuery({
    queryKey: ['bus_stand_info'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bus_stand_info')
        .select('phone, address, maps_url')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      return (data || null) as { phone: string | null; address: string | null; maps_url: string | null } | null;
    },
    initialData: cachedStandPayload?.data,
    initialDataUpdatedAt: cachedStandPayload?.at,
    staleTime: 10 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (!standFetching && standUpdatedAt > (cachedStandPayload?.at ?? 0)) {
      writeBusCache('stand', standInfo ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standUpdatedAt, standFetching]);

  const standReady = !standLoading && !standError;
  const standPhoneRaw = standReady ? (standInfo?.phone?.trim() || '') : '';
  const standPhoneTel = standPhoneRaw.replace(/[^\d+]/g, '');
  const standAddress = standReady ? (standInfo?.address?.trim() || '') : '';
  const standMapsUrl = (() => {
    if (!standReady) return '';
    const direct = standInfo?.maps_url?.trim();
    if (direct) {
      // Whitelist Google hosts to keep tel:/javascript:/random URLs out of
      // the public sticky button.
      try {
        const u = new URL(direct);
        const host = u.hostname.toLowerCase();
        const ok =
          (u.protocol === 'https:' || u.protocol === 'http:') &&
          (host === 'maps.google.com' ||
            host === 'www.google.com' ||
            host === 'google.com' ||
            host === 'maps.app.goo.gl' ||
            host === 'goo.gl' ||
            host.endsWith('.google.com'));
        if (ok) return direct;
      } catch {
        // fall through to address-based fallback
      }
    }
    if (standAddress) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(standAddress)}`;
    }
    return '';
  })();

  // Citywide "leaving soon" — flatten + sort by time, keep next 8.
  const upcoming = useMemo<UpcomingDeparture[]>(() => {
    const out: UpcomingDeparture[] = [];
    for (const r of rows) {
      const dest = localizedDestination(r, locale);
      for (const tt of r.departure_times || []) {
        const m = toMinutes(tt);
        if (m == null) continue;
        if (m < nowMin) continue;
        out.push({
          rowId: r.id,
          destination: dest,
          time: tt,
          minutes: m,
          minutesUntil: m - nowMin,
        });
      }
    }
    out.sort((a, b) => a.minutes - b.minutes);
    return out.slice(0, 8);
  }, [rows, nowMin, locale]);

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.destination.toLowerCase().includes(q) ||
      (r.destination_mr || '').toLowerCase().includes(q),
    );
  }, [rows, debounced]);

  // Which letters actually have destinations (for alphabet jump bar).
  const availableLetters = useMemo(() => {
    const s = new Set<string>();
    for (const r of filtered) {
      const first = r.destination.trim()[0]?.toUpperCase();
      if (first && first >= 'A' && first <= 'Z') s.add(first);
    }
    return s;
  }, [filtered]);

  const jumpToLetter = useCallback((letter: string) => {
    const el = document.getElementById(`bus-row-${letter}`);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 110;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  }, []);

  const jumpToRow = useCallback((rowId: string) => {
    const el = document.getElementById(`bus-row-id-${rowId}`);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 110;
      window.scrollTo({ top, behavior: 'smooth' });
      el.classList.add('ring-2', 'ring-primary');
      window.setTimeout(() => el.classList.remove('ring-2', 'ring-primary'), 1600);
      // Announce to SR users — find the destination + matching upcoming chip.
      const row = rows.find((r) => r.id === rowId);
      const u = upcoming.find((x) => x.rowId === rowId);
      if (row) {
        const dest = locale === 'mr' && row.destination_mr ? row.destination_mr : row.destination;
        const time = u ? formatTime(u.time) : '';
        setLiveMsg(time ? t('bus.jumpedTo', { dest, time }) : dest);
      }
    }
  }, [rows, upcoming, locale, t]);

  const jsonLd = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    'name': 'Muktainagar Bus Stand — Daily Departures',
    'itemListElement': rows.slice(0, 50).map((r, i) => ({
      '@type': 'ListItem',
      'position': i + 1,
      'name': r.destination,
      'description': r.departure_times.join(', '),
    })),
  }), [rows]);

  const formatUntil = (n: number) => {
    if (n <= 0) return t('bus.departed');
    if (n < 60) return t('bus.minLeft', { n });
    return t('bus.hrLeft', { h: Math.floor(n / 60), m: n % 60 });
  };

  // Surface feedback for the stand-call action so desktop users — where
  // tel: opens nothing visible — at least see the number to dial manually.
  const handleStandCall = useCallback(() => {
    if (!standPhoneRaw) return;
    if (canDialTel()) {
      toast.success(t('bus.callingStand', { phone: standPhoneRaw }));
    } else {
      toast.info(t('bus.callDesktop', { phone: standPhoneRaw }), { duration: 6000 });
    }
  }, [standPhoneRaw, t]);

  // Track which letters we've already labelled while rendering.
  const seenLetters = new Set<string>();

  return (
    <div className="min-h-screen bg-background">
      <PageSeo
        title={t('bus.pageTitle')}
        description={t('bus.metaDesc')}
        path="/bus-timetable"
        jsonLd={jsonLd}
      />

      {/* Screen-reader announcement region for jump-to-row actions */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{liveMsg}</div>


      <header className="sticky top-0 z-30 bg-primary text-primary-foreground shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-primary-foreground/10 hover:bg-primary-foreground/20"
            aria-label={t('common.back')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Bus className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-bold text-base sm:text-lg leading-tight truncate">{t('bus.heading')}</h1>
              <p className="text-[11px] sm:text-xs text-primary-foreground/80 leading-tight truncate">{t('bus.subheading')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[10px] uppercase tracking-wider text-primary-foreground/80 tabular-nums">
              {t('bus.asOf')} {formatNowLabel(nowMin)}
            </span>
            <UserMenuDrawer />
          </div>
        </div>
        {standLoading ? (
          <div className="max-w-3xl mx-auto px-4 pb-2 flex items-center gap-2" aria-hidden="true">
            <div className="flex-1 h-9 rounded-lg bg-primary-foreground/20 animate-pulse" />
            <div className="flex-1 h-9 rounded-lg bg-primary-foreground/10 animate-pulse" />
          </div>
        ) : standError ? (
          <div className="max-w-3xl mx-auto px-4 pb-2 flex items-center justify-between gap-2 text-[11px] text-primary-foreground/90">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {t('bus.standInfoError')}
            </span>
            <button
              onClick={() => refetchStand()}
              className="px-2 py-1 rounded-md bg-primary-foreground/15 hover:bg-primary-foreground/25 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
            >
              {t('bus.retry')}
            </button>
          </div>
        ) : (standPhoneTel || standMapsUrl) ? (
          <div className="max-w-3xl mx-auto px-4 pb-2 flex items-center gap-2">
            {standPhoneTel && (
              <a
                href={`tel:${standPhoneTel}`}
                onClick={handleStandCall}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-foreground text-primary px-3 py-2 font-semibold text-sm shadow-sm hover:bg-primary-foreground/90 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
                aria-label={`${t('bus.callStand')} ${standPhoneRaw}`}
              >
                <Phone className="w-4 h-4" />
                <span className="sm:hidden">{t('bus.callStandShort')}</span>
                <span className="hidden sm:inline">{t('bus.callStand')}</span>
                <span className="tabular-nums opacity-80 hidden sm:inline">· {standPhoneRaw}</span>
              </a>
            )}
            {standMapsUrl && (
              <a
                href={standMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-foreground/10 text-primary-foreground border border-primary-foreground/30 px-3 py-2 font-semibold text-sm hover:bg-primary-foreground/20 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
                aria-label={t('bus.openMaps')}
              >
                <MapPin className="w-4 h-4" />
                <span className="sm:hidden">{t('bus.openMapsShort')}</span>
                <span className="hidden sm:inline">{t('bus.openMaps')}</span>
              </a>
            )}
          </div>
        ) : null}
      </header>

      <main className="max-w-3xl mx-auto px-4 py-4">
        {/* Offline / cached-data notice — shown when the user is offline
            (and we're serving cached rows) or when the most recent network
            fetch failed but we still have a previous cached snapshot. */}
        {cachedAt != null && rows.length > 0 && (!online || rowsError) && (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-700 dark:text-amber-300"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span className="flex-1">
              {online ? t('bus.cachedNoNetwork') : t('bus.cachedOffline')} · {formatCacheAge(cachedAt, locale)}
            </span>
            {online && (
              <button
                onClick={() => refetchRows()}
                disabled={rowsFetching}
                className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 font-semibold disabled:opacity-60"
              >
                {t('bus.retry')}
              </button>
            )}
          </div>
        )}

        {/* Leaving soon strip */}
        {!isLoading && rows.length > 0 && (
          <section
            aria-label={t('bus.leavingSoon')}
            className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-3"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-primary">
                  {t('bus.leavingSoon')}
                </h2>
              </div>
              {upcoming.length === 0 && (
                <span className="text-[11px] text-muted-foreground">{t('bus.noUpcoming')}</span>
              )}
            </div>
            {upcoming.length > 0 && (
              <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 snap-x">
                {upcoming.map((u, i) => (
                  <button
                    key={`${u.rowId}-${u.time}-${i}`}
                    onClick={() => jumpToRow(u.rowId)}
                    className="snap-start shrink-0 text-left rounded-lg bg-card border border-border hover:border-primary px-3 py-2 min-w-[140px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-[11px] font-semibold text-primary tabular-nums">{formatTime(u.time)}</span>
                      <ArrowRight className="w-3 h-3 text-muted-foreground" />
                    </div>
                    <div className={cn("font-semibold text-foreground truncate leading-tight", locale === 'mr' ? "text-base" : "text-sm")}>{u.destination}</div>
                    <div className="text-[10px] text-muted-foreground tabular-nums">{formatUntil(u.minutesUntil)}</div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Search */}
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('bus.searchPlaceholder')}
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label={t('bus.searchPlaceholder')}
          />
        </div>

        {/* Legend + count */}
        {!isLoading && rows.length > 0 && (
          <div className="flex items-center justify-between gap-3 mb-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-primary" />
              {t('bus.legendNext')}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {t('bus.destinationsCount', { count: filtered.length })}
            </span>
          </div>
        )}

        {isLoading ? (
          <div
            className="space-y-2"
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label={t('bus.loading')}
          >
            <span className="sr-only">{t('bus.loading')}</span>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="rounded-xl border border-border h-16 skeleton-shimmer" aria-hidden="true" />
            ))}
          </div>
        ) : rowsError ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center"
          >
            <div className="mx-auto w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <p className="font-semibold text-foreground">{t('bus.loadErrorTitle')}</p>
            <p className="text-sm text-muted-foreground mt-1">{t('bus.loadErrorHint')}</p>
            <button
              onClick={() => refetchRows()}
              disabled={rowsFetching}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className={cn('w-4 h-4', rowsFetching && 'animate-spin')} />
              {t('bus.retry')}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center mb-3">
              <Bus className="w-6 h-6" />
            </div>
            <p className="font-semibold text-foreground">{t('bus.noDataTitle')}</p>
            <p className="text-sm text-muted-foreground mt-1">{t('bus.noDataHint')}</p>
            {standPhoneTel && (
              <a
                href={`tel:${standPhoneTel}`}
                onClick={handleStandCall}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                <Phone className="w-4 h-4" />
                {t('bus.callStand')}
              </a>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center mb-3">
              <Inbox className="w-6 h-6" />
            </div>
            <p className="font-semibold text-foreground">{t('bus.searchEmptyTitle')}</p>
            <p className="text-sm text-muted-foreground mt-1">
              {t('bus.searchEmptyHint', { q: debounced.trim() })}
            </p>
            <button
              onClick={() => setSearch('')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="w-4 h-4" />
              {t('bus.clearSearch')}
            </button>
          </div>
        ) : (
          <div className="flex gap-3">
            {/* Alphabet jump rail — desktop/tablet only */}
            <nav
              aria-label={t('bus.jumpTo')}
              className="hidden sm:flex sticky top-20 self-start flex-col items-center gap-0.5 text-[10px] font-semibold text-muted-foreground"
            >
              {ALPHABET.map((l) => {
                const active = availableLetters.has(l);
                return (
                  <button
                    key={l}
                    disabled={!active}
                    onClick={() => jumpToLetter(l)}
                    className={`w-5 h-5 rounded transition-colors ${
                      active
                        ? 'text-primary hover:bg-primary/10'
                        : 'text-muted-foreground/30 cursor-default'
                    }`}
                    aria-label={`${t('bus.jumpTo')} ${l}`}
                  >
                    {l}
                  </button>
                );
              })}
            </nav>

            <ul ref={listRef} className="flex-1 space-y-2">
              {filtered.map((r) => {
                const dest = localizedDestination(r, locale);
                const times = r.departure_times || [];
                const nextIdx = (() => {
                  for (let i = 0; i < times.length; i++) {
                    const m = toMinutes(times[i]);
                    if (m != null && m >= nowMin) return i;
                  }
                  return -1;
                })();
                const firstLetter = r.destination.trim()[0]?.toUpperCase() || '';
                const showLetterAnchor = firstLetter && !seenLetters.has(firstLetter);
                if (showLetterAnchor) seenLetters.add(firstLetter);
                const nextMinutesUntil = nextIdx >= 0
                  ? (toMinutes(times[nextIdx])! - nowMin)
                  : null;

                return (
                  <li
                    key={r.id}
                    id={`bus-row-id-${r.id}`}
                    className="rounded-xl border border-border bg-card p-3 transition-shadow"
                  >
                    {showLetterAnchor && (
                      <span id={`bus-row-${firstLetter}`} className="sr-only">
                        {firstLetter}
                      </span>
                    )}
                    <div className="flex items-baseline justify-between gap-2 mb-2">
                      <h3 className={cn("font-bold text-foreground truncate", locale === 'mr' ? "text-base sm:text-lg" : "text-sm sm:text-base")}>{dest}</h3>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0 tabular-nums">
                        {times.length} {times.length === 1 ? t('bus.tripOne') : t('bus.tripMany')}
                      </span>
                    </div>
                    {nextMinutesUntil != null && (
                      <p className="text-[11px] text-primary font-medium mb-1.5 tabular-nums">
                        {t('bus.nextDeparture')}: {formatTime(times[nextIdx])} · {formatUntil(nextMinutesUntil)}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {times.map((tt, i) => {
                        const isNext = i === nextIdx;
                        const m = toMinutes(tt);
                        const past = m != null && m < nowMin;
                        return (
                          <span
                            key={`${tt}-${i}`}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums ${
                              isNext
                                ? 'bg-primary text-primary-foreground ring-2 ring-primary/30'
                                : past
                                  ? 'bg-muted/50 text-muted-foreground line-through'
                                  : 'bg-muted text-foreground'
                            }`}
                            title={isNext ? t('bus.nextDeparture') : undefined}
                          >
                            {isNext && <Clock className="w-3 h-3" />}
                            {formatTime(tt)}
                          </span>
                        );
                      })}
                    </div>
                    {r.notes && (
                      <p className="text-[11px] text-muted-foreground mt-2 italic">{r.notes}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <AlertTriangle className="w-3 h-3" />
          <span>{t('bus.disclaimer')}</span>
        </div>
      </main>
    </div>
  );
}
