import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveAudioConfig } from './audio-config';

test('default audio config has no synthetic fallback and reports no external source when empty', () => {
  const cfg = resolveAudioConfig({});
  assert.deepEqual(cfg.ambientUrls, []);
  assert.equal(cfg.ambientUrl, '');
  assert.equal(cfg.rippleUrl, '');
  assert.equal(cfg.playbackMode, 'sequence');
  assert.equal(cfg.loop, true);
  assert.equal(cfg.hasAmbientSource, false);
  assert.equal(cfg.hasRippleSource, false);
});

test('providing external ambient and ripple URLs trims whitespace and marks sources ready', () => {
  const cfg = resolveAudioConfig({
    ambientUrl: '  https://cdn.example.com/audio/cosmos-ambient.mp3  ',
    rippleUrl: ' /audio/ripple-chime.mp3 ',
    loop: false,
  });
  assert.deepEqual(cfg.ambientUrls, ['https://cdn.example.com/audio/cosmos-ambient.mp3']);
  assert.equal(cfg.ambientUrl, 'https://cdn.example.com/audio/cosmos-ambient.mp3');
  assert.equal(cfg.rippleUrl, '/audio/ripple-chime.mp3');
  assert.equal(cfg.loop, false);
  assert.equal(cfg.hasAmbientSource, true);
  assert.equal(cfg.hasRippleSource, true);
});

test('supports multiple ambientUrls with deduplication, blank filtering, and playbackMode', () => {
  const cfg = resolveAudioConfig({
    ambientUrls: [
      ' /audio/horizon-01.mp3 ',
      '',
      'https://cdn.example.com/horizon-02.ogg',
      '/audio/horizon-01.mp3',
      null,
    ],
    ambientUrl: 'https://backup.example.com/horizon-03.mp3',
    playbackMode: 'fallback',
    loop: true,
  });
  assert.deepEqual(cfg.ambientUrls, [
    '/audio/horizon-01.mp3',
    'https://cdn.example.com/horizon-02.ogg',
    'https://backup.example.com/horizon-03.mp3',
  ]);
  assert.equal(cfg.ambientUrl, '/audio/horizon-01.mp3');
  assert.equal(cfg.playbackMode, 'fallback');
  assert.equal(cfg.hasAmbientSource, true);
});

test('malformed config values normalize cleanly without crashing', () => {
  const cfg = resolveAudioConfig({
    ambientUrls: [123, '   '],
    ambientUrl: 123,
    rippleUrl: null,
    playbackMode: 'invalid-mode',
    loop: 'yes',
  } as unknown as Record<string, unknown>);
  assert.deepEqual(cfg.ambientUrls, []);
  assert.equal(cfg.ambientUrl, '');
  assert.equal(cfg.rippleUrl, '');
  assert.equal(cfg.playbackMode, 'sequence');
  assert.equal(cfg.loop, true);
  assert.equal(cfg.hasAmbientSource, false);
  assert.equal(cfg.hasRippleSource, false);
});
