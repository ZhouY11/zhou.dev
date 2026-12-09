export type AmbientPlaybackMode = 'sequence' | 'fallback';

export interface AudioPlaylistState {
  tracks: string[];
  mode: AmbientPlaybackMode;
  loop: boolean;
  currentIndex: number;
  failedIndices: number[];
  corsBypassedIndices: number[];
  allFailed: boolean;
}

export type TrackFailureReason = 'cors-or-network' | 'decode-or-timeout';

export interface TrackFailureResolution {
  nextState: AudioPlaylistState;
  action: 'retry-without-cors' | 'fallback-next' | 'all-failed';
}

export interface TrackEndedResolution {
  nextState: AudioPlaylistState;
  action: 'play-next' | 'repeat-current' | 'stop-finished';
}

export function createAudioPlaylistState(
  tracks: string[],
  mode: AmbientPlaybackMode = 'sequence',
  loop = true,
): AudioPlaylistState {
  const safeTracks = tracks.filter((url) => typeof url === 'string' && url.trim().length > 0);
  return {
    tracks: safeTracks,
    mode,
    loop,
    currentIndex: safeTracks.length > 0 ? 0 : -1,
    failedIndices: [],
    corsBypassedIndices: [],
    allFailed: false,
  };
}

export function resetAudioPlaylistToStart(state: AudioPlaylistState): AudioPlaylistState {
  return {
    ...state,
    currentIndex: state.tracks.length > 0 ? 0 : -1,
    failedIndices: [],
    corsBypassedIndices: [],
    allFailed: false,
  };
}

export function getHealthyTrackIndices(state: AudioPlaylistState): number[] {
  const failed = new Set(state.failedIndices);
  const healthy: number[] = [];
  for (let i = 0; i < state.tracks.length; i++) {
    if (!failed.has(i)) {
      healthy.push(i);
    }
  }
  return healthy;
}

export function shouldEnableNativeElementLoop(state: AudioPlaylistState): boolean {
  if (!state.loop || state.allFailed || state.currentIndex < 0) return false;
  if (state.mode === 'fallback') return true;
  return getHealthyTrackIndices(state).length <= 1;
}

export function handleTrackFailure(
  state: AudioPlaylistState,
  index: number,
  options: { isCrossOrigin: boolean; reason: TrackFailureReason },
): TrackFailureResolution {
  if (state.tracks.length === 0 || index < 0 || index >= state.tracks.length || state.allFailed) {
    return {
      nextState: { ...state, currentIndex: -1, allFailed: true },
      action: 'all-failed',
    };
  }

  // Stage 1: For cross-origin URLs failing a CORS-enabled load, retry the same track
  // without anonymous CORS so restrictive CDNs can still play directly.
  if (
    options.isCrossOrigin &&
    options.reason === 'cors-or-network' &&
    !state.corsBypassedIndices.includes(index)
  ) {
    return {
      nextState: {
        ...state,
        currentIndex: index,
        corsBypassedIndices: [...state.corsBypassedIndices, index],
      },
      action: 'retry-without-cors',
    };
  }

  // Stage 2: Mark the current track failed and find the next healthy candidate.
  const failedSet = new Set(state.failedIndices);
  failedSet.add(index);
  const nextFailed = Array.from(failedSet).sort((a, b) => a - b);

  for (let offset = 1; offset <= state.tracks.length; offset++) {
    const candidate = (index + offset) % state.tracks.length;
    if (!failedSet.has(candidate)) {
      return {
        nextState: {
          ...state,
          currentIndex: candidate,
          failedIndices: nextFailed,
          allFailed: false,
        },
        action: 'fallback-next',
      };
    }
  }

  // Stage 3: Every configured candidate failed -> stop cleanly without infinite retries.
  return {
    nextState: {
      ...state,
      currentIndex: -1,
      failedIndices: nextFailed,
      allFailed: true,
    },
    action: 'all-failed',
  };
}

export function advancePlaylistOnEnded(state: AudioPlaylistState): TrackEndedResolution {
  if (state.tracks.length === 0 || state.allFailed || state.currentIndex < 0) {
    return { nextState: state, action: 'stop-finished' };
  }

  const healthy = getHealthyTrackIndices(state);
  if (healthy.length === 0) {
    return {
      nextState: { ...state, currentIndex: -1, allFailed: true },
      action: 'stop-finished',
    };
  }

  if (state.mode === 'fallback' || healthy.length === 1) {
    if (state.loop) {
      const targetIndex = healthy.includes(state.currentIndex) ? state.currentIndex : healthy[0];
      return {
        nextState: { ...state, currentIndex: targetIndex },
        action: 'repeat-current',
      };
    }
    return { nextState: state, action: 'stop-finished' };
  }

  const nextAfterCurrent = healthy.find((idx) => idx > state.currentIndex);
  if (nextAfterCurrent !== undefined) {
    return {
      nextState: { ...state, currentIndex: nextAfterCurrent },
      action: 'play-next',
    };
  }

  if (state.loop) {
    return {
      nextState: { ...state, currentIndex: healthy[0] },
      action: 'play-next',
    };
  }

  return { nextState: state, action: 'stop-finished' };
}
