/**
 * SchoolModal — Forge Phase 4. Admin create/edit form for schools.
 *
 * Deliberately hand-rolled (not built on a not-yet-existing EntityForm)
 * but mirrors the CategoryModal / ShopModal conventions so future
 * migration to Forge rec #6 will be mechanical.
 */
import { useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { inputCls } from '@/lib/utils';
import { ImageCropPicker } from '@/components/shared/ImageCropPicker';
import { uploadShopImage, removeShopImageQuiet } from '@/lib/storageNaming';
import { extractStoragePath } from '@/components/admin/adminHelpers';
import { schoolsRepo, type SchoolRow, type SchoolType, type SchoolMedium } from '@/lib/repos/schoolsRepo';

interface Props {
  school: Partial<SchoolRow> & { id?: string };
  onClose: () => void;
  onSaved: () => void;
}

const TYPES: { value: SchoolType; label: string }[] = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'higher-secondary', label: 'Higher Secondary' },
  { value: 'college', label: 'College' },
  { value: 'other', label: 'Other' },
];

const MEDIUMS: { value: SchoolMedium; label: string }[] = [
  { value: 'marathi', label: 'Marathi' },
  { value: 'english', label: 'English' },
  { value: 'semi-english', label: 'Semi-English' },
  { value: 'other', label: 'Other' },
];

export function SchoolModal({ school, onClose, onSaved }: Props) {
  const isEdit = !!school.id;

  const [form, setForm] = useState({
    name: school.name ?? '',
    name_mr: school.name_mr ?? '',
    school_type: (school.school_type ?? 'other') as SchoolType,
    medium: (school.medium ?? '') as SchoolMedium | '',
    area: school.area ?? '',
    sub_area: school.sub_area ?? '',
    address: school.address ?? '',
    phone: school.phone ?? '',
    email: school.email ?? '',
    website: school.website ?? '',
    description: school.description ?? '',
    image_url: school.image_url ?? '',
    latitude: school.latitude?.toString() ?? '',
    longitude: school.longitude?.toString() ?? '',
    is_active: school.is_active ?? true,
  });

  // Pending image upload — only committed to storage on submit.
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) { toast.error('Name is required'); return; }

    setSaving(true);

    // Upload image if one was cropped this session (school-<slug>.webp prefix).
    let finalImageUrl = form.image_url;
    let oldPathToDelete: string | null = null;
    if (pendingBlob) {
      try {
        const { publicUrl } = await uploadShopImage(pendingBlob, name, { prefix: 'school' });
        if (isEdit && form.image_url) oldPathToDelete = extractStoragePath(form.image_url);
        finalImageUrl = publicUrl;
      } catch (err: any) {
        toast.error(`Image upload failed: ${err.message ?? 'unknown error'}`);
        setSaving(false);
        return;
      }
    }

    const payload = {
      name,
      name_mr: form.name_mr.trim() || null,
      school_type: form.school_type,
      medium: form.medium || null,
      area: form.area.trim() || null,
      sub_area: form.sub_area.trim() || null,
      address: form.address.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      website: form.website.trim() || null,
      description: form.description.trim() || null,
      image_url: finalImageUrl || null,
      latitude: form.latitude.trim() ? Number(form.latitude) : null,
      longitude: form.longitude.trim() ? Number(form.longitude) : null,
      is_active: form.is_active,
    };

    let result;
    if (isEdit) {
      result = await schoolsRepo.updateWithConcurrency(school.id!, school.updated_at, payload);
    } else {
      result = await schoolsRepo.insert(payload);
    }

    if (!result.ok) {
      const msg = 'error' in result ? result.error : 'Save conflict — please reload.';
      toast.error(`Failed to save: ${msg}`);
      // If we uploaded a new image but the row save failed, clean it up.
      if (pendingBlob && finalImageUrl !== form.image_url) {
        await removeShopImageQuiet(extractStoragePath(finalImageUrl));
      }
      setSaving(false);
      return;
    }

    // Row saved — safe to delete the old image now.
    if (oldPathToDelete) await removeShopImageQuiet(oldPathToDelete);

    toast.success(isEdit ? 'School updated' : 'School added');
    setSaving(false);
    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-card rounded-2xl border border-border w-full max-w-2xl shadow-2xl my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border sticky top-0 bg-card z-10 rounded-t-2xl">
          <h2 className="font-bold text-lg text-foreground">
            {isEdit ? 'Edit School' : 'Add School'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1 hover:bg-muted rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Photo */}
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Photo</label>
            <ImageCropPicker
              previewUrl={pendingPreview ?? form.image_url ?? undefined}
              onCropComplete={(blob, dataUrl) => {
                setPendingBlob(blob);
                setPendingPreview(dataUrl);
              }}
              onClear={() => {
                setPendingBlob(null);
                setPendingPreview(null);
                update('image_url', '');
              }}
              maxMB={10}
            />
          </div>

          {/* Name (EN + MR) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
                className={inputCls}
                maxLength={120}
                placeholder="e.g. Zilla Parishad Primary School"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Name (मराठी)</label>
              <input
                value={form.name_mr}
                onChange={(e) => update('name_mr', e.target.value)}
                className={inputCls}
                lang="mr"
                maxLength={120}
                placeholder="उदा. जिल्हा परिषद प्राथमिक शाळा"
              />
            </div>
          </div>

          {/* Type + Medium */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Type *</label>
              <select
                value={form.school_type}
                onChange={(e) => update('school_type', e.target.value as SchoolType)}
                className={inputCls}
              >
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Medium</label>
              <select
                value={form.medium}
                onChange={(e) => update('medium', e.target.value as SchoolMedium | '')}
                className={inputCls}
              >
                <option value="">— Not specified —</option>
                {MEDIUMS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Area</label>
              <input
                value={form.area}
                onChange={(e) => update('area', e.target.value)}
                className={inputCls}
                placeholder="e.g. Muktainagar"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Sub-area</label>
              <input
                value={form.sub_area}
                onChange={(e) => update('sub_area', e.target.value)}
                className={inputCls}
                placeholder="Optional"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Address</label>
            <input
              value={form.address}
              onChange={(e) => update('address', e.target.value)}
              className={inputCls}
              placeholder="Full street address"
            />
          </div>

          {/* Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
                className={inputCls}
                placeholder="10-digit number"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                className={inputCls}
                placeholder="school@example.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Website</label>
            <input
              type="url"
              value={form.website}
              onChange={(e) => update('website', e.target.value)}
              className={inputCls}
              placeholder="https://…"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              className={inputCls + ' min-h-[80px]'}
              maxLength={800}
              placeholder="Brief description of the school"
            />
          </div>

          {/* Coordinates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Latitude</label>
              <input
                value={form.latitude}
                onChange={(e) => update('latitude', e.target.value)}
                className={inputCls}
                inputMode="decimal"
                placeholder="e.g. 21.0"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Longitude</label>
              <input
                value={form.longitude}
                onChange={(e) => update('longitude', e.target.value)}
                className={inputCls}
                inputMode="decimal"
                placeholder="e.g. 75.9"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => update('is_active', e.target.checked)}
              className="w-4 h-4 accent-primary"
            />
            <span className="text-sm font-medium text-foreground">Active (visible to the public)</span>
          </label>

          <div className="flex gap-3 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 py-3 border border-border rounded-xl font-semibold text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl font-bold hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
              ) : isEdit ? 'Update School' : 'Add School'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
