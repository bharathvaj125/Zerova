// The animated background of the working pages: points of light that drift, join up, and reach toward the
// pointer. One small canvas at 30 frames a second, stopped when the tab is hidden. It is never mounted on the
// map pages, so the maps get the whole graphics budget.
import { useEffect, useRef } from "react";

interface Dot { x: number; y: number; vx: number; vy: number; r: number; leaf: boolean; turn: number }

const LINK = 130;
const REACH = 200;
const FRAME_MS = 1000 / 30;

export default function LivingBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const brush = canvas?.getContext("2d");
    if (!canvas || !brush) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: -999, y: -999 };
    let dots: Dot[] = [];
    let width = 0, height = 0, last = 0, frame = 0;

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width;
      canvas.height = height;
      const count = Math.min(70, Math.round((width * height) / 19000));
      dots = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width, y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45, vy: -0.12 - Math.random() * 0.3,
        r: 1.4 + Math.random() * 2, leaf: i % 9 === 0, turn: Math.random() * 6.28,
      }));
    };

    const draw = () => {
      const dark = document.documentElement.classList.contains("dark");
      const dotColour = dark ? "190,242,100" : "15,140,90";
      const lineColour = dark ? "110,231,168" : "16,150,105";
      brush.clearRect(0, 0, width, height);
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < LINK) line(a.x, a.y, b.x, b.y, lineColour, (1 - d / LINK) * (dark ? 0.3 : 0.26));
        }
        const near = Math.hypot(a.x - pointer.x, a.y - pointer.y);
        if (near < REACH) line(a.x, a.y, pointer.x, pointer.y, lineColour, (1 - near / REACH) * 0.6);
        // a soft halo drawn as a second, larger dot: far cheaper than a canvas shadow
        brush.fillStyle = `rgba(${dotColour},0.14)`;
        brush.beginPath();
        brush.arc(a.x, a.y, a.r * 3.4, 0, 6.2832);
        brush.fill();
        brush.fillStyle = `rgba(${dotColour},${dark ? 0.85 : 0.7})`;
        brush.beginPath();
        if (a.leaf) brush.ellipse(a.x, a.y, a.r * 2.8, a.r * 1.2, a.turn, 0, 6.2832);
        else brush.arc(a.x, a.y, a.r, 0, 6.2832);
        brush.fill();
      }
    };

    function line(x1: number, y1: number, x2: number, y2: number, colour: string, alpha: number) {
      brush!.strokeStyle = `rgba(${colour},${alpha})`;
      brush!.lineWidth = 1;
      brush!.beginPath();
      brush!.moveTo(x1, y1);
      brush!.lineTo(x2, y2);
      brush!.stroke();
    }

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - last < FRAME_MS) return;
      last = time;
      for (const dot of dots) {
        // drift gently away from the pointer
        const dx = dot.x - pointer.x, dy = dot.y - pointer.y, d = Math.hypot(dx, dy);
        const push = d < 90 && d > 0 ? ((90 - d) / 90) * 1.2 : 0;
        dot.x += dot.vx + (push * dx) / (d || 1);
        dot.y += dot.vy + (push * dy) / (d || 1);
        dot.turn += 0.012;
        if (dot.y < -10) { dot.y = height + 10; dot.x = Math.random() * width; }
        if (dot.y > height + 12) dot.y = -8;
        if (dot.x < -10) dot.x = width + 8;
        if (dot.x > width + 10) dot.x = -8;
      }
      draw();
    };

    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
    };
    const leave = () => { pointer.x = pointer.y = -999; };

    const sizes = new ResizeObserver(() => { resize(); draw(); });
    sizes.observe(canvas);
    resize();
    draw();
    if (!still) {
      frame = requestAnimationFrame(tick);
      window.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", leave);
    }
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="zv-backdrop print:hidden" />;
}
