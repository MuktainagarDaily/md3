/**
 * CsvImporter framework types — Forge recommendation #4.
 * See `./CsvImporter.tsx` for the shell that consumes these.
 */
import type { ReactNode } from 'react';

export type CsvRowStatus = 'ready' | 'warning' | 'error' | 'duplicate';

export type ImporterStep = 'upload' | 'preview' | 'result';

export interface CsvImporterRow<TRow> {
  row: TRow;
  status: CsvRowStatus;
  messages: string[];
  /** Optional dedupe key — the framework marks the row `duplicate` if this
   *  key appears in `loadExistingKeys()` output or twice in the same file. */
  dedupeKey?: string;
}

export interface ImportResult {
  imported: number;
  skippedDupes: number;
  skippedErrors: number;
  failed: number;
}

/** Return shape from `importBatch`. `failedRowIndices` (optional) refers to
 *  indices in the ORIGINAL `rows` array (not the importable subset) so that
 *  `renderResultExtras` can build a failure report against source rows. */
export interface ImportBatchResult {
  imported: number;
  failed: number;
  failedRowIndices?: number[];
}

export interface CsvImporterConfig<TRow> {
  /** Modal heading, e.g. "Import Categories from CSV". */
  title: string;
  /** Downloadable template filename. */
  templateFilename: string;
  /** Full CSV template text (header row + at least one example row). */
  templateContent: string;
  /** Column labels shown in preview `<thead>` (also referenced in the "How to use" hint). */
  columns: string[];
  /** Optional extra content rendered inside the "How to use" panel (e.g. amenities hint). */
  uploadHint?: ReactNode;
  /** Optional max-width class for the modal card. Defaults to `max-w-2xl`. */
  modalMaxWidthClass?: string;
  /** Load the set of existing dedupe keys from the database (lowercased/trimmed as appropriate). */
  loadExistingKeys: () => Promise<string[]>;
  /** Parse one raw CSV record into a typed row + status + messages. */
  parseRow: (
    raw: Record<string, string>,
    ctx: { seen: Set<string>; existing: Set<string> },
  ) => CsvImporterRow<TRow>;
  /** Render the `<td>` cells for one row (excluding # and Status columns — the shell adds those). */
  renderCells: (row: TRow, meta: CsvImporterRow<TRow>) => ReactNode;
  /** Persist the ready+warning rows. Receives the parsed row payload and, as a
   *  second argument, the matching meta (with source index in `sourceIndex`)
   *  so callers can report per-row failures back to the framework. */
  importBatch: (
    rows: TRow[],
    meta: Array<CsvImporterRow<TRow> & { sourceIndex: number }>,
  ) => Promise<ImportBatchResult>;
  /** Singular + plural entity name used in the import button label. */
  labels: { entity: string; entityPlural: string };
  /** Optional extra buttons/content rendered below the "Done" button on the result step. */
  renderResultExtras?: (ctx: {
    result: ImportResult;
    rows: CsvImporterRow<TRow>[];
    failedRowIndices: number[];
  }) => ReactNode;
}
