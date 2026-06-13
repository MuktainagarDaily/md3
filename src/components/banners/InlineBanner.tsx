import { useEffect, useRef } from 'react';
import { Banner } from '@/lib/banners/types';
import { trackView, trackClick } from '@/lib/banners/store';

interface Props { banner: Banner; }

/** Compact, mobile-first inline banner. Rounded 2xl, soft shadow. */
export function InlineBanner({ banner }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      trackView(banner.id);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          trackView(banner.id);
          io.disconnect();
          break;
        }
      }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [banner.id]);

  return (
    <a
      ref={ref}
      href={banner.target_url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={banner.title}
      onClick={() => trackClick(banner.id)}
      className="block relative w-full overflow-hidden rounded-2xl border border-border shadow-sm hover:shadow-md transition-shadow group aspect-[16/9] sm:aspect-[3/1]"
    >
      <img
        src={banner.image_url}
        alt={banner.title}
        loading="lazy"
        className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
      />
      <span className="absolute top-1.5 left-1.5 text-[9px] sm:text-[10px] font-bold tracking-wide uppercase px-1 sm:px-1.5 py-px sm:py-0.5 rounded-md bg-background/70 text-foreground backdrop-blur-sm">
        Ad
      </span>
    </a>
  );
}
