import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Bus, Plus, Pencil, Trash2, Eye, EyeOff, MapPin, Phone } from 'lucide-react';
import { ConfirmTapButton } from './_shared/ConfirmTapButton';
import { EmptyState } from './_shared/EmptyState';
import { MarathiMirrorField } from '@/components/shared/MarathiMirrorField';
import { useToast } from '@/hooks/use-toast';

interface Row {
  id: string;
  destination: string;
  destination_mr: string | null;
  departure_times: string[];
  notes: string | null;
  sort_order: number;
  is_active: boolean;
}

const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

function parseTimes(raw: string): { ok: string[]; bad: string[] } {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      // Accept "9:00" -> "09:00"
      const m = s.match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return s;
      return `${m[1].padStart(2, '0')}:${m[2]}`;
    });
  const ok: string[] = [];
  const bad: string[] = [];
  for (const tk of tokens) (TIME_RE.test(tk) ? ok : bad).push(tk);
  // de-dup + sort
  const dedup = Array.from(new Set(ok)).sort();
  return { ok: dedup, bad };
}

export function BusTimetableTab() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['admin-bus-timetable'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bus_timetable')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('destination', { ascending: true });
      if (error) throw error;
      return (data || []) as Row[];
    },
  });

  const total = rows.length;
  const active = useMemo(() => rows.filter((r) => r.is_active).length, [rows]);

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('bus_timetable').delete().eq('id', id);
    if (error) { toast({ title: 'Delete failed', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Row deleted' });
    qc.invalidateQueries({ queryKey: ['admin-bus-timetable'] });
    qc.invalidateQueries({ queryKey: ['bus_timetable_public'] });
  };

  const handleToggleActive = async (row: Row) => {
    const { error } = await supabase
      .from('bus_timetable')
      .update({ is_active: !row.is_active })
      .eq('id', row.id);
    if (error) { toast({ title: 'Update failed', description: error.message, variant: 'destructive' }); return; }
    qc.invalidateQueries({ queryKey: ['admin-bus-timetable'] });
    qc.invalidateQueries({ queryKey: ['bus_timetable_public'] });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Bus className="w-4 h-4 text-primary" /> Bus Timetable
          </h2>
          <p className="text-xs text-muted-foreground">{total} destinations · {active} active</p>
        </div>
        <button
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" /> Add destination
        </button>
      </div>

      <StandInfoEditor />


      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-xl border border-border skeleton-shimmer" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Bus className="w-6 h-6" />}
          title="No bus rows yet"
          hint="Add destinations and their departure times."
          cta={{ label: 'Add destination', onClick: () => setCreating(true) }}
        />
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className={`rounded-xl border p-3 bg-card ${row.is_active ? 'border-border' : 'border-border opacity-60'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 mb-1">
                    <h3 className="font-semibold text-sm text-foreground truncate">{row.destination}</h3>
                    {row.destination_mr && (
                      <span className="text-[11px] text-muted-foreground truncate" lang="mr">{row.destination_mr}</span>
                    )}
                    {!row.is_active && (
                      <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Hidden</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(row.departure_times || []).slice(0, 12).map((t, i) => (
                      <span key={i} className="text-[10px] font-semibold tabular-nums bg-muted text-foreground px-1.5 py-0.5 rounded">{t}</span>
                    ))}
                    {row.departure_times.length > 12 && (
                      <span className="text-[10px] text-muted-foreground">+{row.departure_times.length - 12}</span>
                    )}
                  </div>
                  {row.notes && <p className="text-[11px] text-muted-foreground mt-1">{row.notes}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleToggleActive(row)}
                    title={row.is_active ? 'Hide from public' : 'Show on public'}
                    className="p-2 rounded-md hover:bg-muted text-muted-foreground"
                  >
                    {row.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => setEditing(row)}
                    title="Edit"
                    className="p-2 rounded-md hover:bg-muted text-muted-foreground"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <ConfirmTapButton
                    onConfirm={() => handleDelete(row.id)}
                    title="Delete"
                    className="p-2 rounded-md hover:bg-destructive/10 text-destructive"
                    confirmClassName="p-2 rounded-md bg-destructive text-destructive-foreground text-[11px] font-bold"
                    confirmLabel="Tap again"
                  >
                    <Trash2 className="w-4 h-4" />
                  </ConfirmTapButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(creating || editing) && (
        <BusRowModal
          row={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            qc.invalidateQueries({ queryKey: ['admin-bus-timetable'] });
            qc.invalidateQueries({ queryKey: ['bus_timetable_public'] });
          }}
        />
      )}
    </div>
  );
}

function BusRowModal({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [destination, setDestination] = useState(row?.destination || '');
  const [destinationMr, setDestinationMr] = useState(row?.destination_mr || '');
  const [timesRaw, setTimesRaw] = useState((row?.departure_times || []).join(', '));
  const [notes, setNotes] = useState(row?.notes || '');
  const [sortOrder, setSortOrder] = useState<number>(row?.sort_order ?? 0);
  const [isActive, setIsActive] = useState(row?.is_active ?? true);
  const [saving, setSaving] = useState(false);

  const parsed = useMemo(() => parseTimes(timesRaw), [timesRaw]);

  const handleSave = async () => {
    if (!destination.trim()) {
      toast({ title: 'Destination required', variant: 'destructive' });
      return;
    }
    if (parsed.bad.length) {
      toast({ title: 'Invalid time(s)', description: `Use HH:MM. Bad: ${parsed.bad.join(', ')}`, variant: 'destructive' });
      return;
    }
    setSaving(true);
    const payload: any = {
      destination: destination.trim(),
      destination_mr: destinationMr.trim() || null,
      departure_times: parsed.ok,
      notes: notes.trim() || null,
      sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
      is_active: isActive,
    };
    const q = row
      ? supabase.from('bus_timetable').update(payload).eq('id', row.id)
      : supabase.from('bus_timetable').insert(payload);
    const { error } = await q;
    setSaving(false);
    if (error) { toast({ title: 'Save failed', description: error.message, variant: 'destructive' }); return; }
    toast({ title: row ? 'Updated' : 'Added' });
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-background w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-background border-b border-border px-5 py-3 flex items-center justify-between">
          <h3 className="font-bold text-base">{row ? 'Edit destination' : 'New destination'}</h3>
          <button onClick={onClose} className="text-sm text-muted-foreground hover:text-foreground">Close</button>
        </div>
        <div className="px-5 py-4 space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Destination</label>
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Jalgaon"
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <MarathiMirrorField
            label="Destination (Marathi)"
            value={destinationMr}
            onChange={setDestinationMr}
            placeholder="जळगाव"
          />

          <div>
            <label className="block text-sm font-semibold mb-1.5">Departure times</label>
            <textarea
              value={timesRaw}
              onChange={(e) => setTimesRaw(e.target.value)}
              rows={3}
              placeholder="06:00, 07:15, 09:30 …"
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring font-mono"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              HH:MM (24-hour). Comma, space, or newline separated.
            </p>
            {parsed.ok.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {parsed.ok.map((t, i) => (
                  <span key={i} className="text-[10px] tabular-nums bg-muted text-foreground px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>
            )}
            {parsed.bad.length > 0 && (
              <p className="text-[11px] text-destructive mt-1">Invalid: {parsed.bad.join(', ')}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">Notes <span className="text-muted-foreground font-normal">(optional)</span></label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. via Bhusawal"
              className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Sort order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(parseInt(e.target.value, 10) || 0)}
                className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Visible</label>
              <button
                type="button"
                onClick={() => setIsActive((v) => !v)}
                className={`w-full px-3 py-2.5 rounded-lg border text-sm font-semibold ${
                  isActive ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted text-muted-foreground border-border'
                }`}
              >
                {isActive ? 'Active' : 'Hidden'}
              </button>
            </div>
          </div>
        </div>
        <div className="sticky bottom-0 bg-background border-t border-border px-5 py-3 flex items-center justify-end gap-2">
          <button onClick={onClose} className="px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bus stand info editor — phone, address, and Google Maps URL used by the
// public BusTimetable header (sticky Call + Open on Google Maps buttons).
// Single-row table (bus_stand_info, id=1) seeded via SQL patch.
// ---------------------------------------------------------------------------
function StandInfoEditor() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-bus-stand-info'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bus_stand_info')
        .select('phone, address, maps_url')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      return (data || { phone: '', address: '', maps_url: '' }) as {
        phone: string | null; address: string | null; maps_url: string | null;
      };
    },
  });

  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [mapsUrl, setMapsUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  if (data && !hydrated) {
    setPhone(data.phone || '');
    setAddress(data.address || '');
    setMapsUrl(data.maps_url || '');
    setHydrated(true);
  }

  const handleSave = async () => {
    setSaving(true);
    const payload = {
      id: 1,
      phone: phone.trim() || null,
      address: address.trim() || null,
      maps_url: mapsUrl.trim() || null,
    };
    const { error } = await supabase.from('bus_stand_info').upsert(payload, { onConflict: 'id' });
    setSaving(false);
    if (error) { toast({ title: 'Save failed', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Bus stand info updated' });
    qc.invalidateQueries({ queryKey: ['admin-bus-stand-info'] });
    qc.invalidateQueries({ queryKey: ['bus_stand_info'] });
  };

  return (
    <section className="rounded-xl border border-border bg-card p-3 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-primary" /> Bus stand contact &amp; location
        </h3>
        <p className="text-[11px] text-muted-foreground">
          Powers the sticky Call &amp; “Open on Google Maps” buttons on the public Bus Timetable page.
        </p>
      </div>
      {isLoading ? (
        <div className="h-20 rounded-lg skeleton-shimmer" />
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1 flex items-center gap-1">
              <Phone className="w-3 h-3" /> Phone
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="02583234225"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Google Maps URL</label>
            <input
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="https://maps.google.com/?q=…"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Muktainagar Bus Stand, Jalgaon, Maharashtra 425306"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              If no Maps URL is set, the public page builds one from this address.
            </p>
          </div>
        </div>
      )}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving || isLoading}
          className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save stand info'}
        </button>
      </div>
    </section>
  );
}
