import assert from "node:assert/strict";
import test from "node:test";
import { compareVersions, resolveOtaAction, shouldDownloadOtaBundle, type OtaManifest } from "./otaUpdater";

test("compareVersions handles standard dotted semver", () => {
  assert.equal(compareVersions("3.0.4", "3.0.3"), 1);
  assert.equal(compareVersions("3.0.3", "3.0.3"), 0);
  assert.equal(compareVersions("3.0.2", "3.0.3"), -1);
  assert.equal(compareVersions("3.1.0", "3.0.99"), 1);
});

test("shouldDownloadOtaBundle rejects missing, non-https, or older manifests", () => {
  const builtin = { id: "builtin", version: "builtin" };
  assert.equal(shouldDownloadOtaBundle(null, builtin, "3.0.3"), false);
  assert.equal(
    shouldDownloadOtaBundle({ version: "3.0.4", url: "" }, builtin, "3.0.3"),
    false,
  );
  assert.equal(
    shouldDownloadOtaBundle(
      { version: "3.0.4", url: "http://insecure.example/bundle.zip" },
      builtin,
      "3.0.3",
    ),
    false,
  );
  assert.equal(
    shouldDownloadOtaBundle(
      { version: "3.0.3", url: "https://github.com/adsonfly/MindDoodlers/releases/download/ota-v3.0.3/minddoodlers-bundle.zip" },
      builtin,
      "3.0.3",
    ),
    false,
  );
});

test("resolveOtaAction distinguishes download, apply_cached, and active downloading", () => {
  const manifest: OtaManifest = {
    version: "3.0.4",
    minNativeVersion: "2.0.2",
    url: "https://github.com/adsonfly/MindDoodlers/releases/download/ota-v3.0.4/minddoodlers-bundle.zip",
    checksum: "abc123",
  };
  const builtin = { id: "builtin", version: "builtin" };

  assert.equal(resolveOtaAction(manifest, builtin, "3.0.3", []).kind, "download");
  assert.equal(resolveOtaAction(manifest, builtin, "2.0.1", []).kind, "none");
  assert.equal(resolveOtaAction(manifest, { id: "b1", version: "3.0.4" }, "3.0.3", []).kind, "none");

  assert.deepEqual(
    resolveOtaAction(manifest, builtin, "3.0.3", [{ id: "cached-1", version: "3.0.4", status: "pending" }]),
    { kind: "apply_cached", bundleId: "cached-1", version: "3.0.4" },
  );
  assert.equal(
    resolveOtaAction(manifest, builtin, "3.0.3", [{ id: "dl-1", version: "3.0.4", status: "downloading" }]).kind,
    "none",
  );
});
