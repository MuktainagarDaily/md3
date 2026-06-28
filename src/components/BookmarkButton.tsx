import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { haptic } from '@/lib/uxUtils';
import { toast } from 'sonner';
import { useT } from '@/i18n';

interface Props {
  shopId: string;
  className?: string;
}

export function BookmarkButton({ shopId, className }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const { t } = useT();

  const { data: isSaved } = useQuery({
    queryKey: ['bookmark', shopId, user?.id],
    enabled: !!shopId && !!user?.id,
    queryFn: async () => {
      const { count } = await supabase
        .from('shop_bookmarks' as any)
        .select('id', { count: 'exact', head: true })
        .eq('shop_id', shopId)
        .eq('user_id', user!.id);
      return (count ?? 0) > 0;
    },
  });

  const toggle = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('not-signed-in');
      if (isSaved) {
        const { error } = await supabase
          .from('shop_bookmarks' as any)
          .delete()
          .eq('shop_id', shopId)
          .eq('user_id', user.id);
        if (error) throw error;
        return false;
      } else {
        const { error } = await supabase
          .from('shop_bookmarks' as any)
          .insert({ shop_id: shopId, user_id: user.id } as any);
        if (error) throw error;
        return true;
      }
    },
    // Optimistic UI: flip the local cache immediately so the icon updates
    // on tap (mobile networks can take 300–800 ms to round-trip). Roll back
    // on error.
    onMutate: async () => {
      const key = ['bookmark', shopId, user?.id];
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<boolean>(key);
      qc.setQueryData(key, !prev);
      return { prev };
    },
    onError: (e: any, _vars, ctx) => {
      if (ctx?.prev !== undefined) {
        qc.setQueryData(['bookmark', shopId, user?.id], ctx.prev);
      }
      if (e?.message !== 'not-signed-in') toast.error(t('bookmark.error'));
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['saved-shops', user?.id] });
      toast.success(saved ? t('bookmark.saved') : t('bookmark.removed'));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['bookmark', shopId, user?.id] });
    },
  });

  const onClick = () => {
    haptic('press');
    if (!user) {
      const next = `/auth?next=${encodeURIComponent(location.pathname + location.search)}`;
      navigate(next);
      return;
    }
    toggle.mutate();
  };

  return (
    <button
      onClick={onClick}
      aria-label={isSaved ? 'Remove from saved' : 'Save shop'}
      title={isSaved ? 'Remove from saved' : 'Save shop'}
      className={
        className ??
        'p-1.5 hover:bg-primary-foreground/10 rounded-lg transition-colors shrink-0 active:scale-95'
      }
    >
      <Bookmark
        className="w-5 h-5"
        fill={isSaved ? 'currentColor' : 'none'}
      />
    </button>
  );
}
