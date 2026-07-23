/**
 * RatingInput — interactive 5-star row.
 * Step 0.5 (half-star), keyboard-friendly. Emits onChange only, no submit wiring.
 */
import { useRef, useState, KeyboardEvent, PointerEvent } from 'react';
import { Star } from 'lucide-react';

interface Props {
  value: number;
  onChange: (v: number) => void;
  size?: number; // px
  ariaLabel?: string;
  disabled?: boolean;
}

export function RatingInput({
  value,
  onChange,
  size = 34,
  ariaLabel = 'Your rating',
  disabled,
}: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const display = hover ?? value;
  const pct = (Math.max(0, Math.min(5, display)) / 5) * 100;

  const posFromEvent = (e: PointerEvent<HTMLDivElement>): number => {
    const rect = rowRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const raw = (x / rect.width) * 5;
    // snap to 0.5
    return Math.max(0.5, Math.round(raw * 2) / 2);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(5, +(value + 0.5).toFixed(1)));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(0, +(value - 0.5).toFixed(1)));
    } else if (e.key === 'Home') {
      e.preventDefault(); onChange(0.5);
    } else if (e.key === 'End') {
      e.preventDefault(); onChange(5);
    }
  };

  return (
    <div
      ref={rowRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value}
      aria-valuetext={`${value.toFixed(1)} out of 5`}
      aria-disabled={disabled || undefined}
      onKeyDown={onKey}
      onPointerMove={(e) => !disabled && setHover(posFromEvent(e))}
      onPointerLeave={() => setHover(null)}
      onPointerDown={(e) => {
        if (disabled) return;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        onChange(posFromEvent(e));
      }}
      className={`relative inline-flex select-none touch-none cursor-pointer outline-none rounded-md focus-visible:ring-2 focus-visible:ring-primary ${
        disabled ? 'opacity-60 cursor-not-allowed' : ''
      }`}
      style={{ height: size }}
    >
      <span className="flex" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star
            key={i}
            width={size}
            height={size}
            strokeWidth={1.5}
            className="text-muted-foreground/40 transition-transform"
            fill="none"
          />
        ))}
      </span>
      <span
        className="absolute inset-y-0 left-0 flex overflow-hidden pointer-events-none"
        style={{ width: `${pct}%` }}
        aria-hidden="true"
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <Star
            key={i}
            width={size}
            height={size}
            strokeWidth={1.5}
            style={{ color: 'hsl(var(--primary))', fill: 'hsl(var(--primary))' }}
          />
        ))}
      </span>
    </div>
  );
}
