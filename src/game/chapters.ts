import type { ActiveLevel, HudSnapshot } from "./types";

// The map, pause screen, and results all use the same chapter names.
export const chapters = [
  { id: 1, name: "Ancient Forest", x: 29, y: 64, art: "0% 93%",
    ending: "The tower wakes. Follow the hidden stairs to the town and find the Gravity Stabilizer Core." },
  { id: 2, name: "Underground Pursuit", x: 52, y: 43, art: "55% 30%",
    ending: "The Core is safe. Above the lift, the clock tower glows red." },
  { id: 3, name: "The Sleeping Giant", x: 77, y: 39, art: "81% 30%",
    ending: "The giant rests. Beyond the clock tower, a portal opens to the Sacred Diamond." },
  { id: 4, name: "The Stolen Diamond", x: 88, y: 20, art: "100% 0%",
    ending: "The diamond is home. Its light reveals a path to the Forbidden Gate." },
  { id: 5, name: "The Forbidden Gate", x: 64, y: 16, art: "62% 0%",
    ending: "The child is safe. High above the sanctuary, the last windmill falls silent." },
  { id: 6, name: "Above the Clouds", x: 48, y: 18, art: "62% 18%",
    ending: "Storm Raven was protecting the islands. Together, you can repair the mill." },
] as const;

export function chapter(level: ActiveLevel) {
  return chapters[level - 1];
}

export function formatTime(seconds: number) {
  const s = Math.floor(Math.max(0, seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

type Stat = [label: string, value: string | number];
export function results(h: HudSnapshot): Stat[] {
  const time: Stat = ["Time", formatTime(h.elapsedSec)];
  const count = h.orbsCollected + " / " + h.orbsTotal;
  switch (h.activeLevel) {
    case 1: return [time, ["Memory orbs", count], ["Gravity flips", h.gravityFlips]];
    case 2: return [time, ["Chase hits", h.level2?.chaseHitsTaken ?? 0], ["Boss retries", h.level2?.bossRetries ?? 0]];
    case 3: return [time, ["Ascent hits", h.level3?.ascentHitsTaken ?? 0], ["Boss retries", h.level3?.bossRetries ?? 0]];
    case 4: return [time, ["Shards", h.level4?.shardsCollected ?? 0], ["Stumbles", h.level4?.stumbleCount ?? 0]];
    case 5: return [time, ["Falls", h.level5?.falls ?? 0], ["Secret", h.orbsCollected + " / 1"]];
    case 6: return [time, ["Wind rings", count], ["Secret", h.level6?.secret ? "1 / 1" : "0 / 1"], ["Falls", h.level6?.falls ?? 0]];
  }
}

export function controls(h: HudSnapshot, touch: boolean) {
  if (h.level6?.duel) return touch ? "Hold Fire to aim automatically. Roll through lightning. Use Ultimate at full charge."
    : "WASD fly · Hold J to fire · K roll · Q shield · E ultimate";
  if (h.level6?.flying) return touch ? "Steer with the stick. Pull up to climb and tap Gust to break through rocks."
    : "A / D steer · W / S climb or dive · Space gust";
  if (h.level4?.state === "TRAP_ESCAPE") return touch ? "Swipe across the rope when it lights up." : "Press Space when the rope lights up.";
  if (h.level4?.state === "OZ_CHASE") return touch ? "Tilt or swipe to steer. Swipe up to jump and down to slide."
    : "A / D steer · Space jump · S slide · J smash";
  if (h.level2?.state === "SLIDE_CHASE") return touch ? "Steer around rocks. Jump over gaps, duck under beams and use Pulse at crystal barriers."
    : "A / D steer · Space jump · C duck · Q pulse";
  if (h.level2?.hudMode === "combat" || h.level3?.hudMode === "combat")
    return touch ? "Dodge as the warning ends. Attack during recovery and use Pulse to break a chain."
      : "WASD move · J attack · K dodge · Q pulse · E interact";
  if (h.level3?.state === "CLOCKWORK_ASCENT") return touch ? "Tap Pulse to slow the pendulums, then jump to the next ledge."
    : "WASD move · Space jump · Q slow pendulums";
  if (h.level4?.state === "ALTAR_FINALE") return touch ? "Break the crystal seal, then carry the diamond to the altar."
    : "WASD move · J break the seal · E place the diamond";
  return touch ? "Move with the stick. Drag on the right to look around. Tap the action when it lights up."
    : "WASD move · Drag to look · Space jump · E interact";
}
