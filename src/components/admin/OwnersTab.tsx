import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Check, X, UserCog, Search, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type Section = 'pending' | 'assign' | 'owners';

export function OwnersTab() {
  const [section, setSection] = useState<Section>('pending');

  return (
    <div>
      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        <SubBtn active={section==='pending'} onClick={() => setSection('pending')}>Pending Claims</SubBtn>
        <SubBtn active={section==='assign'}  onClick={() => setSection('assign')}>Direct Assign</SubBtn>
        <SubBtn active={section==='owners'}  onClick={() => setSection('owners')}>Current Owners</SubBtn>
      </div>
      {section === 'pending' && <PendingClaims />}
      {section === 'assign'  && <DirectAssign  />}
      {section === 'owners'  && <CurrentOwners />}
    </div>
  );
}

function SubBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
        active ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground'
      }`}
    >{children}</button>
  );
}

/* ─── Pending Claims ──────────────────────────────────────────────── */
function PendingClaims() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-claims-pending'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shop_claims')
        .select('id, shop_id, user_id, contact_phone, note, status, created_at, shops(name, phone)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = data || [];
      const userIds = Array.from(new Set(rows.map((r: any) => r.user_id)));
      let profilesById: Record<string, { full_name: string | null }> = {};
      if (userIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds);
        (profs || []).forEach((p: any) => { profilesById[p.id] = p; });
      }
      return rows.map((r: any) => ({ ...r, profiles: profilesById[r.user_id] || null }));
    },
  });
  const [busy, setBusy] = useState<string | null>(null);

  async function approve(id: string) {
    setBusy(id);
    const { error } = await supabase.rpc('approve_shop_claim' as any, { _claim_id: id });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Claim approved — shopkeeper assigned.');
    qc.invalidateQueries({ queryKey: ['admin-claims-pending'] });
    qc.invalidateQueries({ queryKey: ['admin-owners'] });
    qc.invalidateQueries({ queryKey: ['admin-claims-count'] });
  }

  async function reject(id: string) {
    // Set busy BEFORE opening the prompt so a second click on the same row
    // (while the modal is open) is ignored — prevents double-reject races.
    if (busy === id) return;
    setBusy(id);
    const notes = window.prompt('Reason for rejection (optional):') ?? '';
    const { error } = await supabase.rpc('reject_shop_claim' as any, { _claim_id: id, _notes: notes || null });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success('Claim rejected.');
    qc.invalidateQueries({ queryKey: ['admin-claims-pending'] });
    qc.invalidateQueries({ queryKey: ['admin-claims-count'] });
  }

  if (isLoading) return <div className="text-center py-8 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline" /></div>;
  if (!data?.length) return <Empty>No pending claims.</Empty>;

  return (
    <div className="space-y-2">
      {data.map((c: any) => (
        <div key={c.id} className="bg-card rounded-xl border border-border p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm text-foreground truncate">{c.shops?.name ?? '—'}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Claimant: <span className="text-foreground">{c.profiles?.full_name || c.user_id.slice(0,8)}</span> · Phone: <span className="text-foreground">{c.contact_phone || '—'}</span>
              </p>
              {c.shops?.phone && (
                <p className="text-[11px] mt-0.5">
                  Shop phone on record: <span className={c.shops.phone.replace(/\D/g,'').endsWith(c.contact_phone?.replace(/\D/g,'').slice(-10) || 'XXX') ? 'text-success font-semibold' : 'text-muted-foreground'}>{c.shops.phone}</span>
                </p>
              )}
              {c.note && <p className="text-xs text-foreground mt-1.5 italic">"{c.note}"</p>}
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              <button onClick={() => approve(c.id)} disabled={busy===c.id}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-success/15 text-success text-xs font-bold disabled:opacity-50">
                <Check className="w-3.5 h-3.5" /> Approve
              </button>
              <button onClick={() => reject(c.id)} disabled={busy===c.id}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-bold disabled:opacity-50">
                <X className="w-3.5 h-3.5" /> Reject
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── Direct Assign ───────────────────────────────────────────────── */
function DirectAssign() {
  const qc = useQueryClient();
  const [shopQ, setShopQ] = useState('');
  const [userQ, setUserQ] = useState('');
  const [shopId, setShopId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: shops } = useQuery({
    queryKey: ['admin-shop-search', shopQ],
    enabled: shopQ.length >= 2,
    queryFn: async () => {
      const { data } = await supabase.from('shops').select('id, name, area').ilike('name', `%${shopQ}%`).limit(8);
      return data || [];
    },
  });

  const { data: users } = useQuery({
    queryKey: ['admin-user-search', userQ],
    enabled: userQ.length >= 2,
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, phone').or(`full_name.ilike.%${userQ}%,phone.ilike.%${userQ}%`).limit(8);
      return data || [];
    },
  });

  async function assign() {
    if (!shopId || !userId) return;
    setBusy(true);
    const { error } = await supabase.rpc('assign_shop_owner' as any, { _shop_id: shopId, _user_id: userId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Shop assigned to user.');
    setShopId(null); setUserId(null); setShopQ(''); setUserQ('');
    qc.invalidateQueries({ queryKey: ['admin-owners'] });
  }

  return (
    <div className="space-y-4">
      <div className="bg-card rounded-xl border border-border p-3">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">1. Pick shop</p>
        {shopId ? (
          <div className="flex items-center justify-between bg-muted rounded-lg px-3 py-2">
            <span className="text-sm font-semibold text-foreground">
              {shops?.find((s: any) => s.id === shopId)?.name ?? shopId}
            </span>
            <button onClick={() => setShopId(null)} className="text-xs text-muted-foreground">Change</button>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={shopQ} onChange={(e) => setShopQ(e.target.value)} placeholder="Search shop name…"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-input bg-background text-sm" />
            </div>
            {shops && shops.length > 0 && (
              <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">
                {shops.map((s: any) => (
                  <button key={s.id} onClick={() => setShopId(s.id)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted text-sm">
                    <span className="font-semibold text-foreground">{s.name}</span>
                    <span className="text-muted-foreground"> · {s.area ?? '—'}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="bg-card rounded-xl border border-border p-3">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">2. Pick user</p>
        {userId ? (
          <div className="flex items-center justify-between bg-muted rounded-lg px-3 py-2">
            <span className="text-sm font-semibold text-foreground">
              {users?.find((u: any) => u.id === userId)?.full_name ?? userId.slice(0,8)}
            </span>
            <button onClick={() => setUserId(null)} className="text-xs text-muted-foreground">Change</button>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={userQ} onChange={(e) => setUserQ(e.target.value)} placeholder="Search by name or phone…"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-input bg-background text-sm" />
            </div>
            {users && users.length > 0 && (
              <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">
                {users.map((u: any) => (
                  <button key={u.id} onClick={() => setUserId(u.id)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted text-sm">
                    <span className="font-semibold text-foreground">{u.full_name || '(no name)'}</span>
                    <span className="text-muted-foreground"> · {u.phone || '—'}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-2">
              User must sign up at least once before they appear here.
            </p>
          </>
        )}
      </div>

      <button onClick={assign} disabled={!shopId || !userId || busy}
        className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
        Assign Shop to User
      </button>
    </div>
  );
}

/* ─── Current Owners ──────────────────────────────────────────────── */
function CurrentOwners() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-owners'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shop_owners')
        .select('id, shop_id, user_id, assigned_at, shops(name, area)')
        .order('assigned_at', { ascending: false });
      if (error) throw error;
      const rows = data || [];
      const userIds = Array.from(new Set(rows.map((r: any) => r.user_id)));
      let profilesById: Record<string, { full_name: string | null; phone: string | null }> = {};
      if (userIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, full_name, phone')
          .in('id', userIds);
        (profs || []).forEach((p: any) => { profilesById[p.id] = p; });
      }
      return rows.map((r: any) => ({ ...r, profiles: profilesById[r.user_id] || null }));
    },
  });

  async function revoke(shopId: string, userId: string) {
    if (!window.confirm('Revoke ownership? The user will lose edit access to this shop.')) return;
    const { error } = await supabase.rpc('revoke_shop_owner' as any, { _shop_id: shopId, _user_id: userId });
    if (error) { toast.error(error.message); return; }
    toast.success('Ownership revoked.');
    qc.invalidateQueries({ queryKey: ['admin-owners'] });
  }

  if (isLoading) return <div className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin inline" /></div>;
  if (!data?.length) return <Empty>No shopkeepers assigned yet.</Empty>;

  return (
    <div className="space-y-2">
      {data.map((o: any) => (
        <div key={o.id} className="bg-card rounded-xl border border-border p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold text-sm text-foreground truncate">{o.shops?.name ?? '—'}</p>
            <p className="text-xs text-muted-foreground truncate">
              Owner: <span className="text-foreground">{o.profiles?.full_name || o.user_id.slice(0,8)}</span>
              {o.profiles?.phone && <> · {o.profiles.phone}</>}
            </p>
          </div>
          <button onClick={() => revoke(o.shop_id, o.user_id)}
            className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-bold">
            <Trash2 className="w-3.5 h-3.5" /> Revoke
          </button>
        </div>
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-center py-12 text-sm text-muted-foreground">
      <UserCog className="w-8 h-8 mx-auto mb-2 opacity-40" />
      {children}
    </div>
  );
}
