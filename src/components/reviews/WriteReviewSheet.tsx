import { useState, useEffect } from 'react';
import { X, Sparkles } from 'lucide-react';
import { RatingInput } from '@/components/shared/rating/RatingInput';
import { useT } from '@/i18n';

interface Props {
  open: boolean;
  onClose: () => void;
  shopName: string;
}

export function WriteReviewSheet({ open, onClose, shopName }: Props) {
  const { t } = useT();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');

  useEffect(() => {
    if (open) {
      setRating(0);
      setBody('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const label =
    rating >= 5 ? t('reviews.label.excellent')
    : rating === 4 ? t('reviews.label.great')
    : rating === 3 ? t('reviews.label.okay')
    : rating === 2 ? t('reviews.label.poor')
    : rating === 1 ? t('reviews.label.terrible')
    : t('reviews.tapAStar');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="write-review-title"
        className="relative w-full sm:max-w-md bg-card border border-border rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto animate-in slide-in-from-bottom-4 sm:zoom-in-95"
      >
        <div className="flex items-center justify-between px-5 pt-5">
          <div className="min-w-0">
            <h2 id="write-review-title" className="font-bold text-foreground text-lg leading-tight">
              {t('reviews.writeCta')}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">{shopName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-2 -mr-2 rounded-full hover:bg-muted text-muted-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-6 pb-3 flex flex-col items-center">
          <RatingInput value={rating} onChange={setRating} size={40} />
          <p
            className="mt-3 text-sm font-semibold"
            style={{ color: rating > 0 ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))' }}
          >
            {rating > 0 ? `${rating} / 5 · ${label}` : label}
          </p>
        </div>

        <div className="px-5 pb-2">
          <label htmlFor="review-body" className="block text-xs font-semibold text-muted-foreground mb-1.5">
            {t('reviews.shareExperience')} <span className="font-normal">({t('common.optional')})</span>
          </label>
          <textarea
            id="review-body"
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 500))}
            rows={4}
            placeholder={t('reviews.placeholder')}
            className="w-full rounded-xl border border-border bg-background text-sm p-3 focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
          <div className="text-[11px] text-muted-foreground text-right mt-1 tabular-nums">
            {body.length}/500
          </div>
        </div>

        <div className="mx-5 mb-4 flex items-start gap-2 text-[11px] text-muted-foreground bg-muted/60 rounded-lg p-2.5">
          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
          <p>{t('reviews.tip')}</p>
        </div>

        <div className="mx-5 mb-3 text-[11px] text-muted-foreground bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
          {t('reviews.betaNotice')}
        </div>

        <div className="sticky bottom-0 bg-card border-t border-border px-5 py-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            title={t('reviews.betaNotice')}
            className="flex-1 min-h-[44px] rounded-xl bg-primary text-primary-foreground text-sm font-bold opacity-60 cursor-not-allowed"
          >
            {t('reviews.comingSoon')}
          </button>
        </div>
      </div>
    </div>
  );
}
