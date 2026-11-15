import { describe, it, expect } from 'vitest';
import { fetchPGsForCity, fetchPGBySlugOrId, enrichPgPhotos } from '@/lib/living/livingService';
import { DEMO_PGS } from '@/lib/living/demoLivingData';

describe('Parandwadi PG Photos & Seeds', () => {
  const mavalId = '98aba7d0-ba7f-443f-a9bc-2f3079b06fe6';
  const parandwadiVillageId = 'eea5f1fb-04a7-4f53-b3a4-497a781324b3';

  it('contains Parandwadi PGs in DEMO_PGS with rich photos and image_url', () => {
    const boysPg = DEMO_PGS.find(p => p.slug === 'gurukrupa-boys-hostel-parandwadi');
    expect(boysPg).toBeDefined();
    expect(boysPg?.village_id).toBe(parandwadiVillageId);
    expect(boysPg?.image_url).toBeTruthy();
    expect(Array.isArray(boysPg?.photos)).toBe(true);
    expect(boysPg!.photos!.length).toBeGreaterThanOrEqual(3);

    const girlsPg = DEMO_PGS.find(p => p.slug === 'saikrupa-girls-pg-parandwadi');
    expect(girlsPg).toBeDefined();
    expect(girlsPg?.village_id).toBe(parandwadiVillageId);
    expect(girlsPg?.image_url).toBeTruthy();
    expect(Array.isArray(girlsPg?.photos)).toBe(true);
    expect(girlsPg!.photos!.length).toBeGreaterThanOrEqual(3);
  });

  it('enriches any empty PG photos with high resolution student living images', () => {
    const dummyShop = {
      id: 'dummy-1',
      name: 'Modern Boys PG Parandwadi',
      slug: 'gurukrupa-boys-hostel-parandwadi',
      photos: [],
      image_url: null,
    };
    const enriched = enrichPgPhotos(dummyShop, { gender: 'boys' });
    expect(enriched.image_url).toBeTruthy();
    expect(enriched.photos.length).toBeGreaterThan(0);
    expect(enriched.photos[0]).toContain('http');
  });

  it('enriches girls PG with female-oriented accommodation photos', () => {
    const dummyShop = {
      id: 'dummy-2',
      name: 'Saikrupa Girls Hostel',
      slug: 'saikrupa-girls-pg-parandwadi',
      photos: [],
      image_url: null,
    };
    const enriched = enrichPgPhotos(dummyShop, { gender: 'girls' });
    expect(enriched.image_url).toBeTruthy();
    expect(enriched.photos.length).toBeGreaterThan(0);
    expect(enriched.photos[0]).toContain('http');
  });

  it('fetches Parandwadi PGs with photos for Parandwadi village', async () => {
    const pgs = await fetchPGsForCity(mavalId, parandwadiVillageId);
    expect(Array.isArray(pgs)).toBe(true);
    for (const pg of pgs) {
      expect(pg.image_url).toBeTruthy();
      expect(pg.photos).toBeDefined();
      expect(pg.photos!.length).toBeGreaterThan(0);
    }
  });

  it('fetches single Parandwadi PG by slug with photos', async () => {
    const pg = await fetchPGBySlugOrId('gurukrupa-boys-hostel-parandwadi', mavalId);
    expect(pg).toBeDefined();
    expect(pg?.name).toContain('Gurukrupa');
    expect(pg?.image_url).toBeTruthy();
    expect(pg?.photos).toBeDefined();
    expect(pg?.photos!.length).toBeGreaterThan(0);
  });
});
