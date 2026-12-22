// Photo work in the staff's browser, off the page's thread: background removal (step 15) and fingerprints for "Find by photo" (step 25).
// Models (scripts/download-model.mjs puts them in public/models): IS-Net "isnet-general-use" and DINOv2-small, both Apache-2.0, 8-bit.
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import { findItem, mainColor, MODEL_SIZE as SIZE } from "./cutoutMask.ts";

const CUTOUT_MODEL = "/models/isnet-general-use-u8.onnx";
const PRINT_MODEL = "/models/dinov2-small-u8.onnx";
const MAX_SIDE = 1000; // longest side of the saved cut-out
// ORT's own glue file: its extra threads must load that, not this worker (in a build they would start copies of it).
ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl };

const sessions = new Map<string, Promise<ort.InferenceSession>>();

/** A model, kept in the browser's cache so it is downloaded once, not on every visit. */
async function load(url: string) {
  const cache = await caches.open("kanung-models-1").catch(() => null);
  let res = await cache?.match(url);
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`Model download failed: HTTP ${res.status}`);
    await cache?.put(url, res.clone()).catch(() => undefined);
  }
  return ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ["wasm"] });
}

function model(url: string) {
  if (!sessions.has(url))
    sessions.set(
      url,
      load(url).catch((err: unknown) => {
        sessions.delete(url); // try the download again next time
        throw err;
      }),
    );
  return sessions.get(url)!;
}

const PRINT_SIZE = 224;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** The photo's fingerprint: DINOv2's own preparation (centre 224/256 of the short side), then its summary token and the mean of its patches, 768 numbers. */
async function fingerprint(id: number, photo: Blob) {
  const s = await model(PRINT_MODEL);
  postMessage({ id, running: true });
  const picture = await createImageBitmap(photo, { imageOrientation: "from-image" });
  const side = (Math.min(picture.width, picture.height) * 224) / 256;
  const ctx = new OffscreenCanvas(PRINT_SIZE, PRINT_SIZE).getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, PRINT_SIZE, PRINT_SIZE);
  picture.close();
  const px = ctx.getImageData(0, 0, PRINT_SIZE, PRINT_SIZE).data;
  const n = PRINT_SIZE * PRINT_SIZE;
  const input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, PRINT_SIZE, PRINT_SIZE]) });
  const hidden = out[s.outputNames[0]].data as Float32Array; // [1, tokens, 384]
  const width = 384;
  const tokens = hidden.length / width;
  const v = new Float32Array(2 * width);
  for (let d = 0; d < width; d++) {
    v[d] = hidden[d];
    let sum = 0;
    for (let t = 1; t < tokens; t++) sum += hidden[t * width + d];
    v[width + d] = sum / (tokens - 1);
  }
  return v;
}

async function cutout(id: number, photo: Blob) {
  const s = await model(CUTOUT_MODEL);
  postMessage({ id, running: true });
  const picture = await createImageBitmap(photo, { imageOrientation: "from-image" });

  const small = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true })!;
  small.drawImage(picture, 0, 0, SIZE, SIZE);
  const px = small.getImageData(0, 0, SIZE, SIZE).data;
  // Channels first, pixel / 255 - 0.5 (rembg's IS-Net normalisation).
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = px[i * 4 + c] / 255 - 0.5;
  const output = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
  const item = findItem(output[s.outputNames[0]].data as Float32Array);
  const color = item && mainColor(px, item.mask);
  if (!item || !color) return null;

  const alpha = new ImageData(SIZE, SIZE);
  for (let i = 0; i < item.mask.length; i++) alpha.data[i * 4 + 3] = item.mask[i];
  const maskCanvas = new OffscreenCanvas(SIZE, SIZE);
  maskCanvas.getContext("2d")!.putImageData(alpha, 0, 0);
  const { width, height } = picture;
  const full = new OffscreenCanvas(width, height);
  const ctx = full.getContext("2d")!;
  ctx.drawImage(picture, 0, 0);
  ctx.globalCompositeOperation = "destination-in"; // keep the photo only where the mask is solid
  ctx.drawImage(maskCanvas, 0, 0, width, height);
  picture.close();

  const pad = 0.02; // a little room round the item, as a share of the photo
  const x0 = Math.max(0, Math.floor((item.left / SIZE - pad) * width));
  const y0 = Math.max(0, Math.floor((item.top / SIZE - pad) * height));
  const x1 = Math.min(width, Math.ceil(((item.right + 1) / SIZE + pad) * width));
  const y1 = Math.min(height, Math.ceil(((item.bottom + 1) / SIZE + pad) * height));
  const fit = Math.min(1, MAX_SIDE / Math.max(x1 - x0, y1 - y0));
  const out = new OffscreenCanvas(Math.round((x1 - x0) * fit), Math.round((y1 - y0) * fit));
  out.getContext("2d")!.drawImage(full, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
  // WebP keeps the clear background small; Safari cannot make WebP and gives PNG instead.
  return { image: await out.convertToBlob({ type: "image/webp", quality: 0.82 }), color };
}

onmessage = async ({ data: { id, photo, job } }: MessageEvent<{ id: number; photo: Blob; job: "cutout" | "print" }>) => {
  try {
    postMessage({ id, result: await (job === "print" ? fingerprint(id, photo) : cutout(id, photo)) });
  } catch (err) {
    console.warn(`[photo worker] ${job} failed:`, err);
    postMessage({ id, result: null });
  }
};
