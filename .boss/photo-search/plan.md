# Step 25: find by photo in Point of sale

Accuracy test passed first (see the log): DINOv2-small, 8-bit ONNX (Apache-2.0, 24 MB), centre crop 224, CLS + mean of patches.

1. Model: scripts/download-model.mjs also fetches onnx-community/dinov2-small `onnx/model_quantized.onnx` (pinned revision, SHA-256) into public/models.
2. Worker: cutout.worker.ts gets a second job, "print": the photo's fingerprint (768 numbers, L2-normalised, sent as 8-bit base64). One worker, so a phone loads the runtime once.
3. Database (addition only): new table `photoprints` (image URL, fingerprint). Keyed by URL, so product saves that recreate image rows keep it.
4. API: POST /api/products/photoprints (save one), GET /api/products/photoprints/missing (photos without one), GET /api/pos/photoprints (products with fingerprints, their sizes and sale-aware prices).
5. Upload: product page and Import products send the fingerprint after the photo is saved; a failure never stops the upload.
6. Existing photos: "Prepare photos for search" on Products prepares the missing ones in the browser.
7. POS: "Find by photo" takes a picture, shows the 5 closest products (photo, price, stock); tap a product, then a size and colour, to add it. Never adds by itself.
8. Tests: ranking/packing unit test, a db test for the endpoints. Migration on throwaway TiDB first.
