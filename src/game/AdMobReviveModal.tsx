/**
 * Out-of-Hearts & Google AdMob Rewarded Ad Revive Modal (`src/game/AdMobReviveModal.tsx`).
 *
 * When all 3 hearts are depleted:
 *  - Offers "Watch Ad for +3 Hearts" via Google AdMob (`@capacitor-community/admob` on Android,
 *    or an interactive AdMob Rewarded Ad countdown player on web/preview).
 *  - Once claimed, resumes the player right where they got out with +3 fresh hearts.
 *  - If declined ("No Thanks · Restart Level 2"), keeps the player in the same level and
 *    restarts Level 2 from the beginning with 3 fresh hearts (persisted in localStorage).
 */
import React, { useEffect, useRef, useState } from "react";
import { getAdMobConfig, requestRewardedHeartsAd } from "./admob";
import { sound } from "./audio";
import { AD_REWARD_HEARTS } from "./progressStorage";

interface AdMobReviveModalProps {
  levelNumber: 1 | 2;
  outReason: string | null;
  outLocationLabel: string | null;
  onClaimRevive: () => void;
  onDeclineAndRestart: () => void;
}

const WEB_AD_SECONDS = 5;

const HeartIcon: React.FC<{ filled: boolean; size?: number }> = ({ filled, size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      fill={filled ? "#ef4444" : "rgba(30, 41, 59, 0.85)"}
      stroke={filled ? "#7f1d1d" : "#475569"}
      strokeWidth="2"
    />
    {filled && <circle cx="8.5" cy="7.5" r="1.6" fill="#fecaca" />}
  </svg>
);

export const AdMobReviveModal: React.FC<AdMobReviveModalProps> = ({
  levelNumber,
  outReason,
  outLocationLabel,
  onClaimRevive,
  onDeclineAndRestart,
}) => {
  const [stage, setStage] = useState<"prompt" | "loading_ad" | "watching_ad" | "reward_ready">("prompt");
  const [secondsLeft, setSecondsLeft] = useState(WEB_AD_SECONDS);
  const [statusError, setStatusError] = useState<string | null>(null);
  const claimedRef = useRef(false);
  const admobCfg = getAdMobConfig();

  const triggerSafeClaim = () => {
    if (claimedRef.current) return;
    claimedRef.current = true;
    sound.unlock();
    onClaimRevive();
  };

  useEffect(() => {
    if (stage !== "watching_ad") return;
    if (secondsLeft <= 0) {
      setStage("reward_ready");
      return;
    }
    const id = window.setTimeout(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [stage, secondsLeft]);

  const handleWatchAd = async () => {
    sound.unlock();
    setStatusError(null);
    setStage("loading_ad");
    const outcome = await requestRewardedHeartsAd();

    if (outcome.status === "rewarded") {
      triggerSafeClaim();
      return;
    }
    if (outcome.status === "web_preview") {
      setSecondsLeft(WEB_AD_SECONDS);
      setStage("watching_ad");
      return;
    }
    if (outcome.status === "dismissed") {
      setStatusError("Ad closed before completion — watch the full ad to claim +3 Hearts.");
      setStage("prompt");
      return;
    }
    setStatusError(outcome.errorMessage ?? "AdMob ad unavailable right now. Try again or restart the level.");
    setStage("prompt");
  };

  const handleCloseWebAdEarly = () => {
    setStatusError("Ad skipped early — no hearts were awarded.");
    setStage("prompt");
  };

  const progressPct = Math.round(((WEB_AD_SECONDS - secondsLeft) / WEB_AD_SECONDS) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Out of Hearts — Google AdMob Rewarded Revive"
      data-testid="admob-revive-modal"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 40,
        pointerEvents: "auto",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(8, 12, 24, 0.88)",
        padding: 20,
      }}
    >
      {stage === "watching_ad" || stage === "reward_ready" ? (
        <div
          style={{
            width: "min(460px, 92vw)",
            background: "#0f172a",
            border: "2px solid #38bdf8",
            borderRadius: 18,
            padding: 22,
            color: "#f8fafc",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.65)",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: 1.2,
                color: "#38bdf8",
                textTransform: "uppercase",
              }}
            >
              Google AdMob · Rewarded Interstitial
            </span>
            {stage === "watching_ad" ? (
              <button
                onClick={handleCloseWebAdEarly}
                style={{
                  background: "transparent",
                  color: "#94a3b8",
                  border: "1px solid rgba(148, 163, 184, 0.35)",
                  borderRadius: 8,
                  padding: "4px 10px",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Skip (No Reward)
              </button>
            ) : (
              <span style={{ fontSize: 12, fontWeight: 800, color: "#4ade80" }}>Reward Unlocked</span>
            )}
          </div>

          <div
            style={{
              background: "linear-gradient(135deg, #1e293b 0%, #0c4a6e 100%)",
              borderRadius: 12,
              padding: "24px 18px",
              textAlign: "center",
              border: "1px solid rgba(125, 211, 252, 0.25)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 10 }}>
              <HeartIcon filled size={34} />
              <HeartIcon filled size={34} />
              <HeartIcon filled size={34} />
            </div>
            <div style={{ fontSize: 20, fontWeight: 900, marginBottom: 6 }}>
              {stage === "reward_ready" ? `+${AD_REWARD_HEARTS} Hearts Ready to Claim!` : "Sponsored AdMob Reward"}
            </div>
            <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.45 }}>
              {stage === "reward_ready"
                ? "Your reward has been verified. Jump right back in where you got out!"
                : `Reward grants +${AD_REWARD_HEARTS} Hearts in ${secondsLeft}s · Unit ${admobCfg.rewardedAdUnitId.slice(-10)}`}
            </div>
          </div>

          <div style={{ height: 8, background: "#1e293b", borderRadius: 6, overflow: "hidden" }}>
            <div
              style={{
                width: `${stage === "reward_ready" ? 100 : progressPct}%`,
                height: "100%",
                background: stage === "reward_ready" ? "#22c55e" : "#38bdf8",
                transition: "width 250ms linear",
              }}
            />
          </div>

          {stage === "reward_ready" ? (
            <button
              type="button"
              onClick={triggerSafeClaim}
              style={{
                background: "#16a34a",
                color: "#ffffff",
                border: "2px solid #86efac",
                borderRadius: 12,
                padding: "13px 18px",
                fontSize: 15,
                fontWeight: 900,
                cursor: "pointer",
              }}
            >
              Claim +{AD_REWARD_HEARTS} Hearts &amp; Continue
            </button>
          ) : (
            <div style={{ textAlign: "center", fontSize: 12, fontWeight: 700, color: "#94a3b8" }}>
              Please wait {secondsLeft}s to claim your +{AD_REWARD_HEARTS} Hearts reward...
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            width: "min(420px, 92vw)",
            background: "#111827",
            border: "2px solid #334155",
            borderRadius: 18,
            padding: "24px 22px",
            color: "#f8fafc",
            textAlign: "center",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.65)",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
            <HeartIcon filled={false} />
            <HeartIcon filled={false} />
            <HeartIcon filled={false} />
          </div>

          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: "#f87171", letterSpacing: 2 }}>
              LEVEL {levelNumber} · ALL CHANCES USED
            </div>
            <h2 style={{ margin: "4px 0 4px", fontSize: 26, fontWeight: 900 }}>Out of Hearts!</h2>
            {outReason && (
              <div style={{ fontSize: 13, fontWeight: 700, color: "#fca5a5" }}>{outReason}</div>
            )}
          </div>

          {outLocationLabel && (
            <div
              style={{
                background: "rgba(30, 41, 59, 0.85)",
                border: "1px solid rgba(56, 189, 248, 0.28)",
                borderRadius: 10,
                padding: "8px 12px",
                fontSize: 12,
                color: "#cbd5e1",
              }}
            >
              Resume spot saved: <strong style={{ color: "#7dd3fc" }}>{outLocationLabel}</strong>
            </div>
          )}

          {statusError && (
            <div
              style={{
                background: "rgba(185, 28, 28, 0.25)",
                border: "1px solid rgba(248, 113, 113, 0.45)",
                borderRadius: 8,
                padding: "8px 10px",
                fontSize: 12,
                color: "#fecaca",
                fontWeight: 600,
              }}
            >
              {statusError}
            </div>
          )}

          <button
            onClick={handleWatchAd}
            disabled={stage === "loading_ad"}
            style={{
              background: "#0284c7",
              color: "#ffffff",
              border: "2px solid #7dd3fc",
              borderRadius: 12,
              padding: "13px 18px",
              fontSize: 15,
              fontWeight: 900,
              cursor: stage === "loading_ad" ? "wait" : "pointer",
              boxShadow: "0 8px 22px rgba(2, 132, 199, 0.45)",
            }}
          >
            {stage === "loading_ad"
              ? "Loading AdMob Ad..."
              : `Watch Ad for +${AD_REWARD_HEARTS} Hearts & Continue`}
          </button>

          <button
            onClick={() => {
              sound.unlock();
              onDeclineAndRestart();
            }}
            style={{
              background: "rgba(30, 41, 59, 0.9)",
              color: "#e2e8f0",
              border: "1.5px solid rgba(255, 255, 255, 0.22)",
              borderRadius: 12,
              padding: "11px 16px",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            No Thanks · Restart Level {levelNumber} from Beginning
          </button>

          <div style={{ fontSize: 11, color: "#94a3b8" }}>
            Your Level {levelNumber} progress stays saved even if you restart.
          </div>
        </div>
      )}
    </div>
  );
};
