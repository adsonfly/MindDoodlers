import { sound } from "./audio";

export class LobbyMusic {
  private readonly audio = new Audio("/audio/sky/flight.mp3");
  private alive = true;
  private started = false;
  private readonly syncTimer = window.setInterval(() => this.sync(), 250);
  private readonly startOnGesture = () => { void this.play(); };

  constructor() {
    this.audio.loop = true;
    this.audio.preload = "auto";
    this.audio.setAttribute("aria-hidden", "true");
    this.audio.style.display = "none";
    document.body.appendChild(this.audio);
    document.addEventListener("pointerdown", this.startOnGesture, {passive:true});
    document.addEventListener("keydown", this.startOnGesture, {passive:true});
    this.sync();
  }

  sync() {
    this.audio.volume = Math.max(0, Math.min(1, sound.skyVolume / 100 * .42));
    this.audio.muted = sound.isMuted() || sound.skyVolume <= 0;
    if (this.audio.muted) this.audio.pause();
    else if (this.started && this.audio.paused) void this.audio.play().catch(() => undefined);
  }

  async play() {
    if (!this.alive || sound.isMuted() || sound.skyVolume <= 0) return;
    this.sync();
    try {
      await this.audio.play();
      this.started = true;
    } catch { /* Browser will retry on the next menu gesture. */ }
  }

  dispose() {
    this.alive = false;
    document.removeEventListener("pointerdown", this.startOnGesture);
    document.removeEventListener("keydown", this.startOnGesture);
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    this.audio.remove();
    window.clearInterval(this.syncTimer);
  }
}
