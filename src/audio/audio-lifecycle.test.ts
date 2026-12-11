import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createAudioLifecycleState,
  isHomeRoutePath,
  reduceAudioAutoStartAttempt,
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

test('autoplay distinguishes pending playback from rejection and allows an explicit retry', () => {
  const initial = createAudioLifecycleState(true);
  assert.equal(initial.userManuallyDisabled, false);

  const starting = reduceAudioAutoStartAttempt(initial, 'starting');
  assert.equal(starting.status, 'starting');

  const blocked = reduceAudioAutoStartAttempt(starting, 'autoplay-blocked');
  assert.equal(blocked.status, 'autoplay-blocked');

  const retry = reduceAudioManualStart('starting');
  assert.equal(reduceAudioAutoStartAttempt(retry, 'playing').status, 'playing');

  const direct = reduceAudioAutoStartAttempt(initial, 'playing');
  assert.equal(direct.status, 'playing');
});

test('leaving Home or hiding page interrupts playback immediately with zero background residency', () => {
  const playing = reduceAudioAutoStartAttempt(createAudioLifecycleState(true), 'playing');
  const left = reduceAudioLeaveOrInterrupt(playing);
  assert.equal(left.status, 'idle');
  assert.equal(left.userManuallyDisabled, false);

  // Returning to Home with fresh auto-start cleanly restarts without userManuallyDisabled blocking
  const reEntered = reduceAudioAutoStartAttempt(left, 'playing');
  assert.equal(reEntered.status, 'playing');
});

test('load error clears playback to idle without locking userManuallyDisabled', () => {
  const errState = reduceAudioLoadError();
  assert.equal(errState.status, 'idle');
  assert.equal(errState.userManuallyDisabled, false);

  const retried = reduceAudioManualStart('playing');
  assert.equal(retried.status, 'playing');
});

test('manual stop overrides autoplay until re-enabled', () => {
  const stopped = reduceAudioManualStop();
  assert.equal(stopped.status, 'idle');
  assert.equal(stopped.userManuallyDisabled, true);

  assert.equal(reduceAudioAutoStartAttempt(stopped, 'playing').status, 'idle');
  assert.equal(reduceAudioLeaveOrInterrupt(stopped).userManuallyDisabled, true);

  const restarted = reduceAudioManualStart('playing');
  assert.equal(restarted.status, 'playing');
  assert.equal(restarted.userManuallyDisabled, false);
});
