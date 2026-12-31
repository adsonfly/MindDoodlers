/**
 * Google AdMob Rewarded Interstitial Ads Integration (`src/game/admob.ts`).
 *
 * - On native Android / iOS (Capacitor): initializes `@capacitor-community/admob`,
 *   loads and displays a Google AdMob Rewarded Interstitial Ad using the configured
 *   App ID (`ca-app-pub-2620094529158311~7387793473`) and Rewarded Interstitial Ad Unit ID
 *   (`ca-app-pub-2620094529158311/3498191917`), and grants +3 hearts only when AdMob emits
 *   the `RewardInterstitialAdPluginEvents.Rewarded` completion event.
 * - Development browsers can simulate a completed reward. Production web has no ad provider.
 */
import { Capacitor } from "@capacitor/core";
import {
  AdMob,
  RewardInterstitialAdPluginEvents,
  type AdMobRewardInterstitialItem,
} from "@capacitor-community/admob";
import { AD_REWARD_HEARTS } from "./progressStorage";

// Public client-side Google AdMob Android App ID & Rewarded Interstitial Ad Unit ID
export const DEFAULT_ADMOB_ANDROID_APP_ID = "ca-app-pub-2620094529158311~7387793473";
export const DEFAULT_ADMOB_REWARDED_INTERSTITIAL_ID = "ca-app-pub-2620094529158311/3498191917";

export interface AdMobConfig {
  appId: string;
  rewardedAdUnitId: string;
  isTesting: boolean;
  isNativePlatform: boolean;
}

export function getAdMobConfig(env?: Record<string, string | undefined>): AdMobConfig {
  const metaEnv =
    env ??
    (typeof import.meta !== "undefined" && (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
      : {});
  const appId = metaEnv.VITE_ADMOB_ANDROID_APP_ID?.trim() || DEFAULT_ADMOB_ANDROID_APP_ID;
  const rewardedAdUnitId =
    metaEnv.VITE_ADMOB_ANDROID_REWARDED_INTERSTITIAL_ID?.trim() ||
    metaEnv.VITE_ADMOB_ANDROID_REWARDED_ID?.trim() ||
    DEFAULT_ADMOB_REWARDED_INTERSTITIAL_ID;
  const isTesting = metaEnv.VITE_ADMOB_IS_TESTING === "true";
  let isNativePlatform = false;
  try {
    isNativePlatform = Capacitor.isNativePlatform();
  } catch {
    isNativePlatform = false;
  }
  return { appId, rewardedAdUnitId, isTesting, isNativePlatform };
}

let admobInitialized = false;

export async function initializeAdMob(): Promise<boolean> {
  const cfg = getAdMobConfig();
  if (!cfg.isNativePlatform) return false;
  if (admobInitialized) return true;
  try {
    await AdMob.initialize({
      initializeForTesting: cfg.isTesting,
    });
    admobInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export interface RewardedAdOutcome {
  status: "rewarded" | "dismissed" | "web_preview" | "error";
  heartsGranted: number;
  errorMessage?: string;
}

export type AdReviveStage = "prompt" | "loading_ad" | "watching_ad" | "reward_success";

/**
 * Pure state-transition rule after an AdMob Rewarded Interstitial completes:
 * NEVER auto-starts gameplay when a reward is granted — always transitions to
 * `"reward_success"` so the player sees the confirmation screen and taps "Let's Continue".
 */
export function resolvePostAdOutcome(outcome: RewardedAdOutcome): {
  nextStage: AdReviveStage;
  shouldAutoResume: false;
  errorMessage: string | null;
} {
  if (outcome.status === "rewarded" && outcome.heartsGranted === AD_REWARD_HEARTS) {
    return { nextStage: "reward_success", shouldAutoResume: false, errorMessage: null };
  }
  if (outcome.status === "web_preview") {
    return { nextStage: "watching_ad", shouldAutoResume: false, errorMessage: null };
  }
  if (outcome.status === "dismissed") {
    return {
      nextStage: "prompt",
      shouldAutoResume: false,
      errorMessage: "Ad closed before completion — watch the full ad to claim +3 Hearts.",
    };
  }
  return {
    nextStage: "prompt",
    shouldAutoResume: false,
    errorMessage: outcome.errorMessage ?? "AdMob ad unavailable right now. Try again or restart the level.",
  };
}

/**
 * Trigger a Google AdMob Rewarded Interstitial Ad for +3 Hearts.
 * On native Android/iOS, uses `@capacitor-community/admob` Rewarded Interstitial API directly.
 * Only development builds can show the labeled test countdown.
 */
export async function requestRewardedHeartsAd(): Promise<RewardedAdOutcome> {
  const cfg = getAdMobConfig();
  if (!cfg.isNativePlatform) {
    if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
      return { status: "web_preview", heartsGranted: 0 };
    }
    return { status: "error", heartsGranted: 0, errorMessage: "Rewarded ads are available in the mobile app. You can restart this level here." };
  }

  try {
    await initializeAdMob();
    let earnedReward = false;
    const rewardListener = await AdMob.addListener(
      RewardInterstitialAdPluginEvents.Rewarded,
      (reward: AdMobRewardInterstitialItem) => {
        earnedReward = reward.amount > 0;
      },
    );

    try {
      await AdMob.prepareRewardInterstitialAd({
        adId: cfg.rewardedAdUnitId,
        isTesting: cfg.isTesting,
      });
      const shownReward = await AdMob.showRewardInterstitialAd();
      if (shownReward?.amount > 0 || earnedReward) {
        return { status: "rewarded", heartsGranted: AD_REWARD_HEARTS };
      }
      return { status: "dismissed", heartsGranted: 0 };
    } finally {
      await rewardListener.remove().catch(() => undefined);
    }
  } catch (err) {
    if ((err as { code?: string })?.code === "REWARDED_AD_CANCELLED") return { status: "dismissed", heartsGranted: 0 };
    return {
      status: "error",
      heartsGranted: 0,
      errorMessage: err instanceof Error ? err.message : "Unable to load AdMob rewarded interstitial ad right now.",
    };
  }
}
