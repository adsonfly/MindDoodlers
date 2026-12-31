import React, { useLayoutEffect, useRef } from "react";
import { Pen } from "../engine/toon";
import { GameDoodleActor } from "./character";
import { lobbyPose } from "./lobbyMotion";

// The front-view actor is drawn around x=300 with the soles at y=975.
// Keep a margin below the shoes for the foreshortened evening shadow.
const width = 800, height = 1020, ground = 860;

export function DoodlePin() {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const hero = new GameDoodleActor();
    // Crop the same front view to the map pin, around the centre of the head.
    ctx.setTransform(.47,0,0,.47,64-300*.47,64-284*.47);
    hero.drawFrontPose(new Pen(ctx), { mode:"stand" });
    hero.dispose();
  }, []);
  return <i className="doodle-pin" aria-hidden="true"><canvas ref={ref} width={128} height={128}/></i>;
}

export function LobbyDoodle({ active }: {active: boolean}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const scene = canvas.getContext("2d");
    const layer = document.createElement("canvas");
    const ink = layer.getContext("2d");
    if (!scene || !ink) return;
    const hero = new GameDoodleActor();
    const pen = new Pen(ink);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, last = 0;

    function draw() {
      const scale = canvas.height / height;
      ink!.setTransform(scale, 0, 0, scale, 0, 0);
      ink!.clearRect(0, 0, width, height);
      ink!.translate(width / 2 - 300, ground - 975);
      hero.drawFrontPose(pen, lobbyPose(reduced.matches ? 0 : elapsed.current));

      const g = scene!;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, width, height);
      // Project this exact pose down the stone towards the viewer, away from
      // the setting sun. Both boot contacts stay fixed as the knees bend.
      g.save();
      g.translate(0, ground);
      g.transform(1, 0, -.25, -.158, 0, 0);
      g.drawImage(layer, 0, -ground, width, height);
      g.restore();
      g.globalCompositeOperation = "source-in";
      const shade = g.createLinearGradient(0,ground,0,height);
      shade.addColorStop(0, "#2c1935ab");
      shade.addColorStop(1, "#26163726");
      g.fillStyle = shade;
      g.fillRect(0, 0, width, height);
      g.globalCompositeOperation = "source-over";
      for (const side of [-1,1]) {
        g.save();
        g.translate(width/2 + side*62, ground);
        g.scale(1,.23);
        const contact = g.createRadialGradient(0,0,0,0,0,38);
        contact.addColorStop(0,"#321835c9");
        contact.addColorStop(1,"#311c3500");
        g.fillStyle = contact;
        g.fillRect(-38,-38,76,76);
        g.restore();
      }
      g.save();
      g.shadowColor = "#ffbd43";
      g.shadowOffsetX = -3 * scale;
      g.shadowOffsetY = -1 * scale;
      g.shadowBlur = 4 * scale;
      g.drawImage(layer, 0, 0, width, height);
      g.restore();
    }
    function resize() {
      const scale = Math.min(1.35, canvas.clientHeight * Math.max(1.5,window.devicePixelRatio) / height);
      if (!scale) return;
      canvas.width = layer.width = Math.ceil(width * scale);
      canvas.height = layer.height = Math.ceil(height * scale);
      draw();
    }
    function animate(now: number) {
      if (!last) last = now;
      if (now - last >= 1000 / 30 - 1) {
        elapsed.current += Math.min(.1, (now - last) / 1000);
        last = now;
        draw();
      }
      frame = requestAnimationFrame(animate);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      if (document.hidden) return;
      resize();
      if (active && !reduced.matches) frame = requestAnimationFrame(animate);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      hero.dispose();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    };
  }, [active]);
  return <canvas className="lobby-doodle" ref={ref} aria-hidden="true"/>;
}
