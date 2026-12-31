import { sound } from "../audio";
import { type Flight, ravenArrival } from "./skyLogic";

// Mix trims preserve the dynamic range within each movement. The middle strings
// and the closing cello are much quieter than the full brass entrance.
const cues = {
  flight:  { file: "flight",  gain: 1.18, start: 0,  overlap: 4 },
  hunt:    { file: "raven",   gain: .88,  start: 0,  overlap: 2.3 },
  storm:   { file: "tempest", gain: 2.4, start: 12, overlap: 2.5 },
  last:    { file: "raven",   gain: .93,  start: 2,  overlap: 2.3 },
  clash:   { file: "clash",   gain: 1,    start: 0,  overlap: 0 },
  landing: { file: "tempest", gain: .93,  start: 0,  overlap: 3 },
  ending:  { file: "reunion", gain: 2.85, start: 0,  overlap: 0 },
} as const;
type Cue = keyof typeof cues;
type FileName = typeof cues[Cue]["file"];

export function scoreCue(r: Flight): Cue | null {
  if (r.stage === "complete") return null;
  if (r.movie === "reckoning") return "ending";
  if (r.movie === "clash") return "clash";
  if (r.movie === "ambush") return r.filmTime<ravenArrival?"flight":"hunt";
  if (r.stage === "wire") return "landing";
  if (r.battling) return r.duel.phase === 0 ? "hunt" : r.duel.phase === 1 ? "storm" : "last";
  return "flight";
}

function upcoming(cue: Cue, flight: Flight): FileName | undefined {
  switch (cue) {
    case "flight": return flight.stage === "launch" ? "raven" : undefined;
    case "hunt": return "tempest";
    case "storm": return "raven";
    case "last": return "clash";
    case "clash": return "tempest";
    case "landing": return "reunion";
  }
}

interface Voice {
  source: AudioBufferSourceNode;
  fade: GainNode;
  origin: number;
}

export class SkyScore {
  private cue: Cue | null = null;
  private voice?: Voice;
  private offset = 0;
  private mix?: GainNode;
  private volume = -1;
  private buffers = new Map<FileName, AudioBuffer | null>();
  private readonly lifetime = new AbortController();

  constructor() {
    const options = { signal: this.lifetime.signal };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.pause();
    }, options);
    window.addEventListener("pagehide", () => this.pause(), options);
    // A deep link can bypass the world map's audio unlock. A tap on Skip
    // or a key press must also be able to resume a suspended mobile context.
    const unlock = () => sound.unlock();
    window.addEventListener("pointerup", unlock, { ...options, capture: true });
    window.addEventListener("keydown", unlock, options);
  }

  private async prepare(ctx: AudioContext, file: FileName) {
    this.buffers.set(file, null);
    try {
      const response = await fetch("/audio/sky/" + file + ".mp3", { signal: this.lifetime.signal });
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      // A skip or a level change may have happened during decoding.
      if (this.buffers.has(file)) this.buffers.set(file, buffer);
    } catch {
      // Keep the level playable with effects alone on a missing or unsupported file.
    }
  }

  private fadeOut(seconds: number) {
    const voice = this.voice;
    if (!voice) return;
    const now = voice.source.context.currentTime;
    voice.fade.gain.setTargetAtTime(0, now, seconds / 4);
    voice.source.stop(now + seconds);
    this.voice = undefined;
  }

  private pause() {
    if (this.voice) {
      this.offset = this.voice.source.context.currentTime - this.voice.origin;
      this.fadeOut(.06);
    }
    // Also silence any tail of an earlier crossfade.
    if (this.mix) {
      this.mix.gain.setTargetAtTime(0, this.mix.context.currentTime, .012);
      this.volume = -1;
    }
  }

  update(r: Flight, paused: boolean) {
    const cue = scoreCue(r);
    if (cue !== this.cue) {
      this.fadeOut(cue === "clash" ? .65 : 1.25);
      this.cue = cue;
      this.offset = cue ? cues[cue].start : 0;
    }
    if (!cue || this.lifetime.signal.aborted) return;
    const ctx = paused || document.hidden ? null : sound.musicContext();
    if (!ctx) {
      if (this.volume !== -1) this.pause();
      return;
    }
    const { file, gain, start, overlap } = cues[cue];
    const next = upcoming(cue, r);
    // Decode only the active passage and its likely successor on mobile.
    for (const key of this.buffers.keys())
      if (key !== file && key !== next) this.buffers.delete(key);
    if (!this.buffers.has(file)) void this.prepare(ctx, file);
    if (next && !this.buffers.has(next)) void this.prepare(ctx, next);
    const buffer = this.buffers.get(file);
    if (!buffer) return;

    const now = ctx.currentTime;
    if (!this.mix) {
      this.mix = ctx.createGain();
      this.mix.connect(ctx.destination);
    }
    const volume = sound.skyVolume / 100 * (r.battling && r.duel.threat ? .81 : 1);
    if (volume !== this.volume) {
      this.mix.gain.setTargetAtTime(volume, now, this.volume < 0 ? .015 : .14);
      this.volume = volume;
    }
    let fadeIn = cue === "clash" || cue === "hunt" ? .16 : .65;
    if (this.voice) {
      const left = buffer.duration - (now - this.voice.origin);
      // The two films have a fixed ending. Never replay their opening bars.
      if (!overlap || left > overlap) return;
      this.fadeOut(overlap);
      this.offset = start;
      fadeIn = overlap;
    }
    if (this.offset >= buffer.duration) {
      if (!overlap) return;
      this.offset = start;
    }
    const source = ctx.createBufferSource(), fade = ctx.createGain();
    source.buffer = buffer;
    source.connect(fade).connect(this.mix);
    fade.gain.setValueAtTime(0, now);
    fade.gain.setTargetAtTime(gain, now, fadeIn / 3);
    source.start(now, this.offset);
    this.voice = { source, fade, origin: now - this.offset };
  }

  dispose() {
    this.lifetime.abort();
    this.pause();
    this.buffers.clear();
  }
}
