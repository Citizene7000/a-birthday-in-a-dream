import { Sparkles } from 'lucide-react';
import type { CSSProperties } from 'react';
import { uiText } from '../config/uiText';
import type { SoundEffectsApi } from '../hooks/useSoundEffects';

const MIN_LEVEL = 0.1;

/**
 * A small switch (and volume) for the interactive sound effects. It sits beside the music player but
 * is independent of it: it never touches the music, and the music controls never touch this.
 * Nothing is shown when the effects are off in the config, unsupported, or none of the files loaded.
 */
export function SoundEffectsControl({ sfx }: { sfx: SoundEffectsApi }) {
  if (!sfx.available) return null;
  const text = uiText.sfx;
  const level = Math.max(MIN_LEVEL, sfx.level);
  const fill = `${((level - MIN_LEVEL) / (1 - MIN_LEVEL)) * 100}%`;

  return (
    <div className="sfx" role="group" aria-label={text.group} data-testid="sfx-control" data-on={sfx.on}>
      <button
        type="button"
        className="sfx-toggle"
        data-testid="sfx-toggle"
        onClick={sfx.toggle}
        aria-pressed={sfx.on}
        aria-label={text.name}
        title={sfx.on ? text.turnOff : text.turnOn}
      >
        <Sparkles size={18} aria-hidden="true" />
        {!sfx.on && <span className="sfx-slash" aria-hidden="true" />}
      </button>
      {sfx.on && (
        <input
          type="range"
          className="sfx-volume"
          data-testid="sfx-volume"
          min={MIN_LEVEL}
          max={1}
          step={0.05}
          value={level}
          style={{ '--fill': fill } as CSSProperties}
          aria-label={text.volume}
          aria-valuetext={`${Math.round(level * 100)}%`}
          onChange={(event) => sfx.setLevel(Number(event.currentTarget.value))}
          onPointerUp={sfx.preview}
          onKeyUp={sfx.preview}
        />
      )}
    </div>
  );
}
