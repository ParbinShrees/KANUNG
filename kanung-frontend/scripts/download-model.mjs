/* global console, fetch */
// Downloads the back office's two browser models into public/models, once, and checks them.
// IS-Net "isnet-general-use" (DIS project, Apache-2.0), 8-bit copy on this repository's "bg-model-1" release: background removal (step 15).
// DINOv2-small (Meta, Apache-2.0), 8-bit ONNX from onnx-community at a fixed revision: photo fingerprints for "Find by photo" (step 25).
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";

const MODELS = [
  {
    url: "https://github.com/ParbinShrees/KANUNG/releases/download/bg-model-1/isnet-general-use-u8.onnx",
    sha256: "1f513a69287e05c689834d7a04d10de21bd9dca43565fd5a0e962383a2d58b21",
    file: "isnet-general-use-u8.onnx",
    label: "background-removal model (46 MB)",
  },
  {
    url: "https://huggingface.co/onnx-community/dinov2-small/resolve/8b1f705a3a7f6f062f6bdd21986c1583d3ef105d/onnx/model_quantized.onnx",
    sha256: "c179f8f7f592449c4c1bca4cd124a7538021428c5ffb89afde9503935b197efb",
    file: "dinov2-small-u8.onnx",
    label: "photo-search model (24 MB)",
  },
];
const DIR = new globalThis.URL("../public/models/", import.meta.url);
const hash = (data) => createHash("sha256").update(data).digest("hex");

for (const { url, sha256, file, label } of MODELS) {
  const FILE = new globalThis.URL(file, DIR);
  if (await stat(FILE).then(() => true, () => false)) {
    if (hash(await readFile(FILE)) !== sha256) throw new Error(`${FILE.pathname} is damaged: delete it and run this again.`);
    continue;
  }
  console.log(`Downloading the ${label} from ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`The downloaded ${label} is not the expected file.`);
  await mkdir(DIR, { recursive: true });
  await writeFile(new globalThis.URL("model.part", DIR), data);
  await rename(new globalThis.URL("model.part", DIR), FILE);
}
