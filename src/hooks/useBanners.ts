import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banner, BannerPlacement, isBannerLive } from '@/lib/banners/types';
import { fetchAllBanners, fetchLiveBanners } from '@/lib/banners/store';

const EMPTY: Banner[] = [];

/** All banners (admin) — refetches on invalidation. */
export function useAllBanners(): Banner[] {
  const { data } = useQuery({
    queryKey: ['banners', 'all'],
    queryFn: fetchAllBanners,
    staleTime: 30_000,
  });
  return data ?? EMPTY;
}

/** Active, live banners for a given placement (public). */
export function useBannersForPlacement(p: BannerPlacement): Banner[] {
  const { data } = useQuery({
    queryKey: ['banners', 'live'],
    queryFn: fetchLiveBanners,
    staleTime: 60_000,
  });
  return useMemo(
    () => (data ?? EMPTY).filter((b) => b.placement === p && isBannerLive(b)),
    [data, p],
  );
}
