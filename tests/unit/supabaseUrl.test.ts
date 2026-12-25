import { describe, expect, it } from 'vitest';
import { formatErrorVi, normalizeSupabaseUrl } from '@/lib/supabase';

describe('normalizeSupabaseUrl', () => {
  it('returns empty string for blank values', () => {
    expect(normalizeSupabaseUrl('')).toBe('');
    expect(normalizeSupabaseUrl('   ')).toBe('');
  });

  it('strips accidental /rest/v1/ and other service path suffixes', () => {
    expect(normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/')).toBe(
      'https://abc.supabase.co'
    );
    expect(normalizeSupabaseUrl('https://abc.supabase.co/rest/v1')).toBe(
      'https://abc.supabase.co'
    );
    expect(normalizeSupabaseUrl('  https://abc.supabase.co/auth/v1/  ')).toBe(
      'https://abc.supabase.co'
    );
    expect(normalizeSupabaseUrl('https://abc.supabase.co/')).toBe('https://abc.supabase.co');
  });

  it('preserves valid custom subpaths without trailing slashes', () => {
    expect(normalizeSupabaseUrl('https://example.com/supabase/')).toBe(
      'https://example.com/supabase'
    );
  });

  it('maps Invalid path specified in request URL to Vietnamese hint', () => {
    expect(formatErrorVi({ message: 'Invalid path specified in request URL' })).toContain(
      '/rest/v1/'
    );
  });

  it('distinguishes email hourly rate limit from generic request rate limit', () => {
    expect(
      formatErrorVi({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' })
    ).toContain('SMTP riêng');
    expect(
      formatErrorVi({
        code: 'over_email_send_rate_limit',
        message: 'For security purposes, you can only request this after 45 seconds.',
      })
    ).toContain('45 giây');
    expect(
      formatErrorVi({ code: 'over_email_send_rate_limit', message: 'Too many requests' })
    ).toContain('1 giờ');
    expect(
      formatErrorVi({ code: 'over_request_rate_limit', message: 'request rate limit reached' })
    ).toBe('Thao tác quá nhanh, vui lòng đợi một chút.');
    expect(
      formatErrorVi({
        code: 'email_address_not_authorized',
        message: 'Email address not authorized',
      })
    ).toContain('SMTP riêng');
  });
});
