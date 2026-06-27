import { useState } from 'react';
import { PageSeo } from '@/components/seo/PageSeo';

import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { MapPin, Home, LogOut, Store, Tag, BarChart2, Inbox, Wrench, MoreVertical, Download, Upload, Languages, Megaphone, Bus } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

import { ShopsTab } from '@/components/admin/ShopsTab';
import { CategoriesTab } from '@/components/admin/CategoriesTab';
import { AnalyticsTab } from '@/components/admin/AnalyticsTab';
import { DataQualityTab } from '@/components/admin/DataQualityTab';
import { InboxTab } from '@/components/admin/InboxTab';
import { AdvertisementsTab } from '@/components/admin/AdvertisementsTab';
import { BusTimetableTab } from '@/components/admin/BusTimetableTab';
import { ShopModal } from '@/components/admin/ShopModal';
import { CategoryModal } from '@/components/admin/CategoryModal';
import { CsvImportModal } from '@/components/admin/CsvImportModal';
import { SpeedShopModal } from '@/components/admin/SpeedShopModal';
import { MasterExportModal } from '@/components/admin/MasterExportModal';
import { MasterImportModal } from '@/components/admin/MasterImportModal';
import { MarathiBackfillModal } from '@/components/admin/MarathiBackfillModal';

type Tab = 'shops' | 'categories' | 'analytics' | 'inbox' | 'quality' | 'ads' | 'bus';
const INBOX_BRANCH_KEY = 'admin-inbox-branch';

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('shops');
  const [shopForm, setShopForm] = useState<any>(null);
  const [categoryForm, setCategoryForm] = useState<any>(null);
  const [showImport, setShowImport] = useState(false);
  const [showSpeedForm, setShowSpeedForm] = useState(false);
  const [showMasterExport, setShowMasterExport] = useState(false);
  const [showMasterImport, setShowMasterImport] = useState(false);
  const [showMrBackfill, setShowMrBackfill] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const handleSignOut = async () => {
    await signOut();
    navigate('/admin/login');
  };

  const { data: stats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const [{ count: total }, { count: active }, { count: cats }, { count: verified }, { count: pending }, { count: claims }] =
        await Promise.all([
          supabase.from('shops').select('id', { count: 'exact', head: true }),
          supabase.from('shops').select('id', { count: 'exact', head: true }).eq('is_active', true),
          supabase.from('categories').select('id', { count: 'exact', head: true }).eq('is_active', true),
          supabase.from('shops').select('id', { count: 'exact', head: true }).eq('is_verified', true),
          supabase.from('shop_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
          supabase.from('shop_claims').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        ]);
      return { total: total ?? 0, active: active ?? 0, cats: cats ?? 0, verified: verified ?? 0, pending: pending ?? 0, claims: claims ?? 0 };
    },
    staleTime: 30_000, // P1: stop refetching on every tab switch
  });

  return (
    <div className="min-h-screen bg-muted">
      <PageSeo title="Admin — Muktainagar Daily" path="/admin" noindex />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between gap-2 shadow-md">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-5 h-5 shrink-0" />
          <span className="font-bold text-base sm:text-lg truncate">Muktainagar Admin</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {/* Desktop actions */}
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

          {/* Mobile overflow */}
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

      <div className="max-w-5xl mx-auto px-4 py-4">
        {/* Stats Bar */}
        {stats && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3 mb-5">
            <StatCard label="Total" value={stats.total} icon="🏪" onClick={() => setTab('shops')} />
            <StatCard label="Active" value={stats.active} icon="✅" onClick={() => setTab('shops')} />
            <StatCard label="Verified" value={stats.verified} icon="🛡️" onClick={() => setTab('shops')} />
            <StatCard label="Categories" value={stats.cats} icon="🏷️" onClick={() => setTab('categories')} />
            <StatCard
              label="Requests" value={stats.pending} icon="📬"
              highlight={stats.pending > 0}
              onClick={() => { sessionStorage.setItem(INBOX_BRANCH_KEY, 'requests'); setTab('inbox'); }}
            />
            <StatCard
              label="Claims" value={stats.claims} icon="🔑"
              highlight={stats.claims > 0}
              onClick={() => { sessionStorage.setItem(INBOX_BRANCH_KEY, 'claims'); setTab('inbox'); }}
            />
          </div>
        )}

        {/* Master Export — full backup of all app data in one CSV */}
        <div className="mb-4 rounded-xl border bg-gradient-to-r from-primary/5 via-background to-secondary/10 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground leading-tight">Master Export / Import</div>
              <div className="text-[11px] text-muted-foreground leading-snug truncate">
                Backup or restore shops, categories, requests, claims & images
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMasterImport(true)}
              className="px-3 py-2 rounded-lg border bg-background text-foreground text-xs font-semibold hover:bg-muted active:scale-95 transition flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Import
            </button>
            <button
              type="button"
              onClick={() => setShowMasterExport(true)}
              className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 active:scale-95 transition flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          </div>
        </div>

        {/* Marathi translation backfill */}
        <div className="mb-4 rounded-xl border bg-gradient-to-r from-secondary/10 via-background to-primary/5 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center shrink-0" style={{ color: 'hsl(var(--secondary))' }}>
              <Languages className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground leading-tight">Marathi translations</div>
              <div className="text-[11px] text-muted-foreground leading-snug truncate">
                Auto-fill missing Marathi names for shops & categories
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowMrBackfill(true)}
            className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 active:scale-95 transition flex items-center gap-1.5 shrink-0"
          >
            <Languages className="w-3.5 h-3.5" /> Backfill
          </button>
        </div>



        {/* Tabs */}
        <div className="sticky top-[56px] z-20 -mx-4 px-4 py-2 bg-muted/95 backdrop-blur supports-[backdrop-filter]:bg-muted/80 mb-3 flex gap-2 overflow-x-auto scrollbar-none">
          <TabButton active={tab === 'shops'} onClick={() => setTab('shops')} icon={<Store className="w-4 h-4" />} label="Shops" />
          <TabButton active={tab === 'categories'} onClick={() => setTab('categories')} icon={<Tag className="w-4 h-4" />} label="Categories" />
          <TabButton active={tab === 'analytics'} onClick={() => setTab('analytics')} icon={<BarChart2 className="w-4 h-4" />} label="Analytics" />
          <TabButton
            active={tab === 'inbox'}
            onClick={() => setTab('inbox')}
            icon={<Inbox className="w-4 h-4" />}
            label="Inbox"
            badge={(stats?.pending ?? 0) + (stats?.claims ?? 0)}
          />
          <TabButton
            active={tab === 'quality'}
            onClick={() => setTab('quality')}
            icon={<Wrench className="w-4 h-4" />}
            label={<><span className="hidden sm:inline">Data Quality</span><span className="sm:hidden">Quality</span></>}
          />
          <TabButton
            active={tab === 'ads'}
            onClick={() => setTab('ads')}
            icon={<Megaphone className="w-4 h-4" />}
            label="Ads"
          />
          <TabButton
            active={tab === 'bus'}
            onClick={() => setTab('bus')}
            icon={<Bus className="w-4 h-4" />}
            label="Bus"
          />
        </div>

        {tab === 'shops' && (
          <ShopsTab onEdit={(shop) => setShopForm(shop)} onImport={() => setShowImport(true)} onSpeedAdd={() => setShowSpeedForm(true)} />
        )}
        {tab === 'categories' && <CategoriesTab onEdit={(cat) => setCategoryForm(cat)} />}
        {tab === 'analytics' && <AnalyticsTab />}
          {tab === 'inbox' && (
          <InboxTab
            pendingRequests={stats?.pending ?? 0}
            pendingClaims={stats?.claims ?? 0}
            onShopCreated={() => {
              qc.invalidateQueries({ queryKey: ['admin-shops'] });
              qc.invalidateQueries({ queryKey: ['admin-stats'] });
            }}
          />
        )}
        {tab === 'quality' && <DataQualityTab onEditShop={(shop) => setShopForm(shop)} />}
        {tab === 'ads' && <AdvertisementsTab />}
        {tab === 'bus' && <BusTimetableTab />}
      </div>

      {shopForm !== null && (
        <ShopModal
          shop={shopForm}
          onClose={() => setShopForm(null)}
          onSaved={() => {
            setShopForm(null);
            qc.invalidateQueries({ queryKey: ['admin-shops'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
          }}
        />
      )}

      {categoryForm !== null && (
        <CategoryModal
          category={categoryForm}
          onClose={() => setCategoryForm(null)}
          onSaved={() => {
            setCategoryForm(null);
            qc.invalidateQueries({ queryKey: ['admin-categories'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
          }}
        />
      )}

      {showImport && (
        <CsvImportModal
          onClose={() => setShowImport(false)}
          onDone={() => {
            setShowImport(false);
            qc.invalidateQueries({ queryKey: ['admin-shops'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
            qc.invalidateQueries({ queryKey: ['shops'] });
          }}
        />
      )}
      {showSpeedForm && (
        <SpeedShopModal
          onClose={() => setShowSpeedForm(false)}
          onDone={() => {
            setShowSpeedForm(false);
            qc.invalidateQueries({ queryKey: ['admin-shops'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
            qc.invalidateQueries({ queryKey: ['shops'] });
          }}
        />
      )}
      <MasterExportModal open={showMasterExport} onClose={() => setShowMasterExport(false)} />
      {showMasterImport && (
        <MasterImportModal
          onClose={() => setShowMasterImport(false)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ['admin-shops'] });
            qc.invalidateQueries({ queryKey: ['admin-categories'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
            qc.invalidateQueries({ queryKey: ['shops'] });
          }}
        />
      )}
      <MarathiBackfillModal open={showMrBackfill} onClose={() => setShowMrBackfill(false)} />
    </div>
  );
}

function StatCard({ label, value, icon, highlight, onClick }: { label: string; value: number; icon: string; highlight?: boolean; onClick?: () => void }) {
  const Tag: any = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`bg-card rounded-xl border px-2 py-3 text-center transition-all ${
        highlight ? 'border-secondary/60 ring-1 ring-secondary/20' : 'border-border'
      } ${onClick ? 'hover:border-primary/40 hover:shadow-sm active:scale-[0.98] cursor-pointer' : ''}`}
    >
      <div className="text-lg sm:text-xl mb-0.5">{icon}</div>
      <div
        className={`text-base sm:text-xl font-bold leading-tight ${highlight ? '' : 'text-foreground'}`}
        style={highlight ? { color: 'hsl(var(--secondary))' } : undefined}
      >
        {value}
      </div>
      <div className="text-[10px] sm:text-xs text-muted-foreground leading-tight mt-0.5 truncate">{label}</div>
    </Tag>
  );
}

function TabButton({
  active, onClick, icon, label, badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: React.ReactNode;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative shrink-0 flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap ${
        active
          ? 'bg-primary text-primary-foreground shadow-sm'
          : 'bg-card text-muted-foreground hover:text-foreground border border-border'
      }`}
    >
      {icon} {label}
      {badge != null && badge > 0 && (
        <span
          className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] rounded-full text-[10px] font-bold flex items-center justify-center px-1 leading-none"
          style={{ background: 'hsl(var(--secondary))', color: 'hsl(var(--secondary-foreground))' }}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
