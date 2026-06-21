/// <reference types="google.maps" />
import { useEffect, useRef, useState } from 'react';

export const MUKTAINAGAR_CENTER = { lat: 21.0758, lng: 75.9817 };

export interface Coords { lat: number; lng: number }

interface Props {
  value: Coords | null;
  onChange: (c: Coords) => void;
  initialCenter?: Coords;
  height?: number;
  /** Optional: receive reverse-geocoded address parts. */
  onGeocode?: (g: { address: string; area: string }) => void;
}

const BROWSER_KEY = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
const TRACKING_ID = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID as string | undefined;

type GMaps = typeof google.maps;
let mapsPromise: Promise<GMaps> | null = null;

function loadGoogleMaps(): Promise<GMaps> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if ((window as unknown as { google?: { maps?: GMaps } }).google?.maps) {
    return Promise.resolve((window as unknown as { google: { maps: GMaps } }).google.maps);
  }
  if (mapsPromise) return mapsPromise;
  if (!BROWSER_KEY) return Promise.reject(new Error('Google Maps key missing'));

  mapsPromise = new Promise<GMaps>((resolve, reject) => {
    const cbName = `__gmapsInit_${Math.random().toString(36).slice(2)}`;
    (window as unknown as Record<string, unknown>)[cbName] = () => {
      const g = (window as unknown as { google?: { maps?: GMaps } }).google?.maps;
      if (g) resolve(g); else reject(new Error('google.maps unavailable'));
      delete (window as unknown as Record<string, unknown>)[cbName];
    };
    const s = document.createElement('script');
    const params = new URLSearchParams({
      key: BROWSER_KEY,
      loading: 'async',
      callback: cbName,
      libraries: 'geocoding',
    });
    if (TRACKING_ID) params.set('channel', TRACKING_ID);
    s.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    s.async = true;
    s.defer = true;
    s.onerror = () => reject(new Error('Failed to load Google Maps script'));
    document.head.appendChild(s);
  });
  return mapsPromise;
}

// Module-level LRU-ish cache for reverse-geocode results, keyed by rounded lat/lng (~11m precision).
const GEOCODE_CACHE = new Map<string, { address: string; area: string }>();
const GEOCODE_CACHE_MAX = 200;
const geocodeKey = (lat: number, lng: number) => `${lat.toFixed(4)},${lng.toFixed(4)}`;
/**
 * Invalidate cached reverse-geocode entries within ~110m of the given coords.
 * Call this when the user explicitly clears their pinned location so the next
 * pick fetches a fresh address from Google instead of reusing stale data.
 */
export function clearGeocodeCacheNear(lat: number, lng: number, radiusKeys = 1): void {
  for (let dx = -radiusKeys; dx <= radiusKeys; dx++) {
    for (let dy = -radiusKeys; dy <= radiusKeys; dy++) {
      GEOCODE_CACHE.delete(geocodeKey(lat + dx * 0.0001, lng + dy * 0.0001));
    }
  }
}
export function clearAllGeocodeCache(): void { GEOCODE_CACHE.clear(); }
const cacheGet = (k: string) => {
  const v = GEOCODE_CACHE.get(k);
  if (v) { GEOCODE_CACHE.delete(k); GEOCODE_CACHE.set(k, v); }
  return v;
};
const cacheSet = (k: string, v: { address: string; area: string }) => {
  GEOCODE_CACHE.set(k, v);
  if (GEOCODE_CACHE.size > GEOCODE_CACHE_MAX) {
    const first = GEOCODE_CACHE.keys().next().value;
    if (first !== undefined) GEOCODE_CACHE.delete(first);
  }
};

