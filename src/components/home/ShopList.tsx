/**
 * ShopList — extracted from Home.tsx (MPULSE Phase 2 #7).
 * Horizontal "Recently Added" row that renders CompactShopCards. The
 * first card gets the LCP priority hint (MPULSE Image #1).
 */
import { Sparkles } from 'lucide-react';
import { CompactShopCard } from './CompactShopCard';
import { useT } from '@/i18n';

export function ShopList({ shops }: { shops: any[] }) {
  const { t } = useT();
  if (shops.length < 3) return null;
  return (
    <section className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-4 h-4 text-primary shrink-0" />
        <h2 className="text-base sm:text-lg font-bold text-foreground">{t('home.recentlyAdded')}</h2>
        <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
          {t('home.recentlyAdded.badge')}
        </span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none -mx-1 px-1 snap-x snap-mandatory">
        {shops.map((shop, idx) => (
          <div key={shop.id} className="snap-start">
            <CompactShopCard shop={shop} priority={idx === 0} />
          </div>
        ))}
      </div>
    </section>
  );
}
