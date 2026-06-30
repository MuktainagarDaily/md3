/**
 * RequestEntity — `EntityDef<T>` instance for shop listing requests.
 * Powers columns + identity for `RequestsTab` (`<EntityTab/>` migration).
 * Data loading stays in RequestsTab (status-filtered query).
 */
import { supabase } from '@/integrations/supabase/client';
import type { EntityDef, EntityColumn } from './types';
import { createElement } from 'react';

export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface RequestRow {
  id: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  address: string | null;
  area: string | null;
  category_text: string | null;
  opening_time: string | null;
  closing_time: string | null;
  image_url: string | null;
  submitter_name: string | null;
  status: RequestStatus;
  admin_notes: string | null;
  created_at: string;
  latitude: number | null;
  longitude: number | null;
  maps_link: string | null;
  amenities: string[] | null;
}

function statusBadge(status: RequestStatus) {
  if (status === 'pending')
    return createElement(
      'span',
      {
        className:
          'px-2 py-0.5 rounded-full text-xs font-semibold bg-secondary/15 text-secondary border border-secondary/30',
      },
      '⏳ Pending',
    );
  if (status === 'approved')
    return createElement(
      'span',
      {
        className:
          'px-2 py-0.5 rounded-full text-xs font-semibold bg-success/10 text-success border border-success/30',
      },
      '✅ Approved',
    );
  return createElement(
    'span',
    {
      className:
        'px-2 py-0.5 rounded-full text-xs font-semibold bg-destructive/10 text-destructive border border-destructive/30',
    },
    '❌ Rejected',
  );
}

const columns: EntityColumn<RequestRow>[] = [
  {
    key: 'shop',
    header: 'Shop',
    render: (req) =>
      createElement(
        'div',
        null,
        createElement('div', { className: 'font-semibold text-foreground' }, req.name),
        req.phone &&
          createElement('div', { className: 'text-xs text-muted-foreground' }, req.phone),
        req.submitter_name &&
          createElement(
            'div',
            { className: 'text-xs text-muted-foreground italic' },
            `by ${req.submitter_name}`,
          ),
      ),
  },
  {
    key: 'area',
    header: 'Area',
    hideOnMobile: true,
    render: (req) =>
      createElement('span', { className: 'text-muted-foreground text-sm' }, req.area || '—'),
  },
  {
    key: 'category',
    header: 'Category',
    hideOnMobile: true,
    render: (req) =>
      createElement(
        'span',
        { className: 'text-muted-foreground text-sm' },
        req.category_text || '—',
      ),
  },
  { key: 'status', header: 'Status', render: (req) => statusBadge(req.status) },
];

async function loadRequests(): Promise<RequestRow[]> {
  const { data, error } = await supabase
    .from('shop_requests')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as RequestRow[];
}

export const RequestEntity: EntityDef<RequestRow> = {
  key: 'request',
  labelSingular: 'Request',
  labelPlural: 'Listing Requests',
  listQueryKey: ['admin-requests'],
  listFn: loadRequests,
  columns,
};

export { statusBadge };
