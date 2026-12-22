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
});
