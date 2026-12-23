import { Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { uiText } from '../config/uiText';
import type { BackgroundMusic } from '../hooks/useBackgroundMusic';

export function MusicPlayer({ music }: { music: BackgroundMusic }) {
  if (!music.enabled) return null;
  const text = uiText.music;

  if (music.status === 'unavailable') {
    return (
      <div className="music music-off" role="status" data-testid="music-player">
        <Music size={16} aria-hidden="true" />
        <span>{text.unavailable}</span>
      </div>
    );
  }

  const playing = music.status === 'playing';
  return (
    <div className="music" role="group" aria-label={text.group} data-testid="music-player" data-status={music.status}>
      {music.status === 'blocked' && <span className="music-note">{text.blocked}</span>}
      <button type="button" onClick={music.togglePlay} aria-label={playing ? text.pause : text.play} title={playing ? text.pause : text.play}>
        {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
      <button type="button" onClick={music.toggleMute} aria-label={music.muted ? text.unmute : text.mute} title={music.muted ? text.unmute : text.mute} aria-pressed={music.muted}>
        {music.muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
