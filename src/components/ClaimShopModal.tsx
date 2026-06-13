import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { isValidIndianPhone } from '@/lib/utils';

interface Props {
  shopId: string;
  shopName: string;
  onClose: () => void;
}

/** Modal that lets a logged-in user claim ownership of a shop. */
export function ClaimShopModal({ shopId, shopName, onClose }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Pre-fill phone from profile
  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('phone').eq('id', user.id).maybeSingle()
      .then(({ data }) => { if (data?.phone) setPhone(data.phone); });
  }, [user]);

  // Has the user already submitted a pending claim for this shop?
  const { data: existing } = useQuery({
    queryKey: ['my-claim', shopId, user?.id],
    enabled: !!user && !!shopId,
    queryFn: async () => {
      const { data } = await supabase
        .from('shop_claims')
        .select('id, status')
        .eq('shop_id', shopId).eq('user_id', user!.id)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      return data;
    },
  });

  if (!user) {
    return (
      <Backdrop onClose={onClose}>
        <div className="bg-card rounded-2xl max-w-sm w-full p-5">
          <h3 className="font-bold text-lg mb-2 text-foreground">Sign in to claim</h3>
          <p className="text-sm text-muted-foreground mb-4">
            You need an account to claim <span className="font-semibold">{shopName}</span>.
          </p>
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold">Cancel</button>
            <button
              onClick={() => navigate(`/auth?next=/shop/${shopId}&claim=1`)}
              className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
            >Sign In</button>
          </div>
        </div>
      </Backdrop>
    );
  }

  const phoneDigits = phone.replace(/\D/g, '');
  const valid = isValidIndianPhone(phone);

  async function submit() {
    if (!valid) { toast.error('Enter a valid Indian mobile (10 digits, starts 6–9)'); return; }
    setSubmitting(true);
    const { error } = await supabase.from('shop_claims').insert({
      shop_id: shopId,
      user_id: user!.id,
      contact_phone: phoneDigits,
      note: note.trim() || null,
      status: 'pending',
    });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Claim submitted — admin will review.');
    qc.invalidateQueries({ queryKey: ['my-claim', shopId] });
    onClose();
  }

  return (
    <Backdrop onClose={onClose}>
      <div className="bg-card rounded-2xl max-w-sm w-full p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground leading-tight">Claim this shop</h3>
              <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">{shopName}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-muted">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {existing?.status === 'pending' ? (
          <div className="rounded-xl bg-muted/60 border border-border p-3 text-sm text-foreground">
            You already have a pending claim for this shop. Please wait for admin review.
          </div>
        ) : existing?.status === 'approved' ? (
          <div className="rounded-xl bg-success/10 border border-success/30 p-3 text-sm text-foreground">
            Your claim was approved — manage it from <span className="font-semibold">My Shop</span>.
          </div>
        ) : (
          <>
            <label className="block mb-3">
              <span className="block text-xs font-semibold text-foreground mb-1">Your phone (10 digits) *</span>
              <input
                type="tel" inputMode="numeric" value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <span className="text-[11px] text-muted-foreground mt-1 block">
                Should match the shop's listed phone for fastest approval.
              </span>
            </label>
            <label className="block mb-4">
              <span className="block text-xs font-semibold text-foreground mb-1">Note to admin (optional)</span>
              <textarea
                value={note} onChange={(e) => setNote(e.target.value)}
                rows={3} maxLength={300}
                placeholder="e.g. I am the owner since 2020…"
                className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              />
            </label>
            <div className="flex gap-2">
              <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold">Cancel</button>
              <button
                onClick={submit} disabled={submitting || !valid}
                className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Claim
              </button>
            </div>
          </>
        )}
      </div>
    </Backdrop>
  );
}

function Backdrop({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {children}
    </div>
  );
}
