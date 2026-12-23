import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PetAvatar } from '@/components/illustrations/GameArt';
import { SetupGuideScreen } from '@/components/auth/SetupGuideScreen';
import type { PetSpecies } from '@/types/game';

describe('UI Components', () => {
  it('renders every PetAvatar species using unified 2.5D sprite sheets with colors and accessories', () => {
    const species: PetSpecies[] = ['dog', 'cat', 'bunny', 'panda', 'fox', 'shiba'];
    const { rerender } = render(<PetAvatar species="bunny" accessory="acc_bow_pink" />);
    for (const sp of species) {
      rerender(<PetAvatar species={sp} colorVariant="peach" accessory="acc_crown_gold" sleeping={false} />);
      const avatar = document.querySelector(`[data-pet-avatar="${sp}"]`);
      expect(avatar).toBeInTheDocument();
      expect(avatar?.getAttribute('data-color-variant')).toBe('peach');
      expect(avatar?.getAttribute('data-accessory')).toBe('acc_crown_gold');
      expect(avatar?.innerHTML).toContain(`${sp}_sheet.png`);
    }
  });

  it('renders honest SetupGuideScreen when Supabase env is not yet configured', () => {
    render(<SetupGuideScreen />);
    expect(screen.getByText('Together Garden')).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_URL/)).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_ANON_KEY/)).toBeInTheDocument();
  });
});
