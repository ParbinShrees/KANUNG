import { access } from "node:fs/promises";
import ort from "onnxruntime-node";
import sharp from "sharp";

/** One product photo as saved: the original, its background-removed copy and main colour (step 10a). */
export interface ImageInput {
  url: string;
  cutoutUrl: string | null;
  color: string | null;
  useCutout: boolean;
}

// IS-Net "isnet-general-use" (DIS project, Apache-2.0). Downloaded by `npm run models`; not in git.
const MODEL_PATH = "models/isnet-general-use.onnx";
const SIZE = 1024; // the model's input is 1024 × 1024
const MAX_SIDE = 1000; // longest side of the saved cut-out

let session: Promise<ort.InferenceSession | null> | undefined;
function loadModel() {
  session ??= access(MODEL_PATH).then(
    () => ort.InferenceSession.create(MODEL_PATH),
    () => {
      console.warn(`[cutout] ${MODEL_PATH} not found; photos are saved without a cut-out. Run: npm run models -w kanung-backend`);
      return null;
    },
  );
  return session;
}

/**
 * Main colour of the item: the most common colour among the item's own pixels (alpha above half),
 * in coarse buckets so shades of one colour count together. `rgb` has 3 bytes a pixel, `alpha` 1.
 */
export function mainColor(rgb: Uint8Array, alpha: Uint8Array): string | null {
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] < 128) continue;
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n++; bucket.r += r; bucket.g += g; bucket.b += b;
    counts.set(key, bucket);
  }
  let best: { n: number; r: number; g: number; b: number } | undefined;
  for (const bucket of counts.values()) if (!best || bucket.n > best.n) best = bucket;
  if (!best) return null;
  const hex = (sum: number) => Math.round(sum / best.n).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`.toUpperCase();
}

/**
 * Removes the photo's background. Returns a WebP with a clear background, cropped to the item, and the item's main colour,
 * or null when the model is not installed or finds no item.
 */
export async function makeCutout(photo: Buffer): Promise<{ image: Buffer; color: string } | null> {
  const model = await loadModel();
  if (!model) return null;

  // Decode once: upright (follow the phone's EXIF turn), plain RGB.
  const { data: rgb, info } = await sharp(photo).rotate().removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const raw = { raw: { width, height, channels: 3 as const } };
  const small = await sharp(rgb, raw).resize(SIZE, SIZE, { fit: "fill" }).raw().toBuffer();

  // Model input: channels first, pixel / 255 - 0.5 (rembg's IS-Net normalisation).
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = small[i * 3 + c] / 255 - 0.5;
  }
  const output = await model.run({ [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
  const pred = output[model.outputNames[0]].data as Float32Array;

  // Stretch the prediction to 0–255 to use as transparency.
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < SIZE * SIZE; i++) { min = Math.min(min, pred[i]); max = Math.max(max, pred[i]); }
  if (max - min < 1e-6) return null;
  const mask = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < mask.length; i++) mask[i] = Math.round(((pred[i] - min) / (max - min)) * 255);

  const color = mainColor(small, mask);
  // Bounding box of the item in the 1024 grid; nothing solid means the model found no item.
  let left = SIZE, top = SIZE, right = -1, bottom = -1;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (mask[y * SIZE + x] < 128) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (!color || right < 0) return null;

  const fullMask = await sharp(mask, { raw: { width: SIZE, height: SIZE, channels: 1 } }).resize(width, height, { fit: "fill" }).extractChannel(0).raw().toBuffer(); // sharp would hand back 3 channels
  const pad = 0.02; // keep a little room round the item, as a share of the photo
  const x0 = Math.max(0, Math.floor((left / SIZE - pad) * width));
  const y0 = Math.max(0, Math.floor((top / SIZE - pad) * height));
  const x1 = Math.min(width, Math.ceil(((right + 1) / SIZE + pad) * width));
  const y1 = Math.min(height, Math.ceil(((bottom + 1) / SIZE + pad) * height));

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = fullMask[i];
  }
  const image = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 }) // keeps transparency at a fraction of PNG's size
    .toBuffer();
  return { image, color };
}
