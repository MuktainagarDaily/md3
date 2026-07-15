/**
 * SchoolModal — Forge Phase 3+4. First real adopter of `<EntityForm/>`
 * (rec #6). The dialog chrome stays bespoke (positioning, sticky header,
 * close button); every field, validation, and the submit row are owned
 * by the framework. Photo upload is a `custom` field so the pending-blob
 * / preview lifecycle stays in the component and image side-effects
 * (upload, path cleanup on failure, old-image delete on success) run
 * inside `formDef.onSubmit`.
 */
import { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { ImageCropPicker } from '@/components/shared/ImageCropPicker';
import { uploadShopImage, removeShopImageQuiet } from '@/lib/storageNaming';
import { extractStoragePath } from '@/components/admin/adminHelpers';
import { schoolsRepo, type SchoolRow, type SchoolType, type SchoolMedium } from '@/lib/repos/schoolsRepo';
import { EntityForm } from '@/lib/forms/EntityForm';
import type { FormDef } from '@/lib/forms/types';

interface Props {
  school: Partial<SchoolRow> & { id?: string };
  onClose: () => void;
  onSaved: () => void;
}

interface SchoolFormValues {
  name: string;
  name_mr: string;
  school_type: SchoolType;
  medium: SchoolMedium | '';
  area: string;
  sub_area: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  description: string;
  image_url: string;
  latitude: string;
  longitude: string;
  is_active: boolean;
}

const TYPE_OPTIONS = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'higher-secondary', label: 'Higher Secondary' },
  { value: 'college', label: 'College' },
  { value: 'other', label: 'Other' },
];

const MEDIUM_OPTIONS = [
  { value: 'marathi', label: 'Marathi' },
  { value: 'english', label: 'English' },
  { value: 'semi-english', label: 'Semi-English' },
  { value: 'other', label: 'Other' },
];

export function SchoolModal({ school, onClose, onSaved }: Props) {
  const isEdit = !!school.id;

  // Image lifecycle is orthogonal to form state — keep it here so
  // EntityForm's generic value map stays clean.
  const pendingBlobRef = useRef<Blob | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);

  const formDef: FormDef<SchoolFormValues> = useMemo(() => ({
    key: 'school',
    // Title rendered by outer chrome; keep the framework header empty.
    createTitle: '',
    editTitle: '',
    defaults: () => ({
      name: '',
      name_mr: '',
      school_type: 'other',
      medium: '',
      area: '',
      sub_area: '',
      address: '',
      phone: '',
      email: '',
      website: '',
      description: '',
      image_url: '',
      latitude: '',
      longitude: '',
      is_active: true,
    }),
    fields: [
      {
        name: 'image_url',
        label: 'Photo',
        kind: 'custom',
        render: ({ values, setField, disabled }) => (
          <>
            <label className="block text-sm font-semibold text-foreground mb-1.5">Photo</label>
            <ImageCropPicker
              previewUrl={pendingPreview ?? values.image_url ?? undefined}
              onCropComplete={(blob, dataUrl) => {
                pendingBlobRef.current = blob;
                setPendingPreview(dataUrl);
              }}
              onClear={() => {
                pendingBlobRef.current = null;
                setPendingPreview(null);
                setField('image_url', '');
              }}
              maxMB={10}
            />
            {disabled && null}
          </>
        ),
      },
      { name: 'name', label: 'Name', required: true, maxLength: 120, placeholder: 'e.g. Zilla Parishad Primary School', colSpan: 6 },
      { name: 'name_mr', label: 'Name (मराठी)', maxLength: 120, placeholder: 'उदा. जिल्हा परिषद प्राथमिक शाळा', colSpan: 6 },
      { name: 'school_type', label: 'Type', kind: 'select', required: true, options: TYPE_OPTIONS, colSpan: 6 },
      { name: 'medium', label: 'Medium', kind: 'select', options: MEDIUM_OPTIONS, colSpan: 6 },
      { name: 'area', label: 'Area', placeholder: 'e.g. Muktainagar', colSpan: 6 },
      { name: 'sub_area', label: 'Sub-area', placeholder: 'Optional', colSpan: 6 },
      { name: 'address', label: 'Address', placeholder: 'Full street address' },
      { name: 'phone', label: 'Phone', kind: 'tel', placeholder: '10-digit number', colSpan: 6 },
      { name: 'email', label: 'Email', kind: 'email', placeholder: 'school@example.com', colSpan: 6 },
      { name: 'website', label: 'Website', kind: 'url', placeholder: 'https://…' },
      { name: 'description', label: 'Description', kind: 'textarea', maxLength: 800, placeholder: 'Brief description of the school' },
      { name: 'latitude', label: 'Latitude', placeholder: 'e.g. 21.0', colSpan: 6 },
      { name: 'longitude', label: 'Longitude', placeholder: 'e.g. 75.9', colSpan: 6 },
      { name: 'is_active', label: 'Active (visible to the public)', kind: 'checkbox' },
    ],
    onSubmit: async (values) => {
      const name = values.name.trim();
      if (!name) { toast.error('Name is required'); throw new Error('validation'); }

      // Upload the pending blob (if any) before we touch the DB.
      let finalImageUrl = values.image_url;
      let oldPathToDelete: string | null = null;
      const pendingBlob = pendingBlobRef.current;
      if (pendingBlob) {
        try {
          const { publicUrl } = await uploadShopImage(pendingBlob, name, { prefix: 'school' });
          if (isEdit && values.image_url) oldPathToDelete = extractStoragePath(values.image_url);
          finalImageUrl = publicUrl;
        } catch (err: any) {
          toast.error(`Image upload failed: ${err.message ?? 'unknown error'}`);
          throw err;
        }
      }

      const payload = {
        name,
        name_mr: values.name_mr.trim() || null,
        school_type: values.school_type,
        medium: (values.medium || null) as SchoolMedium | null,
        area: values.area.trim() || null,
        sub_area: values.sub_area.trim() || null,
        address: values.address.trim() || null,
        phone: values.phone.trim() || null,
        email: values.email.trim() || null,
        website: values.website.trim() || null,
        description: values.description.trim() || null,
        image_url: finalImageUrl || null,
        latitude: values.latitude.trim() ? Number(values.latitude) : null,
        longitude: values.longitude.trim() ? Number(values.longitude) : null,
        is_active: values.is_active,
      };

      const result = isEdit
        ? await schoolsRepo.updateWithConcurrency(school.id!, school.updated_at, payload)
        : await schoolsRepo.insert(payload);

      if (!result.ok) {
        const msg = 'error' in result ? result.error : 'Save conflict — please reload.';
        toast.error(`Failed to save: ${msg}`);
        // Row save failed after a fresh upload — clean the orphan up.
        if (pendingBlob && finalImageUrl !== values.image_url) {
          await removeShopImageQuiet(extractStoragePath(finalImageUrl));
        }
        throw new Error(msg);
      }

      if (oldPathToDelete) await removeShopImageQuiet(oldPathToDelete);
      toast.success(isEdit ? 'School updated' : 'School added');
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [isEdit, school.id, school.updated_at, pendingPreview]);

  const initial: Partial<SchoolFormValues> = {
    ...(school.id ? { id: school.id as any } : {}),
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
        <div className="p-5">
          <EntityForm<SchoolFormValues>
            formDef={formDef}
            initialValues={initial}
            onCancel={onClose}
            onSaved={onSaved}
            submitLabel={isEdit ? 'Update School' : 'Add School'}
          />
        </div>
      </div>
    </div>
  );
}
