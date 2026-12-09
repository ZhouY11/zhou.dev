import { type ExternalAudioConfig, resolveAudioConfig } from './audio-config';
import {
  type AudioLifecycleState,
  type AudioPlaybackStatus,
  createAudioLifecycleState,
  isHomeRoutePath,
  reduceAudioAutoStartAttempt,
  reduceAudioGestureUnlock,
  reduceAudioLeaveOrInterrupt,
  reduceAudioLoadError,
  reduceAudioManualStart,
  reduceAudioManualStop,
  reduceAudioTabHidden,
  reduceAudioTabReturn,
} from './audio-lifecycle';
import {
  advancePlaylistOnEnded,
  type AmbientPlaybackMode,
  type AudioPlaylistState,
  createAudioPlaylistState,
  handleTrackFailure,
  resetAudioPlaylistToStart,
  shouldEnableNativeElementLoop,
  type TrackFailureReason,
} from './audio-playlist';
import { computeHorizonAudioEffect, type HorizonAudioEffect } from './horizon-audio-effect';

const SESSION_DISABLED_KEY = 'zhou_ambient_audio_manual_off';
const STORAGE_VOLUME_KEY = 'zhou_ambient_audio_volume';
const TRACK_LOAD_TIMEOUT_MS = 8000;

export interface AudioPreferences {
  enabled: boolean;
  volume: number;
}

export interface AudioEngineSnapshot {
  status: AudioPlaybackStatus;
  isPlaying: boolean;
  awaitingGesture: boolean;
  pausedByLeave: boolean;
  hasSource: boolean;
  loadError: boolean;
  volume: number;
  activeTrackIndex: number;
  trackCount: number;
  failedTrackCount: number;
}

const INITIAL_CONFIG = resolveAudioConfig();

export const AUDIO_SERVER_SNAPSHOT: AudioEngineSnapshot = Object.freeze({
  status: 'idle',
  isPlaying: false,
  awaitingGesture: false,
  pausedByLeave: false,
  hasSource: INITIAL_CONFIG.hasAmbientSource,
  loadError: false,
  volume: 0.42,
  activeTrackIndex: INITIAL_CONFIG.hasAmbientSource ? 0 : -1,
  trackCount: INITIAL_CONFIG.ambientUrls.length,
  failedTrackCount: 0,
});

const SERVER_SNAPSHOT = AUDIO_SERVER_SNAPSHOT;

export function loadAudioPreferences(): AudioPreferences {
  if (typeof window === 'undefined') {
    return { enabled: true, volume: 0.42 };
  }
  try {
    const rawVol = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    const parsedVol = rawVol ? parseFloat(rawVol) : 0.42;
    const volume = Number.isFinite(parsedVol) ? Math.min(1, Math.max(0, parsedVol)) : 0.42;
    const manuallyOff = window.sessionStorage.getItem(SESSION_DISABLED_KEY) === 'true';
    return { enabled: !manuallyOff, volume };
  } catch {
    return { enabled: true, volume: 0.42 };
  }
}

export function saveAudioPreferences(enabled: boolean, volume: number): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.sessionStorage.removeItem(SESSION_DISABLED_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_DISABLED_KEY, 'true');
    }
    window.localStorage.setItem(STORAGE_VOLUME_KEY, String(volume));
  } catch {
    // Ignore storage quota errors
  }
}

function isAutoplayBlockedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'NotAllowedError' || name === 'AbortError';
}

function isCrossOriginUrl(url: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const resolved = new URL(url, window.location.href);
    return resolved.origin !== window.location.origin;
  } catch {
    return /^https?:\/\//i.test(url);
  }
}

/**
 * Home-only External Space Audio Engine:
 * - Automatically starts from Track 0 (0:00) upon entering `/` (or unlocks cleanly on
 *   first interaction if browser autoplay policy requires a gesture).
 * - Supports multiple ambient audio files (`ambientUrls`) with 3-stage fallback:
 *   1) Cross-origin CORS retry-without-CORS on the same track
 *   2) Automatic skip & fallback to the next healthy candidate on error/timeout
 *   3) Graceful terminal error state with zero infinite loops when all fail
 * - Strictly scoped to the Home page (`/`): interrupts & tears down completely when
 *   leaving `/` or hiding the page (no background residency), and replays from start
 *   upon returning to `/`.
 */
export class SpaceAmbientEngine {
  private activeMediaEl: HTMLAudioElement | null = null;
  private activeMediaUrl = '';
  private mediaFadeTimer: number | null = null;
  private loadWatchdogTimer: number | null = null;
  private stopTimeoutTimer: number | null = null;
  private lastSfxAtMs = 0;

