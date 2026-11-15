import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImageCropPicker } from '@/components/shared/ImageCropPicker';
import { I18nProvider } from '@/i18n';

describe('ImageCropPicker missing/broken image resilience', () => {
  it('displays replacement alert when preview image fails to load (onError)', async () => {
    const onCropComplete = vi.fn();
    const onClear = vi.fn();

    render(
      <I18nProvider>
        <ImageCropPicker
          previewUrl="https://fhlaqgzensagjangkpop.supabase.co/storage/v1/object/public/shop-images/banners/missing.webp"
          onCropComplete={onCropComplete}
          onClear={onClear}
        />
      </I18nProvider>,
    );

    const img = screen.getByRole('img', { name: /Preview/i });
    expect(img).toBeDefined();

    // Simulate browser image load failure (e.g. 400 / 404 from storage)
    fireEvent.error(img);

    expect(await screen.findByText(/Image file not found on storage server/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Choose Replacement Photo/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Edit photo/i })).toBeNull();
  });

  it('handles 400 Bad Request / 404 when clicking edit photo gracefully', async () => {
    const onCropComplete = vi.fn();
    const onClear = vi.fn();

    // Mock fetch to simulate Supabase 400 Bad Request
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ statusCode: '404', error: 'not_found', message: 'Object not found' }), {
        status: 400,
        statusText: 'Bad Request',
      }),
    );

    render(
      <I18nProvider>
        <ImageCropPicker
          previewUrl="https://fhlaqgzensagjangkpop.supabase.co/storage/v1/object/public/shop-images/banners/93f784b9-96b1-44cc-b847-b96e4bca1d3e.webp"
          onCropComplete={onCropComplete}
          onClear={onClear}
        />
      </I18nProvider>,
    );

    const editBtn = screen.getByRole('button', { name: /Edit current photo|Edit photo/i });
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalled();
      expect(screen.getByText(/Image file is missing or deleted from storage/i)).toBeDefined();
      expect(screen.getByRole('button', { name: /Choose Replacement Photo/i })).toBeDefined();
    });

    fetchSpy.mockRestore();
  });
});
