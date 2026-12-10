/**
 * Shared Surface Elevation Registry (`src/shared/surfaces.ts`).
 * Single source of truth for floor, porch, bed, lab-bed, cot, and sofa surface elevations
 * across BOTH Long-Form and Shorts PBR pipelines — eliminating all magic `y = 0.26` guesses.
 */
import type { Outfit } from "./toon";

export const SURFACES = {
  floor: 0.0,
  porch: 0.14,
  bed: 0.67,
  labBed: 0.56,
  cot: 0.50,
  sofa: 0.52,
} as const;

export type SurfaceAnchor = keyof typeof SURFACES;

export const CARD_SU = 0.00216; // 2.16 m / 1000 design px

/** Exact torsoDrop / HH ratio for each BodyMode matching `toon.ts`. */
export function torsoDropRatio(mode: string): number {
  if (mode === "rest" || mode === "sleep" || mode === "bedSit" || mode === "sofaSit") return 0.72;
  if (mode === "despair" || mode === "slump") return 0.68;
  if (mode === "kneel") return 0.66;
  if (mode === "crouch" || mode === "dip") return 0.44;
  if (mode === "reach" || mode === "valve" || mode === "spin") return 0.14;
  if (mode === "count" || mode === "work" || mode === "repair" || mode === "hammer" || mode === "wrench") return 0.06;
  return 0;
}

/** World-unit height from card bottom (sole = 975) up to the hip joint (`hipY`) for a given pose & outfit. */
export function hipHeightWorld(mode: string, outfit: Outfit, scale = 1): number {
  const build = outfit.build ?? "adult";
  const headA = build === "kid" ? 112 : 118;
  const legsMult = build === "kid" ? 1.0 : build === "stout" ? 1.32 : 1.4;
  const hh = 2 * headA * 0.94; // ~221.8 px for adult
  const hipPxFromSole = (legsMult - torsoDropRatio(mode) + 0.12) * hh;
  return Math.max(0.05, hipPxFromSole * CARD_SU * scale);
}

/**
 * Compute world `pos.y` for an actor given an optional `SurfaceAnchor`:
 * - `"floor"` / `"porch"`: soles stand directly at `SURFACES[anchor]`.
 * - `"bed"` / `"labBed"` / `"cot"` / `"sofa"`: hip sits cleanly at `SURFACES[anchor]`,
 *   computed strictly from `(legs - torsoDrop/HH + 0.12) * HH * CARD_SU * scale`.
 */
export function resolveAnchoredPosY(
  anchor: SurfaceAnchor | undefined,
  mode: string,
  outfit: Outfit,
  scale = 1,
  fallbackY = 0,
): number {
  if (!anchor) return fallbackY;
  const surfY = SURFACES[anchor];
  if (anchor === "floor" || anchor === "porch") return surfY;
  return surfY - hipHeightWorld(mode, outfit, scale);
}
