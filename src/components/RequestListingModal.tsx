import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X, Loader2, CheckCircle2, Store, MapPin, Navigation, Send, FlaskConical,
  ShieldCheck, LogIn, ArrowLeft, ArrowRight, Sparkles, Pencil, Phone,
  Clock, Image as ImageIcon, Tag, Check, RotateCcw,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { formatTime, normalizePhone } from '@/lib/shopUtils';
import { compressImage } from '@/lib/imageUtils';
import { TimePickerField } from '@/components/shared/TimePickerField';
import { ImageCropPicker } from '@/components/shared/ImageCropPicker';
import { AmenitiesPicker } from '@/components/shared/AmenitiesPicker';
import { LocationMapPicker, MUKTAINAGAR_CENTER, clearGeocodeCacheNear, type Coords } from '@/components/shared/LocationMapPicker';
import { MarathiMirrorField } from '@/components/shared/MarathiMirrorField';
import { TranslateAllButton } from '@/components/shared/TranslateAllButton';
import { DEV_AUTOFILL, DUMMY_SHOP_DATA } from '@/lib/devHelpers';
import { uploadShopImage } from '@/lib/storageNaming';
import { isValidIndianPhone, inputCls } from '@/lib/utils';
import { normalizeWhatsApp } from '@/components/admin/adminHelpers';
import { useT } from '@/i18n';
import { z } from 'zod';
import { checkCooldown } from '@/lib/rateLimit';
import { cn } from '@/lib/utils';

/* ── Zod schema (single source of truth for runtime + client validation) ── */
const optTrim = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal('')).transform((v) => (v ? v.trim() : ''));
const phoneSchema = z
  .string()
  .trim()
  .refine((v) => isValidIndianPhone(v), { message: 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210)' });
const optPhoneSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''))
  .refine((v) => !v || isValidIndianPhone(v), { message: 'Enter a valid 10-digit Indian mobile number' });
const latLngSchema = z
  .string()
  .optional()
  .or(z.literal(''))
  .refine((v) => !v || !Number.isNaN(parseFloat(v)), { message: 'Invalid coordinate' });

export const requestListingSchema = z
  .object({
    name: z.string().trim().min(1, 'Shop name is required').max(120, 'Max 120 characters'),
    phone: phoneSchema,
    whatsapp: optPhoneSchema,
    address: z.string().trim().min(1, 'Address is required').max(250, 'Max 250 characters'),
    area: z.string().trim().min(1, 'Area / Locality is required').max(100, 'Max 100 characters'),
    sub_area: optTrim(100),
    description: optTrim(500),
    keywords: optTrim(200),
    category_text: optTrim(80),
    opening_time: z.string().regex(/^(\d{2}:\d{2})?$/, 'Invalid time').optional().or(z.literal('')),
    closing_time: z.string().regex(/^(\d{2}:\d{2})?$/, 'Invalid time').optional().or(z.literal('')),
    submitter_name: optTrim(80),
    latitude: latLngSchema,
    longitude: latLngSchema,
    truthConfirmed: z.literal(true, { errorMap: () => ({ message: 'Please confirm the information is accurate' }) }),
  })
  .superRefine((data, ctx) => {
    if (data.opening_time && data.closing_time) {
      const [oh, om] = data.opening_time.split(':').map(Number);
      const [ch, cm] = data.closing_time.split(':').map(Number);
      if (oh * 60 + om === ch * 60 + cm) {
        ctx.addIssue({ code: 'custom', path: ['closing_time'], message: 'Closing time must differ from opening time' });
      }
    }
    if ((data.latitude && !data.longitude) || (!data.latitude && data.longitude)) {
      ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'Both latitude and longitude are required' });
    }
    if (data.latitude && data.longitude) {
      const lat = parseFloat(data.latitude); const lng = parseFloat(data.longitude);
      if (lat < -90 || lat > 90) ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'Latitude out of range' });
      if (lng < -180 || lng > 180) ctx.addIssue({ code: 'custom', path: ['longitude'], message: 'Longitude out of range' });
    }
  });



/* ── helpers ────────────────────────────────────────────────────── */

function normalizeArea(s: string): string {
  return s.trim().replace(/(^|[\s,])([a-z])/g, (_, sep, c) => sep + c.toUpperCase());
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-foreground mb-1.5">{label}</label>
      {children}
    </div>
  );
}

/* ── component ─────────────────────────────────────────────────── */
interface Props { onClose: () => void; }

