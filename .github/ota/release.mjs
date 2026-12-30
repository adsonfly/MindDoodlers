import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Use Git objects so timestamps, runner architecture and checkout line endings
// never cause an extra download. Directory trees include additions and removals.
const webInputs = [
  "src", "public", "index.html", "package.json", "package-lock.json",
  "tsconfig.json", "vite.config.ts", ".env", ".env.production", ".npmrc",
];
export const digest = data => createHash("sha256").update(data).digest("hex");
export const sourceHash = ref => digest(execFileSync("git", ["ls-tree", "-z", ref, "--", ...webInputs]));
export const assetName = "minddoodlers-bundle.zip";

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function version(value) {
  if (!versionPattern.test(value) || !value.split(".").every(n => +n < 2147483647))
    throw new Error("Expected a numeric major.minor.patch version");
  return value;
}
function compare(a, b) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

export function plan(manifest, native, hash, requested = "") {
  const live = version(manifest.version);
  const floor = compare(live, version(native)) > 0 ? live : native;
  if (requested && compare(version(requested), floor) <= 0)
    throw new Error("Requested version must exceed both the live OTA and native version");
  return {
    floor, requested, hash, minNativeVersion: version(manifest.minNativeVersion),
    needed: Boolean(requested || manifest.sourceHash !== hash || compare(native, live) >= 0),
  };
}

export function readPlan(requested) {
  const manifest = JSON.parse(readFileSync("ota/manifest.json", "utf8"));
  const gradle = readFileSync("android/app/build.gradle", "utf8");
  const native = gradle.match(/^\s*versionName\s+["']([^"']+)["']/m)?.[1];
  return plan(manifest, native, sourceHash("HEAD"), requested);
}

// A cancelled job can leave a draft, tag or a complete release without a
// manifest. Never overwrite a tag or replace a package already on a device.
export function chooseRelease(plan, releases, tags, sha, checksum) {
  const used = new Set([...tags.map(t => t.name), ...releases.map(r => r.tag_name)]);
  const occupied = [...used].filter(tag => tag.startsWith("ota-v"))
    .map(tag => tag.slice(5)).filter(v => versionPattern.test(v));
  const top = [plan.floor, ...occupied].sort(compare).at(-1);
  const candidate = plan.requested || top;
  const tag = "ota-v" + candidate;
  const match = releases.find(r => r.tag_name === tag);
  if (compare(candidate, plan.floor) > 0 && match && !match.draft && !match.prerelease &&
      match.target_commitish === sha && match.assets.some(a => a.name === assetName &&
        a.state === "uploaded" && a.digest === "sha256:" + checksum)) {
    return { number: candidate, reuse: true };
  }
  if (plan.requested) {
    if (used.has(tag)) throw new Error("That OTA version is already reserved");
    return { number: candidate, reuse: false };
  }
  const [major, minor, patch] = version(top).split(".");
  return { number: version([major, minor, Number(patch) + 1].join(".")), reuse: false };
}

export async function publish(plan, sha, checksum, api) {
  if (!plan.needed) return "Already current";
  if (await api.head() !== sha) return "Superseded before publishing";
  const { number, reuse } = chooseRelease(plan, await api.releases(), await api.tags(), sha, checksum);
  const tag = "ota-v" + number;
  const url = "https://github.com/" + api.repo + "/releases/download/" + tag + "/" + assetName;
  if (!reuse) await api.create(tag, sha, checksum);
  await api.verify(url, checksum);
  if (await api.head() !== sha) return "Superseded before updating the manifest";
  const manifest = {
    version: number, minNativeVersion: plan.minNativeVersion, url, checksum,
    publishedAt: new Date().toISOString(), sourceHash: plan.hash,
  };
  await api.commit(sha, manifest);
  return "Published " + number;
}