  // Web Audio post-processing filter chain exclusively shaping the external HTMLAudioElement
  private ctx: AudioContext | null = null;
  private mediaSourceNode: MediaElementAudioSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private routedViaWebAudio = false;

  private volume = 0.42;
  private activeConfig: ExternalAudioConfig = INITIAL_CONFIG;
  private customAmbientUrlsOverride: string[] | null = null;
  private customPlaybackModeOverride: AmbientPlaybackMode | null = null;
  private playlist: AudioPlaylistState = createAudioPlaylistState(
    INITIAL_CONFIG.ambientUrls,
    INITIAL_CONFIG.playbackMode,
    INITIAL_CONFIG.loop,
  );
  private loadError = false;
  private currentEffect: HorizonAudioEffect = computeHorizonAudioEffect(0);
  private hasWrittenEffectTelemetry = false;

  private isOnHome = false;
  private generation = 0;
  private lifecycle: AudioLifecycleState = createAudioLifecycleState(true);
  private snapshot: AudioEngineSnapshot = SERVER_SNAPSHOT;
  private listeners = new Set<() => void>();
  private lifecycleListenersInstalled = false;
  private gestureListenersInstalled = false;
  private gestureCleanup: (() => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const prefs = loadAudioPreferences();
      this.volume = prefs.volume;
      this.activeConfig = this.getEffectiveConfig();
      this.playlist = createAudioPlaylistState(
        this.activeConfig.ambientUrls,
        this.activeConfig.playbackMode,
        this.activeConfig.loop,
      );
      this.lifecycle = createAudioLifecycleState(prefs.enabled);
      this.snapshot = this.buildSnapshot();
    }
  }

  private buildSnapshot(): AudioEngineSnapshot {
    const cfg = this.getEffectiveConfig();
    return {
      status: this.lifecycle.status,
      isPlaying: this.lifecycle.status === 'playing',
      awaitingGesture: this.lifecycle.status === 'awaiting-gesture',
      pausedByLeave: this.lifecycle.status === 'paused-away',
      hasSource: cfg.hasAmbientSource,
      loadError: this.loadError,
      volume: this.volume,
      activeTrackIndex: this.playlist.currentIndex,
      trackCount: this.playlist.tracks.length,
      failedTrackCount: this.playlist.failedIndices.length,
    };
  }

  public getSnapshot = (): AudioEngineSnapshot => {
    return this.snapshot;
  };

  public getServerSnapshot = (): AudioEngineSnapshot => {
    return SERVER_SNAPSHOT;
  };

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    });
  }

  public setCustomAmbientUrl(url: string | null): void {
    this.setCustomAmbientUrls(url ? [url] : null);
  }

  public setCustomAmbientUrls(urls: string[] | null, playbackMode?: AmbientPlaybackMode): void {
    this.customAmbientUrlsOverride = urls ? urls.map((u) => u.trim()).filter(Boolean) : null;
    this.customPlaybackModeOverride = playbackMode ?? null;
    this.loadError = false;
    this.generation += 1;
    this.teardownMediaAndContext();
    const cfg = this.getEffectiveConfig();
    this.activeConfig = cfg;
    this.playlist = createAudioPlaylistState(cfg.ambientUrls, cfg.playbackMode, cfg.loop);

    if (
      this.isOnHome &&
      cfg.hasAmbientSource &&
      !this.lifecycle.userManuallyDisabled &&
      !document.hidden
    ) {
      const started = this.beginTrackPlayback(this.generation, false);
      this.lifecycle = reduceAudioAutoStartAttempt(this.lifecycle, started);
      if (!started && !this.loadError && this.lifecycle.status === 'awaiting-gesture') {
        this.installGestureUnlockListeners();
      }
    } else if (!cfg.hasAmbientSource) {
      this.lifecycle = reduceAudioLeaveOrInterrupt(this.lifecycle);
    }
    this.emit();
  }

  private getEffectiveConfig(): ExternalAudioConfig {
    const base = resolveAudioConfig();
    if (this.customAmbientUrlsOverride !== null) {
      return resolveAudioConfig({
        ambientUrls: this.customAmbientUrlsOverride,
        rippleUrl: base.rippleUrl,
        playbackMode: this.customPlaybackModeOverride ?? base.playbackMode,
        loop: base.loop,
      });
    }
    return base;
  }

  private targetMediaVolume(): number {
    return Math.min(1, Math.max(0, this.volume * 0.72 * this.currentEffect.gainMultiplier));
  }

  private syncTelemetryAttributes(effect: HorizonAudioEffect): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.audioHorizonEffect = effect.intensity.toFixed(3);
    document.documentElement.dataset.audioLowpassHz = String(Math.round(effect.lowpassCutoffHz));
  }

  /**
   * Called from the black-hole timeline loop to sculpt the external background audio
   * with a deep, hushed cosmic stillness across Phase 03 -> Phase 04 (strongest at Phase 03,
   * gradually opening back to full clarity during Phase 04 -> Phase 05).
   */
  public updateHorizonProgress(progress: number): void {
    const nextEffect = computeHorizonAudioEffect(progress);
    const delta = Math.abs(nextEffect.intensity - this.currentEffect.intensity);
    if (this.hasWrittenEffectTelemetry && delta <= 0.002) {
      return;
    }

    this.hasWrittenEffectTelemetry = true;
    this.currentEffect = nextEffect;
    this.syncTelemetryAttributes(nextEffect);

    if (!this.isOnHome || this.lifecycle.status !== 'playing') return;

    if (this.routedViaWebAudio && this.ctx && this.filterNode && this.gainNode) {
      const now = this.ctx.currentTime;
      this.filterNode.frequency.setTargetAtTime(nextEffect.lowpassCutoffHz, now, 0.08);
      this.filterNode.Q.setTargetAtTime(nextEffect.lowpassQ, now, 0.08);
      this.gainNode.gain.setTargetAtTime(this.targetMediaVolume(), now, 0.08);
    } else if (this.activeMediaEl && this.mediaFadeTimer === null) {
      this.activeMediaEl.volume = this.targetMediaVolume();
    }
  }

  /**
   * Entry point when arriving on Home (`/`).
   * Always resets track sequence to index 0 (`currentTime = 0`) and auto-starts playback
   * unless the user has explicitly muted audio in this session.
   */
  public enterHome(): void {
    if (typeof window === 'undefined') return;
    this.installPageLifecycleListeners();

    if (!isHomeRoutePath(window.location.pathname)) {
      this.leaveHome();
      return;
    }

    if (
      this.isOnHome &&
      (this.lifecycle.status === 'playing' || this.lifecycle.status === 'awaiting-gesture')
    ) {
      return;
    }

    if (this.isOnHome && this.lifecycle.status === 'paused-away') {
      this.resumeFromTabReturn();
      return;
    }

    this.isOnHome = true;
    this.generation += 1;
    const gen = this.generation;

    this.clearLoadWatchdog();
    this.teardownMediaAndContext();

    const cfg = this.getEffectiveConfig();
    this.activeConfig = cfg;
    this.playlist = createAudioPlaylistState(cfg.ambientUrls, cfg.playbackMode, cfg.loop);
    this.loadError = false;

    const prefs = loadAudioPreferences();
    this.volume = prefs.volume;

    this.lifecycle = createAudioLifecycleState(prefs.enabled);

    if (!cfg.hasAmbientSource) {
      this.syncTelemetryAttributes(this.currentEffect);
      this.emit();
      return;
    }

    if (!prefs.enabled) {
      this.syncTelemetryAttributes(this.currentEffect);
      this.emit();
      return;
    }

    if (document.hidden) {
      this.lifecycle = reduceAudioLeaveOrInterrupt(this.lifecycle);
      this.syncTelemetryAttributes(this.currentEffect);
      this.emit();
      return;
    }

    const startedImmediately = this.beginTrackPlayback(gen, false);
    if (gen !== this.generation) return;
    if (!this.loadError) {
      this.lifecycle = reduceAudioAutoStartAttempt(this.lifecycle, startedImmediately);
      if (!startedImmediately) {
        this.installGestureUnlockListeners();
      }
    }
    this.syncTelemetryAttributes(this.currentEffect);
    this.emit();
  }

  /** Backwards-compatible alias kept for any legacy caller */
  public bootstrapAutoPlay(): void {
    this.enterHome();
  }

  /**
   * Immediately interrupts and tears down audio when navigating off Home (`/`).
   * Eliminates background residency and resets playback position to the start.
   */
  public leaveHome(): void {
    if (!this.isOnHome && !this.activeMediaEl && !this.ctx && this.lifecycle.status === 'idle') {
      return;
    }
    this.isOnHome = false;
    this.generation += 1;
    this.removeGestureUnlockListeners();
    this.clearLoadWatchdog();
    this.teardownMediaAndContext();
    this.playlist = resetAudioPlaylistToStart(this.playlist);
    this.loadError = false;
    this.lifecycle = reduceAudioLeaveOrInterrupt(this.lifecycle);
    this.emit();
  }

  /**
   * Pauses active Home playback when switching tabs or minimizing/hiding the browser window,
   * preserving current track index and playback timestamp so returning resumes smoothly.
   */
  private pauseForTabHidden(): void {
    if (!this.isOnHome || this.lifecycle.status !== 'playing') {
      return;
    }
    this.lifecycle = reduceAudioTabHidden(this.lifecycle);
    this.clearLoadWatchdog();
    if (this.mediaFadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.mediaFadeTimer);
      this.mediaFadeTimer = null;
    }

    if (this.activeMediaEl && !this.activeMediaEl.paused) {
      try {
        this.activeMediaEl.pause();
      } catch {
        // ignore
      }
    }

    if (this.ctx && this.ctx.state === 'running') {
      try {
        if (this.gainNode) {
          const now = this.ctx.currentTime;
          this.gainNode.gain.cancelScheduledValues(now);
          this.gainNode.gain.setTargetAtTime(0, now, 0.03);
        }
        void this.ctx.suspend().catch(() => {});
      } catch {
        // ignore
      }
    }

    this.emit();
  }

  /**
   * Resumes Home playback from the exact paused position when switching back to the window/tab.
   */
  private resumeFromTabReturn(): void {
    if (
      !this.isOnHome ||
      this.lifecycle.userManuallyDisabled ||
      this.lifecycle.status !== 'paused-away' ||
      !this.lifecycle.wasPlayingBeforeHide
    ) {
      return;
    }

    if (!this.getEffectiveConfig().hasAmbientSource) {
      this.leaveHome();
      return;
    }

    if (this.activeMediaEl) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      const audio = this.activeMediaEl;
      const gen = this.generation;
      try {
        if (!this.routedViaWebAudio) {
          audio.volume = 0;
        } else if (this.gainNode && this.ctx) {
          const now = this.ctx.currentTime;
          this.gainNode.gain.cancelScheduledValues(now);
          this.gainNode.gain.setValueAtTime(0, now);
        }
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (
                gen !== this.generation ||
                this.activeMediaEl !== audio ||
                !this.isOnHome ||
                this.lifecycle.userManuallyDisabled ||
                this.lifecycle.status !== 'paused-away'
              ) {
                return;
              }
              this.lifecycle = reduceAudioTabReturn(this.lifecycle, true);
              this.fadeInActivePlayback(550);
              this.emit();
            })
            .catch((err) => {
              if (gen !== this.generation || this.activeMediaEl !== audio || !this.isOnHome) {
                return;
              }
              if (isAutoplayBlockedError(err)) {
                this.lifecycle = reduceAudioTabReturn(this.lifecycle, false);
                this.installGestureUnlockListeners();
                this.emit();
              } else {
                const trackIdx = this.playlist.currentIndex;
                const corsBypassed = this.playlist.corsBypassedIndices.includes(trackIdx);
                const url = trackIdx >= 0 ? (this.playlist.tracks[trackIdx] ?? '') : '';
                const useCors = !corsBypassed && isCrossOriginUrl(url);
                this.handleCurrentTrackFailure(
                  gen,
                  useCors ? 'cors-or-network' : 'decode-or-timeout',
                );
              }
            });
          return;
        }

        const ok = !audio.paused;
        this.lifecycle = reduceAudioTabReturn(this.lifecycle, ok);
        if (ok) {
          this.fadeInActivePlayback(550);
        } else {
          this.installGestureUnlockListeners();
        }
        this.emit();
        return;
      } catch {
        this.lifecycle = reduceAudioTabReturn(this.lifecycle, false);
        this.installGestureUnlockListeners();
        this.emit();
        return;
      }
    }

    const gen = this.generation;
    const resumed = this.beginTrackPlayback(gen, false);
    if (gen !== this.generation) return;
    if (!this.loadError) {
      this.lifecycle = reduceAudioTabReturn(this.lifecycle, resumed);
      if (!resumed) {
        this.installGestureUnlockListeners();
      }
    }
    this.emit();
  }

  private installPageLifecycleListeners(): void {
    if (this.lifecycleListenersInstalled || typeof window === 'undefined') return;
    this.lifecycleListenersInstalled = true;

    const onVisibilityChange = () => {
      if (document.hidden) {
        this.pauseForTabHidden();
      } else if (isHomeRoutePath(window.location.pathname)) {
        if (this.isOnHome && this.lifecycle.status === 'paused-away') {
          this.resumeFromTabReturn();
        } else {
          this.enterHome();
        }
      } else {
        this.leaveHome();
      }
    };

    const onPageHide = (event: PageTransitionEvent) => {
      if (event.persisted) {
        this.pauseForTabHidden();
      } else {
        this.leaveHome();
      }
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !document.hidden) {
        if (isHomeRoutePath(window.location.pathname)) {
          if (this.isOnHome && this.lifecycle.status === 'paused-away') {
            this.resumeFromTabReturn();
          } else {
            this.enterHome();
          }
        } else {
          this.leaveHome();
        }
      }
    };

    const onBeforePreparation = (event: Event) => {
      const targetUrl = (event as Event & { to?: URL }).to;
      if (targetUrl && !isHomeRoutePath(targetUrl.pathname)) {
        this.leaveHome();
      }
    };

    const onAstroPageLoad = () => {
      if (!isHomeRoutePath(window.location.pathname)) {
        this.leaveHome();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('astro:before-preparation', onBeforePreparation);
    document.addEventListener('astro:page-load', onAstroPageLoad);
  }

  private installGestureUnlockListeners(): void {
    if (this.gestureListenersInstalled || typeof window === 'undefined') return;
    if (!this.isOnHome || !this.getEffectiveConfig().hasAmbientSource) return;

    this.gestureListenersInstalled = true;

    const onFirstGesture = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-audio-control]')) {
        return;
      }
      if (
        !this.isOnHome ||
        !isHomeRoutePath(window.location.pathname) ||
        this.lifecycle.userManuallyDisabled ||
        this.lifecycle.status === 'playing' ||
        !this.getEffectiveConfig().hasAmbientSource
      ) {
        this.removeGestureUnlockListeners();
        return;
      }
      if (document.hidden) return;

      if (this.playlist.allFailed) {
        this.playlist = resetAudioPlaylistToStart(this.playlist);
        this.loadError = false;
      }

      const gen = this.generation;
      const unlocked = this.beginTrackPlayback(gen, false);
      if (gen !== this.generation) return;
      if (!this.loadError) {
        this.lifecycle = reduceAudioGestureUnlock(this.lifecycle, unlocked);
        if (unlocked) {
          saveAudioPreferences(true, this.volume);
          this.removeGestureUnlockListeners();
        }
      }
      this.emit();
    };

    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', onFirstGesture, opts);
    window.addEventListener('click', onFirstGesture, opts);
    window.addEventListener('keydown', onFirstGesture, opts);
    window.addEventListener('touchend', onFirstGesture, opts);

    this.gestureCleanup = () => {
      window.removeEventListener('pointerdown', onFirstGesture, opts);
      window.removeEventListener('click', onFirstGesture, opts);
      window.removeEventListener('keydown', onFirstGesture, opts);
      window.removeEventListener('touchend', onFirstGesture, opts);
      this.gestureListenersInstalled = false;
    };
  }

  private removeGestureUnlockListeners(): void {
    if (this.gestureCleanup) {
      this.gestureCleanup();
      this.gestureCleanup = null;
    }
  }

  public start(initialVolume: number): boolean {
    this.installPageLifecycleListeners();
    if (typeof window !== 'undefined' && !isHomeRoutePath(window.location.pathname)) {
      this.leaveHome();
      return false;
    }

    this.isOnHome = true;
    this.volume = Math.min(1, Math.max(0, initialVolume));
    this.activeConfig = this.getEffectiveConfig();
    this.loadError = false;
    this.removeGestureUnlockListeners();

    if (!this.activeConfig.hasAmbientSource) {
      this.lifecycle = reduceAudioManualStop();
      this.emit();
      return false;
    }

    const canUnlockArmedTrack =
      this.lifecycle.status === 'awaiting-gesture' &&
      this.activeMediaEl !== null &&
      !this.playlist.allFailed &&
      this.playlist.currentIndex >= 0;

    if (!canUnlockArmedTrack) {
      // Manual start or retry resets failed tracks & restarts cleanly from Track 0
      this.generation += 1;
      this.teardownMediaAndContext();
      this.playlist = createAudioPlaylistState(
        this.activeConfig.ambientUrls,
        this.activeConfig.playbackMode,
        this.activeConfig.loop,
      );
    }

    const gen = this.generation;
    const startedNow = this.beginTrackPlayback(gen, false);
    if (gen !== this.generation) return false;

    if (!this.loadError) {
      this.lifecycle = reduceAudioManualStart(this.lifecycle, startedNow);
      saveAudioPreferences(true, this.volume);
      if (!startedNow) {
        this.installGestureUnlockListeners();
      }
    }
    this.emit();
    return startedNow || this.lifecycle.status === 'awaiting-gesture';
  }

  private ensureFilterGraphForMedia(audio: HTMLAudioElement): void {
    if (this.routedViaWebAudio) return;

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return;

    try {
      const ctx = this.ctx ?? new AudioCtx();
      this.ctx = ctx;

      const source = ctx.createMediaElementSource(audio);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.currentEffect.lowpassCutoffHz, ctx.currentTime);
      filter.Q.setValueAtTime(this.currentEffect.lowpassQ, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      this.mediaSourceNode = source;
      this.filterNode = filter;
      this.gainNode = gain;
      this.routedViaWebAudio = true;
      audio.volume = 1;
    } catch {
      this.routedViaWebAudio = false;
    }
  }

  private fadeInActivePlayback(durationMs: number): void {
    const audio = this.activeMediaEl;
    if (!audio) return;

    const targetGain = this.targetMediaVolume();
    if (this.routedViaWebAudio && this.ctx && this.gainNode) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(0, now);
      this.gainNode.gain.linearRampToValueAtTime(targetGain, now + durationMs / 1000);
      if (this.filterNode) {
        this.filterNode.frequency.setTargetAtTime(this.currentEffect.lowpassCutoffHz, now, 0.08);
        this.filterNode.Q.setTargetAtTime(this.currentEffect.lowpassQ, now, 0.08);
      }
    } else {
      this.rampMediaVolume(audio, targetGain, durationMs);
    }
  }

  private clearLoadWatchdog(): void {
    if (this.loadWatchdogTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.loadWatchdogTimer);
      this.loadWatchdogTimer = null;
    }
  }

  private handleCurrentTrackFailure(attemptGen: number, reason: TrackFailureReason): void {
    if (attemptGen !== this.generation || !this.isOnHome || this.lifecycle.userManuallyDisabled) {
      return;
    }

    this.clearLoadWatchdog();
    const failedIdx = this.playlist.currentIndex;
    const failedUrl = failedIdx >= 0 ? (this.playlist.tracks[failedIdx] ?? '') : '';
    const resolution = handleTrackFailure(this.playlist, failedIdx, {
      isCrossOrigin: isCrossOriginUrl(failedUrl),
      reason,
    });
    this.playlist = resolution.nextState;

    if (resolution.action === 'all-failed') {
      this.loadError = true;
      this.removeGestureUnlockListeners();
      this.teardownMediaAndContext();
      this.lifecycle = reduceAudioLoadError();
      this.emit();
      return;
    }

    // Retry same track without CORS or advance cleanly to the next healthy candidate
    this.generation += 1;
    const nextGen = this.generation;
    this.cleanupMediaElementOnly();

    const armOnly = this.lifecycle.status === 'awaiting-gesture';
    const started = this.beginTrackPlayback(nextGen, armOnly);
    if (nextGen !== this.generation) return;

    if (!armOnly && !this.loadError && started) {
      this.lifecycle = reduceAudioGestureUnlock(this.lifecycle, true);
    }
    this.emit();
  }

  /**
   * Loads and optionally begins playing `this.playlist.currentIndex` from `0:00`.
   * When `armOnly` is true (e.g. preloading a fallback track while awaiting gesture),
   * attaches error/watchdog fallback handlers without calling `play()`.
   */
  private beginTrackPlayback(attemptGen: number, armOnly: boolean): boolean {
    if (attemptGen !== this.generation || !this.isOnHome || typeof Audio === 'undefined') {
      return false;
    }

    const trackIdx = this.playlist.currentIndex;
    const url = trackIdx >= 0 ? this.playlist.tracks[trackIdx] : '';
    if (!url || this.playlist.allFailed) {
      return false;
    }

    const corsBypassed = this.playlist.corsBypassedIndices.includes(trackIdx);
    const useCors = !corsBypassed && isCrossOriginUrl(url);
    const nativeLoop = shouldEnableNativeElementLoop(this.playlist);

    if (this.activeMediaEl && this.activeMediaUrl !== url) {
      this.cleanupMediaElementOnly();
    }

    if (!this.activeMediaEl) {
      const audio = new Audio();
      audio.loop = nativeLoop;
      audio.preload = 'auto';
      if (useCors) {
        audio.crossOrigin = 'anonymous';
      }
      audio.src = url;
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore before metadata loads
      }

      if (!corsBypassed) {
        this.ensureFilterGraphForMedia(audio);
      }

      if (!this.routedViaWebAudio) {
        audio.volume = 0;
      }

      const markPlayable = () => {
        if (attemptGen === this.generation && this.activeMediaEl === audio) {
          this.clearLoadWatchdog();
        }
      };

      const onMediaError = () => {
        if (attemptGen !== this.generation || this.activeMediaEl !== audio) {
          return;
        }
        this.handleCurrentTrackFailure(
          attemptGen,
          useCors ? 'cors-or-network' : 'decode-or-timeout',
        );
      };

      const onMediaEnded = () => {
        if (
          attemptGen !== this.generation ||
          this.activeMediaEl !== audio ||
          !this.isOnHome ||
          this.lifecycle.userManuallyDisabled
        ) {
          return;
        }
        const endedRes = advancePlaylistOnEnded(this.playlist);
        this.playlist = endedRes.nextState;

        if (endedRes.action === 'stop-finished') {
          this.generation += 1;
          this.clearLoadWatchdog();
          this.teardownMediaAndContext();
          this.lifecycle = reduceAudioLeaveOrInterrupt(this.lifecycle);
          this.emit();
          return;
        }

        if (endedRes.action === 'repeat-current') {
          try {
            audio.currentTime = 0;
            const p = audio.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                if (attemptGen === this.generation) {
                  this.fadeInActivePlayback(550);
                }
              }).catch(() => {
                this.handleCurrentTrackFailure(attemptGen, 'decode-or-timeout');
              });
            }
          } catch {
            this.handleCurrentTrackFailure(attemptGen, 'decode-or-timeout');
          }
          return;
        }

        // Advance smoothly to the next healthy track
        this.generation += 1;
        const nextGen = this.generation;
        this.cleanupMediaElementOnly();
        this.beginTrackPlayback(nextGen, false);
        this.emit();
      };

      audio.addEventListener('canplay', markPlayable, { once: true });
      audio.addEventListener('loadeddata', markPlayable, { once: true });
      audio.addEventListener('playing', markPlayable, { once: true });
      audio.addEventListener('error', onMediaError, { once: true });
      audio.addEventListener('ended', onMediaEnded);

      this.activeMediaEl = audio;
      this.activeMediaUrl = url;
    } else {
      this.activeMediaEl.loop = nativeLoop;
    }

    const audio = this.activeMediaEl;
    if (this.loadError) {
      this.loadError = false;
      audio.load();
    }

    // Watchdog prevents an unresponsive remote host from stalling fallback indefinitely
    this.clearLoadWatchdog();
    if (typeof window !== 'undefined' && audio.readyState < 2) {
      this.loadWatchdogTimer = window.setTimeout(() => {
        if (
          attemptGen === this.generation &&
          this.activeMediaEl === audio &&
          audio.readyState < 2
        ) {
          this.handleCurrentTrackFailure(attemptGen, 'decode-or-timeout');
        }
      }, TRACK_LOAD_TIMEOUT_MS);
    }

    if (armOnly) {
      return false;
    }

    if (this.routedViaWebAudio && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    try {
      if (!this.routedViaWebAudio) {
        audio.volume = 0;
      } else if (this.gainNode && this.ctx) {
        const now = this.ctx.currentTime;
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(0, now);
      }

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (
              attemptGen !== this.generation ||
              this.activeMediaEl !== audio ||
              !this.isOnHome ||
              this.lifecycle.userManuallyDisabled ||
              this.lifecycle.status === 'paused-away'
            ) {
              return;
            }
            this.clearLoadWatchdog();
            this.loadError = false;
            this.lifecycle = {
              status: 'playing',
              userManuallyDisabled: false,
              wasPlayingBeforeHide: false,
            };
            this.removeGestureUnlockListeners();
            this.fadeInActivePlayback(850);
            this.emit();
          })
          .catch((err) => {
            if (
              attemptGen !== this.generation ||
              this.activeMediaEl !== audio ||
              !this.isOnHome ||
              this.lifecycle.userManuallyDisabled
            ) {
              return;
            }
            if (isAutoplayBlockedError(err)) {
              this.clearLoadWatchdog();
              this.lifecycle = reduceAudioAutoStartAttempt(this.lifecycle, false);
              this.installGestureUnlockListeners();
              this.emit();
            } else {
              this.handleCurrentTrackFailure(
                attemptGen,
                useCors ? 'cors-or-network' : 'decode-or-timeout',
              );
            }
          });
        return false;
      }

      const playingSync = !audio.paused;
      if (playingSync) {
        this.clearLoadWatchdog();
        this.fadeInActivePlayback(850);
      }
      return playingSync;
    } catch {
      this.handleCurrentTrackFailure(attemptGen, useCors ? 'cors-or-network' : 'decode-or-timeout');
      return false;
    }
  }

  private rampMediaVolume(audio: HTMLAudioElement, targetVol: number, durationMs: number): void {
    if (this.mediaFadeTimer !== null) {
      window.clearInterval(this.mediaFadeTimer);
      this.mediaFadeTimer = null;
    }
    const clampedTarget = Math.min(1, Math.max(0, targetVol));
    const startVol = audio.volume;
    const steps = Math.max(1, Math.round(durationMs / 40));
    let step = 0;
    this.mediaFadeTimer = window.setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      try {
        const dynTarget =
          this.lifecycle.status === 'playing' ? this.targetMediaVolume() : clampedTarget;
        audio.volume = Math.min(1, Math.max(0, startVol + (dynTarget - startVol) * t));
      } catch {
        // ignore
      }
      if (t >= 1 && this.mediaFadeTimer !== null) {
        window.clearInterval(this.mediaFadeTimer);
        this.mediaFadeTimer = null;
      }
    }, 40);
  }

  /**
   * Disconnects current element & Web Audio nodes while keeping `this.ctx` reusable
   * across sequential track switches on Home.
   */
  private cleanupMediaElementOnly(): void {
    this.clearLoadWatchdog();
    if (this.stopTimeoutTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.stopTimeoutTimer);
      this.stopTimeoutTimer = null;
    }
    if (this.mediaFadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.mediaFadeTimer);
      this.mediaFadeTimer = null;
    }
    if (this.mediaSourceNode) {
      try {
        this.mediaSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.mediaSourceNode = null;
    }
    if (this.filterNode) {
      try {
        this.filterNode.disconnect();
      } catch {
        // ignore
      }
      this.filterNode = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // ignore
      }
      this.gainNode = null;
    }
    this.routedViaWebAudio = false;

    if (this.activeMediaEl) {
      try {
        this.activeMediaEl.pause();
        this.activeMediaEl.currentTime = 0;
        this.activeMediaEl.removeAttribute('src');
        this.activeMediaEl.load();
      } catch {
        // ignore
      }
      this.activeMediaEl = null;
      this.activeMediaUrl = '';
    }
  }

  /**
   * Full teardown including closing AudioContext so zero audio thread stays resident
   * when navigating away from Home or interrupting playback.
   */
  private teardownMediaAndContext(): void {
    this.cleanupMediaElementOnly();
    if (this.ctx) {
      const closingCtx = this.ctx;
      this.ctx = null;
      try {
        void closingCtx.close().catch(() => {});
      } catch {
        // ignore
      }
    }
  }

  public stop(): void {
    this.generation += 1;
    this.removeGestureUnlockListeners();
    this.clearLoadWatchdog();
    this.lifecycle = reduceAudioManualStop();

    const oldAudio = this.activeMediaEl;
    if (oldAudio) {
      if (this.routedViaWebAudio && this.ctx && this.gainNode) {
        const now = this.ctx.currentTime;
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setTargetAtTime(0, now, 0.06);
      } else {
        this.rampMediaVolume(oldAudio, 0, 220);
      }
      if (typeof window !== 'undefined') {
        this.stopTimeoutTimer = window.setTimeout(() => {
          this.stopTimeoutTimer = null;
          if (this.lifecycle.userManuallyDisabled && this.activeMediaEl === oldAudio) {
            this.teardownMediaAndContext();
          }
        }, 240);
      }
    } else {
      this.teardownMediaAndContext();
    }

    saveAudioPreferences(false, this.volume);
    this.emit();
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.min(1, Math.max(0, nextVolume));
    saveAudioPreferences(!this.lifecycle.userManuallyDisabled, this.volume);

    if (this.routedViaWebAudio && this.ctx && this.gainNode) {
      this.gainNode.gain.setTargetAtTime(this.targetMediaVolume(), this.ctx.currentTime, 0.05);
    } else if (this.activeMediaEl) {
      if (this.mediaFadeTimer !== null) {
        window.clearInterval(this.mediaFadeTimer);
        this.mediaFadeTimer = null;
      }
      this.activeMediaEl.volume = this.targetMediaVolume();
    }

    this.emit();
  }

  public triggerPulseChime(): void {
    if (!this.isOnHome || this.lifecycle.status !== 'playing') return;
    const rippleUrl = this.getEffectiveConfig().rippleUrl;
    if (!rippleUrl || typeof Audio === 'undefined') return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastSfxAtMs < 140) return;
    this.lastSfxAtMs = nowMs;

    try {
      const sfx = new Audio(rippleUrl);
      sfx.volume = Math.min(1, Math.max(0, this.volume * 0.55));
      const p = sfx.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Ignore external SFX playback failure
    }
  }
}

const GLOBAL_AUDIO_ENGINE_KEY = '__zhouSpaceAmbientEngineV3';
const existingEngine =
  typeof window !== 'undefined'
    ? ((window as unknown as Record<string, unknown>)[GLOBAL_AUDIO_ENGINE_KEY] as
        SpaceAmbientEngine | undefined)
    : undefined;

const validExistingEngine =
  existingEngine &&
  typeof existingEngine.getSnapshot === 'function' &&
  typeof existingEngine.getServerSnapshot === 'function' &&
  typeof existingEngine.enterHome === 'function' &&
  typeof existingEngine.leaveHome === 'function' &&
  typeof existingEngine.updateHorizonProgress === 'function' &&
  'trackCount' in existingEngine.getSnapshot()
    ? existingEngine
    : undefined;

export const spaceAudioEngine: SpaceAmbientEngine = validExistingEngine ?? new SpaceAmbientEngine();
if (typeof window !== 'undefined' && !validExistingEngine) {
  (window as unknown as Record<string, unknown>)[GLOBAL_AUDIO_ENGINE_KEY] = spaceAudioEngine;
}
