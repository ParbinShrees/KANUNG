# Step 10a: automatic product showcase (short plan)

Goal: every product photo the admin uploads gets its background removed on our own server, for free.
The shop shows the cut-out on a stage in the photo's main colour, with a soft shadow and a slight tilt.
No paid service, and no 3D (that is 10b, not built here).

## Model

- **IS-Net `isnet-general-use`** (from the DIS project, Apache-2.0 licence, so a commercial shop may use it).
  - ONNX file, 178 MB, input 1024 × 1024.
  - Mirrored in rembg's releases (rembg itself is MIT).
- Runs with **onnxruntime-node** (MIT), which ships Linux ARM64 builds for the Oracle Ampere machine.
  Images are read, resized and written with **sharp** (Apache-2.0), which also has ARM64 builds.
- Expected cost: about 1 GB of memory while a photo is processed and a few seconds per photo on the CPU.
  The free Oracle machine has 24 GB.
- Rejected:
  - `@imgly/background-removal-node`: AGPL.
  - BRIA RMBG: non-commercial licence.
  - BiRefNet: MIT, but slow and heavy on CPU.
  - `u2netp`: small, but rough edges.
- The model is not committed to git. `npm run models -w kanung-backend` downloads it to `kanung-backend/models/`.
  Without the file, uploads still work and simply have no cut-out (tests and CI run this way).

## Data

`ProductImage` gets three columns, in one migration:
- `cutoutUrl` (a PNG with a clear background, next to the original in `/uploads`)
- `color` (hex)
- `useCutout` (default on)

The original photo is always kept.

## Server

- `POST /api/uploads?cutout=1`, used by the product form only (the Appearance banner and logo skip it).
  - Saves the original as before.
  - Then runs the model, saves `<id>.cutout.png` and picks the main colour from the item's own pixels.
  - Returns `{ url, cutoutUrl, color }`. If the model is missing or fails, it returns `cutoutUrl: null` and logs why.
- Product save accepts images as `{ url, cutoutUrl, color, useCutout }`.
  - The URLs must be our own `/uploads/...` files, and the colour must be a hex.
  - Plain strings are still accepted, so nothing old breaks.
- The shop list and the product page return the cut-out and colour only when `useCutout` is on.

## Shop

- One `Showcase` component:
  - **Stage:** a soft tint of the photo's colour.
  - **Item:** the cut-out with a soft shadow under it.
  - **Tilt:** a few degrees, following the mouse or the phone's tilt sensor.
  - Off for people who ask for reduced motion.
- **Where it appears:**
  - Product page: the main photo.
  - Product cards: the home page "New in", and the same cards on the list pages, so they look alike.
- Photos without a cut-out show exactly as today.

## Admin

- Each photo in the product form shows its cut-out.
- A per-photo switch, "Use the original photo", turns the cut-out off.
- New text goes through the Nepali word list.

## Checks

- One test for picking the colour.
- One test that save rejects outside URLs.
- Existing tests and the smoke test stay green.
- Click-through and design check (desktop and phone) on a throwaway copy, with the real model and a real photo.

## Not doing

- 10b (paid 3D).
- Processing old photos again (re-upload to get a cut-out).
- A background job queue: uploads wait a few seconds instead.
- Asking iPhones for motion permission: on iPhone the tilt follows touch drags only.
