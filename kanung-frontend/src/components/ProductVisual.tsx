import { imageSrc } from "../lib/products.ts";
import { isLight, tone } from "../lib/swatch.ts";
import { useT } from "../i18n/index.tsx";

/**
 * The product's main photo, or, until a photo is added, its colours as a stack of folded
 * cloth, so a card never shows an empty grey box.
 */
export default function ProductVisual({ image, colors, name, className = "" }: { image: string | null; colors: string[]; name: string; className?: string }) {
  const { t } = useT();
  if (image) return <img src={imageSrc(image)} alt={name} className={`h-full w-full object-cover ${className}`} />;
  const folds = (colors.length ? colors : ["Cream"]).slice(0, 4);
  return (
    <div
      role="img"
      aria-label={t("{name}, in {colors}", { name, colors: colors.join(", ") || t("one colour") })}
      className={`flex h-full w-full flex-col-reverse items-center justify-center bg-shop-panel px-[14%] ${className}`}
    >
      {/* Bottom fold first; each one above is a little narrower, like a pile on a shop shelf. */}
      {folds.map((color, i) => {
        const hex = tone(color);
        return (
          <div
            key={color}
            className="w-full rounded-[10%/40%]"
            style={{
              height: "14%",
              maxWidth: `${100 - i * 8}%`,
              marginBottom: i === 0 ? 0 : "-1.5%",
              background: hex,
              boxShadow: `inset 0 -0.35em 0 rgb(0 0 0 / 0.10), inset 0 0.15em 0 rgb(255 255 255 / 0.08), 0 2px 4px rgb(0 0 0 / 0.12)${
                isLight(hex) ? ", inset 0 0 0 1px rgb(0 0 0 / 0.08)" : ""
              }`,
            }}
          />
        );
      })}
    </div>
  );
}
