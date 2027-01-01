/**
 * Zero-dependency Web Audio synthesizer for MindDoodlers: The Broken World (`src/game/audio.ts`).
 * Generates crisp cartoon jumps, gravity-flip swells, footsteps, orb chimes, and tower cutscenes.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastStepTime = 0;
  private skyMusic = 72;

  constructor() {
    try {
      const saved = localStorage.getItem("minddoodlers_sky_music");
      if (saved !== null && saved.trim() && Number.isFinite(+saved))
        this.skyMusic = Math.max(0, Math.min(100, +saved));
    } catch { /* Storage may be unavailable. */ }
  }

  get skyVolume() { return this.skyMusic; }
  set skyVolume(value: number) {
    if (!Number.isFinite(value)) return;
    this.skyMusic = Math.max(0, Math.min(100, Math.round(value)));
    try { localStorage.setItem("minddoodlers_sky_music", String(this.skyMusic)); }
    catch { /* Keep the setting for this session. */ }
  }

  musicContext() {
    return this.skyMusic > 0 ? this.ensureCtx() : null;
  }

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    return this.ctx && this.ctx.state === "running" ? this.ctx : null;
  }

  // A short, clocked ostinato. Nothing is scheduled beyond the current beat.
  playPursuitBeat(step: number, danger: number, sky: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const note = (f: number, end: number, volume: number, length: number, type: OscillatorType) => {
      const o = ctx.createOscillator(), gain = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(end, t + length * .65);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      o.connect(gain).connect(ctx.destination);
      o.start(t); o.stop(t + length);
    };
    if (!sky && step % 2 === 0) note(120, 41, .05 + danger * .16, .3, "sine");
    const scale = [147,220,294,330,392,440,392,330,147,220,294,440,523,392,330,220];
    const f = scale[step % 16] * (sky ? 2 : 1);
    if (sky || step % 4 !== 1) note(f, f, .029, .34, "triangle");
    if (!sky && danger > .38) note(167, 58, danger * .076, .16, "triangle");
  }

  // Wind, feather downbeats and electrical cracks share one short noise
  // buffer. Each gust expires on its own when the simulation is paused.
  // Short environmental sounds, with two early reflections from the cavern walls.
  private cavernNoise?: AudioBuffer;
  playBelow(effect:import("./level8/run").Cue):void {
    const ctx=this.ensureCtx();
    if(!ctx)return;
    if(!this.cavernNoise){
      const noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*2.5),ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      this.cavernNoise=noise;
    }
    const [hz,end,seconds,volume,q]={
      stone:[290,65,1.35,1.09,.75],glass:[4300,1700,1,.092,17],thunder:[1330,83,2.1,.91,.62],
      wind:[215,730,2.28,.16,.74],shift:[2400,118,.66,.27,2.3],warning:[255,830,.81,.18,7],
      step:[520,186,.092,.32,.86],hit:[860,58,.53,.88,.9],land:[370,79,.41,.72,.75],
      drip:[1060,2940,.25,.056,32],wing:[610,215,.66,.32,.69],
    }[effect];
    for(const delay of effect==="step"?[0]:[0,.14,.33]){
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      src.buffer=this.cavernNoise;filter.type="bandpass";filter.Q.value=q;
      const start=ctx.currentTime+delay;
      filter.frequency.setValueAtTime(hz,start);filter.frequency.exponentialRampToValueAtTime(end,start+seconds*.72);
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume*(delay===0?1:delay<.2?.27:.12),
        start+(effect==="wind"?.87:effect==="warning"?.43:.012));
      gain.gain.exponentialRampToValueAtTime(.0001,start+seconds);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(start,Math.random()*.16);src.stop(start+seconds);
    }
  }

  private skyNoise?: AudioBuffer;
  playSkyEffect(effect:"shot"|"wing"|"thunder"|"charge"|"gust"|"spark"|"shield"|"impact"|"gem"|"ready"|"hurt"|"piston"|"rattle"|"draft"): void {
    const ctx=this.ensureCtx();
    if(!ctx)return;
    if(!this.skyNoise){
      const b=ctx.createBuffer(1,Math.floor(ctx.sampleRate*1.4),ctx.sampleRate);
      const data=b.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1;
      this.skyNoise=b;
    }
    const now=ctx.currentTime;
    const burst=(start:number,finish:number,volume:number,duration:number,attack:number,delay=0)=>{
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      const t=now+delay;
      source.buffer=this.skyNoise!;
      filter.type="bandpass";
      filter.Q.value=.86;
      filter.frequency.setValueAtTime(start,t);
      filter.frequency.exponentialRampToValueAtTime(finish,t+duration);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(volume,t+attack);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(t,Math.random()*.19,duration);
    };
    const tone=(hz:number,end:number,volume:number,duration:number,delay=0)=>{
      const t=now+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.setValueAtTime(hz,t);
      osc.frequency.exponentialRampToValueAtTime(end,t+duration*.72);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(volume,t+.018);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);osc.stop(t+duration);
    };
    switch(effect){
      // A soft air displacement for sustained fire, with no repeated pitched beep.
      case "piston":burst(1700,330,.17,.22,.009);burst(210,46,.42,.58,.04);burst(4900,660,.05,.66,.07,.08);break;
      case "rattle":burst(2750,600,.096,.19,.01);burst(1800,470,.079,.25,.018,.087);break;
      case "draft":burst(260,570,.065,1.18,.44);burst(510,186,.057,.92,.17,.54);break;
      case "shot":burst(510+Math.random()*140,180,.059,.145,.013);break;
      case "wing":burst(430,77,.21,.72,.16);burst(1120,440,.033,.41,.07,.08);break;
      case "thunder":burst(1550,510,.052,.25,.013);burst(415,72,.21,1.17,.06);burst(210,51,.24,.94,.14,.22);tone(113,47,.075,.84);break;
      case "charge":burst(420,1450,.066,.81,.51);tone(235,350,.039,.73);break;
      case "gust":burst(224,1250,.094,.75,.16);burst(750,140,.155,.88,.11,.17);break;
      case "spark":burst(1420,350,.09,.32,.016);tone(174,68,.062,.47);break;
      case "shield":burst(330,1100,.089,.45,.19);tone(164,330,.042,.52);break;
      case "impact":burst(1350,185,.24,.21,.009);tone(145,51,.088,.42);break;
      case "gem":tone(784,784,.028,.36);tone(1175,1175,.014,.42,.065);break;
      case "ready":tone(392,392,.048,.63);tone(587,587,.038,.63,.11);break;
      case "hurt":tone(208,75,.105,.52);burst(770,180,.25,.41,.015);break;
    }
  }

  playJump(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playLand(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playStep(sprint: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const nowMs = performance.now();
    const minInterval = sprint ? 230 : 340;
    if (nowMs - this.lastStepTime < minInterval) return;
    this.lastStepTime = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(110 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.045);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playGravityFlip(toInverted: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc2.type = "triangle";
    if (toInverted) {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.48);
      osc2.frequency.setValueAtTime(330, now);
      osc2.frequency.exponentialRampToValueAtTime(990, now + 0.48);
    } else {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.45);
      osc2.frequency.setValueAtTime(880, now);
      osc2.frequency.exponentialRampToValueAtTime(310, now + 0.45);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.56);
    osc2.stop(now + 0.56);
  }

  // Accent a streak with one short pitched strike per pickup. The decay fits
  // between adjacent shards even near the bridge. A single resonant tail
  // marks the full-sized gem in the cave. All voices use the game's mute path.
  playDiamond(chain:number,treasure=false):void {
    const ctx=this.ensureCtx();
    if(!ctx)return;
    const now=ctx.currentTime;
    const pitch=treasure ? 718 : 875*Math.pow(2,[0,2,5,7,10][Math.max(0,Math.min(4,chain))]/12);
    const strike=(ratio:number,peak:number,duration:number,delay=0)=>{
      const t=now+delay, tone=ctx.createOscillator(), env=ctx.createGain();
      tone.type="sine";
      tone.frequency.setValueAtTime(pitch*ratio*1.048,t);
      tone.frequency.exponentialRampToValueAtTime(pitch*ratio,t+.018);
      env.gain.setValueAtTime(.0001,t);
      env.gain.linearRampToValueAtTime(peak,t+.003);
      env.gain.exponentialRampToValueAtTime(.0001,t+duration);
      tone.connect(env).connect(ctx.destination);
      tone.start(t);tone.stop(t+duration+.004);
    };
    strike(1,treasure?.15:.089,treasure?.76:.185);
    strike(2.018,.036,treasure?.42:.089);
    strike(3.16,.014,.046);
    if(treasure || chain===4)strike(1.5,treasure?.075:.041,treasure?.6:.16,.049);
  }

  playRunnerStep(wood:boolean):void {
    const ctx=this.ensureCtx();
    if(!ctx)return;
    const t=ctx.currentTime,hit=ctx.createOscillator(),env=ctx.createGain();
    hit.type="triangle";
    hit.frequency.setValueAtTime(wood?205:137,t);
    hit.frequency.exponentialRampToValueAtTime(wood?97:57,t+.047);
    env.gain.setValueAtTime(.0001,t);
    env.gain.linearRampToValueAtTime(.033,t+.004);
    env.gain.exponentialRampToValueAtTime(.0001,t+.061);
    hit.connect(env).connect(ctx.destination);
    hit.start(t);hit.stop(t+.067);
  }

  playOrb(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.1, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.26);
    });
  }

  playCheckpoint(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.09, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.3);
    });
  }

  playTowerCutscene(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Resonant chord swell + deep underground rumble
    [130.81, 196.0, 261.63, 392.0].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 1.03, now + 4.0);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 4.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 4.6);
    });
  }

  playAttack(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playDodge(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playHurt(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playBossSlam(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.34);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playGravityPulse(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [280, 560, 840].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.65, now + 0.28);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  playAlarm(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(280, now + 0.28);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playVictory(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.13, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.42);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.45);
    });
  }

  /** Escalating 3-hit combo slash: light cut -> crisp reverse cut -> booming finisher slam. */
  playComboSlash(step: 1 | 2 | 3): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = step === 3 ? "square" : "sawtooth";
    const startFreq = step === 1 ? 420 : step === 2 ? 540 : 680;
    const endFreq = step === 1 ? 150 : step === 2 ? 190 : 75;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + (step === 3 ? 0.19 : 0.11));
    gain.gain.setValueAtTime(step === 3 ? 0.16 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (step === 3 ? 0.21 : 0.13));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (step === 3 ? 0.22 : 0.14));
  }

  /** Ascending pentatonic chime for Candy-Crush-style domino chain pops! */
  playChainPop(chainIndex: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, chainIndex))];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    overtone.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.09);
    overtone.frequency.setValueAtTime(freq * 2, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.22);
    overtone.stop(now + 0.22);
  }

  /** Metallic ringing spark clash when Hero & Thief trade strikes simultaneously! */
  playClash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1320, 1980].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.24);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    });
  }

  /** Crisp time-snap shimmer when player pulls off a Perfect Dodge! */
  playPerfectDodge(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.16);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export const sound = new SoundEngine();
