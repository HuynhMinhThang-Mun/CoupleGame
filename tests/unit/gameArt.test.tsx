import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PetAvatar } from '@/components/illustrations/GameArt';
import { SetupGuideScreen } from '@/components/auth/SetupGuideScreen';
import type { PetSpecies } from '@/types/game';

describe('UI Components', () => {
  it('renders every PetAvatar species using the shared real pet sprite sheet registry', () => {
    const species: PetSpecies[] = ['dog', 'cat', 'bunny', 'panda', 'fox', 'shiba'];
    const { rerender, container } = render(<PetAvatar species="bunny" accessory="acc_bow_pink" />);
    for (const sp of species) {
      rerender(<PetAvatar species={sp} colorVariant="peach" accessory="acc_crown_gold" sleeping={false} />);
      const avatar = container.querySelector(`[data-pet-species="${sp}"]`);
      expect(avatar).toBeInTheDocument();
      expect(avatar?.getAttribute('data-pet-sheet')).toMatch(/_sheet$/);
    }
  });

  it('renders honest SetupGuideScreen when Supabase env is not yet configured', () => {
    render(<SetupGuideScreen />);
    expect(screen.getByText('Together Garden')).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_URL/)).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_ANON_KEY/)).toBeInTheDocument();
  });
});
