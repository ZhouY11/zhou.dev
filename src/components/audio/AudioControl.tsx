import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { AUDIO_SERVER_SNAPSHOT, spaceAudioEngine } from '@/audio/space-audio';

const subscribeAudio = (listener: () => void) => spaceAudioEngine.subscribe(listener);
const getAudioSnapshot = () => spaceAudioEngine.getSnapshot();
const getAudioServerSnapshot = () => AUDIO_SERVER_SNAPSHOT;

export default function AmbientAudioControl() {
  const snapshot = useSyncExternalStore(subscribeAudio, getAudioSnapshot, getAudioServerSnapshot);
  const [audioOpen, setAudioOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    spaceAudioEngine.enterHome();
    return () => {
      spaceAudioEngine.leaveHome();
    };
  }, []);

  useEffect(() => {
    if (!audioOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAudioOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAudioOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [audioOpen]);

  const isActive = snapshot.isPlaying || snapshot.pausedByLeave;
  const canControl = snapshot.hasSource;

  const handleTriggerClick = () => {
    if (canControl && snapshot.awaitingGesture) {
      spaceAudioEngine.start(snapshot.volume);
    }
    setAudioOpen((prev) => !prev);
  };

  const toggleAudio = () => {
    if (!canControl) return;
    if (isActive) {
      spaceAudioEngine.stop();
    } else {
      spaceAudioEngine.start(snapshot.volume);
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    if (!canControl) return;
    if (!isActive && nextVol > 0) {
      spaceAudioEngine.start(nextVol);
    } else {
      spaceAudioEngine.setVolume(nextVol);
    }
  };

  const triggerLabel = !snapshot.hasSource
    ? '暂无音源'
    : snapshot.loadError
      ? '加载失败'
      : snapshot.isPlaying
        ? '声效开启'
        : snapshot.pausedByLeave
          ? '声效暂停'
          : snapshot.awaitingGesture
            ? '轻触开启'
            : '声效关闭';

  const triggerAriaLabel = !snapshot.hasSource
    ? '空间声场控制（暂未配置外部音频资源）'
    : snapshot.loadError
      ? '空间声场控制（音频加载失败，点击重试）'
      : snapshot.isPlaying
        ? '空间声场控制（首页声场开启中）'
        : snapshot.awaitingGesture
          ? '空间声场控制（等待页面首次交互后自动开启）'
          : '空间声场控制（已静音）';

  const showTrackMeta =
    snapshot.hasSource &&
    !snapshot.loadError &&
    snapshot.trackCount > 1 &&
    snapshot.activeTrackIndex >= 0;

  return (
    <div
      ref={containerRef}
      data-audio-status={snapshot.status}
      data-audio-has-source={snapshot.hasSource ? 'true' : 'false'}
      data-audio-track-count={String(snapshot.trackCount)}
      data-audio-active-track={String(snapshot.activeTrackIndex)}
      data-audio-failed-tracks={String(snapshot.failedTrackCount)}
      className="relative flex shrink-0 items-center"
    >
      <button
        type="button"
        onClick={handleTriggerClick}
        aria-expanded={audioOpen}
        aria-label={triggerAriaLabel}
        className="audio-trigger-btn inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-highlight/10 bg-highlight/[0.04] px-3.5 py-2 text-xs font-medium whitespace-nowrap text-fg transition-all duration-300 hover:border-highlight/25 hover:bg-highlight/[0.09]"
      >
        {snapshot.hasSource && snapshot.isPlaying ? (
          <Volume2 className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
        ) : snapshot.hasSource && snapshot.awaitingGesture ? (
          <Volume2 className="h-3.5 w-3.5 text-brand/70" aria-hidden="true" />
        ) : (
          <VolumeX className="h-3.5 w-3.5 text-fg-subtle" aria-hidden="true" />
        )}
        <span>{triggerLabel}</span>
      </button>

      {audioOpen && (
        <div
          className="liquid-glass liquid-glass-popover absolute top-12 right-0 z-50 w-64 rounded-2xl p-4"
          role="dialog"
          aria-label="空间氛围声场设置"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-fg">空间声场</span>
            <button
              type="button"
              onClick={toggleAudio}
              disabled={!canControl}
              className="liquid-glass-button cursor-pointer rounded-full px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isActive ? '暂停' : snapshot.loadError ? '重试' : '开启'}
            </button>
          </div>
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between text-[11px] text-fg-muted">
              <span>音量增益</span>
              <span className="font-mono-tabular">{Math.round(snapshot.volume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={snapshot.volume}
              disabled={!canControl}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              className="cosmic-slider w-full disabled:opacity-45"
              aria-label="环境音量"
            />
          </label>
          {!snapshot.hasSource ? (
            <p className="mt-2.5 text-[11px] leading-relaxed text-fg-subtle">
              暂未配置外部音频资源，接入后仅在首页自动启用。
            </p>
          ) : snapshot.loadError ? (
            <p className="mt-2.5 text-[11px] leading-relaxed text-destructive/90">
              {snapshot.trackCount > 1
                ? `已尝试全部 ${snapshot.trackCount} 个背景音频均加载失败，请检查地址后点击重试。`
                : '外部音频加载失败，请检查音频地址是否有效且可访问。'}
            </p>
          ) : snapshot.awaitingGesture ? (
            <p className="mt-2.5 text-[11px] leading-relaxed text-fg-subtle">
              因浏览器安全策略限制，点击页面任意处即自动从头开启首页声场。
            </p>
          ) : showTrackMeta ? (
            <p className="mt-2.5 text-[11px] leading-relaxed text-fg-subtle">
              音轨 {snapshot.activeTrackIndex + 1} / {snapshot.trackCount}
              {snapshot.failedTrackCount > 0
                ? ` · 已自动跳过 ${snapshot.failedTrackCount} 个异常音源`
                : ' · 仅在首页沉浸播放'}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
