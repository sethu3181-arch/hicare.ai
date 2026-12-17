import { useEffect, useRef } from 'react';

interface MatrixBackgroundProps {
  intensity?: 'subtle' | 'active';
}

export function MatrixBackground({ intensity = 'subtle' }: MatrixBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const chars = '0123456789ABCDEF+-*/<>[]{}|=~';
    const fontSize = 13;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let columns = Math.ceil(width / fontSize);
    let drops: number[] = Array.from({ length: columns }, () => Math.random() * -40);
    let speeds: number[] = Array.from({ length: columns }, () => 0.35 + Math.random() * 0.55);

    const particles = Array.from({ length: 42 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vy: 0.25 + Math.random() * 0.5,
      r: 0.8 + Math.random() * 1.4,
      alpha: 0.12 + Math.random() * 0.25,
    }));

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      columns = Math.ceil(width / fontSize);
      drops = Array.from({ length: columns }, (_, i) => drops[i] ?? Math.random() * -40);
      speeds = Array.from({ length: columns }, (_, i) => speeds[i] ?? 0.35 + Math.random() * 0.55);
    };

    resize();
    window.addEventListener('resize', resize);

    let animId = 0;
    let lastTime = 0;

    const drawFrame = (time: number) => {
      if (time - lastTime < 45 && !prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
        return;
      }
      lastTime = time;

      // Soft translucent fade for depth trails
      ctx.fillStyle = 'rgba(3, 7, 6, 0.16)';
      ctx.fillRect(0, 0, width, height);

      // Subtle depth glow center
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        20,
        width * 0.5,
        height * 0.42,
        Math.max(width, height) * 0.55,
      );
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.03)');
      grad.addColorStop(1, 'rgba(3, 7, 6, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.font = `${fontSize}px "JetBrains Mono", monospace`;
      const baseAlpha = intensity === 'active' ? 0.22 : 0.12;

      for (let i = 0; i < columns; i++) {
        // Keep columns sparse so UI stays razor sharp
        if (i % 2 !== 0) continue;
        const ch = chars[Math.floor(Math.random() * chars.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;

        if (y > 0 && y < height) {
          ctx.fillStyle = `rgba(52, 211, 153, ${baseAlpha * 1.4})`;
          ctx.fillText(ch, x, y);
          if (y > fontSize * 2) {
            ctx.fillStyle = `rgba(16, 185, 129, ${baseAlpha * 0.65})`;
            ctx.fillText(chars[(i + Math.floor(drops[i])) % chars.length], x, y - fontSize);
          }
        }

        if (!prefersReducedMotion) {
          drops[i] += speeds[i];
          if (y > height && Math.random() > 0.975) {
            drops[i] = -Math.random() * 15;
          }
        }
      }

      // Floating subtle emerald particles
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(110, 231, 183, ${p.alpha})`;
        ctx.fill();
        if (!prefersReducedMotion) {
          p.y += p.vy;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
        }
      }

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    animId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 opacity-90"
    />
  );
}
