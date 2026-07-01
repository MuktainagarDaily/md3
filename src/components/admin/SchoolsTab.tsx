/**
 * SchoolsTab — Forge Phase 4. First section built entirely on the
 * Entity Framework (EntityTab + EntityDef). No bespoke framework code —
 * everything the UI needs comes from `<EntityTab/>` and `SchoolEntity`.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { EntityTab } from './_shared/EntityTab';
import { SchoolEntity } from '@/lib/entities/schoolEntity';
import { schoolsRepo, type SchoolRow } from '@/lib/repos/schoolsRepo';
import { removeShopImageQuiet } from '@/lib/storageNaming';
import { extractStoragePath } from '@/components/admin/adminHelpers';
import { SchoolModal } from './SchoolModal';

export function SchoolsTab() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<SchoolRow> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SchoolRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const invalidate = () => qc.invalidateQueries({ queryKey: SchoolEntity.listQueryKey });

  const toggleActive = useMutation({
    mutationFn: async (s: SchoolRow) => {
      const r = await schoolsRepo.updateWithConcurrency(s.id, s.updated_at, {
        is_active: !s.is_active,
      });
      if (!r.ok) throw new Error('error' in r ? r.error : 'conflict');
    },
    onSuccess: (_d, s) => {
      toast.success(s.is_active ? 'School hidden from public' : 'School is now public');
      invalidate();
    },
    onError: (e: any) => toast.error(`Failed to update: ${e.message ?? 'unknown error'}`),
  });

  const columns = SchoolEntity.columns.map((c) =>
    c.key === 'status'
      ? {
          ...c,
          render: (row: SchoolRow) => (
            <button
              type="button"
              onClick={() => toggleActive.mutate(row)}
              aria-label={row.is_active ? 'Disable school' : 'Enable school'}
              className="inline-flex"
            >
              {c.render(row)}
            </button>
          ),
        }
      : c,
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const oldPath = deleteTarget.image_url ? extractStoragePath(deleteTarget.image_url) : null;
    const r = await schoolsRepo.delete(deleteTarget.id);
    if (r.ok === false) {
      toast.error(`Failed to delete: ${r.error}`);
      setDeleting(false);
      return;
    }
    if (oldPath) await removeShopImageQuiet(oldPath);
    toast.success('School deleted');
    invalidate();
    setDeleteTarget(null);
    setDeleting(false);
  };

  return (
    <>
      <EntityTab
        entity={SchoolEntity}
        columns={columns}
        onAdd={() => setEditing({})}
        addLabel="Add School"
        subtitle="Public schools list · edits go live instantly"
        rowActions={(row) => (
          <>
            <button
              onClick={() => setEditing(row)}
              className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors"
              aria-label={`Edit ${row.name}`}
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDeleteTarget(row)}
              className="p-1.5 text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
              aria-label={`Delete ${row.name}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}
      />

      {editing && (
        <SchoolModal
          school={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            invalidate();
          }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />
              Delete "{deleteTarget?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the school and its photo. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <><Loader2 className="w-4 h-4 animate-spin" /> Deleting…</> : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
