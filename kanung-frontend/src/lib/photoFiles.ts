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