export function LocationMapPicker({ value, onChange, initialCenter, height = 220, onGeocode }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.Marker | null>(null);
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);
  const onChangeRef = useRef(onChange);
  const onGeocodeRef = useRef(onGeocode);
  onChangeRef.current = onChange;
  onGeocodeRef.current = onGeocode;

  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('hybrid');
  const [error, setError] = useState<string | null>(null);

  // Init map once
  useEffect(() => {
    let cancelled = false;
    if (!containerRef.current) return;

    loadGoogleMaps()
      .then((maps) => {
        if (cancelled || !containerRef.current) return;
        const start = value ?? initialCenter ?? MUKTAINAGAR_CENTER;
        const map = new maps.Map(containerRef.current, {
          center: start,
          zoom: value ? 17 : 15,
          mapTypeId: 'hybrid',
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          gestureHandling: 'greedy',
        });
        mapRef.current = map;
        geocoderRef.current = new maps.Geocoder();

        map.addListener('click', (e: google.maps.MapMouseEvent) => {
          if (!e.latLng) return;
          onChangeRef.current({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        });
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || 'Map failed to load');
      });

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync map type
  useEffect(() => {
    if (mapRef.current) mapRef.current.setMapTypeId(mapType);
  }, [mapType]);

  // Sync marker + recenter when value changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !value) {
      if (markerRef.current && !value) {
        markerRef.current.setMap(null);
        markerRef.current = null;
      }
      return;
    }
    const pos = { lat: value.lat, lng: value.lng };
    if (!markerRef.current) {
      const marker = new google.maps.Marker({
        map,
        position: pos,
        draggable: true,
      });
      let dragTimer: number | null = null;
      marker.addListener('drag', () => {
        const p = marker.getPosition();
        if (!p) return;
        if (dragTimer) window.clearTimeout(dragTimer);
        dragTimer = window.setTimeout(() => onChangeRef.current({ lat: p.lat(), lng: p.lng() }), 80);
      });
      marker.addListener('dragend', () => {
        if (dragTimer) { window.clearTimeout(dragTimer); dragTimer = null; }
        const p = marker.getPosition();
        if (p) onChangeRef.current({ lat: p.lat(), lng: p.lng() });
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setPosition(pos);
    }
    map.panTo(pos);
    if ((map.getZoom() ?? 0) < 15) map.setZoom(17);

    // Reverse geocode via Google (with cache to avoid repeated API calls while dragging)
    if (onGeocodeRef.current && geocoderRef.current) {
      const cacheK = geocodeKey(pos.lat, pos.lng);
      const cached = cacheGet(cacheK);
      if (cached) {
        onGeocodeRef.current(cached);
      } else {
        geocoderRef.current
          .geocode({ location: pos })
          .then(({ results }) => {
            if (!results || results.length === 0) return;
            const best = results[0];
            const comps = best.address_components ?? [];
            const get = (type: string) =>
              comps.find((c) => c.types.includes(type))?.long_name ?? '';
            const area =
              get('sublocality_level_1') ||
              get('sublocality') ||
              get('neighborhood') ||
              get('locality') ||
              get('administrative_area_level_2') ||
              '';
            const address = (best.formatted_address ?? '')
              .split(',')
              .slice(0, 3)
              .join(',')
              .trim();
            const out = { address, area };
            cacheSet(cacheK, out);
            onGeocodeRef.current?.(out);
          })
          .catch(() => { /* silent */ });
      }
    }
  }, [value]);

  if (error) {
    return (
      <div
        className="rounded-lg border border-border flex items-center justify-center text-xs text-muted-foreground p-3 text-center"
        style={{ height }}
      >
        Map unavailable: {error}
      </div>
    );
  }

  return (
    <div className="relative rounded-lg overflow-hidden border border-border" style={{ height }}>
      <div className="absolute top-2 right-2 z-[400] flex rounded-md overflow-hidden shadow-md border border-border bg-card text-xs font-semibold">
        <button
          type="button"
          onClick={() => setMapType('roadmap')}
          className={`px-2.5 py-1 ${mapType === 'roadmap' ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-muted'}`}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => setMapType('hybrid')}
          className={`px-2.5 py-1 border-l border-border ${mapType === 'hybrid' ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-muted'}`}
        >
          Satellite
        </button>
      </div>
      <div ref={containerRef} style={{ height: '100%', width: '100%' }} />
    </div>
  );
}
