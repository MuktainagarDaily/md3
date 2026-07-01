/**
 * /schools — Public Schools directory. Forge Phase 4.
 *
 * Built entirely on shared primitives:
 *   • data: `schoolsRepo.list({ activeOnly: true })`
 *   • cards: `<EntityCard/>` (Forge rec #10)
 *   • layout: page-local (small enough to not warrant a "PageShell" yet)
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, GraduationCap, MapPin, Phone, Globe, Search as SearchIcon } from 'lucide-react';
import { PageSeo } from '@/components/seo/PageSeo';
import { EntityCard, type EntityAction } from '@/components/shared/EntityCard';
import { schoolsRepo, type SchoolRow, type SchoolType } from '@/lib/repos/schoolsRepo';
import { SCHOOL_TYPE_LABEL } from '@/lib/entities/schoolEntity';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useT } from '@/i18n';

const TYPE_FILTERS: { value: 'all' | SchoolType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'higher-secondary', label: 'Higher Sec.' },
  { value: 'college', label: 'College' },
];

export default function Schools() {
  const navigate = useNavigate();
  const { t } = useT();
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 200);
  const [typeFilter, setTypeFilter] = useState<'all' | SchoolType>('all');

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['public-schools'],
    queryFn: () => schoolsRepo.list({ activeOnly: true }),
    staleTime: 60_000,
  });

  const filtered = useMemo(() => {
    const needle = debouncedQ.trim().toLowerCase();
    return rows.filter((s) => {
      if (typeFilter !== 'all' && s.school_type !== typeFilter) return false;
      if (!needle) return true;
      const hay = [s.name, s.name_mr, s.area, s.sub_area, s.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [rows, debouncedQ, typeFilter]);

  return (
    <div className="min-h-screen bg-background">
      <PageSeo
        title="Schools in Muktainagar — Muktainagar Daily"
        description="Directory of primary, secondary and higher secondary schools in Muktainagar with area, contact and medium of instruction."
        path="/schools"
      />

      <header className="sticky top-0 z-20 bg-card/95 backdrop-blur border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-2">
          <button
            onClick={() => navigate('/')}
            aria-label={t('common.back')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            <ChevronLeft className="w-4 h-4" /> {t('common.back')}
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <GraduationCap className="w-4 h-4 text-primary" />
            Schools
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-4 space-y-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Schools in Muktainagar</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Browse primary, secondary and higher-secondary schools.
          </p>
        </div>

        {/* Search */}
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, area, address…"
            className="w-full pl-9 pr-3 h-11 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        {/* Type filter chips */}
        <div className="flex flex-wrap gap-2">
          {TYPE_FILTERS.map((f) => {
            const active = typeFilter === f.value;
            return (
              <button
                key={f.value}
                onClick={() => setTypeFilter(f.value)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-foreground border-border hover:bg-muted'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* List */}
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-card rounded-xl border border-border h-32 skeleton-shimmer" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-card rounded-xl border border-border p-10 text-center text-muted-foreground">
            {rows.length === 0
              ? 'No schools listed yet — check back soon.'
              : 'No schools match your search.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((s) => (
              <SchoolCardWrap key={s.id} school={s} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

/** Adapter: SchoolRow → EntityCard props. Thin, no business logic. */
function SchoolCardWrap({ school }: { school: SchoolRow }) {
  const actions: EntityAction[] = [];
  if (school.phone) {
    actions.push({
      key: 'call',
      label: 'Call',
      icon: <Phone className="w-3.5 h-3.5" />,
      href: `tel:${school.phone}`,
      ariaLabel: `Call ${school.name}`,
      style: { background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' },
    });
  }
  if (school.website) {
    actions.push({
      key: 'web',
      label: 'Website',
      icon: <Globe className="w-3.5 h-3.5" />,
      href: school.website,
      external: true,
      ariaLabel: `${school.name} website`,
      className: 'text-white',
      style: { background: 'hsl(211 100% 45%)' },
    });
  }
  if (school.latitude && school.longitude) {
    actions.push({
      key: 'maps',
      label: 'Maps',
      icon: <MapPin className="w-3.5 h-3.5" />,
      href: `https://www.google.com/maps?q=${school.latitude},${school.longitude}`,
      external: true,
      ariaLabel: `Directions to ${school.name}`,
      className: 'text-white',
      style: { background: 'hsl(140 55% 40%)' },
    });
  }

  const meta: React.ReactNode[] = [];
  if (school.area) {
    meta.push(
      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
        <MapPin className="w-3 h-3 shrink-0" /> {school.area}{school.sub_area ? `, ${school.sub_area}` : ''}
      </p>,
    );
  }

  const chips = (
    <>
      <span className="text-[11px] px-1.5 py-0.5 rounded-full font-medium bg-primary/10 text-primary">
        {SCHOOL_TYPE_LABEL[school.school_type]}
      </span>
      {school.medium && (
        <span className="text-[11px] px-1.5 py-0.5 rounded-full font-medium bg-muted text-foreground capitalize">
          {school.medium.replace('-', ' ')}
        </span>
      )}
    </>
  );

  return (
    <EntityCard
      image={
        school.image_url
          ? { src: school.image_url, alt: school.name, targetWidth: 400 }
          : undefined
      }
      title={school.name}
      titleIcon={<GraduationCap className="w-4 h-4 shrink-0 text-primary" />}
      meta={meta}
      chips={chips}
      actions={actions}
    />
  );
}
