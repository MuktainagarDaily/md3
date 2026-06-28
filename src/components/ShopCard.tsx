import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, MessageCircle, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { formatTime } from '@/lib/shopUtils';
import { logShopEngagement, canDialTel } from '@/lib/engagement';
import { ShopImage } from '@/components/shared/ShopImage';
import { StatusChip } from '@/components/shared/StatusChip';
import { haptic } from '@/lib/uxUtils';
import { ClaimedBadge } from '@/components/shared/ClaimedBadge';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { useT } from '@/i18n';
import { useLocalizedShop, useLocalizeCategoryName } from '@/hooks/useTranslationsCache';

interface Shop {
  id: string;
  slug?: string | null;
  name: string;
  area?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  opening_time?: string | null;
  closing_time?: string | null;
  is_open: boolean;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  image_url?: string | null;
  is_claimed?: boolean;
  // BUG-07: include is_active on category so the runtime cast has type backing
  shop_categories?: { categories: { name: string; icon: string; is_active?: boolean } | null }[];
  categories?: { name: string; icon: string; is_active?: boolean } | null;
}

export function ShopCard({ shop: rawShop }: { shop: Shop }) {
  const navigate = useNavigate();
  const { t } = useT();
  const shop = useLocalizedShop(rawShop) as Shop;
  const localizeCat = useLocalizeCategoryName();
  const [imgError, setImgError] = useState(false);
  const shopPath = shop.slug ? `/shop/${shop.slug}` : `/shop/${shop.id}`;

  const allCats: { id?: string; name: string; icon: string }[] = [];
  if (shop.shop_categories?.length) {
    shop.shop_categories.forEach((sc: any) => {
      if (sc.categories && sc.categories.is_active !== false) {
        allCats.push({ id: sc.category_id ?? sc.categories.id, ...sc.categories });
      }
    });
  } else if (shop.categories && (shop.categories as any).is_active !== false) {
    allCats.push(shop.categories as any);
  }

  const hasCoords = shop.latitude && shop.longitude;
  const mapsUrl = hasCoords
    ? `https://www.google.com/maps?q=${shop.latitude},${shop.longitude}`
    : shop.address
    ? `https://www.google.com/maps/search/${encodeURIComponent(
        shop.address + ' ' + (shop.area || '') + ' Muktainagar'
      )}`
    : null;

  const waNumber = shop.whatsapp
    ? (() => {
        let n = shop.whatsapp.replace(/\D/g, '');
        if (n.length === 10) n = '91' + n;
        return n;
      })()
    : null;

  return (
    <div
      className="bg-card rounded-xl border border-border hover:shadow-md transition-all cursor-pointer active:scale-[0.99] overflow-hidden"
      onClick={() => { haptic('tap'); navigate(shopPath); }}
    >
      {/* Shop image — progressive blur-up via shared component */}
      {shop.image_url && !imgError && (
        <div className="relative w-full overflow-hidden" style={{ aspectRatio: '16/9' }}>
          <ShopImage src={shop.image_url} alt={shop.name} targetWidth={400} onError={() => setImgError(true)} />
          {/* Subtle bottom gradient so content below reads clearly */}
          <div
            className="absolute inset-x-0 bottom-0 h-12 pointer-events-none"
            style={{ background: 'linear-gradient(to top, hsl(var(--card) / 0.7), transparent)' }}
          />
          {/* Smart status chip overlaid on image top-right */}
          <div className="absolute top-2 right-2">
            <StatusChip shop={shop} variant="overlay" size="sm" />
          </div>
        </div>
      )}

      <div className="p-3 sm:p-4">
        {/* Top row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            {/* Name row — icon + name on same line; verified badge on new chip row below */}
            <div className="flex items-center gap-1.5 mb-0.5">
              {allCats.slice(0, 1).map((c, i) => (
                <CategoryIcon key={i} name={c.name} className="w-4 h-4 shrink-0 text-primary" />
              ))}
              <h2 className="font-bold text-foreground text-sm sm:text-base leading-snug truncate min-w-0">{shop.name}</h2>
            </div>

            {/* Verified + Claimed chips on their own row so they never orphan */}
            {((shop as any).is_verified || shop.is_claimed) && (
              <div className="flex items-center flex-wrap gap-1 mb-0.5">
                {(shop as any).is_verified && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-semibold leading-none"
                    style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}
                    title={t('shop.verifiedTitle')}
                  >
                    <ShieldCheck className="w-2.5 h-2.5" /> Verified
                  </span>
                )}
                {shop.is_claimed && <ClaimedBadge size="sm" />}
              </div>
            )}

            {shop.area && (
              <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 shrink-0" /> {shop.area}
              </p>
            )}

            {/* Category chips — text-[11px] for accessibility */}
            {allCats.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {allCats.slice(0, 2).map((c, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 text-[11px] px-1.5 sm:px-2 py-0.5 rounded-full font-medium"
                    style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}
                  >
                    <CategoryIcon name={c.name} className="w-3 h-3" />
                    {localizeCat(c.id, c.name)}
                  </span>
                ))}
                {allCats.length > 2 && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded-full font-medium bg-muted text-muted-foreground">
                    +{allCats.length - 2}
                  </span>
                )}
              </div>
            )}

            {(shop.opening_time || shop.closing_time) && (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
                <Clock className="w-3 h-3 shrink-0" />
                {formatTime(shop.opening_time)} – {formatTime(shop.closing_time)}
              </p>
            )}
          </div>

          {/* Smart status chip — only shown here when no image (chip is on image overlay otherwise) */}
          {(!shop.image_url || imgError) && (
            <div className="shrink-0">
              <StatusChip shop={shop} variant="inline" size="sm" />
            </div>
          )}
        </div>

        {/* Action buttons — min-h ensures 44px touch target */}
        <div className="flex gap-2 mt-2.5" onClick={(e) => e.stopPropagation()}>
          {shop.phone && (
            <a
              href={`tel:${shop.phone}`}
              onClick={() => {
                haptic('press');
                logShopEngagement(shop.id, 'call');
                if (canDialTel()) {
                  toast.success(t('shop.calling', { name: shop.name }));
                } else {
                  toast.info(t('shop.callDesktop', { phone: shop.phone! }), { duration: 6000 });
                }
              }}
              aria-label={`${t('shop.call')} ${shop.name} ${shop.phone}`}
              className="flex-1 flex items-center justify-center gap-1.5 min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold active:scale-95 transition-all"
              style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
            >
              <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> {t('shop.call')}
            </a>
          )}
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                haptic('press');
                logShopEngagement(shop.id, 'whatsapp');
                toast.success(t('shop.openingWhatsApp'));
              }}
              aria-label={`${t('shop.whatsapp')} ${shop.name}`}
              className="flex-1 flex items-center justify-center gap-1.5 text-white min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold active:scale-95 transition-all"
              style={{ background: '#25D366' }}
            >
              <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> {t('shop.whatsapp')}
            </a>
          )}
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                haptic('tap');
                logShopEngagement(shop.id, 'directions');
                toast.success(t('shop.openingMaps'));
              }}
              aria-label={`${t('shop.directions')} ${shop.name}`}
              className="flex-1 flex items-center justify-center gap-1.5 text-white min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold active:scale-95 transition-all"
              style={{ background: 'hsl(211 100% 45%)' }}
            >
              <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> {t('shop.maps')}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
