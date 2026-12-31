import test from "node:test";
import assert from "node:assert/strict";
import { Flight } from "./skyLogic";
import { scoreCue } from "./score";
import { sound } from "../audio";

test("Takeoff and ambush continue seamlessly into play, even after skipping", () => {
  const r = new Flight(true);
  assert.equal(scoreCue(r), "flight");
  r.finishFilm();
  assert.equal(scoreCue(r), "flight");
  for (const stage of ["bloom", "vault", "launch"] as const) {
    r.state.stage = stage;
    r.restore();
    assert.equal(scoreCue(r), "flight");
  }
  r.startFilm("ambush");
  assert.equal(scoreCue(r), "flight");
  r.filmTime=4;
  assert.equal(scoreCue(r), "hunt");
  r.finishFilm();
  assert.equal(scoreCue(r), "hunt");
});

test("Armour checkpoints and retries select the correct battle movement", () => {
  const r = new Flight(true);
  r.state.stage = "hunted";
  for (const phase of [0, 1, 2] as const) {
    r.state.armourPhase = phase;
    r.restore();
    const expected = ["hunt", "storm", "last"][phase];
    assert.equal(scoreCue(r), expected);
    r.duel.threat = "bolt";
    assert.equal(scoreCue(r), expected);
    r.restore();
    assert.equal(scoreCue(r), expected);
  }
});

test("The last strike, recovery and reunion have distinct cues and finish cleanly", () => {
  const r = new Flight(true);
  r.state.stage = "hunted";
  r.restore();
  r.startFilm("clash");
  assert.equal(scoreCue(r), "clash");
  r.finishFilm();
  assert.equal(scoreCue(r), "landing");
  r.startFilm("reckoning");
  assert.equal(scoreCue(r), "ending");
  r.finishFilm();
  assert.equal(scoreCue(r), null);
});

test("Independent music volume is bounded and survives a master mute", () => {
  const before = sound.skyVolume;
  sound.skyVolume = -1;
  assert.equal(sound.skyVolume, 0);
  assert.equal(sound.isMuted(), false);
  sound.skyVolume = 150;
  assert.equal(sound.skyVolume, 100);
  sound.skyVolume = 38;
  sound.setMuted(true);
  assert.equal(sound.musicContext(), null);
  sound.setMuted(false);
  assert.equal(sound.skyVolume, 38);
  sound.skyVolume = before;
});
