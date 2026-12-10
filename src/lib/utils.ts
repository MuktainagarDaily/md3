import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Returns true only if `raw` parses as an http(s) URL.
 * Use this before rendering admin-provided values into `href`
 * attributes to prevent `javascript:`/`data:` XSS.
 */
export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Validates a post-sign-in `next` redirect target. Must be a
 * same-origin relative path (`/foo`), never `//evil`, `/\evil`,
 * double-encoded payloads (`%2F%2F`), protocol-relative,
 * or an absolute URL. Returns the normalized path or `null` if unsafe.
 */
export function safeRelativePath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;

  let decoded = raw.trim();
  try {
    // Decode double-encoded payloads (e.g. %2F%2Fevil.com)
    while (decoded.includes('%')) {
      const prev = decoded;
      decoded = decodeURIComponent(decoded);
      if (prev === decoded) break;
    }
  } catch {
    return null;
  }

  // Must begin with a single forward slash
  if (!decoded.startsWith('/')) return null;

  // Reject protocol-relative URLs (//, /\, \/)
  if (decoded.startsWith('//') || decoded.startsWith('/\\') || decoded.startsWith('\\')) {
    return null;
  }

  // Reject external protocols in the pathname (e.g. /http:, /javascript:, etc.)
  if (/^\/[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded)) {
    return null;
  }

  return decoded;
}

/** Loose Indian mobile validator: 10 digits starting 6–9, with optional 0/91 prefix. */
export function isValidIndianPhone(raw: string): boolean {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return true;
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) return true;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return true;
  return false;
}

/**
 * Validates business/institute contact numbers:
 * Indian mobiles, STD landlines (02583-222101), or 1800/1860 toll-free numbers.
 * Rejects letters or arbitrary non-phone strings.
 */
export function isValidContactPhone(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || !/^[+\d\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (isValidIndianPhone(trimmed)) return true;
  if (digits.length >= 10 && digits.length <= 12 && /^0\d{9,11}$/.test(digits)) return true;
  if (digits.length >= 10 && digits.length <= 12 && /^18[06]0\d{6,8}$/.test(digits)) return true;
  return false;
}

/**
 * Validates civic & emergency helpline numbers:
 * Includes 3–5 digit official emergency/utility shortcodes (100, 101, 108, 112, 1912, 1916, 19120)
 * as well as STD landlines, toll-free numbers, and Indian mobile numbers.
 */
export function isValidCivicPhone(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || !/^[+\d\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (/^1\d{2,4}$/.test(digits)) return true;
  return isValidContactPhone(trimmed);
}

/** Strict practical email address check. */
export function isValidEmail(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(trimmed);
}

/** Parses optional non-negative finite number; returns `{ ok: false }` for NaN, negative, or text garbage. */
export function parseNonNegativeNumber(raw: string | number | null | undefined): { ok: boolean; value: number | null } {
  const str = raw == null ? '' : String(raw).trim();
  if (!str) return { ok: true, value: null };
  if (!/^-?\d+(\.\d+)?$/.test(str)) return { ok: false, value: null };
  const n = Number(str);
  if (!Number.isFinite(n) || n < 0) return { ok: false, value: null };
  return { ok: true, value: n };
}

/** Shared text-input Tailwind class used across admin + request forms. */
export const inputCls =
  'w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm';

/** Hosts treated as "this app" — ad links to them stay in the same tab/PWA window. */
const INTERNAL_HOSTS = ['apnatownn.lovable.app'];

/** Returns a same-origin relative path (`/x?y#z`) if `raw` points into this app, else null. */
export function getInternalNavPath(raw: unknown): string | null {
  if (!isSafeHttpUrl(raw)) return null;
  try {
    const u = new URL(raw.trim());
    const here = typeof window !== 'undefined' ? window.location.host : '';
    const internal = (u.protocol === 'https:' && INTERNAL_HOSTS.includes(u.host)) || (here && u.host === here);
    return internal ? (u.pathname || '/') + u.search + u.hash : null;
  } catch {
    return null;
  }
}
