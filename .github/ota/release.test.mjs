import { test } from "node:test";
import assert from "node:assert/strict";
import { assetName, chooseRelease, plan, publish } from "./release.mjs";

const live = { version: "3.4.1", minNativeVersion: "2.0.2", sourceHash: "old" };
const change = plan(live, "3.4.0", "new");
const choose = (p, releases = [], tags = []) => chooseRelease(p, releases, tags, "head", "hash");

test("scheduled checks do not republish unchanged files", () => {
  assert.equal(plan(live, "3.4.0", "old").needed, false);
  assert.equal(change.needed, true);
  assert.equal(choose(change).number, "3.4.2");
});
test("native and OTA versions are compared numerically, including an Android version bump", () => {
  assert.equal(choose(plan({ ...live, version: "3.0.9" }, "3.4.0", "new")).number, "3.4.1");
  assert.equal(choose(plan(live, "3.10.0", "old")).number, "3.10.1");
  assert.equal(plan(live, "3.4.1", "old").needed, true);
});
test("manual versions must be valid, newer and unused", () => {
  for (const invalid of ["3.4.1", "3.4.0", "3.4.2-alpha", "3.4.3;exit", "xyz", "3.04.3"])
    assert.throws(() => plan(live, "3.4.0", "new", invalid));
  assert.throws(() => plan(live, "4.0.0", "old", "3.5.0"));
  const p = plan(live, "3.4.0", "old", "4.0.0");
  assert.equal(p.needed, true);
  assert.equal(choose(p).number, "4.0.0");
  assert.throws(() => choose(p, [], [{ name: "ota-v4.0.0" }]));
});
const release = { tag_name: "ota-v3.4.2", target_commitish: "head",
  assets: [{ name: assetName, state: "uploaded", digest: "sha256:hash" }] };
test("an interrupted release can resume, but unrelated, broken and partial packages are skipped", () => {
  assert.deepEqual(choose(change, [release]), { number: "3.4.2", reuse: true });
  for (const diff of [{ draft: true }, { target_commitish: "old" }, { assets: [] },
    { assets: [{ ...release.assets[0], digest: "sha256:other" }] }])
    assert.deepEqual(choose(change, [{ ...release, ...diff }]), { number: "3.4.3", reuse: false });
  assert.equal(choose(change, [], [{ name: "ota-v3.4.9" }, { name: "unrelated" }]).number, "3.4.10");
});
function mock(overrides = {}) {
  const calls = [];
  return { repo: "example/game", calls, head: () => "head", releases: () => [], tags: () => [],
    create: (tag, commit) => calls.push(["create", tag, commit]),
    verify: (url, hash) => calls.push(["verify", url, hash]),
    commit: (parent, manifest) => calls.push(["commit", parent, manifest]), ...overrides };
}
test("only verified public assets can be advertised to phones", async () => {
  const api = mock();
  await publish(change, "head", "hash", api);
  assert.deepEqual(api.calls.map(c => c[0]), ["create", "verify", "commit"]);
  const [, parent, m] = api.calls[2];
  assert.equal(parent, "head");
  assert.equal(m.url, "https://github.com/example/game/releases/download/ota-v3.4.2/" + assetName);
  assert.deepEqual(api.calls[1], ["verify", m.url, m.checksum]);
  assert.equal(m.minNativeVersion, live.minNativeVersion);
  assert.equal(plan(m, "3.4.0", "new").needed, false);
});
test("recovery after cancellation between release and manifest does not create another release", async () => {
  const api = mock({ releases: () => [release] });
  await publish(change, "head", "hash", api);
  assert.deepEqual(api.calls.map(c => c[0]), ["verify", "commit"]);
});
test("a bad download never advances the manifest", async () => {
  const api = mock({ verify: () => { throw new Error("bad checksum"); } });
  await assert.rejects(publish(change, "head", "hash", api), /bad checksum/);
  assert.deepEqual(api.calls.map(c => c[0]), ["create"]);
});
test("a newer push before or during publication supersedes the old job", async () => {
  for (const heads of [["other"], ["head", "other"]]) {
    const api = mock({ head: () => heads.shift() });
    await publish(change, "head", "hash", api);
    assert.equal(api.calls.some(c => c[0] === "commit"), false);
  }
});
test("a concurrent manifest update cannot be overwritten by a retry", async () => {
  let attempts = 0;
  const api = mock({ commit: () => { attempts++; throw new Error("not a fast forward"); } });
  await assert.rejects(publish(change, "head", "hash", api), /fast forward/);
  assert.equal(attempts, 1);
});
