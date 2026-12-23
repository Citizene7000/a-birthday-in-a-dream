import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SfxName } from '../config/soundEffects';
import type { BirthdayConfig } from '../types/birthday';
import { assetUrl } from '../utils/loadConfig';
import { SoundEffects, type PlayOptions, type SfxStatus } from '../utils/soundEffects';
import { readStorage, writeStorage } from '../utils/storage';

/** Kept apart from the music's "abiad:music": muting one never touches the other. */
const PREFERENCE_KEY = 'abiad:sfx';

interface Preference {
  on: boolean;
  /** 0 to 1, a share of the configured volume. */
  level: number;
}

function readPreference(): Preference {
  try {
    const parsed = JSON.parse(readStorage(PREFERENCE_KEY) ?? '{}') as Partial<Preference>;
    const level = typeof parsed.level === 'number' && Number.isFinite(parsed.level) ? parsed.level : 1;
    return { on: parsed.on !== false, level: Math.min(1, Math.max(0, level)) };
  } catch {
    return { on: true, level: 1 };
  }
}

export interface SoundEffectsApi {
  /** Worth showing a control for: switched on in the config, supported, and at least one file loaded. */
  available: boolean;
  status: SfxStatus;
  /** The visitor's switch. */
  on: boolean;
  /** The visitor's volume, 0 to 1. */
  level: number;
  /** Call inside a click or tap. */
  unlock: () => void;
  play: (name: SfxName, options?: PlayOptions) => void;
  stopAll: () => void;
  /** Start downloading the files; harmless to call repeatedly. */
  prefetch: () => void;
  toggle: () => void;
  setLevel: (level: number) => void;
  /** A short tick so a visitor can judge the volume they just set. */
  preview: () => void;
}

/**
 * Owns the sound-effects engine for the lifetime of the page. The engine is created on first use and
 * released on unmount; the callbacks it returns never change, so effects that list them as
 * dependencies do not re-run when the control re-renders.
 */
export function useSoundEffects(config: BirthdayConfig['soundEffects']): SoundEffectsApi {
  const settings = useRef(config);
  settings.current = config;
  const preference = useRef<Preference>(readPreference());
  const engine = useRef<SoundEffects | null>(null);
  const [status, setStatus] = useState<SfxStatus>('idle');
  const [on, setOn] = useState(preference.current.on);
  const [level, setLevelState] = useState(preference.current.level);

  const get = useCallback((): SoundEffects => {
    if (!engine.current) {
      const created = new SoundEffects({
        enabled: settings.current.enabled,
        volume: settings.current.volume,
        sounds: Object.fromEntries(
          Object.entries(settings.current.sounds).map(([name, path]) => [name, path ? assetUrl(path) : '']),
        ),
        onStatus: setStatus,
      });
      created.setEnabled(preference.current.on);
      created.setLevel(preference.current.level);
      engine.current = created;
    }
    return engine.current;
  }, []);

  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
      setStatus('idle');
    },
    [],
  );

  const save = useCallback((change: Partial<Preference>) => {
    preference.current = { ...preference.current, ...change };
    writeStorage(PREFERENCE_KEY, JSON.stringify(preference.current));
  }, []);

  const unlock = useCallback(() => get().unlock(), [get]);
  const prefetch = useCallback(() => get().prefetch(), [get]);
  const play = useCallback((name: SfxName, options?: PlayOptions) => engine.current?.play(name, options), []);
  const stopAll = useCallback(() => engine.current?.stopAll(), []);
  const preview = useCallback(() => engine.current?.play('buttonTap'), []);

  const toggle = useCallback(() => {
    const next = !preference.current.on;
    save({ on: next });
    setOn(next);
    const sfx = get();
    sfx.setEnabled(next);
    if (next) {
      sfx.unlock(); // the toggle is itself a tap, so this is a valid moment to wake audio
      sfx.play('buttonTap');
    }
  }, [get, save]);

  const setLevel = useCallback(
    (value: number) => {
      const next = Math.min(1, Math.max(0, value));
      save({ level: next });
      setLevelState(next);
      get().setLevel(next);
    },
    [get, save],
  );

  const available = config.enabled && status === 'ready';
  return useMemo(
    () => ({ available, status, on, level, unlock, play, stopAll, prefetch, toggle, setLevel, preview }),
    [available, status, on, level, unlock, play, stopAll, prefetch, toggle, setLevel, preview],
  );
}
