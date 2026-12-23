import { useCallback, useEffect, useRef, useState } from 'react';
import type { BirthdayConfig } from '../types/birthday';
import { assetUrl } from '../utils/loadConfig';
import { readStorage, writeStorage } from '../utils/storage';

const PREFERENCE_KEY = 'abiad:music';

export type MusicStatus = 'idle' | 'playing' | 'paused' | 'blocked' | 'unavailable';

export interface BackgroundMusic {
  enabled: boolean;
  status: MusicStatus;
  muted: boolean;
  /** Call from a user gesture. Respects an earlier "pause" choice and never restarts a playing track. */
  start: () => void;
  togglePlay: () => void;
  toggleMute: () => void;
}

interface Preference {
  muted: boolean;
  paused: boolean;
}

function readPreference(): Preference {
  try {
    const parsed = JSON.parse(readStorage(PREFERENCE_KEY) ?? '{}') as Partial<Preference>;
    return { muted: parsed.muted === true, paused: parsed.paused === true };
  } catch {
    return { muted: false, paused: false };
  }
}

export function useBackgroundMusic(music: BirthdayConfig['music']): BackgroundMusic {
  const { enabled, src, volume } = music;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preference = useRef<Preference>(readPreference());
  const [status, setStatus] = useState<MusicStatus>('idle');
  const [muted, setMuted] = useState(preference.current.muted);

  const save = useCallback((change: Partial<Preference>) => {
    preference.current = { ...preference.current, ...change };
    writeStorage(PREFERENCE_KEY, JSON.stringify(preference.current));
  }, []);

  useEffect(() => {
    if (!enabled || !src || typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'metadata';
    audio.volume = volume;
    audio.muted = preference.current.muted;

    const onPlaying = () => setStatus('playing');
    const onPause = () => setStatus((s) => (s === 'unavailable' ? s : 'paused'));
    const onError = () => setStatus('unavailable');
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    audio.src = assetUrl(src);
    audioRef.current = audio;
    setStatus('idle');

    return () => {
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, [enabled, src, volume]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audio.paused) return; // already playing: never restart or stack a second play()
    const onRejected = (error: unknown) => {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'AbortError') return;
      setStatus(name === 'NotAllowedError' ? 'blocked' : 'unavailable');
    };
    try {
      // Older browsers return nothing from play().
      (audio.play() as Promise<void> | undefined)?.catch(onRejected);
    } catch (error) {
      onRejected(error);
    }
  }, []);

  const start = useCallback(() => {
    if (!preference.current.paused) play();
  }, [play]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      save({ paused: false });
      play();
    } else {
      save({ paused: true });
      audio.pause();
    }
  }, [play, save]);

  const toggleMute = useCallback(() => {
    const next = !preference.current.muted;
    save({ muted: next });
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  }, [save]);

  return { enabled: enabled && Boolean(src), status, muted, start, togglePlay, toggleMute };
}
