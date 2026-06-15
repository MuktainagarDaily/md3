import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Bookmark, MapPin, Bell, Settings, HelpCircle, LogOut, LogIn, UserPlus,
  ChevronRight, Sparkles, ShieldCheck, Store, PlusCircle, Languages, ChevronLeft,
  Moon, Info, Trash2, Heart, Briefcase, Wrench, Phone, Newspaper, School,
  Building2, Landmark, Stethoscope, Truck, Search, Users, Award, Coins,
  ClipboardCheck, Zap, MapPinned, Megaphone
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { toast } from 'sonner';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { Switch } from '@/components/ui/switch';

/* ─── Access tier badge ──────────────────────────────────────────────── */
function TierBadge({ tier }: { tier: 'guest' | 'member' | 'admin' }) {
  const map = {
    guest:  { label: 'Guest',  bg: 'hsl(38 95% 52% / 0.15)',  color: 'hsl(30 80% 38%)',  border: 'hsl(38 95% 52% / 0.35)' },
    member: { label: 'Member', bg: 'hsl(214 85% 40% / 0.12)', color: 'hsl(214 85% 36%)', border: 'hsl(214 85% 40% / 0.30)' },
    admin:  { label: 'Admin',  bg: 'hsl(142 72% 38% / 0.12)', color: 'hsl(142 72% 30%)', border: 'hsl(142 72% 38% / 0.30)' },
  };
  const { label, bg, color, border } = map[tier];
  return (
    <span
      className="text-[10px] font-bold px-2 py-0.5 rounded-full border tracking-wider uppercase"
      style={{ background: bg, color, borderColor: border }}
    >
      {label}
    </span>
  );
}

