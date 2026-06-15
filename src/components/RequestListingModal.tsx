import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Loader2, CheckCircle2, Store, MapPin, Navigation, Send, FlaskConical, ShieldCheck, LogIn } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { formatTime, normalizePhone } from '@/lib/shopUtils';
import { compressImage } from '@/lib/imageUtils';
import { TimePickerField } from '@/components/shared/TimePickerField';
import { ImageCropPicker } from '@/components/shared/ImageCropPicker';
import { AmenitiesPicker } from '@/components/shared/AmenitiesPicker';
import { LocationMapPicker, MUKTAINAGAR_CENTER, type Coords } from '@/components/shared/LocationMapPicker';
import { MarathiMirrorField } from '@/components/shared/MarathiMirrorField';
import { TranslateAllButton } from '@/components/shared/TranslateAllButton';
import { DEV_AUTOFILL, DUMMY_SHOP_DATA } from '@/lib/devHelpers';
import { uploadShopImage } from '@/lib/storageNaming';
import { isValidIndianPhone, inputCls } from '@/lib/utils';
import { normalizeWhatsApp } from '@/components/admin/adminHelpers';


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
  const navigate = useNavigate();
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

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('*').eq('is_active', true).order('name');
      if (error) throw error;
      return data;
    },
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

  /* ── Validation ─────────────────────────────────────────────── */
  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Shop name is required';
    if (!form.phone.trim()) {
      errs.phone = 'Phone number is required';
    } else if (!isValidIndianPhone(form.phone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210)';
    }
    if (form.whatsapp.trim() && !isValidIndianPhone(form.whatsapp)) {
      errs.whatsapp = 'Enter a valid 10-digit Indian mobile number';
    }
    if (!form.address.trim()) errs.address = 'Address is required';
    if (!form.area.trim()) errs.area = 'Area / Locality is required';
    if (form.opening_time && form.closing_time) {
      const [oh, om] = form.opening_time.split(':').map(Number);
      const [ch, cm] = form.closing_time.split(':').map(Number);
      if (oh * 60 + om === ch * 60 + cm) {
        errs.closing_time = 'Closing time must differ from opening time';
      }
    }
    if (!truthConfirmed) errs.truth = 'Please confirm the information is accurate';
    setErrors(errs);
    return Object.keys(errs).length === 0;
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
      toast.error('Image upload failed');
      return '';
    }
  };

  /* ── Location ───────────────────────────────────────────────── */
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setGpsMessage('Your browser does not support location access. Tap on the map to set it manually.');
      return;
    }
    setLocating(true);
    setGpsMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set('latitude', pos.coords.latitude.toFixed(6));
        set('longitude', pos.coords.longitude.toFixed(6));
        setLocating(false); setErrors((e) => ({ ...e, location: '' }));
        toast.success('Location captured!');
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsMessage('Location permission denied. Tap on the map to set your shop location manually.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsMessage('GPS unavailable right now. Tap on the map to drop a pin manually.');
        } else {
          setGpsMessage('Could not get your location. Tap on the map to set it manually.');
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
    set('latitude', ''); set('longitude', '');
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
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    let finalImageUrl = '';
    try {
      finalImageUrl = await uploadCroppedBlob();
    } catch {
      finalImageUrl = '';
    }
    // If the user attached a photo but upload failed, bail out instead of
    // silently submitting a listing with no image.
    if (croppedBlob && !finalImageUrl) {
      setSaving(false);
      toast.error('Image upload failed. Please try again or remove the photo.');
      return;
    }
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
    if (error) { toast.error('Submission failed. Please try again.'); return; }
    setSubmittedId(inserted?.id ?? null);
    setDone(true);
  };

  /* ── Success screen ─────────────────────────────────────────── */
  if (done) {
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4">
        <div className="bg-card rounded-2xl border border-border w-full max-w-sm shadow-2xl p-8 text-center">
          <CheckCircle2 className="w-14 h-14 mx-auto mb-4" style={{ color: 'hsl(var(--success))' }} />
          <h2 className="text-xl font-bold text-foreground mb-2">Request Submitted!</h2>
          <p className="text-sm text-muted-foreground mb-1">
            Thank you! Your listing request has been received.
          </p>
          <p className="text-sm text-muted-foreground mb-4">
            Our team will review the details and your shop will appear on Muktainagar Daily once approved — usually within 1–2 business days.
          </p>
          {user ? (
            <>
              <div className="mb-4 rounded-xl px-3 py-2.5 text-left text-xs leading-relaxed"
                style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                <p className="font-semibold text-foreground mb-0.5">Track this request</p>
                <p className="text-muted-foreground">Open <strong>My Shop → My Requests</strong> any time to see its review status.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { onClose(); navigate('/my-shop'); }}
                  className="py-3 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:bg-primary/90 transition-colors">
                  Track
                </button>
                <button onClick={onClose}
                  className="py-3 border border-border rounded-xl font-semibold text-sm hover:bg-muted transition-colors">
                  Done
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mb-4 rounded-xl px-3 py-2.5 text-left text-xs leading-relaxed"
                style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                <p className="font-semibold text-foreground mb-0.5">Want to track this request?</p>
                <p className="text-muted-foreground">Create a free account with the phone/email used above to see review status in <strong>My Shop</strong>.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { onClose(); navigate('/auth?next=/my-shop'); }}
                  className="py-3 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:bg-primary/90 transition-colors flex items-center justify-center gap-1.5">
                  <LogIn className="w-4 h-4" /> Sign up
                </button>
                <button onClick={onClose}
                  className="py-3 border border-border rounded-xl font-semibold text-sm hover:bg-muted transition-colors">
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const hasCoords = !!(form.latitude && form.longitude);

  /* ── Form ─────────────────────────────────────────────────────── */
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center overflow-y-auto py-4 px-4">
      <div className="bg-card rounded-2xl border border-border w-full max-w-xl shadow-2xl my-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-primary shrink-0" />
            <h2 className="font-bold text-lg text-foreground">List Your Shop</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 hover:bg-muted rounded-lg transition-colors"><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Dev autofill */}
          {DEV_AUTOFILL && (
            <button type="button" onClick={handleDevFill}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-bold border border-dashed border-amber-500 text-amber-700 bg-amber-50 hover:bg-amber-100 transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              [DEV] Auto-fill Test Data
            </button>
          )}

          {/* Info banner */}
          {user ? (
            <div className="px-4 py-3 rounded-xl text-sm flex items-start gap-2.5"
              style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'hsl(var(--primary))' }} />
              <div className="min-w-0">
                <p className="font-semibold text-foreground mb-0.5 leading-tight">
                  Signed in as {user.user_metadata?.full_name || user.email}
                </p>
                <p className="text-muted-foreground text-xs leading-snug">
                  This request will be linked to your account so you can track its review status in <strong>My Shop</strong>.
                </p>
              </div>
            </div>
          ) : (
            <div className="px-4 py-3 rounded-xl text-sm flex items-start gap-2.5"
              style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground mb-0.5">Free listing, reviewed by our team</p>
                <p className="text-muted-foreground text-xs">
                  Fill in your shop details. We review and publish within 1–2 business days.
                  <button type="button" onClick={() => { onClose(); navigate('/auth?next=' + encodeURIComponent('/?list-shop=1')); }}
                    className="ml-1 font-semibold text-primary hover:underline">Sign in</button>
                  {' '}to track its status.
                </p>
              </div>
            </div>
          )}

          {/* ── Section: Shop Info ─────────────────────────────── */}
          <SectionDivider label="Shop Info" />

          <Field label="Shop Name *">
            <input value={form.name} onChange={(e) => { set('name', e.target.value); clearErr('name'); }}
              className={inputCls + (errors.name ? ' border-destructive' : '')} placeholder="e.g. Sharma General Store" maxLength={120} />
            {errors.name && <Err msg={errors.name} />}
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Phone Number *">
              <input value={form.phone} onChange={(e) => { set('phone', e.target.value); clearErr('phone'); }}
                className={inputCls + (errors.phone ? ' border-destructive' : '')} placeholder="e.g. 9876543210" inputMode="numeric" maxLength={13} />
              {errors.phone && <Err msg={errors.phone} />}
            </Field>
            <Field label="WhatsApp (optional)">
              <input value={form.whatsapp} onChange={(e) => { set('whatsapp', e.target.value); clearErr('whatsapp'); }}
                className={inputCls + (errors.whatsapp ? ' border-destructive' : '')} placeholder="e.g. 9876543210" inputMode="numeric" maxLength={13} />
              {errors.whatsapp && <Err msg={errors.whatsapp} />}
            </Field>
          </div>

          <Field label="Address (Street / Landmark) *">
            <input value={form.address} onChange={(e) => { set('address', e.target.value); clearErr('address'); }}
              className={inputCls + (errors.address ? ' border-destructive' : '')} placeholder="e.g. Near Bus Stand, Station Road" maxLength={250} />
            {errors.address && <Err msg={errors.address} />}
          </Field>

          <Field label="Area / Locality *">
            <input value={form.area} onChange={(e) => { set('area', e.target.value); clearErr('area'); }}
              className={inputCls + (errors.area ? ' border-destructive' : '')} placeholder="e.g. Main Road, Muktainagar"
              list="req-common-areas" maxLength={100} />
            <datalist id="req-common-areas">
              {['Main Road','Station Road','Bus Stand Area','Market Area','Ward 1','Ward 2','Ward 3','Ward 4','Ward 5'].map((v) => <option key={v} value={v} />)}
            </datalist>
            {errors.area && <Err msg={errors.area} />}
          </Field>

          <Field label="Sub Area / Landmark (optional)">
            <input value={form.sub_area} onChange={(e) => set('sub_area', e.target.value)}
              className={inputCls} placeholder="e.g. Near Police Station, Opp. Bank" maxLength={100} />
          </Field>

          <Field label="Description (optional)">
            <textarea value={form.description} onChange={(e) => set('description', e.target.value)}
              className={inputCls + ' min-h-[72px] resize-y'} placeholder="What does your shop sell? Any special services?"
              maxLength={500} />
          </Field>

          <Field label="Keywords (optional)">
            <input value={form.keywords} onChange={(e) => set('keywords', e.target.value)}
              className={inputCls} placeholder="e.g. grocery, medicines, electronics" maxLength={200} />
            <p className="text-[11px] text-muted-foreground mt-1">Separate keywords with commas</p>
          </Field>

          <Field label="Amenities (optional)">
            <AmenitiesPicker value={amenities} onChange={setAmenities} />
          </Field>

          {/* Marathi mirror — auto-translates from each English field via MyMemory.
              Phase 1: collected in UI for the user to review. Persistence to
              shop_requests / shop_translations lands once the backend wireup
              ships. */}
          <div className="border border-border rounded-xl">
            <button
              type="button"
              onClick={() => setShowMr((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold text-foreground hover:bg-muted/40 transition-colors rounded-xl"
            >
              <span className="flex items-center gap-2">🌐 मराठी अनुवाद (Marathi version — optional)</span>
              <span className="text-xs text-muted-foreground font-normal">{showMr ? '▲' : '▼'}</span>
            </button>
            {showMr && (
              <div className="px-4 pb-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground leading-snug flex-1">
                    Tap <strong>Translate to Marathi</strong> once to auto-fill every empty Marathi field from your English values. Shared cache — repeat phrases are free. Edit freely.
                  </p>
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

          {/* ── Section: Location ─────────────────────────────── */}
          <SectionDivider label="Location" />

          <div className={`rounded-xl border ${errors.location ? 'border-destructive' : 'border-border'}`}
            style={{ background: 'hsl(var(--muted) / 0.5)' }}>
            <div className="flex items-center gap-1.5 px-4 pt-3 pb-2">
              <MapPin className={`w-3.5 h-3.5 shrink-0 ${errors.location ? 'text-destructive' : 'text-primary'}`} />
              <p className={`text-xs font-semibold ${errors.location ? 'text-destructive' : 'text-foreground'}`}>Shop Location</p>
            </div>
            <div className="px-4 pb-4 space-y-2.5">
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Tap on the map to drop a pin at your shop. Drag the pin to fine-tune, or use the GPS button.
              </p>
              <LocationMapPicker
                value={hasCoords ? { lat: parseFloat(form.latitude), lng: parseFloat(form.longitude) } : null}
                onChange={(c) => { setGeocoding(true); handleMapPick(c); }}
                onGeocode={handleGeocode}
                initialCenter={mapInitialCenter ?? MUKTAINAGAR_CENTER}
                height={220}
              />
              {hasCoords ? (
                <div className="px-3 py-2 rounded-lg flex items-center justify-between gap-2"
                  style={{ background: 'hsl(var(--primary) / 0.08)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                  <span className="text-[11px] font-mono text-foreground truncate">
                    📍 {form.latitude}, {form.longitude}
                    {geocoding && <span className="ml-1 text-muted-foreground not-italic">· fetching address…</span>}
                  </span>
                  <button type="button" onClick={clearLocation} className="shrink-0 text-xs text-destructive font-semibold hover:opacity-70">Clear</button>
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground italic">No location picked yet.</p>
              )}
              {gpsMessage && (
                <div className="px-3 py-2 rounded-lg text-[11px] leading-relaxed"
                  style={{ background: 'hsl(var(--destructive) / 0.08)', border: '1px solid hsl(var(--destructive) / 0.25)', color: 'hsl(var(--destructive))' }}>
                  {gpsMessage}
                </div>
              )}
              <button type="button" onClick={handleGetLocation} disabled={locating}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 border border-border"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--foreground))' }}>
                {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5 text-primary" />}
                {locating ? 'Getting GPS location…' : 'Use my GPS location'}
              </button>
            </div>
          </div>
          {errors.location && <p className="text-xs text-destructive mt-1 flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" />{errors.location}</p>}


          {/* ── Section: Schedule ─────────────────────────────── */}
          <SectionDivider label="Schedule" />

          <Field label="Category (optional)">
            {categories.length > 0 ? (
              <select value={form.category_text} onChange={(e) => set('category_text', e.target.value)} className={inputCls + ' cursor-pointer'}>
                <option value="">Select a category…</option>
                {categories.map((c) => <option key={c.id} value={c.name}>{c.icon} {c.name}</option>)}
              </select>
            ) : (
              <input value={form.category_text} onChange={(e) => set('category_text', e.target.value)}
                className={inputCls} placeholder="e.g. Grocery, Medical, Electronics" maxLength={80} />
            )}
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TimePickerField label="Opening Time" optional value={form.opening_time} onChange={(v) => { set('opening_time', v); clearErr('closing_time'); }} />
            <TimePickerField label="Closing Time" optional value={form.closing_time} onChange={(v) => { set('closing_time', v); clearErr('closing_time'); }} error={errors.closing_time} />
          </div>

          {/* ── Section: Photo & Contact ─────────────────────── */}
          <SectionDivider label="Photo & Contact" />

          <Field label="Shop Photo (optional, max 5 MB)">
            <ImageCropPicker
              previewUrl={imageUrl || (cropPreview ? undefined : undefined)}
              onCropComplete={handleCropComplete}
              onClear={handleCropClear}
              uploading={uploading}
              maxMB={5}
            />
            {cropPreview && !imageUrl && (
              <img src={cropPreview} alt="Cropped preview" className="mt-2 w-full object-cover rounded-xl border border-border" style={{ aspectRatio: '16 / 9' }} />
            )}
          </Field>

          <Field label="Your Name (optional)">
            <input value={form.submitter_name} onChange={(e) => set('submitter_name', e.target.value)}
              className={inputCls} placeholder="So we can follow up if needed" maxLength={80} />
          </Field>

          {/* ── Truth confirmation ───────────────────────────── */}
          <div className={`rounded-xl border p-4 space-y-2 ${errors.truth ? 'border-destructive bg-destructive/5' : 'border-border bg-muted/30'}`}>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={truthConfirmed} onChange={(e) => { setTruthConfirmed(e.target.checked); clearErr('truth'); }}
                className="mt-0.5 w-4 h-4 accent-primary shrink-0" />
              <span className="text-sm font-medium text-foreground leading-snug">
                I confirm that all the information provided above is accurate and true to the best of my knowledge.
              </span>
            </label>
            <div className="flex items-start gap-2 ml-7 text-[11px] leading-relaxed text-destructive font-medium">
              <span className="shrink-0 mt-0.5">⚠️</span>
              <span>Official staff or employees may contact you to verify this listing before it is published.</span>
            </div>
            {errors.truth && <p className="ml-7 text-xs text-destructive font-semibold">{errors.truth}</p>}
          </div>

          {/* ── Submit ──────────────────────────────────────── */}
          <div className="flex flex-col gap-3 pt-2 pb-safe">
            <button type="submit" disabled={saving || uploading}
              className="w-full py-3.5 bg-primary text-primary-foreground rounded-xl font-bold text-base shadow-lg hover:bg-primary/90 transition-all disabled:opacity-60 flex items-center justify-center gap-2">
              {saving || uploading ? <><Loader2 className="w-4 h-4 animate-spin" />{uploading ? 'Uploading photo…' : 'Submitting…'}</> : <><Send className="w-4 h-4" /> Submit Request</>}
            </button>
            <button type="button" onClick={onClose}
              className="w-full py-2.5 rounded-xl font-semibold text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              Cancel
            </button>
          </div>
        </form>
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
