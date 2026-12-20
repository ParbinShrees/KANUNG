import { useEffect, useRef } from "react";
import { imageSrc } from "../lib/products.ts";
import { stageColor } from "../lib/swatch.ts";

/** A product photo with its background removed, and the photo's main colour (step 10a). */
export interface ShowcaseImage {
  url: string;
  color: string;
}

const MAX_TILT = 8; // degrees; enough to feel alive without distorting the item

/**
 * The cut-out on a stage in the photo's colour, with a soft shadow under it. It tilts a little towards
 * the mouse or finger over it and, on phones, with the phone's tilt. Still for people who ask for less motion.
 */
export default function Showcase({ image, alt, className = "" }: { image: ShowcaseImage; alt: string; className?: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const item = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current;
    const target = item.current;
    if (!el || !target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // x and y from -1 to 1.
    const tilt = (x: number, y: number) => {
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      target.style.transform = `perspective(900px) rotateY(${clamp(x) * MAX_TILT}deg) rotateX(${clamp(-y) * MAX_TILT}deg)`;
    };
    const onMove = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      tilt(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1);
    };
    const onLeave = () => tilt(0, 0);
    // Phone held upright leans about 45° back; gamma is left/right, beta front/back.
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma !== null && e.beta !== null) tilt(e.gamma / 30, (e.beta - 45) / 30);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    window.addEventListener("deviceorientation", onOrientation);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("deviceorientation", onOrientation);
    };
  }, []);

  return (
    <div ref={stage} className={`relative flex h-full w-full items-center justify-center overflow-hidden ${className}`} style={{ background: stageColor(image.color) }}>
      {/* Floor shadow: stays put while the item tilts above it. */}
      <div aria-hidden className="absolute bottom-[9%] h-[6%] w-[58%] rounded-[50%] bg-black/25 blur-md" />
      <div ref={item} className="relative flex h-[82%] w-[82%] items-center justify-center transition-transform duration-300 ease-out">
        <img src={imageSrc(image.url)} alt={alt} className="max-h-full max-w-full object-contain drop-shadow-[0_14px_18px_rgb(0_0_0/0.18)]" />
      </div>
    </div>
  );
}
