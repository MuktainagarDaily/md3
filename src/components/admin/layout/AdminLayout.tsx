import { Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Home, LogOut, MoreVertical, ChevronRight } from 'lucide-react';
import { PageSeo } from '@/components/seo/PageSeo';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { AdminSidebar } from './AdminSidebar';
import { findActive } from './adminNav';

export function AdminLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const active = findActive(pathname);

  // Inbox badge — shared across sidebar and breadcrumb pill.
  const { data: inboxStats } = useQuery({
    queryKey: ['admin-inbox-counts'],
    queryFn: async () => {
      const [{ count: pending }, { count: claims }] = await Promise.all([
        supabase.from('shop_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('shop_claims').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
      return { pending: pending ?? 0, claims: claims ?? 0, total: (pending ?? 0) + (claims ?? 0) };
    },
    staleTime: 30_000,
  });

  const handleSignOut = async () => {
    await signOut();
    navigate('/admin/login');
  };

  return (
    <SidebarProvider>
      <PageSeo title="Admin — Muktainagar Daily" path="/admin" noindex />
      <div className="min-h-screen flex w-full bg-muted">
        <AdminSidebar inboxBadge={inboxStats?.total ?? 0} />

        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="sticky top-0 z-30 h-14 bg-primary text-primary-foreground px-2 sm:px-4 flex items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2 min-w-0">
              <SidebarTrigger className="text-primary-foreground hover:bg-primary-foreground/10" />
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm min-w-0">
                <Link to="/admin/overview" className="font-semibold hover:underline shrink-0">Admin</Link>
                {active?.hub && active.hub.key !== 'overview' && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                    <Link to={active.hub.path} className="hover:underline truncate">{active.hub.label}</Link>
                  </>
                )}
                {active?.leaf && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                    <span className="font-semibold truncate">{active.leaf.label}</span>
                  </>
                )}
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => navigate('/')}
                className="hidden sm:flex items-center gap-1.5 bg-primary-foreground/10 hover:bg-primary-foreground/20 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Client Site</span>
              </button>
              <span className="text-xs text-primary-foreground/70 hidden xl:block truncate max-w-[200px]">{user?.email}</span>
              <button
                onClick={handleSignOut}
                className="hidden sm:flex items-center gap-1.5 bg-primary-foreground/10 hover:bg-primary-foreground/20 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    aria-label="Admin menu"
                    className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-primary-foreground/10 hover:bg-primary-foreground/20"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {user?.email && (
                    <>
                      <div className="px-2 py-1.5 text-xs text-muted-foreground truncate">{user.email}</div>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem onClick={() => navigate('/')}>
                    <Home className="w-4 h-4 mr-2" /> Client Site
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                    <LogOut className="w-4 h-4 mr-2" /> Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main className="flex-1 px-4 py-4 max-w-6xl w-full mx-auto">
            <Outlet context={{ inboxStats }} />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
