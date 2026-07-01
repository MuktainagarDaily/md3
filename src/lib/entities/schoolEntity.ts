/**
 * SchoolEntity — first `EntityDef<T>` for a section that has NO
 * bespoke legacy code (Forge Phase 4 milestone).
 *
 * All admin CRUD flows through `<EntityTab/>` + `<SchoolModal/>`.
 * All public rendering flows through `<EntityCard/>`.
 */
import type { EntityDef, EntityColumn } from './types';
import { schoolsRepo, type SchoolRow } from '@/lib/repos/schoolsRepo';
import { Check, EyeOff, GraduationCap } from 'lucide-react';
import { createElement } from 'react';

const TYPE_LABEL: Record<SchoolRow['school_type'], string> = {
  primary: 'Primary',
  secondary: 'Secondary',
  'higher-secondary': 'Higher Secondary',
  college: 'College',
  other: 'Other',
};

const columns: EntityColumn<SchoolRow>[] = [
  {
    key: 'name',
    header: 'Name',
    render: (s) =>
      createElement(
        'div',
        { className: 'flex items-center gap-2 min-w-0' },
        createElement(
          'span',
          { className: 'inline-flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 text-primary shrink-0' },
          createElement(GraduationCap, { className: 'w-4 h-4' }),
        ),
        createElement(
          'div',
          { className: 'min-w-0' },
          createElement('div', { className: 'font-semibold text-foreground truncate' }, s.name),
          s.name_mr
            ? createElement('div', { className: 'text-xs text-muted-foreground truncate', lang: 'mr' }, s.name_mr)
            : null,
        ),
      ),
  },
  {
    key: 'type',
    header: 'Type',
    hideOnMobile: true,
    render: (s) =>
      createElement(
        'span',
        { className: 'text-xs px-2 py-0.5 rounded-full bg-muted text-foreground font-medium' },
        TYPE_LABEL[s.school_type] ?? s.school_type,
      ),
  },
  {
    key: 'area',
    header: 'Area',
    hideOnMobile: true,
    render: (s) => createElement('span', { className: 'text-sm text-muted-foreground' }, s.area ?? '—'),
  },
  {
    key: 'status',
    header: 'Status',
    render: (s) =>
      createElement(
        'span',
        {
          className: `inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
            s.is_active
              ? 'bg-success/10 text-success border border-success/30'
              : 'bg-muted text-muted-foreground border border-border'
          }`,
        },
        s.is_active
          ? createElement(Check, { className: 'w-3 h-3' })
          : createElement(EyeOff, { className: 'w-3 h-3' }),
        s.is_active ? ' Active' : ' Disabled',
      ),
  },
];

export const SchoolEntity: EntityDef<SchoolRow> = {
  key: 'school',
  labelSingular: 'School',
  labelPlural: 'Schools',
  listQueryKey: ['admin-schools'],
  listFn: () => schoolsRepo.list(),
  columns,
};

export { TYPE_LABEL as SCHOOL_TYPE_LABEL };
export type { SchoolRow };
