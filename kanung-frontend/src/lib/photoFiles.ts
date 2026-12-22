// Browser helpers for the photos of a bulk import: reading a dropped folder and shrinking big phone photos.

const MAX_SIDE = 1600;
const SMALL_ENOUGH = 1_500_000; // bytes
const SENDABLE = ["image/jpeg", "image/png", "image/webp"];

/** The photo as it should be sent: unchanged when small, otherwise a JPEG of at most 1600 pixels. Throws when it cannot be read. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
    if (scale === 1 && file.size <= SMALL_ENOUGH && SENDABLE.includes(file.type)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff"; // JPEG has no clear background
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("The photo could not be made smaller.");
    return blob;
  } finally {
    picture.close();
  }
}

/** All files of a drop, including those inside dropped folders. */
export async function droppedFiles(data: DataTransfer): Promise<File[]> {
  // Read the entries before the first await: the browser empties the drop after that.
  const entries = [...data.items].map((item) => item.webkitGetAsEntry()).filter((entry) => entry !== null);
  const walk = async (entry: FileSystemEntry): Promise<File[]> => {
    if (entry.isFile) return [await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject))];
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const files: File[] = [];
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject)); // about 100 at a time
      if (batch.length === 0) return files;
      for (const child of batch) files.push(...(await walk(child)));
    }
  };
  return (await Promise.all(entries.map(walk))).flat();
}

export interface Cutout {
  image: Blob; // WebP (PNG on Safari) with a clear background, cropped to the item
  color: string; // the item's main colour
}

let worker: Worker | undefined;
let lastId = 0;
const waiting = new Map<number, { done: (result: unknown) => void; timer?: ReturnType<typeof setTimeout> }>();

function stopWorker() {
  worker?.terminate();
  worker = undefined;
  for (const { done, timer } of waiting.values()) {
    clearTimeout(timer);
    done(null);
  }
  waiting.clear();
}

function startWorker() {
  const w = new Worker(new URL("./cutout.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = ({ data }: MessageEvent<{ id: number; running?: true; result?: unknown }>) => {
    const job = waiting.get(data.id);
    if (!job) return;
    // The model is ready and working on this photo: a phone that runs out of memory never answers, so stop waiting after a while.
    if (data.running) job.timer = setTimeout(stopWorker, 120_000);
    else {
      clearTimeout(job.timer);
      waiting.delete(data.id);
      job.done(data.result ?? null);
    }
  };
  w.onerror = stopWorker;
  return w;
}

function runJob<T>(job: "cutout" | "print", photo: Blob): Promise<T | null> {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return Promise.resolve(null);
  worker ??= startWorker();
  const id = ++lastId;
  return new Promise((done) => {
    waiting.set(id, { done: done as (result: unknown) => void });
    worker!.postMessage({ id, photo, job });
  });
}

/** Removes the photo's background in this browser (step 15). Null when it cannot: the shop then shows the original photo. */
export const removeBackground = (photo: Blob) => runJob<Cutout>("cutout", photo);

/** The photo's fingerprint for "Find by photo" (step 25), 768 numbers. Null when it cannot be made. */
export const photoFingerprint = (photo: Blob) => runJob<Float32Array>("print", photo);
