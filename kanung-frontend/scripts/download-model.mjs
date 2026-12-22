/* global console, fetch */
// Downloads the background-removal model for the back office (step 15) into public/models, once, and checks it.
// IS-Net "isnet-general-use" (DIS project, Apache-2.0), 8-bit copy published on this repository's "bg-model-1" release.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";

const URL = "https://github.com/ParbinShrees/KANUNG/releases/download/bg-model-1/isnet-general-use-u8.onnx";
const SHA256 = "1f513a69287e05c689834d7a04d10de21bd9dca43565fd5a0e962383a2d58b21";
const DIR = new globalThis.URL("../public/models/", import.meta.url);
const FILE = new globalThis.URL("isnet-general-use-u8.onnx", DIR);
const hash = (data) => createHash("sha256").update(data).digest("hex");

if (await stat(FILE).then(() => true, () => false)) {
  if (hash(await readFile(FILE)) !== SHA256) throw new Error(`${FILE.pathname} is damaged: delete it and run this again.`);
} else {
  console.log(`Downloading the background-removal model (46 MB) from ${URL}`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (hash(data) !== SHA256) throw new Error("The downloaded model is not the expected file.");
  await mkdir(DIR, { recursive: true });
  await writeFile(new globalThis.URL("model.part", DIR), data);
  await rename(new globalThis.URL("model.part", DIR), FILE);
}
