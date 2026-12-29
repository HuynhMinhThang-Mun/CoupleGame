import type { AppNotification, AppTab, NotificationMetadata, NotificationRoute } from '@/types/game';
import type { FactoryId } from '@/game/core/catalogV3';
import { getServerNowMs, parseServerUtcMs } from '@/lib/serverTime';

export interface ResolvedNotificationTarget {
  tab: AppTab;
  subTab?: 'mailbox' | 'diary' | 'questions' | 'minigame';
  route: NotificationRoute;
  tag: string;
  actionLabelVi: string;
  petId?: string;
  careAction?: 'feed' | 'bathe' | 'sleep';
  plotId?: string;
  plotIndex?: number;
  penId?: string;
  animalId?: string;
  factoryId?: FactoryId;
  jobId?: string;
  messageId?: string;
  openOrders?: boolean;
  url: string;
}

export interface NotificationPresentation {
  category: 'love' | 'pet' | 'farm' | 'animal' | 'factory' | 'order' | 'general';
  emoji: string;
  labelVi: string;
  accentClass: string;
}

const VALID_ROUTES = new Set<NotificationRoute>([
  'mailbox',
  'pet',
  'farm_plot',
  'animal_pen',
  'factory',
  'orders',
  'coop',
  'world',
]);

const VALID_FACTORIES = new Set<FactoryId>(['feed_mill', 'bakery', 'dairy', 'jam']);
const VALID_CARE_ACTIONS = new Set(['feed', 'bathe', 'sleep']);

export function normalizeRoute(kind: string, metadata?: NotificationMetadata): NotificationRoute {
  const raw = metadata?.route;
  if (typeof raw === 'string' && VALID_ROUTES.has(raw as NotificationRoute)) {
    return raw as NotificationRoute;
  }
  if (kind === 'message_sent' || metadata?.message_id) return 'mailbox';
  if (kind === 'crop_ready' || kind === 'coop_water' || typeof metadata?.plot_index === 'number') {
    return 'farm_plot';
  }
  if (kind === 'animal_ready' || metadata?.pen_id) return 'animal_pen';
  if (kind === 'factory_ready' || metadata?.factory_id) return 'factory';
  if (kind === 'order_completed') return 'orders';
  if (kind === 'pet_care' || kind === 'pet_adopted' || kind.startsWith('pet_') || metadata?.pet_id) {
    return 'pet';
  }
  return 'world';
}

