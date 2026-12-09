import type { AmbientPlaybackMode } from './audio-playlist';

import rawAudioConfig from './audio-config.json';

export interface ExternalAudioConfig {
  ambientUrls: string[];
  ambientUrl: string;
  rippleUrl: string;
  playbackMode: AmbientPlaybackMode;
  loop: boolean;
  hasAmbientSource: boolean;
  hasRippleSource: boolean;
}

export const DEFAULT_AUDIO_CONFIG: Pick<
  ExternalAudioConfig,
  'ambientUrls' | 'ambientUrl' | 'rippleUrl' | 'playbackMode' | 'loop'
> = {
  ambientUrls: [],
  ambientUrl: '',
  rippleUrl: '',
  playbackMode: 'sequence',
  loop: true,
};

function normalizeAudioUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim();
}

function normalizeAudioUrlList(urlsInput: unknown, singleInput: unknown): string[] {
  const seen = new Set<string>();
  const collected: string[] = [];

  const pushIfValid = (raw: unknown) => {
    const normalized = normalizeAudioUrl(raw);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    collected.push(normalized);
  };

  if (Array.isArray(urlsInput)) {
    for (const item of urlsInput) {
      pushIfValid(item);
    }
  } else if (typeof urlsInput === 'string') {
    pushIfValid(urlsInput);
  }

  if (Array.isArray(singleInput)) {
    for (const item of singleInput) {
      pushIfValid(item);
    }
  } else {
    pushIfValid(singleInput);
  }

  return collected;
}

function normalizePlaybackMode(val: unknown): AmbientPlaybackMode {
  return val === 'fallback' ? 'fallback' : 'sequence';
}

export function resolveAudioConfig(
  input: Record<string, unknown> = rawAudioConfig as Record<string, unknown>,
): ExternalAudioConfig {
  const sourceRecord =
    input && typeof input.source === 'object' && input.source !== null
      ? (input.source as Record<string, unknown>)
      : input && typeof input === 'object'
        ? input
        : {};

  const ambientUrls = normalizeAudioUrlList(sourceRecord.ambientUrls, sourceRecord.ambientUrl);
  const ambientUrl = ambientUrls[0] ?? '';
  const rippleUrl = normalizeAudioUrl(sourceRecord.rippleUrl);
  const playbackMode = normalizePlaybackMode(sourceRecord.playbackMode);
  const loop =
    typeof sourceRecord.loop === 'boolean' ? sourceRecord.loop : DEFAULT_AUDIO_CONFIG.loop;

  return {
    ambientUrls,
    ambientUrl,
    rippleUrl,
    playbackMode,
    loop,
    hasAmbientSource: ambientUrls.length > 0,
    hasRippleSource: rippleUrl.length > 0,
  };
}
