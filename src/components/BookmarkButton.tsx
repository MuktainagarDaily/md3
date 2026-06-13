import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { haptic } from '@/lib/uxUtils';
import { toast } from 'sonner';

interface Props {
  shopId: string;
  className?: string;
}

export function BookmarkButton({ shopId, className }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();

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
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['bookmark', shopId, user?.id] });
      qc.invalidateQueries({ queryKey: ['saved-shops', user?.id] });
      toast.success(saved ? 'Saved to your shops' : 'Removed from saved');
    },
    onError: (e: any) => {
      if (e?.message !== 'not-signed-in') toast.error('Could not update bookmark');
    },
  });

  const onClick = () => {
    haptic('press');
    if (!user) {
      toast.message('Sign in to save shops');
      navigate(`/auth?next=${encodeURIComponent(location.pathname + location.search)}`);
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
