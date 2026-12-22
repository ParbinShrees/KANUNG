# Step 15: product photo cut-outs in the admin's browser (short plan)

Goal: the cut-out from step 10a also on Render free (512 MB), so it no longer runs on the server.

- **Model:** the same IS-Net `isnet-general-use` (DIS project, Apache-2.0: commercial use allowed), with 8-bit weights
  (`onnxruntime.quantization.quantize_dynamic`, QUInt8): 46 MB instead of 179 MB, masks 99.8 % the same on our test photos.
  Published on this repository's release `bg-model-1`. `kanung-frontend/scripts/download-model.mjs` downloads it
  into `public/models/` (not in git) and checks its SHA-256. `npm run dev` and `npm run build` run it, so Render gets it at build.
- **Browser:** `onnxruntime-web` (MIT) in a Web Worker (`src/lib/cutout.worker.ts`), so the page stays usable.
  The model is kept in the browser's Cache Storage: one download per browser.
  Back-office pages get `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy: credentialless`, so it can use
  several threads (about 10 to 20 s a photo on a PC instead of about 30 s). The shop's pages are unchanged.
- **Product form:** upload the original, cut out in the browser, upload the cut-out (WebP; PNG from Safari) and save its colour.
- **Import products:** the same before each photo; `POST /api/products/:id/photos` takes `cutoutUrl` and `color`.
- **Fails safe:** no model, an error, no item found or no answer within 2 minutes means no cut-out: the original photo is used.
- **Removed:** the server cut-out (`onnxruntime-node`, `sharp`, the backend model script).
- **Not doing:** paid 3D (10b); WebGPU (the 8-bit model does not run on it); real-phone memory testing.
