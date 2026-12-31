import test from "node:test";
import assert from "node:assert/strict";
import { sound } from "./audio";
import { LobbyMusic } from "./lobbyMusic";

test("Lobby music loops after a gesture, follows mute and volume, and stops on exit", async (t) => {
  const volume = sound.skyVolume, muted = sound.isMuted();
  class Track {
    paused = true;
    loop = false;
    muted = false;
    volume = 0;
    style = {};
    constructor(readonly src: string) {}
    setAttribute() {}
    removeAttribute() {}
    load() {}
    remove() {}
    pause() { this.paused = true; }
    async play() { this.paused = false; }
  }
  let track!: Track;
  const events = Object.assign(new EventTarget(), {
    body: { appendChild(el: Track) { track = el; } },
  });
  const browser = { document: events, Audio: Track, window: { setInterval, clearInterval } };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  sound.setMuted(false);
  sound.skyVolume = 50;
  const music = new LobbyMusic();
  try {
    assert.equal(track.src, "/audio/sky/flight.mp3");
    assert.equal(track.loop, true);
    assert.equal(track.paused, true);
    events.dispatchEvent(new Event("pointerdown"));
    await Promise.resolve();
    assert.equal(track.paused, false);
    assert.equal(track.volume, .21);
    sound.setMuted(true);
    music.sync();
    assert.ok(track.muted && track.paused);
    sound.setMuted(false);
    sound.skyVolume = 0;
    music.sync();
    assert.ok(track.paused);
    sound.skyVolume = 100;
    music.sync();
    assert.equal(track.paused, false);
    assert.equal(track.volume, .42);
  } finally {
    music.dispose();
    sound.skyVolume = volume;
    sound.setMuted(muted);
  }
  events.dispatchEvent(new Event("keydown"));
  assert.ok(track.paused);
});
