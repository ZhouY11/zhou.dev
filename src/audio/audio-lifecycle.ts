export type AudioPlaybackStatus = 'idle' | 'awaiting-gesture' | 'playing' | 'paused-away';

export interface AudioLifecycleState {
  status: AudioPlaybackStatus;
  userManuallyDisabled: boolean;
  wasPlayingBeforeHide: boolean;
}

export function createAudioLifecycleState(autoPlayEnabled: boolean): AudioLifecycleState {
  return {
    status: 'idle',
    userManuallyDisabled: !autoPlayEnabled,
    wasPlayingBeforeHide: false,
  };
}

export function isHomeRoutePath(pathname: string): boolean {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return clean === '/' || clean === '/index.html';
}

export function reduceAudioAutoStartAttempt(
  state: AudioLifecycleState,
  startedPlayingNow: boolean,
): AudioLifecycleState {
  if (state.userManuallyDisabled) {
    return {
      status: 'idle',
      userManuallyDisabled: true,
      wasPlayingBeforeHide: false,
    };
  }
  return {
    status: startedPlayingNow ? 'playing' : 'awaiting-gesture',
    userManuallyDisabled: false,
    wasPlayingBeforeHide: false,
  };
}

export function reduceAudioGestureUnlock(
  state: AudioLifecycleState,
  unlockedNow: boolean,
): AudioLifecycleState {
  if (state.userManuallyDisabled) {
    return state;
  }
  if (!unlockedNow) {
    return {
      ...state,
      status: 'awaiting-gesture',
      wasPlayingBeforeHide: false,
    };
  }
  return {
    status: 'playing',
    userManuallyDisabled: false,
    wasPlayingBeforeHide: false,
  };
}

export function reduceAudioManualStart(
  _state: AudioLifecycleState,
  startedPlayingNow: boolean,
): AudioLifecycleState {
  return {
    status: startedPlayingNow ? 'playing' : 'awaiting-gesture',
    userManuallyDisabled: false,
    wasPlayingBeforeHide: false,
  };
}

export function reduceAudioManualStop(): AudioLifecycleState {
  return {
    status: 'idle',
    userManuallyDisabled: true,
    wasPlayingBeforeHide: false,
  };
}

/**
 * Interrupts and tears down playback when leaving the Home route (`/`).
 * Eliminates cross-route background residency while preserving manual mute preference.
 */
export function reduceAudioLeaveOrInterrupt(state: AudioLifecycleState): AudioLifecycleState {
  return {
    status: 'idle',
    userManuallyDisabled: state.userManuallyDisabled,
    wasPlayingBeforeHide: false,
  };
}

/**
 * Pauses active Home playback when the browser tab/window is temporarily hidden,
 * keeping current track and playback position intact so switching back resumes seamlessly.
 */
export function reduceAudioTabHidden(state: AudioLifecycleState): AudioLifecycleState {
  if (state.status === 'playing') {
    return {
      status: 'paused-away',
      userManuallyDisabled: false,
      wasPlayingBeforeHide: true,
    };
  }
  if (state.status === 'paused-away') {
    return state;
  }
  return {
    ...state,
    wasPlayingBeforeHide: false,
  };
}

/**
 * Resumes Home playback from the paused timestamp when returning to the active window/tab.
 */
export function reduceAudioTabReturn(
  state: AudioLifecycleState,
  resumedNow: boolean,
): AudioLifecycleState {
  if (state.userManuallyDisabled) {
    return {
      status: 'idle',
      userManuallyDisabled: true,
      wasPlayingBeforeHide: false,
    };
  }
  if (state.status !== 'paused-away' || !state.wasPlayingBeforeHide) {
    return state;
  }
  return {
    status: resumedNow ? 'playing' : 'awaiting-gesture',
    userManuallyDisabled: false,
    wasPlayingBeforeHide: false,
  };
}

/**
 * Handles unrecoverable load failure across all configured tracks without
 * marking audio as manually disabled, allowing future Home re-entry or manual retry.
 */
export function reduceAudioLoadError(): AudioLifecycleState {
  return {
    status: 'idle',
    userManuallyDisabled: false,
    wasPlayingBeforeHide: false,
  };
}
