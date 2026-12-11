import { Music2 } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { AUDIO_SPECTRUM_BINS, spaceAudioEngine } from '@/audio/space-audio';

const FREQUENCY_BANDS = [
  [0, 2],
  [2, 5],
  [5, 10],
  [10, 20],
  [20, 42],
] as const;

export default function AmbientAudioControl() {
  const snapshot = useSyncExternalStore(
    spaceAudioEngine.subscribe,
    spaceAudioEngine.getSnapshot,
    spaceAudioEngine.getServerSnapshot,
  );
  const meterRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    spaceAudioEngine.enterHome();
    return () => spaceAudioEngine.leaveHome();
  }, []);

  useEffect(() => {
    const meter = meterRef.current;
    if (!snapshot.isPlaying || !meter) return;

    const bars = meter.querySelectorAll<HTMLElement>('.site-audio-bar');
    const bins = new Uint8Array(AUDIO_SPECTRUM_BINS);
    const bandAverages = new Float32Array(FREQUENCY_BANDS.length);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let lastSample = 0;

    const update = (time: number) => {
      if (time - lastSample >= 32) {
        lastSample = time;
        const hasSpectrum = spaceAudioEngine.readSpectrum(bins);
        meter.toggleAttribute('data-reactive', hasSpectrum);

        if (hasSpectrum) {
          FREQUENCY_BANDS.forEach(([start, end], index) => {
            const peak = Math.max(...bins.subarray(start, end)) / 255;
            const rise = peak - bandAverages[index];
            bandAverages[index] += rise * 0.12;
            const level = Math.min(1, peak * 0.82 + Math.max(0, rise) * 1.8);
            const height = 0.12 + level * 0.88;
            bars[index]?.style.setProperty('--audio-level', height.toFixed(3));
          });
        }
      }
      frame = requestAnimationFrame(update);
    };

    const stopMeter = () => {
      cancelAnimationFrame(frame);
      meter.removeAttribute('data-reactive');
      bandAverages.fill(0);
      bars.forEach((bar) => bar.style.removeProperty('--audio-level'));
    };

    const syncMotion = () => {
      stopMeter();
      if (!motion.matches) frame = requestAnimationFrame(update);
    };

    syncMotion();
    motion.addEventListener('change', syncMotion);
    return () => {
      motion.removeEventListener('change', syncMotion);
      stopMeter();
    };
  }, [snapshot.isPlaying]);

  const isActive = snapshot.isPlaying || snapshot.pausedByLeave || snapshot.status === 'starting';
  const title = !snapshot.hasSource
    ? '暂无背景音乐'
    : isActive
      ? '暂停背景音乐'
      : snapshot.status === 'paused'
        ? '继续播放背景音乐'
        : '开启背景音乐';

  return (
    <div
      data-audio-control
      data-audio-status={snapshot.status}
      data-audio-has-source={String(snapshot.hasSource)}
      data-audio-track-count={String(snapshot.trackCount)}
      data-audio-active-track={String(snapshot.activeTrackIndex)}
      data-audio-failed-tracks={String(snapshot.failedTrackCount)}
    >
      <button
        type="button"
        className="site-header-icon-button"
        aria-label="背景音乐"
        aria-pressed={isActive}
        title={title}
        disabled={!snapshot.hasSource}
        onClick={() => {
          if (isActive) spaceAudioEngine.pause();
          else spaceAudioEngine.start(snapshot.volume);
        }}
      >
        {snapshot.isPlaying ? (
          <span ref={meterRef} className="site-audio-meter" aria-hidden="true">
            {FREQUENCY_BANDS.map(([start]) => (
              <span key={start} className="site-audio-bar" />
            ))}
          </span>
        ) : (
          <Music2 className="size-5" aria-hidden="true" />
        )}
      </button>
      <span className="sr-only" role="status">
        {snapshot.loadError
          ? '背景音乐加载失败，可以再次点击尝试。'
          : snapshot.status === 'autoplay-blocked'
            ? '浏览器已阻止背景音乐自动播放。'
            : ''}
      </span>
    </div>
  );
}
