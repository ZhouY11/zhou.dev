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

test('leaving Home or hiding page interrupts playback immediately with zero background residency', () => {
  const playing = reduceAudioAutoStartAttempt(createAudioLifecycleState(true), true);
  const left = reduceAudioLeaveOrInterrupt(playing);
  assert.equal(left.status, 'idle');
  assert.equal(left.userManuallyDisabled, false);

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

test('manual stop overrides autoplay and gesture unlock until re-enabled', () => {
  const stopped = reduceAudioManualStop();
  assert.equal(stopped.status, 'idle');
  assert.equal(stopped.userManuallyDisabled, true);

  assert.equal(reduceAudioGestureUnlock(stopped, true).status, 'idle');
  assert.equal(reduceAudioAutoStartAttempt(stopped, true).status, 'idle');
  assert.equal(reduceAudioLeaveOrInterrupt(stopped).userManuallyDisabled, true);

  const restarted = reduceAudioManualStart(stopped, true);
  assert.equal(restarted.status, 'playing');
  assert.equal(restarted.userManuallyDisabled, false);
});
