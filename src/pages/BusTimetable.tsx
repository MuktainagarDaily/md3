import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Search, Bus, Clock } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PageSeo } from '@/components/seo/PageSeo';
import { useT } from '@/i18n';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

interface Row {
  id: string;
  destination: string;
  destination_mr: string | null;
  departure_times: string[];
  notes: string | null;
  sort_order: number;
  is_active: boolean;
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

export default function BusTimetable() {
  const navigate = useNavigate();
  const { t, locale } = useT();
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 200);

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

  const { data: rows = [], isLoading } = useQuery({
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
    staleTime: 5 * 60_000,
  });

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.destination.toLowerCase().includes(q) ||
      (r.destination_mr || '').toLowerCase().includes(q),
    );
  }, [rows, debounced]);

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

  return (
    <div className="min-h-screen bg-background">
      <PageSeo
        title={t('bus.pageTitle')}
        description={t('bus.metaDesc')}
        path="/bus-timetable"
        jsonLd={jsonLd}
      />

      <header className="sticky top-0 z-30 bg-primary text-primary-foreground shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-primary-foreground/10 hover:bg-primary-foreground/20"
            aria-label={t('common.back')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <Bus className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-bold text-base sm:text-lg leading-tight truncate">{t('bus.heading')}</h1>
              <p className="text-[11px] sm:text-xs text-primary-foreground/80 leading-tight truncate">{t('bus.subheading')}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-4">
        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('bus.searchPlaceholder')}
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="rounded-xl border border-border h-16 skeleton-shimmer" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-sm text-muted-foreground">
            {t('bus.empty')}
          </div>
        ) : (
          <ul className="space-y-2">
            {filtered.map((r) => {
              const dest = locale === 'mr' && r.destination_mr ? r.destination_mr : r.destination;
              const times = r.departure_times || [];
              const nextIdx = (() => {
                for (let i = 0; i < times.length; i++) {
                  const m = toMinutes(times[i]);
                  if (m != null && m >= nowMin) return i;
                }
                return -1;
              })();
              return (
                <li key={r.id} className="rounded-xl border border-border bg-card p-3">
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    <h2 className="font-bold text-sm sm:text-base text-foreground truncate">{dest}</h2>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0">
                      {times.length} {times.length === 1 ? t('bus.tripOne') : t('bus.tripMany')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {times.map((tt, i) => {
                      const isNext = i === nextIdx;
                      return (
                        <span
                          key={`${tt}-${i}`}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums ${
                            isNext
                              ? 'bg-primary text-primary-foreground'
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
                    <p className="text-[11px] text-muted-foreground mt-2">{r.notes}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <p className="mt-6 text-[11px] text-muted-foreground text-center">
          {t('bus.disclaimer')}
        </p>
      </main>
    </div>
  );
}