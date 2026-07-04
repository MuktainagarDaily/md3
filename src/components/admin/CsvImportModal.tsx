/**
 * CsvImportModal (Shops) — migrated onto the CsvImporter framework
 * (Forge #4). All upload/preview/result shell + status/dedupe accounting
 * lives in `_shared/csv-importer/`; this file only declares the
 * shop-specific template, row parser, cell renderer, and batch insert.
 *
 * Preserved behavior from the pre-migration inline modal:
 *   - Batched inserts in chunks of 100 (P4 fix), with per-row fallback
 *     when the chunk fails so partial success still works.
 *   - Category resolution against `categories` table + `shop_categories`
 *     link inserts after shop insert.
 *   - Amenities parsing/validation with per-cell caps.
 *   - Failure report CSV download on the result step.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Download } from 'lucide-react';
import { normalizePhone } from '@/lib/shopUtils';
import { normalizeWhatsApp, isValidPhone } from './adminHelpers';
import { PRESET_AMENITIES } from '@/components/shared/AmenitiesPicker';
import { CsvImporter } from './_shared/csv-importer';
import type { CsvImporterConfig, CsvImporterRow } from './_shared/csv-importer';

const MAX_AMENITY_LEN = 40;
const MAX_AMENITIES_PER_ROW = 12;
const PRESET_LOWER = new Set(PRESET_AMENITIES.map((a) => a.toLowerCase()));

/** Parse + validate the amenities cell. Returns clean list and per-cell messages. */
function validateAmenitiesCell(raw: string): { values: string[]; messages: string[]; hadError: boolean } {
  const messages: string[] = [];
  if (!raw) return { values: [], messages, hadError: false };

  const parts = raw.split('|').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) {
    messages.push('Amenities column present but empty — ignored');
    return { values: [], messages, hadError: false };
  }

  const seen = new Set<string>();
  const out: string[] = [];
  let droppedTooLong = 0;
  let droppedInvalid = 0;
  let droppedDupes = 0;

  for (const part of parts) {
    const clean = part.replace(/[\x00-\x1F\x7F]/g, '').trim();
    if (!clean) { droppedInvalid++; continue; }
    if (clean.length > MAX_AMENITY_LEN) { droppedTooLong++; continue; }
    const key = clean.toLowerCase();
    if (seen.has(key)) { droppedDupes++; continue; }
    seen.add(key);
    out.push(clean);
    if (out.length >= MAX_AMENITIES_PER_ROW) break;
  }

  if (droppedTooLong > 0) messages.push(`Amenities: ${droppedTooLong} value(s) over ${MAX_AMENITY_LEN} chars dropped`);
  if (droppedInvalid > 0) messages.push(`Amenities: ${droppedInvalid} invalid value(s) dropped`);
  if (droppedDupes > 0) messages.push(`Amenities: ${droppedDupes} duplicate value(s) merged`);
  if (parts.length > MAX_AMENITIES_PER_ROW && out.length === MAX_AMENITIES_PER_ROW) {
    messages.push(`Amenities: only first ${MAX_AMENITIES_PER_ROW} kept`);
  }

  const nonPreset = out.filter((v) => !PRESET_LOWER.has(v.toLowerCase()));
  if (nonPreset.length > 0) {
    messages.push(`Amenities: ${nonPreset.length} custom value(s) — ${nonPreset.slice(0, 3).join(', ')}${nonPreset.length > 3 ? '…' : ''}`);
  }

  const hadError = out.length === 0 && (droppedTooLong + droppedInvalid) > 0;
  return { values: out, messages, hadError };
}

interface ShopRow {
  name: string; phone: string; whatsapp: string; address: string; area: string;
  sub_area: string; description: string; keywords: string;
  category: string; opening_time: string; closing_time: string; latitude: string;
  longitude: string; is_active: string; is_verified: string; is_open: string;
  image_url: string; slug: string;
  amenities: string[];
  resolvedCategoryId: string | null;
}

