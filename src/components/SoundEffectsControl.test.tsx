import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SoundEffectsApi } from '../hooks/useSoundEffects';
import { SoundEffectsControl } from './SoundEffectsControl';

const api = (change: Partial<SoundEffectsApi> = {}): SoundEffectsApi => ({
  available: true,
  status: 'ready',
  on: true,
  level: 1,
  unlock: vi.fn(),
  play: vi.fn(),
  stopAll: vi.fn(),
  prefetch: vi.fn(),
  toggle: vi.fn(),
  setLevel: vi.fn(),
  preview: vi.fn(),
  ...change,
});

describe('SoundEffectsControl', () => {
  it('shows nothing when the effects are unavailable (off in the config, unsupported, or files missing)', () => {
    const { container } = render(<SoundEffectsControl sfx={api({ available: false })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('has a labelled switch whose state is exposed to assistive technology', () => {
    render(<SoundEffectsControl sfx={api({ on: true })} />);
    const toggle = screen.getByRole('button', { name: 'Sound effects' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveAttribute('title', 'Turn sound effects off');
    expect(screen.getByRole('group', { name: 'Sound effects' })).toBeInTheDocument();
  });

  it('shows the off state clearly and hides the volume while off', () => {
    render(<SoundEffectsControl sfx={api({ on: false })} />);
    const toggle = screen.getByRole('button', { name: 'Sound effects' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveAttribute('title', 'Turn sound effects on');
    expect(toggle.querySelector('.sfx-slash')).not.toBeNull();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  it('toggles from a tap', () => {
    const sfx = api();
    render(<SoundEffectsControl sfx={sfx} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sound effects' }));
    expect(sfx.toggle).toHaveBeenCalledTimes(1);
  });

  it('has a labelled volume slider that reports its value in words and previews on release', () => {
    const sfx = api({ level: 0.5 });
    render(<SoundEffectsControl sfx={sfx} />);
    const slider = screen.getByRole('slider', { name: 'Sound effects volume' });
    expect(slider).toHaveValue('0.5');
    expect(slider).toHaveAttribute('aria-valuetext', '50%');
    fireEvent.change(slider, { target: { value: '0.8' } });
    expect(sfx.setLevel).toHaveBeenCalledWith(0.8);
    fireEvent.pointerUp(slider);
    fireEvent.keyUp(slider, { key: 'ArrowRight' });
    expect(sfx.preview).toHaveBeenCalledTimes(2);
  });

  it('never lets the slider rest on silence while the switch says on', () => {
    render(<SoundEffectsControl sfx={api({ level: 0 })} />);
    expect(screen.getByRole('slider')).toHaveValue('0.1');
  });

  it('does not mention music anywhere in its labels', () => {
    render(<SoundEffectsControl sfx={api()} />);
    expect(screen.queryByRole('button', { name: /music/i })).not.toBeInTheDocument();
  });
});
