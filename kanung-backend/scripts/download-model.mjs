/* global console, fetch */
// Downloads the background-removal model (IS-Net "isnet-general-use", Apache-2.0) used for product cut-outs.
import { createWriteStream } from "node:fs";
import { mkdir, rename, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx";
const FILE = "models/isnet-general-use.onnx";

if (await stat(FILE).then(() => true, () => false)) {
  console.log(`${FILE} is already there.`);
} else {
  await mkdir("models", { recursive: true });
  console.log(`Downloading ${URL} (about 180 MB)...`);
  const res = await fetch(URL);
  if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(`${FILE}.part`));
  await rename(`${FILE}.part`, FILE);
  console.log(`Saved ${FILE}.`);
}