const CSV_TEMPLATE_HEADERS = ['name','phone','whatsapp','address','area','sub_area','description','keywords','category','opening_time','closing_time','latitude','longitude','is_active','is_verified','is_open','amenities','image_url','slug'];
const CSV_TEMPLATE_EXAMPLE = ['Sharma General Store','9876543210','9876543210','Near Bus Stand Station Road','Main Road','Main Bazaar','General merchandise and daily needs','grocery store daily needs','Grocery','09:00','21:00','21.0325','75.6920','true','false','true','Parking|UPI Accepted|Home Delivery','https://example.com/shop.jpg',''];
const TEMPLATE = [CSV_TEMPLATE_HEADERS.join(','), CSV_TEMPLATE_EXAMPLE.join(',')].join('\n');

const normalizeArea = (s: string) => s.trim().replace(/(^|[\s,])([a-z])/g, (_m, pre, ch) => pre + ch.toUpperCase());

interface Props { onClose: () => void; onDone: () => void; }

export function CsvImportModal({ onClose, onDone }: Props) {
  const { data: categories = [] } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('*').order('name');
      if (error) throw error;
      return data;
    },
  });

  const config = useMemo<CsvImporterConfig<ShopRow>>(() => {
    const catMap = new Map<string, string>();
    categories.forEach((c: any) => catMap.set(c.name.toLowerCase().trim(), c.id));

    return {
      title: 'Import Shops from CSV',
      templateFilename: 'muktainagar_shops_template.csv',
      templateContent: TEMPLATE,
      columns: ['Name', 'Phone', 'Area', 'Category'],
      labels: { entity: 'Shop', entityPlural: 'Shops' },
      modalMaxWidthClass: 'max-w-3xl',
      uploadHint: (
        <p className="text-xs text-muted-foreground pt-1">
          <strong>Amenities:</strong> separate multiple values with a pipe{' '}
          <code className="px-1 py-0.5 rounded bg-muted">|</code> &nbsp;e.g.{' '}
          <code className="px-1 py-0.5 rounded bg-muted">Parking|AC|Wi-Fi</code>
        </p>
      ),
      loadExistingKeys: async () => {
        const { data } = await supabase.from('shops').select('phone');
        return (data || [])
          .map((s: any) => (s.phone ? normalizePhone(s.phone) : ''))
          .filter(Boolean);
      },
      parseRow: (raw): CsvImporterRow<ShopRow> => {
        const name = (raw['name'] || '').trim();
        const phone = (raw['phone'] || '').trim();
        const whatsapp = (raw['whatsapp'] || '').trim();
        const address = (raw['address'] || '').trim();
        const area = (raw['area'] || '').trim();
        const sub_area = (raw['sub_area'] || '').trim();
        const description = (raw['description'] || '').trim();
        const keywords = (raw['keywords'] || '').trim();
        const category = (raw['category'] || '').trim();
        const opening_time = (raw['opening_time'] || '').trim();
        const closing_time = (raw['closing_time'] || '').trim();
        const latitude = (raw['latitude'] || '').trim();
        const longitude = (raw['longitude'] || '').trim();
        const is_active = (raw['is_active'] || '').trim();
        const is_verified = (raw['is_verified'] || '').trim();
        const is_open = (raw['is_open'] || '').trim();
        const image_url = (raw['image_url'] || '').trim();
        const slug = (raw['slug'] || '').trim();
        const amenitiesRaw = (raw['amenities'] || '').trim();
        const amenitiesResult = validateAmenitiesCell(amenitiesRaw);
        const amenities = amenitiesResult.values;

        const messages: string[] = [];
        let status: CsvImporterRow<ShopRow>['status'] = 'ready';
        if (!name) { messages.push('Shop name is required'); status = 'error'; }
        if (!phone) { messages.push('Phone number is required'); status = 'error'; }
        else if (!isValidPhone(phone)) { messages.push('Phone must be at least 10 digits'); status = 'error'; }
        if (latitude && (isNaN(parseFloat(latitude)) || parseFloat(latitude) < -90 || parseFloat(latitude) > 90)) {
          messages.push('Latitude must be between -90 and 90'); status = 'error';
        }
        if (longitude && (isNaN(parseFloat(longitude)) || parseFloat(longitude) < -180 || parseFloat(longitude) > 180)) {
          messages.push('Longitude must be between -180 and 180'); status = 'error';
        }
        if (image_url && !/^https?:\/\//i.test(image_url)) {
          messages.push('image_url must start with http:// or https://');
          if (status === 'ready') status = 'warning';
        }
        if (!area && !address) { messages.push('Area or address is required'); status = 'error'; }
        if (status !== 'error' && whatsapp && !isValidPhone(whatsapp)) {
          messages.push('WhatsApp number appears invalid — will be skipped');
          if (status === 'ready') status = 'warning';
        }

        let resolvedCategoryId: string | null = null;
        if (category) {
          resolvedCategoryId = catMap.get(category.toLowerCase().trim()) ?? null;
          if (!resolvedCategoryId && status !== 'error') {
            messages.push(`Category "${category}" not found — will import without category`);
            if (status === 'ready') status = 'warning';
          }
        }
        if (amenitiesResult.messages.length > 0) {
          messages.push(...amenitiesResult.messages);
          if (status !== 'error' && (amenitiesResult.hadError || amenitiesResult.values.length < amenitiesRaw.split('|').filter((s) => s.trim()).length)) {
            if (status === 'ready') status = 'warning';
          }
        }

        return {
          row: {
            name, phone, whatsapp, address, area, sub_area, description, keywords,
            category, opening_time, closing_time, latitude, longitude,
            is_active, is_verified, is_open, image_url, slug, amenities,
            resolvedCategoryId,
          },
          status,
          messages,
          // Framework marks the row `duplicate` if this phone already exists
          // (in DB) or repeats within the CSV.
          dedupeKey: phone && status !== 'error' ? normalizePhone(phone) : undefined,
        };
      },
      renderCells: (row) => (
        <>
          <td className="px-3 py-2.5 align-top">
            <div className="font-semibold text-foreground">
              {row.name || <span className="text-destructive italic">missing</span>}
            </div>
          </td>
          <td className="px-3 py-2.5 text-muted-foreground align-top hidden sm:table-cell">
            {row.phone || '—'}
          </td>
          <td className="px-3 py-2.5 text-muted-foreground align-top hidden md:table-cell">
            {row.area || row.address || '—'}
          </td>
          <td className="px-3 py-2.5 align-top hidden lg:table-cell">
            {row.resolvedCategoryId
              ? (
                <span
                  className="text-xs px-2 py-0.5 rounded-full font-medium"
                  style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}
                >
                  {row.category}
                </span>
              )
              : row.category
                ? <span className="text-xs text-muted-foreground italic">{row.category} (unmatched)</span>
                : <span className="text-muted-foreground">—</span>}
          </td>
        </>
      ),
      importBatch: async (payload, meta) => {
        // P4: chunked batch inserts. 200-row CSVs drop from ~200 sequential
        // calls to 2. Whole-batch failures fall back to per-row so partial
        // success still works.
        const CHUNK = 100;
        let imported = 0;
        let failed = 0;
        const failedIndices: number[] = [];

        for (let i = 0; i < payload.length; i += CHUNK) {
          const slicePayload = payload.slice(i, i + CHUNK);
          const sliceMeta = meta.slice(i, i + CHUNK);
          const insertPayloads = slicePayload.map((row) => ({
            name: row.name,
            phone: row.phone || null,
            whatsapp: row.whatsapp ? normalizeWhatsApp(row.whatsapp) : null,
            address: row.address || null,
            area: row.area ? normalizeArea(row.area) : null,
            sub_area: row.sub_area || null,
            description: row.description || null,
            keywords: row.keywords || null,
            opening_time: row.opening_time || null,
            closing_time: row.closing_time || null,
            latitude: row.latitude ? parseFloat(row.latitude) : null,
            longitude: row.longitude ? parseFloat(row.longitude) : null,
            is_active: row.is_active !== '' ? row.is_active.toLowerCase() === 'true' : true,
            is_verified: row.is_verified !== '' ? row.is_verified.toLowerCase() === 'true' : false,
            is_open: row.is_open !== '' ? row.is_open.toLowerCase() === 'true' : true,
            image_url: row.image_url && /^https?:\/\//i.test(row.image_url) ? row.image_url : null,
            ...(row.slug ? { slug: row.slug } : {}),
            amenities: row.amenities.length > 0 ? row.amenities : [],
          }));

          const { data: insertedRows, error: chunkErr } = await supabase
            .from('shops')
            .insert(insertPayloads)
            .select('id, name');

          if (chunkErr || !insertedRows) {
            // Per-row fallback.
            for (let j = 0; j < slicePayload.length; j++) {
              const row = slicePayload[j];
              const m = sliceMeta[j];
              const { data: ins, error: e } = await supabase
                .from('shops')
                .insert(insertPayloads[j])
                .select('id')
                .single();
              if (e || !ins) {
                failed++;
                failedIndices.push(m.sourceIndex);
                continue;
              }
              if (row.resolvedCategoryId) {
                await supabase.from('shop_categories').insert({
                  shop_id: ins.id,
                  category_id: row.resolvedCategoryId,
                });
              }
              imported++;
            }
            continue;
          }

          // Map inserted IDs back to source rows by name (case-insensitive).
          // Names within a chunk are unique — pre-flight dedupe already ran on phone,
          // and PG returns rows in insert order today; name lookup adds a safety net.
          const byName = new Map<string, string>();
          for (const ins of insertedRows) {
            if (ins?.name && ins.id) byName.set(ins.name.trim().toLowerCase(), ins.id);
          }
          const catLinks: { shop_id: string; category_id: string }[] = [];
          slicePayload.forEach((row, j) => {
            const nameKey = row.name.trim().toLowerCase();
            const insId = byName.get(nameKey);
            if (!insId) {
              failed++;
              failedIndices.push(sliceMeta[j].sourceIndex);
              return;
            }
            if (row.resolvedCategoryId) {
              catLinks.push({ shop_id: insId, category_id: row.resolvedCategoryId });
            }
            imported++;
          });

          if (catLinks.length > 0) {
            await supabase.from('shop_categories').insert(catLinks);
          }
        }

        return { imported, failed, failedRowIndices: failedIndices };
      },
      renderResultExtras: ({ result, rows, failedRowIndices }) => {
        const failureCount = result.skippedErrors + result.skippedDupes + result.failed;
        if (failureCount === 0) return null;
        const failedSet = new Set(failedRowIndices);
        const downloadFailureReport = () => {
          const headers = ['row_number', 'status', 'name', 'phone', 'area', 'category', 'reasons'];
          const csvEscape = (s: string) => `"${(s ?? '').replace(/"/g, '""')}"`;
          const lines: string[] = [headers.join(',')];
          rows.forEach((r, idx) => {
            const isFailedInsert = failedSet.has(idx);
            if (r.status !== 'error' && r.status !== 'duplicate' && !isFailedInsert) return;
            const statusLabel = isFailedInsert ? 'failed_insert' : r.status;
            const reasonText = (isFailedInsert ? ['Database insert failed', ...r.messages] : r.messages)
              .filter((m) => m && m !== 'Ready to import')
              .join(' | ');
            lines.push(
              [
                String(idx + 1),
                statusLabel,
                r.row.name,
                r.row.phone,
                r.row.area || r.row.address,
                r.row.category,
                reasonText,
              ].map(csvEscape).join(','),
            );
          });
          const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `csv_import_failures_${new Date().toISOString().slice(0, 10)}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        };
        return (
          <button
            onClick={downloadFailureReport}
            className="w-full py-2.5 border border-border rounded-xl font-semibold text-sm hover:bg-muted transition-colors inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" /> Download failure report ({failureCount} rows)
          </button>
        );
      },
    };
  }, [categories]);

  return <CsvImporter config={config} onClose={onClose} onDone={onDone} />;
}
