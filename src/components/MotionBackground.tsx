import { useEffect, useRef } from "react";

export default function MotionBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;
    let particles: Array<{ x: number; y: number; z: number; s: number }> = [];
    let mouse = { x: 0, y: 0 };

    const handleResize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = canvas.width = window.innerWidth * dpr;
      height = canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const numParticles = Math.min(130, Math.round(window.innerWidth / 9));
      particles = Array.from({ length: numParticles }, () => ({
        x: (Math.random() - 0.5) * 1500,
        y: (Math.random() - 0.5) * 900,
        z: Math.random() * 1300 + 80,
        s: Math.random() * 1.1 + 0.25,
      }));
    };

    const handlePointerMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    
    handleResize();

    let lastTime = 0;
    const render = (time: number) => {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const drift = (mouse.x - window.innerWidth / 2) * 0.09;

      // Draw projected particles
      for (const p of particles) {
        p.z -= 1.55;
        if (p.z < 20) {
          p.z = 1350;
          p.x = (Math.random() - 0.5) * 1500;
          p.y = (Math.random() - 0.5) * 900;
        }

        const scale = 430 / p.z;
        const x = window.innerWidth / 2 + (p.x + drift) * scale;
        const y = window.innerHeight / 2 + p.y * scale;
        const a = Math.min(0.48, (1 - p.z / 1450) * 0.7);

        ctx.beginPath();
        ctx.fillStyle = `rgba(203, 255, 170, ${a})`;
        ctx.arc(x, y, Math.max(0.35, p.s * scale * 1.9), 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw overlapping orbiting ellipses
      const cx = window.innerWidth * 0.78 + (mouse.x - window.innerWidth / 2) * 0.018;
      const cy = window.innerHeight * 0.43 + (mouse.y - window.innerHeight / 2) * 0.014;

      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(time / 8500 + i * 0.78);
        ctx.scale(1, 0.37);
        ctx.beginPath();
        ctx.strokeStyle = i === 0 ? "rgba(186, 255, 74, 0.12)" : `rgba(120, 206, 163, ${0.12 - i * 0.018})`;
        ctx.lineWidth = 1;
        ctx.ellipse(0, 0, 130 + i * 50, 130 + i * 50, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    const isReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isReducedMotion) {
      animationFrameId = requestAnimationFrame(render);
    } else {
      render(0);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="scene" aria-hidden="true">
      <canvas ref={canvasRef} id="motion-canvas" />
      <div className="vignette" />
      <div className="noise" />
    </div>
  );
}
