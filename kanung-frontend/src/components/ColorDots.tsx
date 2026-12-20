import { isLight, tone } from "../lib/swatch.ts";
import { useT } from "../i18n/index.tsx";

/** The colours a product comes in, as small fabric dots (the storefront's one recurring detail). */
export default function ColorDots({ colors, className = "" }: { colors: string[]; className?: string }) {
  const { t } = useT();
  return (
    <span className={`flex gap-1.5 ${className}`} aria-label={t("Colours: {colors}", { colors: colors.join(", ") })}>
      {colors.slice(0, 6).map((color) => (
        <span
          key={color}
          aria-hidden
          className={`size-3 rounded-full ${isLight(tone(color)) ? "ring-1 ring-black/15" : ""}`}
          style={{ background: tone(color) }}
        />
      ))}
    </span>
  );
}
