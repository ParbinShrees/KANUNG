// Removes a product photo's background in the admin's browser, off the page's thread (step 15).
// Model: IS-Net "isnet-general-use" (DIS project, Apache-2.0), 8-bit copy; scripts/download-model.mjs puts it in public/models.
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import { findItem, mainColor, MODEL_SIZE as SIZE } from "./cutoutMask.ts";

const MODEL_URL = "/models/isnet-general-use-u8.onnx";
const MAX_SIDE = 1000; // longest side of the saved cut-out
// ORT's own glue file: its extra threads must load that, not this worker (in a build they would start copies of it).
ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl };

let session: Promise<ort.InferenceSession> | undefined;

/** The model, kept in the browser's cache so it is downloaded once, not on every visit. */
async function model() {
  const cache = await caches.open("kanung-models-1").catch(() => null);
  let res = await cache?.match(MODEL_URL);
  if (!res) {
    res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`Model download failed: HTTP ${res.status}`);
    await cache?.put(MODEL_URL, res.clone()).catch(() => undefined);
  }
  return ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ["wasm"] });
}

async function cutout(id: number, photo: Blob) {
  const s = await (session ??= model().catch((err: unknown) => {
    session = undefined; // try the download again next time
    throw err;
  }));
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

onmessage = async ({ data: { id, photo } }: MessageEvent<{ id: number; photo: Blob }>) => {
  try {
    postMessage({ id, result: await cutout(id, photo) });
  } catch (err) {
    console.warn("[cutout] background removal failed:", err);
    postMessage({ id, result: null });
  }
};
