import assert from "node:assert/strict";
import test from "node:test";
import { compareVersions, shouldDownloadOtaBundle, type OtaManifest } from "./otaUpdater";

test("compareVersions handles standard dotted semver", () => {
  assert.equal(compareVersions("2.0.3", "2.0.2"), 1);
  assert.equal(compareVersions("2.0.2", "2.0.2"), 0);
  assert.equal(compareVersions("2.0.1", "2.0.2"), -1);
  assert.equal(compareVersions("2.1.0", "2.0.99"), 1);
});

test("shouldDownloadOtaBundle rejects missing, non-https, or older manifests", () => {
  const builtin = { id: "builtin", version: "builtin" };
  assert.equal(shouldDownloadOtaBundle(null, builtin, "2.0.2"), false);
  assert.equal(
    shouldDownloadOtaBundle({ version: "2.0.3", url: "" }, builtin, "2.0.2"),
    false,
  );
  assert.equal(
    shouldDownloadOtaBundle(
      { version: "2.0.3", url: "http://insecure.example/bundle.zip" },
      builtin,
      "2.0.2",
    ),
    false,
  );
  assert.equal(
    shouldDownloadOtaBundle(
      { version: "2.0.2", url: "https://github.com/adsonfly/MindDoodlers/releases/download/ota-v2.0.2/minddoodlers-bundle.zip" },
      builtin,
      "2.0.2",
    ),
    false,
  );
});

test("shouldDownloadOtaBundle accepts newer HTTPS OTA bundle and skips already cached", () => {
  const manifest: OtaManifest = {
    version: "2.0.3",
    minNativeVersion: "2.0.2",
    url: "https://github.com/adsonfly/MindDoodlers/releases/download/ota-v2.0.3/minddoodlers-bundle.zip",
    checksum: "abc123",
  };
  const builtin = { id: "builtin", version: "builtin" };

  assert.equal(shouldDownloadOtaBundle(manifest, builtin, "2.0.2", []), true);
  assert.equal(shouldDownloadOtaBundle(manifest, builtin, "2.0.1", []), false);
  assert.equal(
    shouldDownloadOtaBundle(manifest, { id: "b1", version: "2.0.3" }, "2.0.2", []),
    false,
  );
  assert.equal(
    shouldDownloadOtaBundle(manifest, builtin, "2.0.2", [{ version: "2.0.3", status: "success" }]),
    false,
  );
});
