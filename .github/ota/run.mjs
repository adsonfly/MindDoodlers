import { appendFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { assetName, chooseRelease, digest, publish, readPlan } from "./release.mjs";

const { GITHUB_REPOSITORY: repo, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, OTA_VERSION } = process.env;
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const head = git("rev-parse", "HEAD");
const plan = readPlan(OTA_VERSION);

function api(method, path, body) {
  const args = ["api", "--method", method, "repos/" + repo + "/" + path];
  if (body) args.push("--input", "-");
  return JSON.parse(execFileSync("gh", args, {
    input: body && JSON.stringify(body), encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  }));
}

const github = {
  repo,
  head: () => api("GET", "git/ref/heads/main").object.sha,
  releases: () => api("GET", "releases?per_page=100"),
  tags: () => api("GET", "tags?per_page=100"),
  create(tag, sha, checksum) {
    execFileSync("gh", [
      "release", "create", tag, assetName, "--repo", repo, "--target", sha,
      "--title", "OTA Update " + tag.slice(5), "--notes", "SHA-256: " + checksum,
    ], { stdio: "inherit" });
  },
  async verify(url, checksum) {
    // Test the same public download that Android uses. No token or signed URL
    // is stored in the manifest. Allow time for release assets to propagate.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
        if (!response.ok) throw new Error("Download HTTP " + response.status);
        if (digest(Buffer.from(await response.arrayBuffer())) !== checksum)
          throw new Error("Public bundle checksum mismatch");
        return;
      } catch (error) {
        if (attempt === 4) throw error;
        await delay(2000 * 2 ** attempt);
      }
    }
  },
  commit(parent, manifest) {
    // Build a child of exactly the commit we tested. A concurrent main update
    // makes this non-fast-forward, so an old run cannot roll players back.
    const tree = api("POST", "git/trees", {
      base_tree: git("rev-parse", "HEAD^{tree}"),
      tree: [{ path: "ota/manifest.json", mode: "100644", type: "blob",
        content: JSON.stringify(manifest, null, 2) + "\n" }],
    });
    const commit = api("POST", "git/commits", {
      message: "chore(ota): publish bundle " + manifest.version + " [skip ci]",
      tree: tree.sha, parents: [parent],
    });
    api("PATCH", "git/refs/heads/main", { sha: commit.sha, force: false });
  },
};

const mode = process.argv[2];
let result;
if (mode === "check") {
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, "needed=" + plan.needed + "\n");
  result = plan.needed ? "Game update detected" : "Live OTA already covers the game files";
} else if (mode === "publish" || mode === "verify") {
  const hash = digest(readFileSync(assetName));
  if (mode === "verify") {
    const next = chooseRelease(plan, github.releases(), github.tags(), head, hash);
    result = "Package and release checks passed. Next available version " + next.number;
    if (!plan.needed) {
      const live = JSON.parse(readFileSync("ota/manifest.json", "utf8"));
      await github.verify(live.url, live.checksum);
      result += ". Verified live download " + live.version;
    }
  } else {
    result = await publish(plan, head, hash, github);
  }
  console.log("Bundle SHA-256", hash);
} else {
  throw new Error("Unknown OTA operation");
}
console.log(result, head);
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, result + " (" + head.slice(0, 8) + ")\n\n");
