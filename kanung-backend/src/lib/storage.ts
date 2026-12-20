import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Where uploaded files live. With CLOUDINARY_URL set (free hosting whose disk is wiped on restart, DEPLOY-FREE.md),
// photos and payment proofs go to Cloudinary; without it they go to the local folders (development, or a host with
// its own disk such as cPanel or a VPS). The Cloudinary login comes only from the environment, never from code.

interface CloudinaryConfig {
  cloud: string;
  key: string;
  secret: string;
}

/** CLOUDINARY_URL in Cloudinary's own format: cloudinary://<api key>:<api secret>@<cloud name>. */
export function cloudinaryConfig(value = process.env.CLOUDINARY_URL): CloudinaryConfig | null {
  if (!value?.trim()) return null;
  const match = /^cloudinary:\/\/([^:]+):([^@]+)@([\w-]+)$/.exec(value.trim());
  if (!match) throw new Error("CLOUDINARY_URL must look like cloudinary://<api key>:<api secret>@<cloud name>");
  return { key: match[1], secret: match[2], cloud: match[3] };
}

const FOLDER = { photo: "kanung/photos", proof: "kanung/proofs" } as const;

/**
 * A photo address this server handed out: a file in /uploads, or a public photo on Cloudinary (free hosting).
 * Used where an admin saves an image address, so the shop never loads images from anywhere else.
 */
export const STORED_IMAGE_URL = /^(\/uploads\/[\w-]+|https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/(v\d+\/)?kanung\/photos\/[\w-]+)\.(jpg|png|webp)$/;

const sha1 = (text: string) => createHash("sha1").update(text).digest();

/** Cloudinary's request signature: the parameters sorted by name, joined with &, then the API secret. */
export function signParams(params: Record<string, string>, secret: string): string {
  const joined = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  return sha1(joined + secret).toString("hex");
}

export interface StoredFile {
  kind: "photo" | "proof";
  /** File name without folder, such as "3f2c...e1.png"; the id part is a random UUID. */
  fileName: string;
  data: Buffer;
  /** Local folder used when Cloudinary is off. */
  dir: string;
}

/**
 * Saves a file and returns the URL stored in the database. Photos are public: a /uploads path locally, or Cloudinary's
 * https address. Proofs are private: always "/api/proofs/<file>", which only signed-in staff can open (see proofUrl).
 */
export async function storeFile({ kind, fileName, data, dir }: StoredFile, urlPrefix: string): Promise<string> {
  const config = cloudinaryConfig();
  if (!config) {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, fileName), data);
    return `${urlPrefix}/${fileName}`;
  }
  // The folder is part of the public id (not a separate "folder" setting), so the address is the same on old and new
  // Cloudinary accounts.
  const params: Record<string, string> = {
    public_id: `${FOLDER[kind]}/${fileName.replace(/\.\w+$/, "")}`,
    timestamp: String(Math.floor(Date.now() / 1000)),
    type: kind === "proof" ? "authenticated" : "upload",
  };
  const form = new FormData();
  for (const [name, value] of Object.entries(params)) form.append(name, value);
  form.append("api_key", config.key);
  form.append("signature", signParams(params, config.secret));
  form.append("file", new Blob([new Uint8Array(data)]), fileName);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloud}/image/upload`, { method: "POST", body: form });
  const body = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !body.secure_url) throw new Error(`Cloudinary upload failed: ${body.error?.message ?? res.status}`);
  return kind === "proof" ? `${urlPrefix}/${fileName}` : body.secure_url;
}

/**
 * For a proof stored on Cloudinary: a signed address that opens the private file. Null when Cloudinary is off (the
 * proof is then sent from the local folder). The signature is Cloudinary's delivery signature for "authenticated" files.
 */
export function proofUrl(fileName: string): string | null {
  const config = cloudinaryConfig();
  if (!config) return null;
  const toSign = `${FOLDER.proof}/${fileName}`;
  const signature = sha1(toSign + config.secret).toString("base64url").slice(0, 8);
  return `https://res.cloudinary.com/${config.cloud}/image/authenticated/s--${signature}--/${toSign}`;
}
