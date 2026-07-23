import { useState } from 'react';
import { ThumbsUp, Flag, BadgeCheck } from 'lucide-react';
import { RatingStars } from '@/components/shared/rating/RatingStars';
import { formatRelative, type MockReview } from '@/lib/mockReviews';
import { useT } from '@/i18n';

function avatarFor(name: string) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  // Deterministic hue from name
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return { initial, hue };
}

export function ReviewCard({ review }: { review: MockReview }) {
  const { t } = useT();
  const [expanded, setExpanded] = useState(false);
  const [helpful, setHelpful] = useState(review.helpful);
  const [helpfulOn, setHelpfulOn] = useState(false);
  const { initial, hue } = avatarFor(review.authorName);
  const longBody = review.body.length > 140;

  return (
    <article className="bg-card rounded-xl border border-border p-4">
      <header className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-white shrink-0"
          style={{ background: `hsl(${hue} 65% 45%)` }}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="font-semibold text-foreground text-sm truncate">
              {review.authorName}
            </p>
            {review.verified && (
              <span
                className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full leading-none"
                style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}
                title={t('reviews.verifiedPurchase')}
              >
                <BadgeCheck className="w-3 h-3" />
                {t('reviews.verifiedPurchase')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <RatingStars value={review.rating} size="xs" showValue />
            <span className="text-[11px] text-muted-foreground">· {formatRelative(review.createdAt)}</span>
          </div>
        </div>
      </header>

      {review.body.trim() ? (
        <>
          <p
            className={`mt-3 text-sm text-foreground leading-relaxed break-words whitespace-pre-line ${
              longBody && !expanded ? 'line-clamp-2' : ''
            }`}
          >
            {review.body}
          </p>
          {longBody && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 text-xs font-semibold text-primary hover:underline"
            >
              {expanded ? t('reviews.readLess') : t('reviews.readMore')}
            </button>
          )}
        </>
      ) : (
        <p className="mt-3 text-xs italic text-muted-foreground">
          {t('reviews.ratingOnly')}
        </p>
      )}

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setHelpfulOn((v) => !v);
            setHelpful((n) => (helpfulOn ? n - 1 : n + 1));
          }}
          aria-pressed={helpfulOn}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full border transition-colors min-h-[36px] ${
            helpfulOn
              ? 'bg-primary/10 text-primary border-primary/30'
              : 'text-muted-foreground border-border hover:text-foreground'
          }`}
        >
          <ThumbsUp className="w-3.5 h-3.5" />
          <span>{t('reviews.helpful')}</span>
          <span className="tabular-nums">({helpful})</span>
        </button>
        <button
          type="button"
          aria-label={t('reviews.report')}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground min-h-[36px] px-2"
        >
          <Flag className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('reviews.report')}</span>
        </button>
      </div>
    </article>
  );
}