export function RequestListingModal({ onClose }: Props) {
  const { user } = useAuth();
  const { t, locale } = useT();
  const navigate = useNavigate();
  const DRAFT_KEY = 'mn-shop-request-draft-v2';
  const TOTAL_STEPS = 4;
  const [step, setStep] = useState(1);
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [resumePrompt, setResumePrompt] = useState(false);
  const initialMount = useRef(true);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    whatsapp: '',
    address: '',
    area: '',
    sub_area: '',
    description: '',
    keywords: '',
    category_text: '',
    opening_time: '',
    closing_time: '',
    submitter_name: '',
    latitude: '',
    longitude: '',
  });
  const [amenities, setAmenities] = useState<string[]>([]);

  // Marathi mirror values (filled via a single Translate-all button).
  const [mr, setMr] = useState({
    name: '', area: '', sub_area: '', address: '', description: '', keywords: '',
  });
  const [showMr, setShowMr] = useState(false);

  // The embedded map always opens centred on Muktainagar so the user has a
  // predictable starting view. They can tap "Use my GPS location" below the
  // map if they want to jump to their current position.
  const mapInitialCenter: Coords = MUKTAINAGAR_CENTER;

  const [errors, setErrors]     = useState<Record<string, string>>({});
  const [saving, setSaving]     = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
  const [cropPreview, setCropPreview] = useState('');  // local data URL preview
  const [truthConfirmed, setTruthConfirmed] = useState(false);
  const [done, setDone]         = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string>('');
  const [geocoding, setGeocoding] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  /* ── Draft persistence (localStorage) ──────────────────────── */
  // Load draft once at mount; if non-empty, show a "Resume" prompt before
  // filling the form so the user is in control.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      const hasContent = draft && (
        (draft.form && Object.values(draft.form).some((v) => typeof v === 'string' && v.trim())) ||
        (Array.isArray(draft.amenities) && draft.amenities.length > 0)
      );
      if (hasContent) setResumePrompt(true);
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const restoreDraft = () => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) { setResumePrompt(false); return; }
      const draft = JSON.parse(raw);
      if (draft.form) setForm((f) => ({ ...f, ...draft.form }));
      if (Array.isArray(draft.amenities)) setAmenities(draft.amenities);
      if (draft.mr) setMr((m) => ({ ...m, ...draft.mr }));
      if (typeof draft.step === 'number' && draft.step >= 1 && draft.step <= TOTAL_STEPS) setStep(draft.step);
      setResumePrompt(false);
      toast.success(t('request.wizard.draftRestored'));
    } catch { setResumePrompt(false); }
  };

  const discardDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    setResumePrompt(false);
    setDraftStatus('idle');
  };

  // Auto-save with debounce. Skip the very first render so we don't
  // overwrite a fresh draft with empty defaults.
  useEffect(() => {
    if (initialMount.current) { initialMount.current = false; return; }
    if (resumePrompt) return; // pause autosave while prompt is open
    setDraftStatus('saving');
    const id = window.setTimeout(() => {
      try {
        const hasContent = Object.values(form).some((v) => typeof v === 'string' && v.trim()) || amenities.length > 0;
        if (hasContent) {
          localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, amenities, mr, step, savedAt: Date.now() }));
          setDraftStatus('saved');
        } else {
          setDraftStatus('idle');
        }
      } catch { setDraftStatus('idle'); }
    }, 600);
    return () => window.clearTimeout(id);
  }, [form, amenities, mr, step, resumePrompt]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('*').eq('is_active', true).order('name');
      if (error) throw error;
      return data;
    },
  });

  // Live area suggestions derived from existing shops, replacing the
  // previous hardcoded ward/street list. Submitters in any area get
  // matching autocomplete, which keeps area names consistent across
  // listings (fewer typo-variants for admins to clean up later).
  const { data: areaOptions = [] } = useQuery<string[]>({
    queryKey: ['shop-areas-distinct'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shops')
        .select('area')
        .not('area', 'is', null)
        .limit(1000);
      if (error) throw error;
      const seen = new Set<string>();
      (data as any[]).forEach((r) => { const a = (r.area as string)?.trim(); if (a) seen.add(a); });
      return Array.from(seen).sort((a, b) => a.localeCompare(b));
    },
    staleTime: 5 * 60 * 1000,
  });

  // Prefill submitter name + phone from the signed-in user's profile (only when the
  // user hasn't typed anything yet — never overwrite manual edits).
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('full_name, phone')
        .eq('id', user.id)
        .maybeSingle();
      if (cancelled || !data) return;
      setForm((f) => ({
        ...f,
        submitter_name: f.submitter_name || data.full_name || (user.user_metadata?.full_name as string) || '',
        phone: f.phone || data.phone || '',
      }));
    })();
    return () => { cancelled = true; };
  }, [user]);

  const set = (key: string, val: string) => setForm((f) => ({ ...f, [key]: val }));

  /* ── Dev autofill ───────────────────────────────────────────── */
  const handleDevFill = () => {
    setForm({
      name: DUMMY_SHOP_DATA.name,
      phone: DUMMY_SHOP_DATA.phone,
      whatsapp: DUMMY_SHOP_DATA.whatsapp,
      address: DUMMY_SHOP_DATA.address,
      area: DUMMY_SHOP_DATA.area,
      sub_area: DUMMY_SHOP_DATA.sub_area,
      description: DUMMY_SHOP_DATA.description,
      keywords: DUMMY_SHOP_DATA.keywords,
      category_text: DUMMY_SHOP_DATA.category_text,
      opening_time: DUMMY_SHOP_DATA.opening_time,
      closing_time: DUMMY_SHOP_DATA.closing_time,
      submitter_name: DUMMY_SHOP_DATA.submitter_name,
      latitude: DUMMY_SHOP_DATA.latitude,
      longitude: DUMMY_SHOP_DATA.longitude,
    });
    setTruthConfirmed(true);
    setErrors({});
  };

  /* ── Validation (zod — runtime + client-side) ─────────────── */
  const buildPayload = () => ({ ...form, truthConfirmed });
  const validate = (): boolean => {
    const result = requestListingSchema.safeParse(buildPayload());
    if (result.success) { setErrors({}); return true; }
    const errs: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = (issue.path[0] as string) ?? 'form';
      const mappedKey = key === 'truthConfirmed' ? 'truth' : key;
      if (!errs[mappedKey]) errs[mappedKey] = issue.message;
    }
    setErrors(errs);
    return false;
  };

  /** Live, per-field zod validation (called on blur). */
  const validateField = (key: keyof typeof form) => {
    const result = requestListingSchema.safeParse(buildPayload());
    if (result.success) { setErrors((e) => ({ ...e, [key]: '' })); return; }
    const issue = result.error.issues.find((i) => i.path[0] === key);
    setErrors((e) => ({ ...e, [key]: issue ? issue.message : '' }));
  };

  /* ── Image crop handler ──────────────────────────────────────── */
  const handleCropComplete = (blob: Blob, previewDataUrl: string) => {
    setCroppedBlob(blob);
    setCropPreview(previewDataUrl);
    setImageUrl(''); // will upload on submit
  };

  const handleCropClear = () => {
    setCroppedBlob(null);
    setCropPreview('');
    setImageUrl('');
  };

  /* ── Upload helper (called at submit time) ───────────────────── */
  const uploadCroppedBlob = async (): Promise<string> => {
    if (!croppedBlob) return imageUrl;
    setUploading(true);
    const compressed = await compressImage(croppedBlob as unknown as File);
    try {
      const { publicUrl } = await uploadShopImage(compressed, form.name || 'shop', { prefix: 'request' });
      setUploading(false);
      return publicUrl;
    } catch {
      setUploading(false);
      toast.error(t('request.toast.imageUploadFailed'));
      return '';
    }
  };

  /* ── Location ───────────────────────────────────────────────── */
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setGpsMessage(t('request.gps.unsupported'));
      return;
    }
    setLocating(true);
    setGpsMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set('latitude', pos.coords.latitude.toFixed(6));
        set('longitude', pos.coords.longitude.toFixed(6));
        setLocating(false); setErrors((e) => ({ ...e, location: '' }));
        toast.success(t('request.toast.locationCaptured'));
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsMessage(t('request.gps.denied'));
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsMessage(t('request.gps.unavailable'));
        } else {
          setGpsMessage(t('request.gps.failed'));
        }
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleMapPick = (c: Coords) => {
    set('latitude', c.lat.toFixed(6));
    set('longitude', c.lng.toFixed(6));
    setErrors((e) => ({ ...e, location: '' }));
  };

  const clearLocation = () => {
    // Invalidate cached reverse-geocode for the previously pinned spot so the
    // next pick (even on the same coords) re-fetches a fresh address.
    if (form.latitude && form.longitude) {
      const lat = parseFloat(form.latitude);
      const lng = parseFloat(form.longitude);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) clearGeocodeCacheNear(lat, lng);
    }
    set('latitude', ''); set('longitude', '');
    setGeocoding(false);
    setErrors((e) => ({ ...e, location: '', latitude: '', longitude: '' }));
  };

  /* ── Reverse geocode result from Google (via LocationMapPicker) ── */
  const handleGeocode = ({ address, area }: { address: string; area: string }) => {
    setForm((f) => ({
      ...f,
      address: f.address.trim() ? f.address : (address || ''),
      area: f.area.trim() ? f.area : (area || ''),
    }));
    setGeocoding(false);
  };





  /* ── Submit ─────────────────────────────────────────────────── */
  const submitRequest = async (finalImageUrl: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: inserted, error } = await (supabase.from('shop_requests') as any).insert({
      name: form.name.trim(),
      phone: normalizePhone(form.phone),
      whatsapp: form.whatsapp.trim() ? normalizeWhatsApp(form.whatsapp) : null,
      address: form.address.trim() || null,
      area: form.area.trim() ? normalizeArea(form.area) : null,
      sub_area: form.sub_area.trim() || null,
      description: form.description.trim() || null,
      keywords: form.keywords.trim() || null,
      category_text: form.category_text.trim() || null,
      opening_time: form.opening_time || null,
      closing_time: form.closing_time || null,
      image_url: finalImageUrl || null,
      submitter_name: form.submitter_name.trim() || null,
      status: 'pending',
      latitude: form.latitude ? parseFloat(form.latitude) : null,
      longitude: form.longitude ? parseFloat(form.longitude) : null,
      maps_link: null,
      amenities: amenities,
      submitter_user_id: user?.id ?? null,
    }).select('id').single();
    setSaving(false);
    if (error) { toast.error(t('request.toast.submitFailed')); return; }
    setSubmittedId(inserted?.id ?? null);
    setDone(true);
    // Clear the saved draft now that the request is in the database.
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (!checkCooldown('shop-request-submit', 3000)) {
      toast.error(t('rate.tooFast'));
      return;
    }
    setSaving(true);
    let finalImageUrl = '';
    try {
      finalImageUrl = await uploadCroppedBlob();
    } catch {
      finalImageUrl = '';
    }
    // If the user attached a photo but upload failed, ask explicitly:
    // retry the upload, or submit without the photo. Never silently drop it.
    if (croppedBlob && !finalImageUrl) {
      setSaving(false);
      toast.error(t('request.imageUploadFailed'), {
        description: t('request.imageUploadFailedDesc'),
        duration: 10000,
        action: { label: t('request.imageRetry'), onClick: () => handleSubmit(e) },
        cancel: {
          label: t('request.imageSubmitAnyway'),
          onClick: async () => {
            setSaving(true);
            await submitRequest('');
          },
        },
      });
      return;
    }
    await submitRequest(finalImageUrl);
  };

  /* Completion progress: required fields weigh more than bonus ones.
     Declared before any early return so hook order stays stable across
     renders (moving to the success screen must not skip this hook). */
  const completion = useMemo(() => {
    const required = ['name', 'phone', 'address', 'area'] as const;
    const bonus = ['latitude', 'description', 'category_text', 'opening_time'] as const;
    const reqFilled = required.filter((k) => form[k as keyof typeof form]?.toString().trim()).length;
    const bonusFilled = bonus.filter((k) => form[k as keyof typeof form]?.toString().trim()).length
      + (croppedBlob || imageUrl ? 1 : 0)
      + (amenities.length > 0 ? 1 : 0);
    const pct = Math.round((reqFilled / required.length) * 70 + (bonusFilled / (bonus.length + 2)) * 30);
    return Math.min(100, pct);
  }, [form, croppedBlob, imageUrl, amenities]);

  /* ── Success screen ─────────────────────────────────────────── */
  if (done) {
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4">

        <div className="bg-card rounded-2xl border border-border w-full max-w-sm shadow-2xl p-8 text-center">
          <CheckCircle2 className="w-14 h-14 mx-auto mb-4" style={{ color: 'hsl(var(--success))' }} />
          <h2 className="text-xl font-bold text-foreground mb-2">{t('request.submitted')}</h2>
          <p className="text-sm text-muted-foreground mb-1">
            {t('request.receivedDesc')}
          </p>
          <p className="text-sm text-muted-foreground mb-4">
            {t('request.reviewDesc')}
          </p>
          {user ? (
            <>
              <div className="mb-4 rounded-xl px-3 py-2.5 text-left text-xs leading-relaxed"
                style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                <p className="font-semibold text-foreground mb-0.5">{t('request.trackTitle')}</p>
                <p className="text-muted-foreground">{t('request.trackDesc')}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { onClose(); navigate('/my-shop'); }}
                  className="py-3 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:bg-primary/90 transition-colors">
                  {t('request.track')}
                </button>
                <button onClick={onClose}
                  className="py-3 border border-border rounded-xl font-semibold text-sm hover:bg-muted transition-colors">
                  {t('request.done')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mb-4 rounded-xl px-3 py-2.5 text-left text-xs leading-relaxed"
                style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                <p className="font-semibold text-foreground mb-0.5">{t('request.trackSignUp.title')}</p>
                <p className="text-muted-foreground">{t('request.trackSignUp.desc')}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { onClose(); navigate('/auth?next=/my-shop'); }}
                  className="py-3 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:bg-primary/90 transition-colors flex items-center justify-center gap-1.5">
                  <LogIn className="w-4 h-4" /> {t('request.signUp')}
                </button>
                <button onClick={onClose}
                  className="py-3 border border-border rounded-xl font-semibold text-sm hover:bg-muted transition-colors">
                  {t('request.done')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const hasCoords = !!(form.latitude && form.longitude);

  /* ── Per-step validation (runs the global zod schema and surfaces only
     the issues whose field belongs to the current step). The truth checkbox
     only matters on the final review step. */
  const stepFieldMap: Record<number, string[]> = {
    1: ['name', 'phone', 'whatsapp'],
    2: ['address', 'area', 'sub_area', 'latitude', 'longitude'],
    3: ['opening_time', 'closing_time', 'category_text', 'description', 'keywords', 'submitter_name'],
    4: [],
  };
  const validateStep = (n: number): boolean => {
    const result = requestListingSchema.safeParse(buildPayload());
    if (result.success) { setErrors({}); return true; }
    const fields = stepFieldMap[n] ?? [];
    const fieldErrors: Record<string, string> = {};
    let invalid = false;
    for (const issue of result.error.issues) {
      const key = issue.path[0] as string;
      if (fields.includes(key)) {
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
        invalid = true;
      }
    }
    setErrors((e) => ({ ...e, ...fieldErrors }));
    return !invalid;
  };

  const goNext = () => {
    if (!validateStep(step)) {
      toast.error(t('claim.phoneInvalid') /* generic fallback */, { id: 'wizard-step' });
      return;
    }
    if (step < TOTAL_STEPS) setStep(step + 1);
  };
  const goBack = () => { if (step > 1) setStep(step - 1); };

  /* completion computed above (before early returns) to keep hook order stable */


  /* ── Resume-draft prompt ─────────────────────────────────────── */
  if (resumePrompt) {
    return (
      <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center px-4">
        <div className="bg-card rounded-2xl border border-border w-full max-w-sm shadow-2xl p-6 text-center">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl flex items-center justify-center"
               style={{ background: 'hsl(var(--primary) / 0.1)' }}>
            <RotateCcw className="w-6 h-6" style={{ color: 'hsl(var(--primary))' }} />
          </div>
          <h2 className="text-lg font-bold text-foreground mb-1.5">{t('request.wizard.resumeTitle')}</h2>
          <p className="text-sm text-muted-foreground mb-5">{t('request.wizard.resumeDesc')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={discardDraft}
              className="py-2.5 rounded-xl border border-border font-semibold text-sm text-muted-foreground hover:bg-muted transition-colors">
              {t('request.wizard.resumeNo')}
            </button>
            <button onClick={restoreDraft}
              className="py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:bg-primary/90 transition-colors">
              {t('request.wizard.resumeYes')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const encouragement =
    step === TOTAL_STEPS ? t('request.wizard.encourage.final') :
    step >= 2 ? t('request.wizard.encourage.great') :
    t('request.wizard.encourage.almost');

  /* ── Wizard ─────────────────────────────────────────────────── */
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center sm:px-4 sm:py-6">
      <div className="bg-card border border-border w-full max-w-xl sm:rounded-2xl rounded-t-3xl shadow-2xl flex flex-col max-h-[96vh] sm:max-h-[92vh]">
        {/* Sticky header with progress */}
        <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-border bg-card sm:rounded-t-2xl rounded-t-3xl">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                   style={{ background: 'hsl(var(--primary) / 0.12)' }}>
                <Store className="w-4.5 h-4.5" style={{ color: 'hsl(var(--primary))' }} />
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-base sm:text-lg text-foreground leading-tight truncate">
                  {t('request.modalTitle')}
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                  <span>{t('request.wizard.stepOf', { current: String(step), total: String(TOTAL_STEPS) })}</span>
                  <span className="opacity-50">·</span>
                  <span className="font-medium" style={{ color: 'hsl(var(--primary))' }}>
                    {t('request.wizard.completion', { percent: String(completion) })}
                  </span>
                </p>
              </div>
            </div>
            <button onClick={onClose} aria-label={t('claim.closeAria')}
              className="p-1.5 hover:bg-muted rounded-lg transition-colors shrink-0">
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Progress bar — segmented per step + animated fill */}
          <div className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => {
              const idx = i + 1;
              const reached = idx <= step;
              return (
                <div key={i} className="flex-1 h-1.5 rounded-full overflow-hidden bg-muted">
                  <div className="h-full transition-all duration-500 ease-out"
                       style={{
                         width: reached ? '100%' : '0%',
                         background: idx === step
                           ? 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))'
                           : 'hsl(var(--primary))',
                       }} />
                </div>
              );
            })}
          </div>

          {/* Draft status pill */}
          <div className="mt-2 flex items-center justify-between text-[10.5px]">
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              {draftStatus === 'saving' && (<><Loader2 className="w-3 h-3 animate-spin" /> {t('request.wizard.draftSaving')}</>)}
              {draftStatus === 'saved'  && (<><Check className="w-3 h-3" style={{ color: 'hsl(var(--success))' }} /> {t('request.wizard.draftSaved')}</>)}
              {draftStatus === 'idle'   && <span className="opacity-0">·</span>}
            </span>
            {draftStatus === 'saved' && (
              <button type="button" onClick={() => { discardDraft(); toast.message(t('request.wizard.draftDiscarded')); }}
                className="font-medium text-muted-foreground hover:text-destructive transition-colors">
                {t('request.wizard.draftDiscard')}
              </button>
            )}
          </div>
        </div>

        {/* Scrollable step body */}
        <div className="overflow-y-auto px-5 sm:px-6 py-5 flex-1">
          {/* Step heading + encouragement */}
          <div className="mb-5">
            <h3 className="text-base sm:text-lg font-bold text-foreground leading-snug">
              {t(`request.wizard.step${step}.title`)}
            </h3>
            <p className="text-xs sm:text-[13px] text-muted-foreground mt-1 leading-relaxed">
              {t(`request.wizard.step${step}.subtitle`)}
            </p>
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                 style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}>
              <Sparkles className="w-3 h-3" /> {encouragement}
            </div>
          </div>

          {DEV_AUTOFILL && step === 1 && (
            <button type="button" onClick={handleDevFill}
              className="w-full mb-4 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-bold border border-dashed border-secondary text-secondary bg-secondary/10 hover:bg-secondary/20 transition-colors">
              <FlaskConical className="w-3.5 h-3.5" /> {t('request.devAutofill')}
            </button>
          )}

          {step === 1 && !user && (
            <div className="px-3.5 py-2.5 rounded-xl text-[11.5px] mb-4 flex items-start gap-2 leading-snug"
                 style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.18)' }}>
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'hsl(var(--primary))' }} />
              <span className="text-muted-foreground">
                {t('request.freeListing')} ·{' '}
                <button type="button" onClick={() => { onClose(); navigate('/auth?next=' + encodeURIComponent('/?list-shop=1')); }}
                  className="font-semibold text-primary hover:underline">{t('request.signInLink')}</button>{' '}
                {t('request.signInToTrackInline')}
              </span>
            </div>
          )}

          {/* ── Step 1: Basics ──────────────────────────────── */}
          {step === 1 && (
            <div className="space-y-4">
              <Field label={t('request.field.shopNameRequired')}>
                <input value={form.name} onChange={(e) => { set('name', e.target.value); clearErr('name'); }}
                  onBlur={() => validateField('name')}
                  className={inputCls + (errors.name ? ' border-destructive' : '')} placeholder={t('request.placeholder.shopName')} maxLength={120} />
                {errors.name && <Err msg={errors.name} />}
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t('request.field.phoneRequired')}>
                  <input value={form.phone} onChange={(e) => { set('phone', e.target.value); clearErr('phone'); }}
                    onBlur={() => validateField('phone')}
                    className={inputCls + (errors.phone ? ' border-destructive' : '')} placeholder={t('request.placeholder.phone')} inputMode="numeric" maxLength={13} />
                  {errors.phone && <Err msg={errors.phone} />}
                </Field>
                <Field label={t('request.field.whatsappOptional')}>
                  <input value={form.whatsapp} onChange={(e) => { set('whatsapp', e.target.value); clearErr('whatsapp'); }}
                    onBlur={() => validateField('whatsapp')}
                    className={inputCls + (errors.whatsapp ? ' border-destructive' : '')} placeholder={t('request.placeholder.phone')} inputMode="numeric" maxLength={13} />
                  {errors.whatsapp && <Err msg={errors.whatsapp} />}
                </Field>
              </div>
            </div>
          )}

          {/* ── Step 2: Location ────────────────────────────── */}
          {step === 2 && (
            <div className="space-y-4">
              <Field label={t('request.field.addressRequired')}>
                <input value={form.address} onChange={(e) => { set('address', e.target.value); clearErr('address'); }}
                  onBlur={() => validateField('address')}
                  className={inputCls + (errors.address ? ' border-destructive' : '')} placeholder={t('request.placeholder.address')} maxLength={250} />
                {errors.address && <Err msg={errors.address} />}
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t('request.field.areaRequired')}>
                  <input value={form.area} onChange={(e) => { set('area', e.target.value); clearErr('area'); }}
                    onBlur={() => validateField('area')}
                    className={inputCls + (errors.area ? ' border-destructive' : '')} placeholder={t('request.placeholder.area')}
                    list="req-common-areas" maxLength={100} />
                  <datalist id="req-common-areas">
                    {areaOptions.map((v) => <option key={v} value={v} />)}
                  </datalist>
                  {errors.area && <Err msg={errors.area} />}
                </Field>
                <Field label={t('request.field.subAreaOptional')}>
                  <input value={form.sub_area} onChange={(e) => set('sub_area', e.target.value)}
                    className={inputCls} placeholder={t('request.placeholder.subArea')} maxLength={100} />
                </Field>
              </div>

              <div className="rounded-xl border border-border overflow-hidden"
                   style={{ background: 'hsl(var(--muted) / 0.4)' }}>
                <div className="flex items-center gap-1.5 px-4 pt-3 pb-2">
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  <p className="text-xs font-semibold text-foreground">{t('request.locationTitle')}</p>
                  <span className="ml-auto text-[10px] uppercase tracking-wider font-bold text-muted-foreground">{t('request.wizard.skip').replace(' for now','')}</span>
                </div>
                <div className="px-4 pb-4 space-y-2.5">
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{t('request.locationHint')}</p>
                  <LocationMapPicker
                    value={hasCoords ? { lat: parseFloat(form.latitude), lng: parseFloat(form.longitude) } : null}
                    onChange={(c) => { setGeocoding(true); handleMapPick(c); }}
                    onGeocode={handleGeocode}
                    initialCenter={mapInitialCenter ?? MUKTAINAGAR_CENTER}
                    height={200}
                  />
                  {hasCoords ? (
                    <div className="px-3 py-2 rounded-lg flex items-center justify-between gap-2"
                         style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                      <span className="text-[11px] font-mono text-foreground truncate inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />{form.latitude}, {form.longitude}
                        {geocoding && <span className="ml-1 text-muted-foreground">· {t('request.location.fetchingAddress')}</span>}
                      </span>
                      <button type="button" onClick={clearLocation} className="shrink-0 text-xs text-destructive font-semibold hover:opacity-70">{t('request.location.clear')}</button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground italic">{t('request.noLocationYet')}</p>
                  )}
                  {gpsMessage && (
                    <div className="px-3 py-2 rounded-lg text-[11px] leading-relaxed"
                         style={{ background: 'hsl(var(--destructive) / 0.08)', border: '1px solid hsl(var(--destructive) / 0.25)', color: 'hsl(var(--destructive))' }}>
                      {gpsMessage}
                    </div>
                  )}
                  <button type="button" onClick={handleGetLocation} disabled={locating}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 border border-border bg-background hover:bg-muted">
                    {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5 text-primary" />}
                    {locating ? t('request.gettingGps') : t('request.useGps')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── Step 3: Details (all optional) ──────────────── */}
          {step === 3 && (
            <div className="space-y-4">
              <Field label={t('request.field.categoryOptional')}>
                {categories.length > 0 ? (
                  <select value={form.category_text} onChange={(e) => set('category_text', e.target.value)} className={inputCls + ' cursor-pointer'}>
                    <option value="">{t('request.categoryPlaceholder')}</option>
                    {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                ) : (
                  <input value={form.category_text} onChange={(e) => set('category_text', e.target.value)}
                    className={inputCls} placeholder={t('request.placeholder.category')} maxLength={80} />
                )}
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TimePickerField label={t('request.field.openingTime')} optional value={form.opening_time} onChange={(v) => { set('opening_time', v); clearErr('closing_time'); }} />
                <TimePickerField label={t('request.field.closingTime')} optional value={form.closing_time} onChange={(v) => { set('closing_time', v); clearErr('closing_time'); }} error={errors.closing_time} />
              </div>
              <Field label={t('request.field.descriptionOptional')}>
                <textarea value={form.description} onChange={(e) => set('description', e.target.value)}
                  className={inputCls + ' min-h-[72px] resize-y'} placeholder={t('request.placeholder.description')} maxLength={500} />
              </Field>
              <Field label={t('request.field.keywordsOptional')}>
                <input value={form.keywords} onChange={(e) => set('keywords', e.target.value)}
                  className={inputCls} placeholder={t('request.placeholder.keywords')} maxLength={200} />
                <p className="text-[11px] text-muted-foreground mt-1">{t('request.field.keywordsHint')}</p>
              </Field>
              <Field label={t('request.field.amenitiesOptional')}>
                <AmenitiesPicker value={amenities} onChange={setAmenities} />
              </Field>
              <Field label={t('request.field.photoOptional')}>
                <ImageCropPicker
                  previewUrl={imageUrl || undefined}
                  onCropComplete={handleCropComplete}
                  onClear={handleCropClear}
                  uploading={uploading}
                  maxMB={5}
                />
                {cropPreview && !imageUrl && (
                  <img src={cropPreview} alt="Cropped preview" className="mt-2 w-full object-cover rounded-xl border border-border" style={{ aspectRatio: '16 / 9' }} />
                )}
              </Field>
              {!user && (
                <Field label={t('request.submitterNameLabel')}>
                  <input value={form.submitter_name} onChange={(e) => set('submitter_name', e.target.value)}
                    className={inputCls} placeholder={t('request.followUpPlaceholder')} maxLength={80} />
                </Field>
              )}
              {/* Marathi collapsible — only shown to Marathi-locale users. */}
              {locale === 'mr' && (
                <div className="border border-border rounded-xl">
                  <button type="button" onClick={() => setShowMr((v) => !v)}
                    className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold text-foreground hover:bg-muted/40 transition-colors rounded-xl">
                    <span className="flex items-center gap-2">{t('request.mrCollapsible')}</span>
                    <span className={cn('text-xs text-muted-foreground font-normal transition-transform', showMr && 'rotate-180')}>▼</span>
                  </button>
                  {showMr && (
                    <div className="px-4 pb-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[11px] text-muted-foreground leading-snug flex-1">{t('request.mrHint')}</p>
                        <TranslateAllButton
                          pairs={[
                            { source: form.name, value: mr.name, onChange: (v) => setMr((m) => ({ ...m, name: v })) },
                            { source: form.area, value: mr.area, onChange: (v) => setMr((m) => ({ ...m, area: v })) },
                            { source: form.sub_area, value: mr.sub_area, onChange: (v) => setMr((m) => ({ ...m, sub_area: v })) },
                            { source: form.address, value: mr.address, onChange: (v) => setMr((m) => ({ ...m, address: v })) },
                            { source: form.description, value: mr.description, onChange: (v) => setMr((m) => ({ ...m, description: v })) },
                            { source: form.keywords, value: mr.keywords, onChange: (v) => setMr((m) => ({ ...m, keywords: v })) },
                          ]}
                        />
                      </div>
                      <MarathiMirrorField label="Shop name (मराठी)" value={mr.name}
                        onChange={(v) => setMr((m) => ({ ...m, name: v }))} maxLength={120} />
                      <div className="grid grid-cols-2 gap-3">
                        <MarathiMirrorField label="Area (परिसर)" value={mr.area}
                          onChange={(v) => setMr((m) => ({ ...m, area: v }))} maxLength={80} />
                        <MarathiMirrorField label="Sub-area (उप-परिसर)" value={mr.sub_area}
                          onChange={(v) => setMr((m) => ({ ...m, sub_area: v }))} maxLength={80} />
                      </div>
                      <MarathiMirrorField label="Address (पत्ता)" value={mr.address}
                        onChange={(v) => setMr((m) => ({ ...m, address: v }))} maxLength={200} />
                      <MarathiMirrorField label="Description (वर्णन)" value={mr.description}
                        onChange={(v) => setMr((m) => ({ ...m, description: v }))} textarea rows={3} maxLength={500} />
                      <MarathiMirrorField label="Keywords (कीवर्ड)" value={mr.keywords}
                        onChange={(v) => setMr((m) => ({ ...m, keywords: v }))} maxLength={200} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Step 4: Review ──────────────────────────────── */}
          {step === 4 && (
            <div className="space-y-3">
              <ReviewCard title={t('request.wizard.reviewSection.basics')} icon={<Phone className="w-3.5 h-3.5" />} onEdit={() => setStep(1)} editLabel={t('request.wizard.reviewEdit')}>
                <ReviewRow label={t('request.field.name')} value={form.name} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.phone')} value={form.phone} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.whatsapp')} value={form.whatsapp} empty={t('request.wizard.reviewEmpty')} />
              </ReviewCard>
              <ReviewCard title={t('request.wizard.reviewSection.location')} icon={<MapPin className="w-3.5 h-3.5" />} onEdit={() => setStep(2)} editLabel={t('request.wizard.reviewEdit')}>
                <ReviewRow label={t('request.field.address')} value={form.address} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.area')} value={form.area} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.subArea')} value={form.sub_area} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label="GPS" value={hasCoords ? `${form.latitude}, ${form.longitude}` : ''} empty={t('request.wizard.reviewEmpty')} mono />
              </ReviewCard>
              <ReviewCard title={t('request.wizard.reviewSection.details')} icon={<Tag className="w-3.5 h-3.5" />} onEdit={() => setStep(3)} editLabel={t('request.wizard.reviewEdit')}>
                <ReviewRow label={t('request.field.category')} value={form.category_text} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.openingTime')} value={form.opening_time ? formatTime(form.opening_time) : ''} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.closingTime')} value={form.closing_time ? formatTime(form.closing_time) : ''} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.description')} value={form.description} empty={t('request.wizard.reviewEmpty')} multiline />
                <ReviewRow label={t('request.field.amenities')} value={amenities.join(', ')} empty={t('request.wizard.reviewEmpty')} />
                <ReviewRow label={t('request.field.image')} value={(croppedBlob || imageUrl) ? '✓' : ''} empty={t('request.wizard.reviewEmpty')} />
              </ReviewCard>

              <div className={cn('rounded-xl border p-4 space-y-2 transition-colors',
                errors.truth ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/30')}>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={truthConfirmed}
                    onChange={(e) => { setTruthConfirmed(e.target.checked); clearErr('truth'); }}
                    className="mt-0.5 w-4 h-4 accent-primary shrink-0" />
                  <span className="text-sm font-medium text-foreground leading-snug">
                    {t('request.truthConfirm')}
                  </span>
                </label>
                <div className="flex items-start gap-2 ml-7 text-[11px] leading-relaxed text-muted-foreground">
                  <ShieldCheck className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>{t('request.truthWarning')}</span>
                </div>
                {errors.truth && <p className="ml-7 text-xs text-destructive font-semibold">{errors.truth}</p>}
              </div>
            </div>
          )}
        </div>

        {/* Sticky footer — Back / Next or Submit */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-border bg-card sm:rounded-b-2xl flex items-center gap-2.5">
          {step > 1 ? (
            <button type="button" onClick={goBack}
              className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted transition-colors">
              <ArrowLeft className="w-4 h-4" /> {t('request.wizard.back')}
            </button>
          ) : (
            <button type="button" onClick={onClose}
              className="px-4 py-3 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              {t('request.cancel')}
            </button>
          )}
          {step < TOTAL_STEPS ? (
            <button type="button" onClick={goNext}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all">
              {step === TOTAL_STEPS - 1 ? t('request.wizard.review') : t('request.wizard.next')}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button type="button" onClick={(e) => handleSubmit(e as unknown as React.FormEvent)} disabled={saving || uploading}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-60">
              {saving || uploading
                ? <><Loader2 className="w-4 h-4 animate-spin" />{uploading ? t('request.uploading') : t('request.submitting')}</>
                : <><Send className="w-4 h-4" /> {t('request.submitButton')}</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  function clearErr(key: string) { setErrors((e) => ({ ...e, [key]: '' })); }
}

function SectionDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</span>
      <div className="flex-1 h-px bg-border" />
    </div>
  );
}

function Err({ msg }: { msg: string }) {
  return <p className="text-xs text-destructive mt-1">{msg}</p>;
}

function ReviewCard({
  title, icon, onEdit, editLabel, children,
}: { title: string; icon: React.ReactNode; onEdit: () => void; editLabel: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-muted/30 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/60 bg-background/40">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
          <span className="text-primary">{icon}</span>
          {title}
        </div>
        <button type="button" onClick={onEdit}
          className="text-[11px] font-semibold text-primary hover:underline">
          {editLabel}
        </button>
      </div>
      <div className="px-4 py-2.5 space-y-1.5">{children}</div>
    </div>
  );
}

function ReviewRow({
  label, value, empty, mono, multiline,
}: { label: string; value?: string; empty: string; mono?: boolean; multiline?: boolean }) {
  const hasValue = !!value?.trim();
  return (
    <div className={`flex ${multiline ? 'flex-col gap-0.5' : 'items-baseline justify-between gap-3'} text-[12.5px]`}>
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`${hasValue ? 'text-foreground font-medium' : 'text-muted-foreground italic opacity-60'} ${mono ? 'font-mono text-[11.5px]' : ''} ${multiline ? '' : 'text-right truncate max-w-[60%]'}`}>
        {hasValue ? value : empty}
      </span>
    </div>
  );
}
