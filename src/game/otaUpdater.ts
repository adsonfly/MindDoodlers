import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater, type BundleInfo } from "@capgo/capacitor-updater";

export const OTA_MANIFEST_URL =
  "https://raw.githubusercontent.com/adsonfly/MindDoodlers/main/ota/manifest.json";

const CHECK_COOLDOWN_MS = 5 * 60 * 1000;

export interface OtaManifest {
  version: string;
  url: string;
  checksum?: string;
  minNativeVersion?: string;
  publishedAt?: string;
}

let initialized = false;
let lastCheckAt = 0;
let checkInFlight: Promise<void> | null = null;

/** Compare dotted semver-like strings (e.g. "2.0.3" vs "2.0.2"). */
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

export function shouldDownloadOtaBundle(
  manifest: OtaManifest | null | undefined,
  activeBundle: Pick<BundleInfo, "id" | "version">,
  nativeVersion: string,
  cachedBundles: Pick<BundleInfo, "version" | "status">[] = [],
): boolean {
  if (!manifest || !manifest.version || !manifest.url) return false;
  if (!manifest.url.startsWith("https://")) return false;

  if (manifest.minNativeVersion && compareVersions(nativeVersion, manifest.minNativeVersion) < 0) {
    return false;
  }

  const runningVersion = activeBundle.id === "builtin" ? nativeVersion : activeBundle.version;
  if (compareVersions(manifest.version, runningVersion) <= 0) {
    return false;
  }

  const alreadyQueued = cachedBundles.some(
    (b) => b.version === manifest.version && b.status !== "error",
  );
  return !alreadyQueued;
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

export async function checkForOtaUpdate(force = false): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_COOLDOWN_MS) return;
  if (checkInFlight) return checkInFlight;

  lastCheckAt = now;
  checkInFlight = (async () => {
    try {
      const [{ bundle, native }, { bundles }, manifest] = await Promise.all([
        CapacitorUpdater.current(),
        CapacitorUpdater.list(),
        fetchManifest(),
      ]);

      if (!shouldDownloadOtaBundle(manifest, bundle, native, bundles)) {
        return;
      }

      const downloaded = await CapacitorUpdater.download({
        url: manifest!.url,
        version: manifest!.version,
        checksum: manifest!.checksum,
      });

      // Apply right away if user is still on the Title screen; otherwise stage for next restart/background
      if (document.body.dataset.state === "title") {
        await CapacitorUpdater.set({ id: downloaded.id });
      } else {
        await CapacitorUpdater.next({ id: downloaded.id });
      }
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

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      void checkForOtaUpdate(false);
    }
  });

  // Delay first network check slightly so opening frame & AdMob init stay silky smooth
  window.setTimeout(() => {
    void checkForOtaUpdate(true);
  }, 2500);
}
