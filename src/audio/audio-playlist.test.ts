import assert from 'node:assert/strict';
import test from 'node:test';

import {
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

test('isHomeRoutePath strictly matches Home route only', () => {
  assert.equal(isHomeRoutePath('/'), true);
  assert.equal(isHomeRoutePath('/index.html'), true);
  assert.equal(isHomeRoutePath('/?ref=share#works'), true);
  assert.equal(isHomeRoutePath('/works'), false);
  assert.equal(isHomeRoutePath('/projects'), false);
  assert.equal(isHomeRoutePath('/notes/first-note'), false);
  assert.equal(isHomeRoutePath('/about'), false);
});

test('fresh session auto-play enters playing immediately or awaits first gesture', () => {
  const initial = createAudioLifecycleState(true);
  assert.equal(initial.userManuallyDisabled, false);

  const blocked = reduceAudioAutoStartAttempt(initial, false);
  assert.equal(blocked.status, 'awaiting-gesture');

  const unlocked = reduceAudioGestureUnlock(blocked, true);
  assert.equal(unlocked.status, 'playing');

  const direct = reduceAudioAutoStartAttempt(initial, true);
  assert.equal(direct.status, 'playing');
});

test('switching windows/tabs pauses active playback and resumes from paused position on return', () => {
  const playing = reduceAudioAutoStartAttempt(createAudioLifecycleState(true), true);
  const hidden = reduceAudioTabHidden(playing);
  assert.equal(hidden.status, 'paused-away');
  assert.equal(hidden.wasPlayingBeforeHide, true);

  const resumed = reduceAudioTabReturn(hidden, true);
  assert.equal(resumed.status, 'playing');
  assert.equal(resumed.wasPlayingBeforeHide, false);

  // If browser requires gesture upon tab return, preserve position in awaiting-gesture
  const blockedOnReturn = reduceAudioTabReturn(hidden, false);
  assert.equal(blockedOnReturn.status, 'awaiting-gesture');
});

test('leaving Home route interrupts playback immediately with zero background residency', () => {
  const playing = reduceAudioAutoStartAttempt(createAudioLifecycleState(true), true);
  const left = reduceAudioLeaveOrInterrupt(playing);
  assert.equal(left.status, 'idle');
  assert.equal(left.userManuallyDisabled, false);
  assert.equal(left.wasPlayingBeforeHide, false);

  // Returning to Home with fresh auto-start cleanly restarts without userManuallyDisabled blocking
  const reEntered = reduceAudioAutoStartAttempt(left, true);
  assert.equal(reEntered.status, 'playing');
});

test('load error clears playback to idle without locking userManuallyDisabled', () => {
  const errState = reduceAudioLoadError();
  assert.equal(errState.status, 'idle');
  assert.equal(errState.userManuallyDisabled, false);

  const retried = reduceAudioManualStart(errState, true);
  assert.equal(retried.status, 'playing');
});

test('manual stop overrides autoplay, tab return, and gesture unlock until re-enabled', () => {
  const stopped = reduceAudioManualStop();
  assert.equal(stopped.status, 'idle');
  assert.equal(stopped.userManuallyDisabled, true);

  assert.equal(reduceAudioGestureUnlock(stopped, true).status, 'idle');
  assert.equal(reduceAudioAutoStartAttempt(stopped, true).status, 'idle');
  assert.equal(reduceAudioTabReturn(stopped, true).status, 'idle');
  assert.equal(reduceAudioLeaveOrInterrupt(stopped).userManuallyDisabled, true);

  const restarted = reduceAudioManualStart(stopped, true);
  assert.equal(restarted.status, 'playing');
  assert.equal(restarted.userManuallyDisabled, false);
});
