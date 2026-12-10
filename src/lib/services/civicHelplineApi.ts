/**
 * Optional client adapter for the standalone Java + Spring Boot Civic Helpline REST API.
 * Never throws or blocks rendering: returns { source: 'unavailable', helplines: [] }
 * whenever VITE_CIVIC_HELPLINE_API_URL is unset or the Spring Boot server is offline.
 */

export interface CivicHelplineContact {
  id: string;
  citySlug: string;
  cityName: string;
  category: string;
  departmentName: string;
  departmentNameMr: string;
  helplineNumber: string;
  emergencyNumber?: string | null;
  officeAddress?: string | null;
  visitingHours?: string | null;
  is24x7: boolean;
  verified: boolean;
  scope: 'town' | 'universal' | string;
}

export interface CivicHelplineApiResult {
  source: 'spring-boot' | 'unavailable';
  helplines: CivicHelplineContact[];
}

function getConfiguredApiBaseUrl(): string | null {
  const raw = import.meta.env.VITE_CIVIC_HELPLINE_API_URL;
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function isValidHelplineRecord(row: unknown): row is CivicHelplineContact {
  if (!row || typeof row !== 'object') return false;
  const r = row as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.departmentName === 'string' &&
    typeof r.helplineNumber === 'string'
  );
}

export async function fetchCivicHelplinesFromJavaApi(
  citySlug?: string | null,
  options?: { category?: string; timeoutMs?: number },
): Promise<CivicHelplineApiResult> {
  const baseUrl = getConfiguredApiBaseUrl();
  if (!baseUrl) {
    return { source: 'unavailable', helplines: [] };
  }

  const params = new URLSearchParams();
  if (citySlug && citySlug.trim()) {
    params.set('city', citySlug.trim().toLowerCase());
  }
  if (options?.category && options.category !== 'all') {
    params.set('category', options.category.trim().toLowerCase());
  }

  const endpoint = `${baseUrl}/api/civic-helplines${params.toString() ? `?${params.toString()}` : ''}`;
  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 2500;
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { source: 'unavailable', helplines: [] };
    }
    const payload = (await res.json()) as { helplines?: unknown };
    const rows = Array.isArray(payload?.helplines)
      ? payload.helplines.filter(isValidHelplineRecord)
      : [];
    return rows.length > 0
      ? { source: 'spring-boot', helplines: rows }
      : { source: 'unavailable', helplines: [] };
  } catch {
    return { source: 'unavailable', helplines: [] };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
