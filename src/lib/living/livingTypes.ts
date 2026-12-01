export type MessType = 'pure_veg' | 'veg_nonveg' | 'jain_available';
export type PGGender = 'boys' | 'girls' | 'both';

export type MessMenuCategory = 'thali' | 'extra' | 'sweet_beverage' | 'pass' | 'other';

export interface MessMenuItem {
  id: string;
  name: string;
  price: number;
  is_available: boolean;
  category?: MessMenuCategory;
}

export interface MessProfile {
  shop_id: string;
  mess_type: MessType;
  monthly_rate: number | null;
  single_thali_rate: number | null;
  tiffin_delivery: boolean;
  lunch_timing: string | null;
  dinner_timing: string | null;
  sunday_feast: boolean;
  menu_items?: MessMenuItem[];
  created_at?: string;
  updated_at?: string;
}

export interface MessDailyMenu {
  id: string;
  shop_id: string;
  menu_date: string; // YYYY-MM-DD
  lunch_text: string | null;
  dinner_text: string | null;
  photo_url: string | null;
  special_tag: string | null;
  created_at: string;
  updated_at: string;
}

export interface MessWithDetails {
  id: string;
  name: string;
  name_mr?: string | null;
  description?: string | null;
  slug?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  address?: string | null;
  area?: string | null;
  city_id?: string | null;
  village_id?: string | null;
  image_url?: string | null;
  photos?: string[] | null;
  amenities?: string[] | null;
  is_verified?: boolean;
  is_active?: boolean;
  mess_profile: MessProfile | null;
  menu_items?: MessMenuItem[];
  today_menu: MessDailyMenu | null;
  latest_menu: MessDailyMenu | null;
}

export interface PGRoomItem {
  id: string;
  room_number: string;
  total_beds: number;
  available_beds: number;
  sharing_type?: '1_sharing' | '2_sharing' | '3_sharing' | '4_sharing' | 'other';
}

export interface PGSharingRates {
  '1_sharing'?: number | null;
  '2_sharing'?: number | null;
  '3_sharing'?: number | null;
  '4_sharing'?: number | null;
  rooms?: PGRoomItem[];
  [key: string]: any;
}

