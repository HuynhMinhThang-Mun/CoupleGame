import { describe, expect, it } from 'vitest';
import {
  buildNotificationUrl,
  formatRelativeTimeVi,
  getNotificationPresentation,
  isSafeSameOriginUrl,
  parseNotificationUrl,
  resolveNotificationTarget,
} from '@/lib/notifications';
import { getPushGuidanceVi, getPushSupportState, parseIOSVersion } from '@/lib/push';
import {
  buildCorsHeaders,
  buildPushNotificationPayload,
  buildPushUrlFromMetadata,
  classifyPushError,
  computeRetryBackoffSeconds,
  parseAllowedOrigins,
  timingSafeEqualStr,
} from '../../supabase/functions/send-push/helpers';

describe('Notification routing & metadata', () => {
  it('routes love letters to couple mailbox sub-tab', () => {
    const target = resolveNotificationTarget({
      kind: 'message_sent',
      couple_id: 'c1',
      metadata: { message_id: 'msg-123' },
    });
    expect(target.tab).toBe('couple');
    expect(target.subTab).toBe('mailbox');
    expect(target.route).toBe('mailbox');
    expect(target.messageId).toBe('msg-123');
    expect(target.url).toContain('notif_route=mailbox');
    expect(target.url).toContain('message_id=msg-123');
  });

  it('routes hungry/dirty/sleepy pet alerts with careAction', () => {
    for (const action of ['feed', 'bathe', 'sleep'] as const) {
      const target = resolveNotificationTarget({
        kind: 'pet_care',
        couple_id: 'c1',
        metadata: { route: 'pet', pet_id: 'pet-9', care_action: action },
      });
      expect(target.tab).toBe('world');
      expect(target.petId).toBe('pet-9');
      expect(target.careAction).toBe(action);
      expect(target.url).toContain(`care_action=${action}`);
    }
  });

  it('routes ripe crops to farm_plot with plot index', () => {
    const target = resolveNotificationTarget({
      kind: 'crop_ready',
      couple_id: 'c1',
      metadata: { plot_id: 'p-5', plot_index: 4, crop_id: 'wheat' },
    });
    expect(target.tab).toBe('world');
    expect(target.route).toBe('farm_plot');
    expect(target.plotId).toBe('p-5');
    expect(target.plotIndex).toBe(4);
  });

  it('routes animal product notifications to the correct pen', () => {
    const target = resolveNotificationTarget({
      kind: 'animal_ready',
      couple_id: 'c1',
      metadata: { animal_id: 'a-1', pen_id: 'cow_pasture' },
    });
    expect(target.tab).toBe('world');
    expect(target.route).toBe('animal_pen');
    expect(target.penId).toBe('cow_pasture');
    expect(target.animalId).toBe('a-1');
  });

  it('routes factory completion notifications to the specific factory', () => {
    const target = resolveNotificationTarget({
      kind: 'factory_ready',
      couple_id: 'c1',
      metadata: { factory_id: 'bakery', job_id: 'j-7' },
    });
    expect(target.tab).toBe('world');
    expect(target.route).toBe('factory');
    expect(target.factoryId).toBe('bakery');
    expect(target.jobId).toBe('j-7');
  });

  it('round-trips URL query params for cold-start push clicks', () => {
    const url = buildNotificationUrl('pet', { pet_id: 'pet-abc', care_action: 'bathe' });
    const parsed = parseNotificationUrl(url);
    expect(parsed).not.toBeNull();
    expect(parsed?.tab).toBe('world');
    expect(parsed?.route).toBe('pet');
    expect(parsed?.petId).toBe('pet-abc');
    expect(parsed?.careAction).toBe('bathe');
  });

  it('handles legacy notifications without explicit route metadata', () => {
    const msg = resolveNotificationTarget({ kind: 'message_sent', couple_id: 'c1' });
    expect(msg.route).toBe('mailbox');
    const order = resolveNotificationTarget({ kind: 'order_completed', couple_id: 'c1' });
    expect(order.openOrders).toBe(true);
    const adopted = resolveNotificationTarget({ kind: 'pet_adopted', couple_id: 'c1' });
    expect(adopted.route).toBe('pet');
  });

  it('blocks unsafe cross-origin or javascript URLs', () => {
    const origin = 'https://together-garden.pages.dev';
    expect(isSafeSameOriginUrl('https://evil.example/phish', origin)).toBe('./');
    expect(isSafeSameOriginUrl('javascript:alert(1)', origin)).toBe('./');
    expect(isSafeSameOriginUrl('data:text/html,<script>', origin)).toBe('./');
    expect(isSafeSameOriginUrl('./?notif_route=mailbox', origin)).toBe('/?notif_route=mailbox');
    expect(isSafeSameOriginUrl(`${origin}/?notif_route=factory&factory_id=dairy`, origin)).toBe(
      '/?notif_route=factory&factory_id=dairy'
    );
  });

  it('formats Vietnamese relative timestamps & category icons', () => {
    const now = Date.parse('2026-12-23T12:00:00Z');
    expect(formatRelativeTimeVi('2026-12-23T11:59:40Z', now)).toBe('Vừa xong');
    expect(formatRelativeTimeVi('2026-12-23T11:45:00Z', now)).toBe('15 phút trước');
    expect(formatRelativeTimeVi('2026-12-23T09:00:00Z', now)).toBe('3 giờ trước');
    expect(getNotificationPresentation('message_sent').emoji).toBe('💌');
    expect(getNotificationPresentation('crop_ready').emoji).toBe('🌾');
    expect(getNotificationPresentation('factory_ready').emoji).toBe('🏭');
  });
});