/* ─── Single menu row ────────────────────────────────────────────────── */
interface MenuRowProps {
  icon: React.ReactNode;
  label: string;
  desc?: string;
  soon?: boolean;
  danger?: boolean;
  onClick?: () => void;
  right?: React.ReactNode;
}
function MenuRow({ icon, label, desc, soon, danger, onClick, right }: MenuRowProps) {
  return (
    <button
      onClick={onClick}
      disabled={soon}
      className={`w-full flex items-center gap-3 px-4 py-3 transition-colors rounded-xl group
        ${danger
          ? 'hover:bg-destructive/8 active:bg-destructive/12'
          : 'hover:bg-muted active:bg-muted/80'}
        ${soon ? 'opacity-60 cursor-default' : 'cursor-pointer'}
      `}
    >
      <span
        className={`flex items-center justify-center w-9 h-9 rounded-xl shrink-0 transition-colors
          ${danger
            ? 'bg-destructive/10 text-destructive group-hover:bg-destructive/15'
            : 'bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary'}
        `}
      >
        {icon}
      </span>
      <div className="flex-1 text-left min-w-0">
        <p className={`text-sm font-semibold leading-tight ${danger ? 'text-destructive' : 'text-foreground'}`}>
          {label}
        </p>
        {desc && <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">{desc}</p>}
      </div>
      {right ? (
        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>{right}</div>
      ) : soon ? (
        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border tracking-wider uppercase"
          style={{ background: 'hsl(38 95% 52% / 0.12)', color: 'hsl(30 80% 38%)', borderColor: 'hsl(38 95% 52% / 0.3)' }}>
          Soon
        </span>
      ) : (
        !danger && <ChevronRight className="w-4 h-4 text-muted-foreground/50 shrink-0 group-hover:text-primary/50 transition-colors" />
      )}
    </button>
  );
}

/* ─── Divider ────────────────────────────────────────────────────────── */
function MenuDivider() {
  return <div className="mx-4 my-1 h-px bg-border" />;
}

/* ─── Main component ─────────────────────────────────────────────────── */
export function UserMenuDrawer() {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const { user, isAdmin, isShopkeeper, signOut } = useAuth();
  const navigate = useNavigate();

  const displayName  = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Guest User';
  const displayEmail = user?.email || null;
  const initials     = displayName.slice(0, 2).toUpperCase();
  const tier: 'guest' | 'member' | 'admin' = !user ? 'guest' : isAdmin ? 'admin' : 'member';

  const handleSignOut = async () => {
    setSettingsOpen(false);
    setOpen(false);
    await signOut();
    navigate('/');
  };

  const handleAdminDashboard = () => {
    setOpen(false);
    navigate('/admin');
  };

  const handleClearCache = () => {
    try {
      const keepKeys = ['supabase.auth.token'];
      const saved: Record<string, string> = {};
      keepKeys.forEach(k => { const v = localStorage.getItem(k); if (v) saved[k] = v; });
      // Clear non-auth caches only
      Object.keys(localStorage).forEach(k => {
        if (!k.startsWith('sb-') && !keepKeys.includes(k)) localStorage.removeItem(k);
      });
      sessionStorage.clear();
      toast.success('Cache cleared');
    } catch {
      toast.error('Failed to clear cache');
    }
  };

  return (
    <>
      {/* ── Trigger button ── */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Open user menu"
        className="relative flex items-center justify-center w-9 h-9 rounded-full shrink-0 transition-all active:scale-90 hover:ring-2 hover:ring-primary-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/50"
        style={{ background: 'hsl(var(--primary-foreground) / 0.15)', border: '2px solid hsl(var(--primary-foreground) / 0.25)' }}
      >
        {user ? (
          <span className="text-xs font-bold text-primary-foreground leading-none">{initials}</span>
        ) : (
          <User className="w-4 h-4 text-primary-foreground" />
        )}
        {user && (
          <span
            className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2"
            style={{
              background: 'hsl(var(--success))',
              borderColor: 'hsl(var(--primary))',
            }}
          />
        )}
      </button>

      {/* ── Profile Drawer ── */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-w-lg mx-auto rounded-t-2xl overflow-hidden pb-safe">

          <div
            className="h-2 w-full"
            style={{
              background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--secondary)), hsl(var(--primary)))',
              backgroundSize: '200% 100%',
              animation: 'gradient-shift 3s ease infinite',
            }}
          />

          <DrawerHeader className="sr-only"><DrawerTitle>User Menu</DrawerTitle><DrawerDescription>Account and quick navigation</DrawerDescription></DrawerHeader>

          {/* User identity section */}
          <div className="px-4 pt-4 pb-3">
            <div className="flex items-center gap-3.5">
              <div
                className="relative w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
                style={{
                  background: user
                    ? 'linear-gradient(135deg, hsl(var(--primary)), hsl(214 85% 55%))'
                    : 'linear-gradient(135deg, hsl(var(--muted)), hsl(220 15% 80%))',
                }}
              >
                {user ? (
                  <span className="text-xl font-bold text-primary-foreground">{initials}</span>
                ) : (
                  <User className="w-7 h-7 text-muted-foreground" />
                )}
                {user && (
                  <span
                    className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 flex items-center justify-center"
                    style={{ background: 'hsl(var(--success))', borderColor: 'hsl(var(--card))' }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-base text-foreground leading-tight truncate">{displayName}</p>
                  <TierBadge tier={tier} />
                </div>
                {displayEmail ? (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{displayEmail}</p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-0.5">You're in Guest mode</p>
                )}
              </div>
            </div>

            {!user && (
              <div
                className="mt-3 rounded-xl p-3 flex items-start gap-2.5"
                style={{ background: 'hsl(var(--primary) / 0.07)', border: '1px solid hsl(var(--primary) / 0.15)' }}
              >
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(var(--primary))' }} />
                <div>
                  <p className="text-xs font-semibold text-foreground leading-tight">Sign in for full access</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                    Save shops, get notifications & more
                  </p>
                </div>
              </div>
            )}
          </div>

          <MenuDivider />

          {/* Main menu items */}
          <div className="py-1">
            <MenuRow
              icon={<PlusCircle className="w-4 h-4" />}
              label="List a New Shop"
              desc="Add your business to the directory"
              onClick={() => {
                setOpen(false);
                const openModal = () => {
                  if (user) {
                    if (window.location.pathname !== '/') {
                      sessionStorage.setItem('pendingOpenListShop', '1');
                      navigate('/');
                    } else {
                      window.dispatchEvent(new CustomEvent('open-list-shop-modal'));
                    }
                  } else {
                    sessionStorage.setItem('pendingOpenListShop', '1');
                    navigate('/auth?next=/');
                  }
                };
                window.setTimeout(openModal, 320);
              }}
            />
            <MenuRow
              icon={<Bookmark className="w-4 h-4" />}
              label="Saved Shops"
              desc="Your bookmarked local shops"
              onClick={() => { setOpen(false); navigate(user ? '/saved-shops' : '/auth?next=/saved-shops'); }}
            />
            <MenuRow
              icon={<MapPin className="w-4 h-4" />}
              label="My Area"
              desc="Set your preferred neighbourhood"
              soon
            />
          </div>

          <MenuDivider />

          <div className="py-1">
            <MenuRow
              icon={<Settings className="w-4 h-4" />}
              label="Settings"
              desc="Language, notifications & more"
              onClick={() => setSettingsOpen(true)}
            />
            <MenuRow
              icon={<HelpCircle className="w-4 h-4" />}
              label="Help & Feedback"
              desc="Report issues or suggest features"
              soon
            />
            {user && (
              <MenuRow
                icon={<Store className="w-4 h-4" />}
                label="My Shop"
                desc={isShopkeeper || isAdmin ? 'Manage your shop & requests' : 'Track your listing requests'}
                onClick={() => { setOpen(false); navigate('/my-shop'); }}
              />
            )}
            {user && isAdmin && (
              <MenuRow
                icon={<ShieldCheck className="w-4 h-4" />}
                label="Admin Dashboard"
                desc="Manage shops & listings"
                onClick={handleAdminDashboard}
              />
            )}
          </div>

          {/* Auth actions — guests only (Sign Out moved into Settings) */}
          {!user && (
            <>
              <MenuDivider />
              <div className="py-1 pb-2">
                <div className="flex gap-2 px-4 py-2">
                  <button
                    onClick={() => { setOpen(false); navigate('/auth'); }}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all active:scale-95"
                    style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
                  >
                    <LogIn className="w-4 h-4" />
                    Sign In
                  </button>
                  <button
                    onClick={() => { setOpen(false); navigate('/auth'); }}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-semibold transition-all active:scale-95"
                    style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--foreground))', background: 'hsl(var(--muted))' }}
                  >
                    <UserPlus className="w-4 h-4" />
                    Sign Up
                  </button>
                </div>
              </div>
            </>
          )}
          {user && <div className="pb-2" />}
        </DrawerContent>
      </Drawer>

      {/* ── Settings Drawer ── */}
      <Drawer open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DrawerContent className="max-w-lg mx-auto rounded-t-2xl overflow-hidden pb-safe">
          <div
            className="h-2 w-full"
            style={{
              background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--secondary)), hsl(var(--primary)))',
              backgroundSize: '200% 100%',
              animation: 'gradient-shift 3s ease infinite',
            }}
          />

          <DrawerHeader className="sr-only"><DrawerTitle>Settings</DrawerTitle><DrawerDescription>Language, notifications and preferences</DrawerDescription></DrawerHeader>

          {/* Settings header */}
          <div className="px-4 pt-4 pb-2 flex items-center gap-2">
            <button
              onClick={() => setSettingsOpen(false)}
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors active:scale-95"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-base text-foreground leading-tight">Settings</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">Customize your experience</p>
            </div>
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary/10 text-primary">
              <Settings className="w-4 h-4" />
            </span>
          </div>

          <MenuDivider />

          {/* Preferences */}
          <div className="px-4 pt-2 pb-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Preferences</p>
          </div>
          <div className="py-1">
            {/* Language */}
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl">
              <span className="flex items-center justify-center w-9 h-9 rounded-xl shrink-0 bg-muted text-muted-foreground">
                <Languages className="w-4 h-4" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold leading-tight text-foreground">Language / भाषा</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">English / मराठी</p>
              </div>
              <div className="shrink-0">
                <LanguageSwitcher tone="onSurface" />
              </div>
            </div>

            {/* Notifications */}
            <MenuRow
              icon={<Bell className="w-4 h-4" />}
              label="Notifications"
              desc="New shops & offers near you"
              right={
                <Switch
                  checked={notifEnabled}
                  onCheckedChange={(v) => {
                    setNotifEnabled(v);
                    toast.message(v ? 'Notifications enabled' : 'Notifications disabled', {
                      description: 'Push notifications coming soon.',
                    });
                  }}
                />
              }
            />

            {/* Theme — minor placeholder */}
            <MenuRow
              icon={<Moon className="w-4 h-4" />}
              label="Dark Mode"
              desc="Switch theme appearance"
              soon
            />
          </div>

          <MenuDivider />

          {/* Data */}
          <div className="px-4 pt-2 pb-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Data</p>
          </div>
          <div className="py-1">
            <MenuRow
              icon={<Trash2 className="w-4 h-4" />}
              label="Clear Cache"
              desc="Free up space, keep you signed in"
              onClick={handleClearCache}
            />
            <MenuRow
              icon={<Info className="w-4 h-4" />}
              label="About"
              desc="Muktainagar Daily · v1.0"
              onClick={() => setAboutOpen(true)}
            />
          </div>

          {/* Sign out */}
          {user && (
            <>
              <MenuDivider />
              <div className="py-1 pb-2">
                <MenuRow
                  icon={<LogOut className="w-4 h-4" />}
                  label="Sign Out"
                  danger
                  onClick={handleSignOut}
                />
              </div>
            </>
          )}
        </DrawerContent>
      </Drawer>

      {/* ── About Drawer ── */}
      <Drawer open={aboutOpen} onOpenChange={setAboutOpen}>
        <DrawerContent className="max-w-lg mx-auto rounded-t-2xl overflow-hidden pb-safe">
          <div
            className="h-2 w-full"
            style={{
              background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--secondary)), hsl(var(--primary)))',
              backgroundSize: '200% 100%',
              animation: 'gradient-shift 3s ease infinite',
            }}
          />

          <DrawerHeader className="sr-only"><DrawerTitle>About Muktainagar Daily</DrawerTitle><DrawerDescription>Your hyperlocal guide to everything in Muktainagar</DrawerDescription></DrawerHeader>

          {/* About header */}
          <div className="px-4 pt-4 pb-2 flex items-center gap-2">
            <button
              onClick={() => setAboutOpen(false)}
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors active:scale-95"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-base text-foreground leading-tight">About</p>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">Muktainagar Daily · v1.0</p>
            </div>
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary/10 text-primary">
              <Info className="w-4 h-4" />
            </span>
          </div>

          <div className="px-4 pb-4 overflow-y-auto max-h-[70vh]">
            {/* Hero */}
            <div
              className="rounded-xl p-4 mb-4"
              style={{ background: 'hsl(var(--primary) / 0.07)', border: '1px solid hsl(var(--primary) / 0.15)' }}
            >
              <div className="flex items-center gap-2 mb-2">
                <MapPinned className="w-5 h-5 text-primary" />
                <h2 className="text-sm font-bold text-foreground">Muktainagar Daily</h2>
              </div>
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                The most trusted <strong className="text-foreground">hyperlocal business directory</strong> for
                <strong className="text-foreground"> Muktainagar, Jalgaon District, Maharashtra</strong>.
                Discover shops, services, and daily essentials — all in one place.
              </p>
            </div>

            {/* Current Features */}
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-4 h-4 text-primary" />
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">What we offer today</p>
              </div>
              <ul className="space-y-1.5">
                {[
                  { icon: <Search className="w-3.5 h-3.5" />, text: 'Search & browse shops by category and area' },
                  { icon: <Phone className="w-3.5 h-3.5" />, text: 'One-tap call & WhatsApp for any business' },
                  { icon: <MapPin className="w-3.5 h-3.5" />, text: 'Google Maps directions to every listing' },
                  { icon: <Bookmark className="w-3.5 h-3.5" />, text: 'Save favourite shops for quick access' },
                  { icon: <Users className="w-3.5 h-3.5" />, text: 'Free shop listing requests with admin moderation' },
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-[12px] text-muted-foreground">
                    <span className="mt-0.5 text-primary shrink-0">{item.icon}</span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Future Roadmap */}
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Megaphone className="w-4 h-4 text-primary" />
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Coming Soon</p>
              </div>
              <ul className="space-y-1.5">
                {[
                  { icon: <Briefcase className="w-3.5 h-3.5" />, text: 'Local Jobs & hiring — shops, factories & daily-wage openings near you' },
                  { icon: <Wrench className="w-3.5 h-3.5" />, text: 'Quick Numbers — plumbers, electricians, masons, painters & more on speed dial' },
                  { icon: <Truck className="w-3.5 h-3.5" />, text: 'E-rickshaw stands, timings & driver contacts' },
                  { icon: <MapPin className="w-3.5 h-3.5" />, text: 'GPS Garbage Tracker — know when the khachra wali gadi is approaching your area' },
                  { icon: <Megaphone className="w-3.5 h-3.5" />, text: 'Useful Announcements — water schedules, power cuts & civic alerts' },
                  { icon: <Search className="w-3.5 h-3.5" />, text: 'Lost & Found — report and find missing items in the locality' },
                  { icon: <Newspaper className="w-3.5 h-3.5" />, text: 'Local News — village and town headlines that actually matter to you' },
                  { icon: <Landmark className="w-3.5 h-3.5" />, text: 'Banks, Government Offices & ATMs with hours and contacts' },
                  { icon: <Stethoscope className="w-3.5 h-3.5" />, text: 'Hospitals, Clinics & Emergency services directory' },
                  { icon: <School className="w-3.5 h-3.5" />, text: 'Schools, Colleges & Coaching centres with courses offered' },
                  { icon: <Building2 className="w-3.5 h-3.5" />, text: 'Hostels, PGs & Rental spaces for students & migrants' },
                  { icon: <Heart className="w-3.5 h-3.5" />, text: 'Promote your shop or product — small-business spotlight & offers' },
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-[12px] text-muted-foreground">
                    <span className="mt-0.5 text-primary shrink-0">{item.icon}</span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Student Earning */}
            <div
              className="rounded-xl p-4 mb-4"
              style={{ background: 'hsl(38 95% 52% / 0.08)', border: '1px solid hsl(38 95% 52% / 0.2)' }}
            >
              <div className="flex items-center gap-2 mb-2">
                <Coins className="w-5 h-5" style={{ color: 'hsl(30 80% 38%)' }} />
                <h3 className="text-sm font-bold text-foreground">Earn with Muktainagar Daily</h3>
              </div>
              <p className="text-[12px] text-muted-foreground leading-relaxed mb-2">
                We are building a <strong className="text-foreground">Student Agent Network</strong> so anyone can earn small
                side-income by helping grow and verify our local directory.
              </p>
              <ul className="space-y-1.5">
                {[
                  { icon: <ClipboardCheck className="w-3.5 h-3.5" />, text: 'Verify shops on-ground — check if a shop exists, collect photos & correct details' },
                  { icon: <Award className="w-3.5 h-3.5" />, text: 'Earn points for every verified shop or approved data entry' },
                  { icon: <Coins className="w-3.5 h-3.5" />, text: 'Convert points to real money — transparent payout system' },
                  { icon: <Zap className="w-3.5 h-3.5" />, text: 'Pick tasks anytime — flexible micro-jobs that fit your schedule' },
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-[12px] text-muted-foreground">
                    <span className="mt-0.5 shrink-0" style={{ color: 'hsl(30 80% 38%)' }}>{item.icon}</span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* SEO / Keywords blurb */}
            <div className="rounded-xl p-3 bg-muted/40 border border-border mb-2">
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                <strong>Keywords:</strong> Muktainagar shop directory, local business guide Jalgaon,
                Muktainagar daily services, hyperlocal directory Maharashtra, shops near me Muktainagar,
                local plumber electrician Muktainagar, Muktainagar jobs, khachra gadi timing,
                Muktainagar news, lost and found Muktainagar, student earning Muktainagar,
                Muktainagar hospitals, schools in Muktainagar, government offices Muktainagar.
              </p>
            </div>

            {/* Footer */}
            <div className="text-center pt-2 pb-1">
              <p className="text-[10px] text-muted-foreground">Made with <Heart className="w-3 h-3 inline text-destructive" /> for Muktainagar</p>
              <p className="text-[9px] text-muted-foreground/60 mt-0.5">© {new Date().getFullYear()} Muktainagar Daily. All rights reserved.</p>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