export function getNotificationPresentation(kind: string, metadata?: NotificationMetadata): NotificationPresentation {
  const route = normalizeRoute(kind, metadata);
  if (route === 'mailbox') {
    return { category: 'love', emoji: '💌', labelVi: 'Thư tình', accentClass: 'text-rose-500 bg-rose-50 dark:bg-rose-950/40' };
  }
  if (route === 'pet') {
    const care = metadata?.care_action;
    const emoji = care === 'feed' ? '🥣' : care === 'bathe' ? '🫧' : care === 'sleep' ? '🌙' : '🐾';
    return { category: 'pet', emoji, labelVi: 'Thú cưng', accentClass: 'text-pink-500 bg-pink-50 dark:bg-pink-950/40' };
  }
  if (route === 'farm_plot') {
    return { category: 'farm', emoji: '🌾', labelVi: 'Nông trại', accentClass: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' };
  }
  if (route === 'animal_pen') {
    return { category: 'animal', emoji: '🧺', labelVi: 'Chuồng trại', accentClass: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' };
  }
  if (route === 'factory') {
    return { category: 'factory', emoji: '🏭', labelVi: 'Nhà máy', accentClass: 'text-orange-600 bg-orange-50 dark:bg-orange-950/40' };
  }
  if (route === 'orders') {
    return { category: 'order', emoji: '🚚', labelVi: 'Đơn hàng', accentClass: 'text-sky-600 bg-sky-50 dark:bg-sky-950/40' };
  }
  return { category: 'general', emoji: '🔔', labelVi: 'Thông báo', accentClass: 'text-[var(--accent-pink)] bg-[var(--accent-pink-soft)]' };
}

export function buildNotificationUrl(route: NotificationRoute, meta?: NotificationMetadata): string {
  const params = new URLSearchParams();
  params.set('notif_route', route);
  if (typeof meta?.pet_id === 'string' && meta.pet_id) params.set('pet_id', meta.pet_id);
  if (typeof meta?.care_action === 'string' && VALID_CARE_ACTIONS.has(meta.care_action)) {
    params.set('care_action', meta.care_action);
  }
  if (typeof meta?.plot_id === 'string' && meta.plot_id) params.set('plot_id', meta.plot_id);
  if (typeof meta?.plot_index === 'number' && Number.isFinite(meta.plot_index)) {
    params.set('plot_index', String(meta.plot_index));
  }
  if (typeof meta?.pen_id === 'string' && meta.pen_id) params.set('pen_id', meta.pen_id);
  if (typeof meta?.animal_id === 'string' && meta.animal_id) params.set('animal_id', meta.animal_id);
  if (typeof meta?.factory_id === 'string' && VALID_FACTORIES.has(meta.factory_id as FactoryId)) {
    params.set('factory_id', meta.factory_id);
  }
  if (typeof meta?.job_id === 'string' && meta.job_id) params.set('job_id', meta.job_id);
  if (typeof meta?.message_id === 'string' && meta.message_id) params.set('message_id', meta.message_id);
  return `./?${params.toString()}`;
}

export function resolveNotificationTarget(
  notif: Pick<AppNotification, 'kind' | 'couple_id' | 'metadata'>
): ResolvedNotificationTarget {
  const meta = notif.metadata ?? {};
  const route = normalizeRoute(notif.kind, meta);
  const tag =
    typeof meta.tag === 'string' && meta.tag.trim()
      ? meta.tag.trim()
      : `${notif.kind}:${notif.couple_id}`;
  const url = buildNotificationUrl(route, meta);

  switch (route) {
    case 'mailbox':
      return {
        tab: 'couple',
        subTab: 'mailbox',
        route,
        tag,
        actionLabelVi: 'Mở hộp thư →',
        messageId: typeof meta.message_id === 'string' ? meta.message_id : undefined,
        url,
      };
    case 'pet': {
      const rawCare = meta.care_action;
      const careAction =
        rawCare === 'feed' || rawCare === 'bathe' || rawCare === 'sleep' ? rawCare : undefined;
      const actionLabelVi =
        careAction === 'feed'
          ? 'Cho bé ăn →'
          : careAction === 'bathe'
            ? 'Tắm cho bé →'
            : careAction === 'sleep'
              ? 'Cho bé ngủ →'
              : 'Xem bé →';
      return {
        tab: 'world',
        route,
        tag,
        actionLabelVi,
        petId: typeof meta.pet_id === 'string' ? meta.pet_id : undefined,
        careAction,
        url,
      };
    }
    case 'farm_plot':
      return {
        tab: 'world',
        route,
        tag,
        actionLabelVi: 'Xem ô đất →',
        plotId: typeof meta.plot_id === 'string' ? meta.plot_id : undefined,
        plotIndex: typeof meta.plot_index === 'number' && Number.isFinite(meta.plot_index) ? meta.plot_index : undefined,
        url,
      };
    case 'animal_pen':
      return {
        tab: 'world',
        route,
        tag,
        actionLabelVi: 'Xem chuồng →',
        penId: typeof meta.pen_id === 'string' ? meta.pen_id : undefined,
        animalId: typeof meta.animal_id === 'string' ? meta.animal_id : undefined,
        url,
      };
    case 'factory': {
      const rawFid = meta.factory_id;
      const factoryId =
        typeof rawFid === 'string' && VALID_FACTORIES.has(rawFid as FactoryId)
          ? (rawFid as FactoryId)
          : undefined;
      return {
        tab: 'world',
        route,
        tag,
        actionLabelVi: 'Mở nhà máy →',
        factoryId,
        jobId: typeof meta.job_id === 'string' ? meta.job_id : undefined,
        url,
      };
    }
    case 'orders':
      return {
        tab: 'world',
        route,
        tag,
        actionLabelVi: 'Xem đơn hàng →',
        openOrders: true,
        url,
      };
    case 'coop':
      return {
        tab: 'couple',
        route,
        tag,
        actionLabelVi: 'Xem đôi ta →',
        url,
      };
    default:
      return {
        tab: 'world',
        route: 'world',
        tag,
        actionLabelVi: 'Mở vườn →',
        url,
      };
  }
}

export function parseNotificationUrl(searchOrUrl: string): ResolvedNotificationTarget | null {
  try {
    let query = searchOrUrl;
    if (searchOrUrl.includes('?')) {
      query = searchOrUrl.slice(searchOrUrl.indexOf('?') + 1);
    }
    const params = new URLSearchParams(query);
    const route = params.get('notif_route');
    if (!route || !VALID_ROUTES.has(route as NotificationRoute)) return null;

    const plotIdxRaw = params.get('plot_index');
    const plotIdx = plotIdxRaw !== null && /^\d+$/.test(plotIdxRaw) ? Number(plotIdxRaw) : undefined;
    const rawCare = params.get('care_action');
    const careAction =
      rawCare === 'feed' || rawCare === 'bathe' || rawCare === 'sleep' ? rawCare : undefined;
    const rawFid = params.get('factory_id');
    const factoryId =
      rawFid && VALID_FACTORIES.has(rawFid as FactoryId) ? (rawFid as FactoryId) : undefined;

    return resolveNotificationTarget({
      kind: route,
      couple_id: 'nav',
      metadata: {
        route: route as NotificationRoute,
        pet_id: params.get('pet_id') ?? undefined,
        care_action: careAction,
        plot_id: params.get('plot_id') ?? undefined,
        plot_index: plotIdx,
        pen_id: params.get('pen_id') ?? undefined,
        animal_id: params.get('animal_id') ?? undefined,
        factory_id: factoryId,
        job_id: params.get('job_id') ?? undefined,
        message_id: params.get('message_id') ?? undefined,
      },
    });
  } catch {
    return null;
  }
}

export function isSafeSameOriginUrl(rawUrl: string | undefined, currentOrigin: string): string {
  const fallback = './';
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return fallback;

  try {
    const resolved = new URL(trimmed, currentOrigin.endsWith('/') ? currentOrigin : `${currentOrigin}/`);
    if (resolved.origin !== new URL(currentOrigin).origin) return fallback;
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

export function formatRelativeTimeVi(iso: string, nowMs: number = getServerNowMs()): string {
  const ts = parseServerUtcMs(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return new Date(ts).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