describe('Android / iOS Web Push support diagnostics', () => {
  it('parses iOS versions correctly', () => {
    expect(parseIOSVersion('Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X)')).toBe(16.3);
    expect(parseIOSVersion('Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X)')).toBe(16.4);
    expect(parseIOSVersion('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)')).toBe(18.1);
    expect(parseIOSVersion('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBeNull();
  });

  it('detects iOS Safari tab requiring Home Screen install', () => {
    const state = getPushSupportState({
      ios: true,
      standalone: false,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
      vapidKey: 'test-key',
      hasSW: true,
      hasPushManager: true,
      hasNotification: true,
      permission: 'default',
    });
    expect(state).toBe('needs-ios-install');
    expect(getPushGuidanceVi(state, true)).toContain('Thêm vào Màn hình chính');
  });

  it('detects iOS < 16.4 as unsupported', () => {
    const state = getPushSupportState({
      ios: true,
      standalone: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X)',
      vapidKey: 'test-key',
      hasSW: true,
      hasPushManager: true,
      hasNotification: true,
      permission: 'default',
    });
    expect(state).toBe('ios-version-too-old');
  });

  it('handles denied permission, missing VAPID, and supported Android PWA', () => {
    expect(
      getPushSupportState({
        ios: false,
        standalone: true,
        vapidKey: 'key',
        hasSW: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'denied',
      })
    ).toBe('permission-denied');

    expect(
      getPushSupportState({
        ios: false,
        standalone: true,
        vapidKey: '',
        hasSW: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'default',
      })
    ).toBe('missing-vapid');

    expect(
      getPushSupportState({
        ios: true,
        standalone: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
        vapidKey: 'public-vapid',
        hasSW: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'default',
      })
    ).toBe('supported');
  });
});

describe('send-push Edge Function security & retry helpers', () => {
  it('compares webhook secrets in constant time', () => {
    expect(timingSafeEqualStr('secret-123', 'secret-123')).toBe(true);
    expect(timingSafeEqualStr('secret-123', 'secret-124')).toBe(false);
    expect(timingSafeEqualStr('secret-123', 'short')).toBe(false);
    expect(timingSafeEqualStr('', '')).toBe(false);
  });

  it('restricts CORS strictly to configured origins (never wildcard)', () => {
    const allowed = parseAllowedOrigins('https://together-garden.pages.dev, http://localhost:5173/');
    const ok = buildCorsHeaders('https://together-garden.pages.dev', allowed);
    expect(ok.originAllowed).toBe(true);
    expect(ok.headers['Access-Control-Allow-Origin']).toBe('https://together-garden.pages.dev');

    const bad = buildCorsHeaders('https://attacker.example', allowed);
    expect(bad.originAllowed).toBe(false);
    expect(bad.headers['Access-Control-Allow-Origin']).toBeUndefined();

    const s2s = buildCorsHeaders(null, allowed);
    expect(s2s.originAllowed).toBe(true);
  });

  it('classifies HTTP 404/410 as expired and 500/429 as retryable with backoff', () => {
    expect(classifyPushError({ statusCode: 410, message: 'Gone' })).toMatchObject({
      isExpired: true,
      isRetryable: false,
      message: 'http_410: Gone',
    });
    expect(classifyPushError({ statusCode: 404, message: 'Not Found' })).toMatchObject({
      isExpired: true,
      isRetryable: false,
      message: 'http_404: Not Found',
    });
    expect(classifyPushError({ statusCode: 403, body: 'VapidPkHashMismatch', message: 'Received unexpected response code' })).toMatchObject({
      isExpired: false,
      isRetryable: false,
      message: 'http_403: VapidPkHashMismatch',
    });
    expect(classifyPushError({ statusCode: 503, message: 'Unavailable' })).toMatchObject({
      isExpired: false,
      isRetryable: true,
    });

    expect(computeRetryBackoffSeconds(1)).toBe(30);
    expect(computeRetryBackoffSeconds(2)).toBe(120);
    expect(computeRetryBackoffSeconds(3)).toBe(600);
    expect(computeRetryBackoffSeconds(4)).toBe(1800);
    expect(computeRetryBackoffSeconds(5)).toBe(7200);
  });

  it('builds structured push payload with grouped tag and safe relative URL', () => {
    const payload = buildPushNotificationPayload({
      delivery_id: 'd-1',
      notification_id: 'n-1',
      couple_id: 'c-1',
      recipient_id: 'u-b',
      dedupe_key: 'factory_ready:j-1:20261223120000',
      attempts: 1,
      max_attempts: 5,
      kind: 'factory_ready',
      title_vi: 'Lò Bánh Mì đã hoàn thành!',
      body_vi: 'Đã xong 1 Bánh Mì Bơ',
      metadata: { route: 'factory', factory_id: 'bakery', job_id: 'j-1', tag: 'factory_ready:bakery' },
      created_at: '2026-12-23T12:00:00Z',
    });

    expect(payload.tag).toBe('factory_ready:bakery');
    expect(payload.url).toBe('./?notif_route=factory&factory_id=bakery&job_id=j-1');
    expect(payload.route).toBe('factory');
    expect(payload.notification_id).toBe('n-1');
    expect(buildPushUrlFromMetadata('message_sent')).toBe('./?notif_route=mailbox');
  });
});
