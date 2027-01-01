import test from "node:test";
import assert from "node:assert/strict";
import { claimRewardedAdHearts, completeChapter, consumeChanceHeart, heartsFor,
  loadPlayerProgress, restartSameLevelWithoutAd, setPersistedCurrentLevel, PLAYER_PROGRESS_KEY } from "./progressStorage";
import { resolvePostAdOutcome } from "./admob";

for (const level of [1,2,3,4,5,6,7] as const) {
  test("Level " + level + " keeps lost hearts on re-entry, including zero", () => {
    const map = new Map<string, string>();
    const store = { getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, data: string) => { map.set(key, data); } };
    const other = level === 6 ? 1 : 6;
    const read = () => heartsFor(level, loadPlayerProgress(store));
    assert.equal(read(), 3);
    for (const expected of [2,1,0]) {
      const result = consumeChanceHeart(read(), store, level);
      assert.equal(result.outOfHearts, expected === 0);
      setPersistedCurrentLevel(other, {}, store);
      restartSameLevelWithoutAd(other, store);
      completeChapter(other, store);
      setPersistedCurrentLevel(level, {}, store);
      assert.equal(read(), expected);
    }
    assert.equal(consumeChanceHeart(3, store, level).heartsRemaining, 0);
    assert.equal(loadPlayerProgress(store).totalAdsClaimed, 0);
    claimRewardedAdHearts(store, level);
    assert.equal(read(), 3);
    assert.equal(loadPlayerProgress(store).totalAdsClaimed, 1);
    consumeChanceHeart(1, store, level);
    restartSameLevelWithoutAd(level, store);
    assert.equal(read(), 3);
    assert.equal(loadPlayerProgress(store).totalAdsClaimed, 1);
  });
}

test("An existing save at zero cannot be refilled by migration", () => {
  const data = JSON.stringify({currentLevel:4,level2Hearts:0});
  const store = { getItem: (key: string) => key === PLAYER_PROGRESS_KEY ? data : null, setItem() {} };
  assert.equal(heartsFor(4, loadPlayerProgress(store)), 0);
});

test("An unearned or incomplete ad cannot offer a rewarded continue", () => {
  for (const status of ["rewarded", "error", "dismissed"] as const) {
    assert.equal(resolvePostAdOutcome({ status, heartsGranted: 0 }).nextStage, "prompt");
  }
});
