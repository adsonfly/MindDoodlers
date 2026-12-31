import React, { useEffect, useRef, useState } from "react";
import { getAdMobConfig, requestRewardedHeartsAd, resolvePostAdOutcome, type AdReviveStage } from "./admob";
import { sound } from "./audio";
import { AD_REWARD_HEARTS } from "./progressStorage";
import type { ActiveLevel } from "./types";
import { chapter, islandFor } from "./chapters";
import { GemHearts } from "./LobbyArt";

interface AdMobReviveModalProps {
  levelNumber: ActiveLevel;
  outReason: string | null;
  outLocationLabel: string | null;
  onClaimRevive: () => void;
  onDeclineAndRestart: () => void;
}

const WEB_AD_SECONDS = 5;
export function AdMobReviveModal({ levelNumber, outReason, outLocationLabel, onClaimRevive, onDeclineAndRestart }: AdMobReviveModalProps) {
  const [stage, setStage] = useState<AdReviveStage>("prompt");
  const [seconds, setSeconds] = useState(WEB_AD_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const native = getAdMobConfig().isNativePlatform;
  const preview = !native && !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV;
  const success = stage === "reward_success";
  const loading = stage === "loading_ad";
  const watching = stage === "watching_ad";
  const canWatch = native || preview;
  useEffect(() => { panel.current?.focus(); }, [stage]);

  // A labeled test simulation exists only on the development server.
  useEffect(() => {
    if (!preview || !watching) return;
    if (!seconds) {
      sound.playVictory();
      setStage("reward_success");
      return;
    }
    const timer = window.setTimeout(() => {
      if (!document.hidden) setSeconds(s => s - 1);
      else setStage("prompt");
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [preview, watching, seconds]);

  async function watch() {
    if (busy.current || stage !== "prompt" || !canWatch) return;
    busy.current = true;
    sound.unlock();
    setError(null);
    setStage("loading_ad");
    try {
      const result = resolvePostAdOutcome(await requestRewardedHeartsAd());
      if (result.nextStage === "watching_ad") setSeconds(WEB_AD_SECONDS);
      if (result.nextStage === "reward_success") sound.playVictory();
      setError(result.errorMessage);
      setStage(result.nextStage);
    } catch {
      setStage("prompt");
      setError("Couldn’t load the ad. Try again or restart this level.");
    } finally {
      busy.current = false;
    }
  }
  function finish(reward: boolean) {
    if (busy.current || (reward ? !success : stage !== "prompt")) return;
    busy.current = true;
    sound.unlock();
    if (reward) onClaimRevive();
    else onDeclineAndRestart();
  }
  return <div className="chapter-shade adventure revive-shade" ref={panel} role="dialog" aria-modal="true"
    aria-label="Out of hearts" tabIndex={-1} data-testid="admob-revive-modal" data-stage={stage}>
    <section className="book revive-book">
      <div className="book-cover" style={islandFor(levelNumber - 1).thumbnail}>
        <div className="book-kicker">Level {levelNumber}</div>
        <h2>{chapter(levelNumber).name}</h2>
        <p>{outLocationLabel}</p>
      </div>
      <div className="book-page" aria-live="polite">
        <GemHearts value={success ? AD_REWARD_HEARTS : 0}/>
        {success ? <>
          <h2 data-testid="admob-reward-success">Three hearts earned!</h2>
          <p>Your game is paused. Continue when you’re ready.</p>
          <button className="book-gold" data-testid="admob-continue-btn" onClick={()=>finish(true)}>Continue</button>
        </> : watching ? <>
          <h2>Test ad · {seconds}s</h2>
          <p>Development preview only</p>
          <progress value={WEB_AD_SECONDS-seconds} max={WEB_AD_SECONDS}/>
          <button onClick={()=>{setStage("prompt");setError("Ad skipped. No hearts earned.");}}>Skip ad</button>
        </> : <>
          <h2>Out of hearts</h2>
          {outReason && <p>{outReason}</p>}
          <p>{error ?? (canWatch ? "Watch the full ad to keep your progress. Restarting gives you three hearts and starts this level over." :
            "Rewarded ads are available in the mobile app. Restart this level from the beginning with three hearts.")}</p>
          {canWatch && <button disabled={loading} className="book-gold" onClick={watch}>
            {loading ? "Loading ad…" : preview ? "Watch test ad · +3 hearts" : "Watch ad · +3 hearts"}</button>}
          <button disabled={loading} className={!canWatch ? "book-gold" : undefined} onClick={()=>finish(false)}>
            Restart Level {levelNumber} from the beginning
          </button>
        </>}
      </div>
    </section>
  </div>;
}
