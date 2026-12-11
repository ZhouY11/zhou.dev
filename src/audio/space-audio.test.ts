import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { SpaceAmbientEngine } from './space-audio';

function setUpAudio(t: TestContext, tracks = ['/audio/test.mp3']) {
  const audioElements: TestAudio[] = [];

  class TestAudio extends EventTarget {
    src = '';
    volume = 1;
    currentTime = 0;
    readyState = 2;
    paused = true;
    deferNextPlay = false;
    completePlay?: () => void;
    rejectPlay?: (reason: unknown) => void;

    constructor() {
      super();
      audioElements.push(this);
    }

    play() {
      this.paused = false;
      if (!this.deferNextPlay) return Promise.resolve();

      this.deferNextPlay = false;
      return new Promise<void>((resolve, reject) => {
        this.completePlay = resolve;
        this.rejectPlay = reject;
      });
    }

    pause() {
      this.paused = true;
    }

    removeAttribute() {
      this.src = '';
    }

    load() {}
  }

  const documentStub = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: { dataset: {} },
  });
  const windowStub = Object.assign(new EventTarget(), {
    location: new URL('https://example.com/'),
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => null },
    setInterval,
    clearInterval,
  });
  const globals = { Audio: TestAudio, document: documentStub, window: windowStub };
  const savedGlobals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries(globals)) {
    savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }

  const engine = new SpaceAmbientEngine();
  t.after(() => {
    engine.leaveHome();
    for (const [key, saved] of savedGlobals) {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  engine.setCustomAmbientUrls(tracks);

  const setHidden = (hidden: boolean) => {
    documentStub.hidden = hidden;
    documentStub.dispatchEvent(new Event('visibilitychange'));
  };

  return { engine, audioElements, setHidden };
}

test('a tab hidden during a pending resume stays paused when that attempt completes', async (t) => {
  const { engine, audioElements, setHidden } = setUpAudio(t);
  engine.enterHome();
  await Promise.resolve();

  const [media] = audioElements;
  assert.equal(engine.getSnapshot().status, 'playing');
  media.currentTime = 12;
  media.deferNextPlay = true;

  setHidden(true);
  setHidden(false);
  assert.equal(media.paused, false);

  setHidden(true);
  assert.equal(media.paused, true);
  assert(media.completePlay);
  media.completePlay();
  await Promise.resolve();
  assert.equal(engine.getSnapshot().status, 'paused-away');
  assert.equal(media.paused, true);

  setHidden(false);
  await Promise.resolve();
  assert.equal(engine.getSnapshot().status, 'playing');
  assert.equal(media.currentTime, 12);
  assert.equal(audioElements.length, 1);
});

test('manual pause preserves the current track and position on Home', async (t) => {
  const { engine, audioElements, setHidden } = setUpAudio(t, [
    '/audio/first.mp3',
    '/audio/second.mp3',
  ]);
  engine.enterHome();
  await Promise.resolve();
  audioElements[0].dispatchEvent(new Event('ended'));
  await Promise.resolve();

  const media = audioElements[1];
  assert.equal(engine.getSnapshot().activeTrackIndex, 1);
  media.currentTime = 72.5;
  engine.pause();
  assert.equal(engine.getSnapshot().status, 'paused');
  assert.equal(media.paused, true);

  setHidden(true);
  setHidden(false);
  assert.equal(engine.getSnapshot().status, 'paused');
  assert.equal(media.paused, true);
  assert.equal(media.currentTime, 72.5);

  assert(engine.start(0.42));
  await Promise.resolve();
  assert.equal(engine.getSnapshot().status, 'playing');
  assert.equal(engine.getSnapshot().activeTrackIndex, 1);
  assert.equal(media.currentTime, 72.5);
  assert.equal(media.paused, false);
  assert.equal(audioElements.length, 2);
});

test('a cancelled play request does not affect a later resume of the same track', async (t) => {
  const { engine, audioElements } = setUpAudio(t);
  engine.enterHome();
  await Promise.resolve();

  const [media] = audioElements;
  media.currentTime = 19;
  engine.pause();
  media.deferNextPlay = true;
  assert(engine.start(0.42));
  const reject = media.rejectPlay;
  assert(reject);

  engine.pause();
  assert(engine.start(0.42));
  reject(new DOMException('Playback was paused', 'AbortError'));
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(engine.getSnapshot().status, 'playing');
  assert.equal(media.currentTime, 19);
  assert.equal(media.paused, false);
  assert.equal(audioElements.length, 1);
});
