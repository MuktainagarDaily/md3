/**
 * RequestsTab — migrated to `<EntityTab/>` (Forge rec #2).
 *
 * The table chrome (header, count, search-less list, empty state) now
 * comes from the shared shell + `RequestEntity`. All approval/reject/
 * delete side-effects, the detail modal, the confirm dialog, and the
 * status-pill filter are kept locally — those are business-critical
 * flows that the framework intentionally does not own.
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Eye, Trash2, ThumbsUp, ThumbsDown, Loader2, Inbox, X, MapPin, Download,
  AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatTime, normalizePhone } from '@/lib/shopUtils';
import { extractStoragePath } from './adminHelpers';
import { renameShopImage } from '@/lib/storageNaming';
import { optimizedImage, optimizedSrcSet } from '@/lib/uxUtils';
import { downloadCsv } from '@/lib/csvUtils';
import { isSafeHttpUrl } from '@/lib/utils';
import { EntityTab } from './_shared/EntityTab';
import { RequestEntity, statusBadge, type RequestRow, type RequestStatus } from '@/lib/entities/requestEntity';

type ShopRequest = RequestRow;

interface RequestsTabProps {
  onShopCreated: () => void;
}

export function RequestsTab({ onShopCreated }: RequestsTabProps) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<RequestStatus | 'all'>('pending');
  const [viewRequest, setViewRequest] = useState<ShopRequest | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: 'approve' | 'reject' | 'delete'; req: ShopRequest } | null>(null);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['admin-requests', statusFilter],
    queryFn: async () => {
      let query = supabase.from('shop_requests').select('*').order('created_at', { ascending: false });
      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      const { data, error } = await query;
      if (error) throw error;
      return data as ShopRequest[];
    },
  });

  // Independent pending count so the badge stays accurate regardless of statusFilter
  const { data: pendingCount = 0 } = useQuery({
    queryKey: ['admin-requests-pending-count'],
    queryFn: async () => {
      const { count } = await supabase
        .from('shop_requests')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending');
      return count ?? 0;
    },
  });

  const handleApprove = async (req: ShopRequest) => {
    setActionLoading(req.id);

    const normPhone = normalizePhone(req.phone);
    if (normPhone) {
      const [{ data: byPhone }, { data: byWa }] = await Promise.all([
        supabase.from('shops').select('id, name').eq('phone', normPhone).limit(1),
        supabase.from('shops').select('id, name').eq('whatsapp', normPhone).limit(1),
      ]);
      const dupeShop = byPhone?.[0] || byWa?.[0];
      if (dupeShop) {
        toast.error(`Phone ${req.phone} is already registered to "${dupeShop.name}". Resolve before approving.`);
        setActionLoading(null);
        return;
      }
    }

    let resolvedCategoryId: string | null = null;
    if (req.category_text?.trim()) {
      const { data: catMatches } = await supabase.from('categories').select('id, name').ilike('name', req.category_text.trim());
      if (catMatches && catMatches.length > 0) resolvedCategoryId = catMatches[0].id;
    }

    const normalizeArea = (s: string) =>
      s.trim().replace(/(^|[\s,])([a-z])/g, (_m, pre, ch) => pre + ch.toUpperCase());

    const hasAnyHours = !!(req.opening_time || req.closing_time);

    const { data: inserted, error: insertError } = await supabase
      .from('shops')
      .insert([{
        name: req.name.trim(),
        phone: normPhone,
        whatsapp: req.whatsapp?.trim() || null,
        address: req.address?.trim() || null,
        area: req.area?.trim() ? normalizeArea(req.area) : null,
        opening_time: req.opening_time || null,
        closing_time: req.closing_time || null,
        image_url: req.image_url || null,
        latitude: req.latitude || null,
        longitude: req.longitude || null,
        is_active: true,
        ...(hasAnyHours ? {} : { is_open: true }),
        is_verified: false,
        amenities: Array.isArray(req.amenities) && req.amenities.length > 0 ? req.amenities : [],
      } as any])
      .select('id')
      .single();

    if (insertError || !inserted) {
      toast.error('Failed to create shop. ' + (insertError?.message || ''));
      setActionLoading(null);
      return;
    }

    if (resolvedCategoryId) {
      await supabase.from('shop_categories').insert({ shop_id: inserted.id, category_id: resolvedCategoryId });
    }

    if (req.image_url) {
      try {
        const renamed = await renameShopImage(req.image_url, req.name);
        if (renamed && renamed.publicUrl !== req.image_url) {
          await supabase.from('shops').update({ image_url: renamed.publicUrl }).eq('id', inserted.id);
        }
      } catch {
        // Non-fatal
      }
    }

    await supabase.from('shop_requests').update({ status: 'approved' }).eq('id', req.id);

    toast.success(`"${req.name}" has been approved and added to the shop directory.`);
    qc.invalidateQueries({ queryKey: ['admin-requests'] });
    qc.invalidateQueries({ queryKey: ['admin-requests-pending-count'] });
    qc.invalidateQueries({ queryKey: ['admin-stats'] });
    qc.invalidateQueries({ queryKey: ['shops'] });
    onShopCreated();
    setViewRequest(null);
    setActionLoading(null);
  };

  const handleReject = async (req: ShopRequest) => {
    setActionLoading(req.id);
    const { error } = await supabase.from('shop_requests').update({ status: 'rejected' }).eq('id', req.id);
    if (error) {
      toast.error('Failed to reject request');
    } else {
      toast.success(`Request from "${req.name}" has been rejected.`);
      qc.invalidateQueries({ queryKey: ['admin-requests'] });
      qc.invalidateQueries({ queryKey: ['admin-requests-pending-count'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
    }
    setViewRequest(null);
    setActionLoading(null);
  };

  const handleDelete = async (req: ShopRequest) => {
    setActionLoading(req.id);
    const { error } = await supabase.from('shop_requests').delete().eq('id', req.id);
    if (error) {
      toast.error('Failed to delete request');
      setActionLoading(null);
      return;
    }
    if (req.image_url) {
      const path = extractStoragePath(req.image_url);
      if (path) {
        const { error: storageErr } = await supabase.storage.from('shop-images').remove([path]);
        if (storageErr) toast.warning('Request deleted, but its image could not be removed from storage.');
      }
    }
    toast.success('Request deleted');
    qc.invalidateQueries({ queryKey: ['admin-requests'] });
    qc.invalidateQueries({ queryKey: ['admin-requests-pending-count'] });
    setViewRequest(null);
    setActionLoading(null);
  };

  return (
    <div>
      <EntityTab<ShopRequest>
        entity={RequestEntity}
        title={<>Listing Requests <span className="text-muted-foreground font-medium text-sm">({requests.length})</span></>}
        subtitle={statusFilter === 'pending' && pendingCount > 0 ? `${pendingCount} pending review` : undefined}
        dataOverride={{ rows: requests, isLoading }}
        toolbarExtras={
          <button
            onClick={() => {
              const headers = ['Name', 'Phone', 'WhatsApp', 'Area', 'Address', 'Category', 'Status', 'Submitter', 'Opening Time', 'Closing Time', 'Has Image', 'Submitted At'];
              const rows = requests.map((req) => [
                req.name, req.phone, req.whatsapp ?? '', req.area ?? '', req.address ?? '',
                req.category_text ?? '', req.status, req.submitter_name ?? '',
                req.opening_time ?? '', req.closing_time ?? '',
                req.image_url ? 'Yes' : 'No',
                new Date(req.created_at).toLocaleDateString('en-IN'),
              ]);
              downloadCsv('muktainagar-requests', headers, rows);
            }}
            className="flex items-center gap-2 bg-card border border-border text-foreground px-4 py-2 rounded-lg font-semibold text-sm hover:bg-muted transition-colors shrink-0"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        }
        filters={
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-1 w-fit">
            {(['pending', 'approved', 'rejected', 'all'] as (RequestStatus | 'all')[]).map((opt) => (
              <button
                key={opt}
                onClick={() => setStatusFilter(opt)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all capitalize ${
                  statusFilter === opt ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        }
        emptyState={
          <div className="bg-card rounded-xl border border-border p-10 text-center">
            <Inbox className="w-10 h-10 mx-auto mb-3 text-muted-foreground/40" />
            <p className="font-semibold text-muted-foreground">
              {statusFilter === 'pending' ? 'No pending requests' : `No ${statusFilter} requests`}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {statusFilter === 'pending' ? 'Submissions from the public form will appear here.' : ''}
            </p>
          </div>
        }
        skeletonRows={3}
        rowActions={(req) => (
          <>
            <button onClick={() => setViewRequest(req)} className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors" title="View details">
              <Eye className="w-4 h-4" />
            </button>
            {req.status === 'pending' && (
              <>
                <button
                  onClick={() => setConfirmAction({ type: 'approve', req })}
                  disabled={actionLoading === req.id}
                  className="p-1.5 hover:bg-success/10 rounded-lg transition-colors disabled:opacity-50"
                  title="Approve"
                  style={{ color: 'hsl(var(--success))' }}
                >
                  {actionLoading === req.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ThumbsUp className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setConfirmAction({ type: 'reject', req })}
                  disabled={actionLoading === req.id}
                  className="p-1.5 text-destructive hover:bg-destructive/10 rounded-lg transition-colors disabled:opacity-50"
                  title="Reject"
                >
                  <ThumbsDown className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              onClick={() => setConfirmAction({ type: 'delete', req })}
              disabled={actionLoading === req.id}
              className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors disabled:opacity-50"
              title="Delete request"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}
      />

      {viewRequest && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center overflow-y-auto overscroll-contain py-4 px-4">
          <div className="bg-card rounded-2xl border border-border w-full max-w-md shadow-2xl my-4 max-h-[calc(100dvh-2rem)] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <div>
                <h3 className="font-bold text-lg text-foreground">{viewRequest.name}</h3>
                <div className="mt-1">{statusBadge(viewRequest.status)}</div>
              </div>
              <button onClick={() => setViewRequest(null)} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3 overflow-y-auto flex-1">
              {viewRequest.image_url && (
                <img
                  src={optimizedImage(viewRequest.image_url, { width: 600 }) || viewRequest.image_url}
                  srcSet={optimizedSrcSet(viewRequest.image_url, 600)}
                  alt="Shop"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-40 object-cover rounded-xl border border-border mb-2"
                />
              )}
              {[
                { label: 'Phone', value: viewRequest.phone },
                { label: 'WhatsApp', value: viewRequest.whatsapp },
                { label: 'Area', value: viewRequest.area },
                { label: 'Address', value: viewRequest.address },
                { label: 'Category', value: viewRequest.category_text },
                { label: 'Opening', value: viewRequest.opening_time ? formatTime(viewRequest.opening_time) : null },
                { label: 'Closing', value: viewRequest.closing_time ? formatTime(viewRequest.closing_time) : null },
                { label: 'Submitted by', value: viewRequest.submitter_name },
                { label: 'Submitted on', value: new Date(viewRequest.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) },
                { label: 'Admin Notes', value: viewRequest.admin_notes },
              ].map(({ label, value }) =>
                value ? (
                  <div key={label} className="flex items-start gap-3">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide w-20 shrink-0 pt-0.5">{label}</span>
                    <span className="text-sm text-foreground break-words">{value}</span>
                  </div>
                ) : null
              )}
              {Array.isArray(viewRequest.amenities) && viewRequest.amenities.length > 0 && (
                <div className="flex items-start gap-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide w-20 shrink-0 pt-0.5">Amenities</span>
                  <div className="flex flex-wrap gap-1.5">
                    {viewRequest.amenities.map((a, i) => (
                      <span key={`${a}-${i}`} className="text-xs px-2 py-0.5 rounded-full font-medium border border-border bg-muted text-foreground">
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {(viewRequest.latitude && viewRequest.longitude) ? (
                <div className="flex items-start gap-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide w-20 shrink-0 pt-0.5">Location</span>
                  <div className="flex flex-col gap-0.5">
                    <a
                      href={`https://www.google.com/maps?q=${viewRequest.latitude},${viewRequest.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      Open in Maps ↗
                    </a>
                    <span className="text-xs text-muted-foreground font-mono">
                      {viewRequest.latitude.toFixed(5)}, {viewRequest.longitude.toFixed(5)}
                    </span>
                  </div>
                </div>
              ) : viewRequest.maps_link && isSafeHttpUrl(viewRequest.maps_link) ? (
                <div className="flex items-start gap-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide w-20 shrink-0 pt-0.5">Location</span>
                  <a
                    href={viewRequest.maps_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    Open in Maps ↗
                  </a>
                </div>
              ) : null}
            </div>

            {viewRequest.status === 'pending' && (
              <div className="px-6 pb-6 flex gap-3 border-t border-border pt-4">
                <button
                  onClick={() => setConfirmAction({ type: 'reject', req: viewRequest })}
                  disabled={!!actionLoading}
                  className="flex-1 py-2.5 border border-border rounded-xl font-semibold text-destructive hover:bg-destructive/5 transition-colors text-sm disabled:opacity-50"
                >
                  {actionLoading === viewRequest.id ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Reject'}
                </button>
                <button
                  onClick={() => setConfirmAction({ type: 'approve', req: viewRequest })}
                  disabled={!!actionLoading}
                  className="flex-1 py-2.5 rounded-xl font-bold text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                  style={{ background: 'hsl(var(--success))', color: 'hsl(var(--success-foreground))' }}
                >
                  {actionLoading === viewRequest.id ? <><Loader2 className="w-4 h-4 animate-spin" /> Approving…</> : '✅ Approve & Publish'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {confirmAction?.type === 'delete' && <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />}
              {confirmAction?.type === 'reject' && <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />}
              {confirmAction?.type === 'approve' && <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--success))' }} />}
              {confirmAction?.type === 'approve' && `Approve "${confirmAction.req.name}"?`}
              {confirmAction?.type === 'reject' && `Reject "${confirmAction?.req.name}"?`}
              {confirmAction?.type === 'delete' && `Delete "${confirmAction?.req.name}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                {confirmAction?.type === 'approve' && (
                  <>
                    <p>This will publish the listing to the public directory.</p>
                    <ul className="text-xs space-y-1 pl-4 list-disc">
                      <li>Phone <strong className="text-foreground">{confirmAction.req.phone}</strong> will be checked against existing shops.</li>
                      {confirmAction.req.category_text && (
                        <li>Category <strong className="text-foreground">"{confirmAction.req.category_text}"</strong> will be auto-mapped if it exists.</li>
                      )}
                      {confirmAction.req.image_url && <li>The submitted image will be renamed to the shop's slug.</li>}
                    </ul>
                  </>
                )}
                {confirmAction?.type === 'reject' && (
                  <p>The request will be marked rejected. It will remain visible in the audit history but won't appear publicly.</p>
                )}
                {confirmAction?.type === 'delete' && (
                  <p>
                    The request and its uploaded image will be <strong className="text-foreground">permanently removed</strong>. This cannot be undone.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!!actionLoading}
              onClick={async () => {
                if (!confirmAction) return;
                const { type, req } = confirmAction;
                setConfirmAction(null);
                if (type === 'approve') await handleApprove(req);
                else if (type === 'reject') await handleReject(req);
                else await handleDelete(req);
              }}
              className={
                confirmAction?.type === 'approve'
                  ? ''
                  : 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
              }
            >
              {actionLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Working…</> : (
                confirmAction?.type === 'approve' ? 'Approve & Publish' :
                confirmAction?.type === 'reject' ? 'Reject Request' : 'Delete Request'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
