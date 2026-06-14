import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useParams, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useRef, lazy, Suspense } from "react";
import { IN_APP_HISTORY_FLAG } from "@/hooks/useSmartBack";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import Home from "./pages/Home";
import Shops from "./pages/Shops";
import ShopDetail from "./pages/ShopDetail";
import NotFound from "./pages/NotFound";
import { useToast } from "@/hooks/use-toast";

// Code-split routes that are not on the public hot path. The admin subtree,
// auth flows, account pages, and rarely-hit error pages all become their
// own chunks so anonymous visitors don't pay for ~30–60 KB of admin JS.
const AdminLogin        = lazy(() => import("./pages/AdminLogin"));
const AdminDashboard    = lazy(() => import("./pages/AdminDashboard"));
const Auth              = lazy(() => import("./pages/Auth"));
const ResetPassword     = lazy(() => import("./pages/ResetPassword"));
const MyShop            = lazy(() => import("./pages/MyShop"));
const SavedShops        = lazy(() => import("./pages/SavedShops"));
const BadRequest        = lazy(() => import("./pages/BadRequest"));
const Unauthorized      = lazy(() => import("./pages/Unauthorized"));
const Forbidden         = lazy(() => import("./pages/Forbidden"));
const InternalError     = lazy(() => import("./pages/InternalError"));
const BadGateway        = lazy(() => import("./pages/BadGateway"));
const ServiceUnavailable= lazy(() => import("./pages/ServiceUnavailable"));

// Render nothing while the lazy chunk downloads. Each page already shows
// its own skeleton as soon as it mounts, so an extra centered "Loading…"
// here just stacks a second loading state on top of the page skeleton and
// makes navigation feel like it loads twice.
const RouteFallback = () => null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,       // 30s — don't re-fetch if data is fresh
      gcTime: 300_000,         // 5min — keep in cache after unmount
      retry: 1,                // only one retry on failure (helps on slow networks)
      refetchOnWindowFocus: false, // prevent jarring re-fetches when switching tabs
    },
  },
});

function ProtectedRoute({
  children,
  requireRole,
}: {
  children: React.ReactNode;
  requireRole?: 'admin' | 'shopkeeper';
}) {
  const { user, isAdmin, isShopkeeper, loading, rolesLoading } = useAuth();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  const stillLoading = loading || (user && requireRole && rolesLoading);
  const ok =
    !requireRole ||
    (requireRole === 'admin' && isAdmin) ||
    (requireRole === 'shopkeeper' && (isShopkeeper || isAdmin));

  // Fire the toast in an effect — calling toast() during render triggers
  // a React state-update-during-render warning and can loop.
  useEffect(() => {
    if (stillLoading || !user || ok || notifiedRef.current) return;
    notifiedRef.current = true;
    toast({
      title: requireRole === 'admin' ? 'Admin access required' : 'Shop owner access required',
      description: 'You do not have permission to view that page.',
      variant: 'destructive',
    });
  }, [stillLoading, user, ok, requireRole, toast]);

  // Render nothing while auth/role resolves. The protected page mounts
  // immediately after and shows its own skeleton. Showing a centered
  // "Loading..." here makes navigation feel like it loads twice (chunk
  // fallback → this → page skeleton).
  if (stillLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (!ok) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Marks that the user has navigated within the app at least once.
 *  Used by useSmartBack to fall back when there's no in-app history. */
function HistoryTracker() {
  const location = useLocation();
  const isFirst = useRef(true);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const current = location.pathname + location.search;
    if (isFirst.current) {
      isFirst.current = false;
      previous.current = current;
      return;
    }
    // Stash the route we're leaving so useSmartBack can use it as a smarter fallback.
    if (previous.current && previous.current !== current) {
      sessionStorage.setItem('prevInAppRoute', previous.current);
    }
    previous.current = current;
    sessionStorage.setItem(IN_APP_HISTORY_FLAG, '1');
  }, [location.key]);
  return null;
}

function CategoryRedirect() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  useEffect(() => {
    if (!id) { navigate('/shops', { replace: true }); return; }
    supabase.from('categories').select('name').eq('id', id).single().then(
      ({ data }) => {
        if (data?.name) navigate(`/shops?category=${encodeURIComponent(data.name)}`, { replace: true });
        else navigate('/shops', { replace: true });
      },
      () => navigate('/shops', { replace: true }),
    );
  }, [id, navigate]);
  // Render nothing during the brief redirect; Shops mounts immediately
  // after and shows its own skeleton.
  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <HistoryTracker />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/shops" element={<Shops />} />
            <Route path="/category/:id" element={<CategoryRedirect />} />
            <Route path="/shop/:id" element={<ShopDetail />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin" element={<ProtectedRoute requireRole="admin"><AdminDashboard /></ProtectedRoute>} />
            <Route path="/my-shop" element={<ProtectedRoute><MyShop /></ProtectedRoute>} />
            <Route path="/saved-shops" element={<ProtectedRoute><SavedShops /></ProtectedRoute>} />
            <Route path="/error/400" element={<BadRequest />} />
            <Route path="/error/401" element={<Unauthorized />} />
            <Route path="/error/403" element={<Forbidden />} />
            <Route path="/error/500" element={<InternalError />} />
            <Route path="/error/502" element={<BadGateway />} />
            <Route path="/error/503" element={<ServiceUnavailable />} />
            <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