export interface PGProfile {
  shop_id: string;
  gender: PGGender;
  occupancy_target: 'students' | 'professionals' | 'any';
  total_beds: number;
  available_beds: number;
  deposit_amount: number;
  notice_period_days: number;
  gate_closing_time: string | null;
  food_included: boolean;
  amenities: string[];
  sharing_rates: PGSharingRates;
  rooms?: PGRoomItem[];
  vacancies_updated_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PGWithDetails {
  id: string;
  name: string;
  name_mr?: string | null;
  slug?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  address?: string | null;
  area?: string | null;
  city_id?: string | null;
  village_id?: string | null;
  image_url?: string | null;
  photos?: string[] | null;
  amenities?: string[] | null;
  is_verified?: boolean;
  is_active?: boolean;
  pg_profile: PGProfile | null;
}

export function getTodayDateString(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const SENTINEL_REGULAR_MENU_DATE = '1970-01-01';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseYmdUtcMs(ymd?: string | null): number | null {
  if (!ymd || typeof ymd !== 'string') return null;
  const trimmed = ymd.trim();
  if (trimmed === SENTINEL_REGULAR_MENU_DATE) return null;
  const match = YMD_RE.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utcMs = Date.UTC(year, month - 1, day);
  if (new Date(utcMs).toISOString().slice(0, 10) !== trimmed) return null;
  return utcMs;
}

export function getYesterdayDateString(todayStr = getTodayDateString()): string {
  const todayMs = parseYmdUtcMs(todayStr);
  if (todayMs === null) {
    return new Date(Date.now() - MS_PER_DAY).toISOString().slice(0, 10);
  }
  return new Date(todayMs - MS_PER_DAY).toISOString().slice(0, 10);
}

export type MenuDateFreshness = 'today' | 'yesterday' | 'older' | 'none';

export interface MenuDateClassification {
  status: MenuDateFreshness;
  isToday: boolean;
  isYesterday: boolean;
  isOlderThanYesterday: boolean;
  menuDate: string | null;
  daysAgo: number | null;
}

export interface MenuDateBadgeInfo extends MenuDateClassification {
  formattedDate: string;
  badgeLabel: string;
  sectionTitle: string;
  staleFlagLabel: string | null;
  confirmNote: string | null;
}

export function formatMenuShortDate(
  menuDate?: string | null,
  locale: 'en' | 'mr' = 'en',
  todayStr = getTodayDateString(),
): string {
  const utcMs = parseYmdUtcMs(menuDate);
  if (utcMs === null) return '';

  const includeYear = Boolean(todayStr && menuDate && menuDate.slice(0, 4) !== todayStr.slice(0, 4));
  try {
    return new Intl.DateTimeFormat(locale === 'mr' ? 'mr-IN' : 'en-IN', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' } : {}),
    }).format(new Date(utcMs));
  } catch {
    return menuDate!.trim();
  }
}

export function classifyMenuDate(
  menuDate?: string | null,
  todayStr = getTodayDateString(),
): MenuDateClassification {
  const menuMs = parseYmdUtcMs(menuDate);
  const todayMs = parseYmdUtcMs(todayStr);

  if (menuMs === null || todayMs === null) {
    return {
      status: 'none',
      isToday: false,
      isYesterday: false,
      isOlderThanYesterday: false,
      menuDate: null,
      daysAgo: null,
    };
  }

  const normalizedMenuDate = menuDate!.trim();
  const diffDays = Math.round((todayMs - menuMs) / MS_PER_DAY);

  if (diffDays <= 0) {
    return {
      status: 'today',
      isToday: true,
      isYesterday: false,
      isOlderThanYesterday: false,
      menuDate: normalizedMenuDate,
      daysAgo: 0,
    };
  }

  if (diffDays === 1) {
    return {
      status: 'yesterday',
      isToday: false,
      isYesterday: true,
      isOlderThanYesterday: false,
      menuDate: normalizedMenuDate,
      daysAgo: 1,
    };
  }

  return {
    status: 'older',
    isToday: false,
    isYesterday: false,
    isOlderThanYesterday: true,
    menuDate: normalizedMenuDate,
    daysAgo: diffDays,
  };
}

export function getMenuDateBadgeInfo(
  menuDate?: string | null,
  locale: 'en' | 'mr' = 'en',
  todayStr = getTodayDateString(),
): MenuDateBadgeInfo {
  const classification = classifyMenuDate(menuDate, todayStr);
  const formattedDate = classification.menuDate
    ? formatMenuShortDate(classification.menuDate, locale, todayStr)
    : '';
  const isMr = locale === 'mr';

  if (classification.status === 'today') {
    return {
      ...classification,
      formattedDate,
      badgeLabel: isMr ? 'आजचा मेनू (Today)' : "Today's Menu",
      sectionTitle: isMr ? 'आजचा ताजा मेनू' : "Today's Fresh Menu",
      staleFlagLabel: null,
      confirmNote: null,
    };
  }

  if (classification.status === 'yesterday') {
    return {
      ...classification,
      formattedDate,
      badgeLabel: isMr ? 'कालचा मेनू (Yesterday)' : "Yesterday's Menu",
      sectionTitle: isMr ? 'कालचा मेनू (Yesterday)' : "Yesterday's Menu",
      staleFlagLabel: null,
      confirmNote: isMr
        ? '* हा कालचा मेनू आहे — आजच्या स्पेशल मेनूसाठी कृपया कॉल करा.'
        : "* Yesterday's menu — please call to confirm today’s dishes.",
    };
  }

  if (classification.status === 'older') {
    const days = classification.daysAgo ?? 2;
    return {
      ...classification,
      formattedDate,
      badgeLabel: isMr ? `मेनू · ${formattedDate}` : `Menu · ${formattedDate}`,
      sectionTitle: isMr ? `मागील मेनू (${formattedDate})` : `Menu from ${formattedDate}`,
      staleFlagLabel: isMr ? `जुना मेनू (${days} दिवसांपूर्वी)` : `Outdated (${days}d old)`,
      confirmNote: isMr
        ? `* हा मेनू ${days} दिवसांपूर्वीचा (${formattedDate}) आहे — आजच्या ताज्या जेवणासाठी कृपया कॉल करा.`
        : `* Outdated menu from ${formattedDate} (${days} days ago) — please call to confirm today’s menu.`,
    };
  }

  return {
    ...classification,
    formattedDate: '',
    badgeLabel: isMr ? 'मेनू' : 'Menu',
    sectionTitle: isMr ? 'मेनू' : 'Menu',
    staleFlagLabel: null,
    confirmNote: null,
  };
}

export type FoodEstablishmentType = 'hotel' | 'mess' | 'tiffin';

/**
 * Determine whether a listing is a Hotel/Restaurant, Tiffin Delivery service, or Mess/Bhojanalay.
 */
export function getEstablishmentCategory(entity: {
  name?: string | null;
  name_mr?: string | null;
  amenities?: string[] | null;
}): FoodEstablishmentType {
  const raw = (entity.name || '').toLowerCase();
  const rawMr = (entity.name_mr || '').toLowerCase();
  const ams = (entity.amenities || []).join(' ').toLowerCase();
  const combined = `${raw} ${rawMr} ${ams}`;

  if (
    combined.includes('hotel') ||
    combined.includes('हॉटेल') ||
    combined.includes('restaurant') ||
    combined.includes('रेस्टॉरंट') ||
    combined.includes('dhaba') ||
    combined.includes('ढाबा') ||
    combined.includes('dining hall') ||
    combined.includes('family restaurant')
  ) {
    return 'hotel';
  }
  if (
    combined.includes('tiffin') ||
    combined.includes('टिफिन') ||
    combined.includes('daba') ||
    combined.includes('डबा')
  ) {
    return 'tiffin';
  }
  return 'mess';
}


