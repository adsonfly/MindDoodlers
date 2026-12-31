import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater, type BundleInfo } from "@capgo/capacitor-updater";

export const OTA_MANIFEST_URL =
  "https://raw.githubusercontent.com/adsonfly/MindDoodlers/main/ota/manifest.json";

const CHECK_COOLDOWN_MS = 5 * 60 * 1000;

// Only the active bundle proves an OTA was applied. The manifest can be newer.
export async function activeVersionLabel(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { bundle, native } = await CapacitorUpdater.current();
    return bundle.id === "builtin" ? "App v" + native : "OTA v" + bundle.version;
  } catch {
    return "Version unavailable";
  }
}

export interface OtaManifest {
  version: string;
  url: string;
  checksum?: string;
  minNativeVersion?: string;
  publishedAt?: string;
}

export interface PendingOtaInfo {
  id: string;
  version: string;
}

export type OtaAction =
  | { kind: "none" }
  | { kind: "apply_cached"; bundleId: string; version: string }
  | { kind: "download"; manifest: OtaManifest };

let initialized = false;
let lastSucceededCheckAt = 0;
let checkInFlight: Promise<void> | null = null;
let pendingUpdate: PendingOtaInfo | null = null;
const readyListeners = new Set<(info: PendingOtaInfo | null) => void>();

function notifyReadyListeners(): void {
  for (const cb of readyListeners) {
    cb(pendingUpdate);
  }
}

/** Compare dotted semver-like strings (e.g. "3.0.4" vs "3.0.3"). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function resolveOtaAction(
  manifest: OtaManifest | null | undefined,
  activeBundle: Pick<BundleInfo, "id" | "version">,
  nativeVersion: string,
  cachedBundles: Pick<BundleInfo, "id" | "version" | "status">[] = [],
): OtaAction {
  if (!manifest || !manifest.version || !manifest.url) return { kind: "none" };
  if (!manifest.url.startsWith("https://")) return { kind: "none" };

  if (manifest.minNativeVersion && compareVersions(nativeVersion, manifest.minNativeVersion) < 0) {
    return { kind: "none" };
  }

  const runningVersion = activeBundle.id === "builtin" ? nativeVersion : activeBundle.version;
  if (compareVersions(manifest.version, runningVersion) <= 0) {
    return { kind: "none" };
  }

  const readyCached = cachedBundles.find(
    (b) => b.version === manifest.version && (b.status === "success" || b.status === "pending"),
  );
  if (readyCached) {
    return { kind: "apply_cached", bundleId: readyCached.id, version: readyCached.version };
  }

  const downloading = cachedBundles.some(
    (b) => b.version === manifest.version && b.status === "downloading",
  );
  if (downloading) {
    return { kind: "none" };
  }

  return { kind: "download", manifest };
}

export function shouldDownloadOtaBundle(
  manifest: OtaManifest | null | undefined,
  activeBundle: Pick<BundleInfo, "id" | "version">,
  nativeVersion: string,
  cachedBundles: Pick<BundleInfo, "id" | "version" | "status">[] = [],
): boolean {
  return resolveOtaAction(manifest, activeBundle, nativeVersion, cachedBundles).kind === "download";
}

async function fetchManifest(): Promise<OtaManifest | null> {
  const cacheBust = `${OTA_MANIFEST_URL}?t=${Date.now()}`;
  const resp = await fetch(cacheBust, { cache: "no-store" });
  if (!resp.ok) return null;
  const data = (await resp.json()) as Partial<OtaManifest>;
  if (!data || typeof data.version !== "string" || typeof data.url !== "string") {
    return null;
  }
  return {
    version: data.version.trim(),
    url: data.url.trim(),
    checksum: typeof data.checksum === "string" && data.checksum.trim() ? data.checksum.trim() : undefined,
    minNativeVersion: typeof data.minNativeVersion === "string" ? data.minNativeVersion.trim() : undefined,
    publishedAt: typeof data.publishedAt === "string" ? data.publishedAt : undefined,
  };
}

async function stageOrApplyBundle(info: PendingOtaInfo): Promise<void> {
  if (document.body.dataset.state === "title") {
    pendingUpdate = null;
    notifyReadyListeners();
    await CapacitorUpdater.set({ id: info.id });
    return;
  }

  await CapacitorUpdater.next({ id: info.id });
  pendingUpdate = info;
  notifyReadyListeners();
}

export async function applyPendingOtaUpdate(): Promise<void> {
  if (!pendingUpdate || !Capacitor.isNativePlatform()) return;
  const target = pendingUpdate;
  pendingUpdate = null;
  notifyReadyListeners();
  await CapacitorUpdater.set({ id: target.id });
}

export function subscribeOtaReady(cb: (info: PendingOtaInfo | null) => void): () => void {
  readyListeners.add(cb);
  cb(pendingUpdate);
  return () => {
    readyListeners.delete(cb);
  };
}

export async function checkForOtaUpdate(force = false): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  const now = Date.now();
  if (!force && lastSucceededCheckAt > 0 && now - lastSucceededCheckAt < CHECK_COOLDOWN_MS) {
    return;
  }
  if (checkInFlight) return checkInFlight;

  checkInFlight = (async () => {
    try {
      const manifest = await fetchManifest();
      if (!manifest) return;

      // Only record cooldown timestamp after a live manifest response succeeds (offline checks never lock out!)
      lastSucceededCheckAt = Date.now();

      const [{ bundle, native }, { bundles }] = await Promise.all([
        CapacitorUpdater.current(),
        CapacitorUpdater.list(),
      ]);

      const action = resolveOtaAction(manifest, bundle, native, bundles);
      if (action.kind === "none") return;

      if (action.kind === "apply_cached") {
        await stageOrApplyBundle({ id: action.bundleId, version: action.version });
        return;
      }

      const downloaded = await CapacitorUpdater.download({
        url: action.manifest.url,
        version: action.manifest.version,
        checksum: action.manifest.checksum,
      });

      await stageOrApplyBundle({ id: downloaded.id, version: downloaded.version });
    } catch (err) {
      console.warn("[MindDoodlers OTA] Update check skipped:", err);
    } finally {
      checkInFlight = null;
    }
  })();

  return checkInFlight;
}

export async function initOtaUpdater(): Promise<void> {
  if (initialized || !Capacitor.isNativePlatform()) return;
  initialized = true;

  try {
    // Signal native Capgo rollback guard immediately on successful web boot
    await CapacitorUpdater.notifyAppReady();
  } catch (err) {
    console.warn("[MindDoodlers OTA] notifyAppReady warning:", err);
  }

  window.addEventListener("online", () => {
    void checkForOtaUpdate(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      void checkForOtaUpdate(false);
    }
  });

  // Run initial check immediately on launch so online devices update right away
  void checkForOtaUpdate(true);
}
