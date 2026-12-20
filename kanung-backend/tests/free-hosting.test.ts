import { afterEach, describe, expect, it, vi } from "vitest";
import { sendThroughRelay } from "../src/lib/mailer.js";
import { STORED_IMAGE_URL, cloudinaryConfig, proofUrl, signParams, storeFile } from "../src/lib/storage.js";

// The no-card free setup (DEPLOY-FREE.md): photos and proofs on Cloudinary, email through an Apps Script relay.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const okJson = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

describe("Cloudinary storage", () => {
  it("signs requests the way Cloudinary documents it", () => {
    const params = { eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: "1315060510" };
    expect(signParams(params, "abcd")).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("reads CLOUDINARY_URL and refuses a malformed one", () => {
    expect(cloudinaryConfig("cloudinary://123:sec-ret@my-shop")).toEqual({ key: "123", secret: "sec-ret", cloud: "my-shop" });
    expect(cloudinaryConfig("")).toBeNull();
    expect(() => cloudinaryConfig("https://example.com")).toThrow(/CLOUDINARY_URL/);
  });

  it("uploads a payment proof as a private file and keeps the staff-only address", async () => {
    vi.stubEnv("CLOUDINARY_URL", "cloudinary://123:secret@my-shop");
    const fetchMock = vi.fn().mockResolvedValue(okJson({ secure_url: "https://res.cloudinary.com/my-shop/x.png" }));
    vi.stubGlobal("fetch", fetchMock);

    const url = await storeFile({ kind: "proof", fileName: "abc-123.png", data: Buffer.from("png"), dir: "unused" }, "/api/proofs");

    expect(url).toBe("/api/proofs/abc-123.png");
    const [address, init] = fetchMock.mock.calls[0] as [string, { body: FormData }];
    expect(address).toBe("https://api.cloudinary.com/v1_1/my-shop/image/upload");
    expect(init.body.get("type")).toBe("authenticated");
    expect(init.body.get("public_id")).toBe("kanung/proofs/abc-123");
  });

  it("stores a product photo's public Cloudinary address", async () => {
    vi.stubEnv("CLOUDINARY_URL", "cloudinary://123:secret@my-shop");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okJson({ secure_url: "https://res.cloudinary.com/my-shop/image/upload/kanung/photos/p.jpg" })));

    const url = await storeFile({ kind: "photo", fileName: "p.jpg", data: Buffer.from("jpg"), dir: "unused" }, "/uploads");

    expect(url).toBe("https://res.cloudinary.com/my-shop/image/upload/kanung/photos/p.jpg");
  });

  it("gives staff a signed address for a private proof, and none when Cloudinary is off", () => {
    expect(proofUrl("abc-123.png")).toBeNull();
    vi.stubEnv("CLOUDINARY_URL", "cloudinary://123:secret@my-shop");
    expect(proofUrl("abc-123.png")).toMatch(/^https:\/\/res\.cloudinary\.com\/my-shop\/image\/authenticated\/s--[\w-]{8}--\/kanung\/proofs\/abc-123\.png$/);
  });
});

describe("saved image addresses (logo, banner)", () => {
  it("accepts this server's uploads, locally or on Cloudinary, and nothing else", () => {
    expect(STORED_IMAGE_URL.test("/uploads/3f2c-e1.png")).toBe(true);
    expect(STORED_IMAGE_URL.test("https://res.cloudinary.com/kv8vgxr8/image/upload/v1797787191/kanung/photos/7005c849-a224.png")).toBe(true);
    expect(STORED_IMAGE_URL.test("https://res.cloudinary.com/kv8vgxr8/image/upload/kanung/photos/p.webp")).toBe(true);
    expect(STORED_IMAGE_URL.test("https://res.cloudinary.com/kv8vgxr8/image/authenticated/kanung/proofs/p.png")).toBe(false);
    expect(STORED_IMAGE_URL.test("https://example.com/logo.png")).toBe(false);
  });
});

describe("email through the Apps Script relay", () => {
  const relay = { url: "https://script.google.com/macros/s/x/exec", secret: "shared-secret" };
  const mail = { to: ["owner@example.com"], subject: "Sale", text: "Paid" };

  it("posts the email with the shared secret", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await sendThroughRelay(relay, mail);

    const [, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    expect(JSON.parse(init.body)).toMatchObject({ secret: "shared-secret", to: ["owner@example.com"], subject: "Sale" });
  });

  it("fails loudly when the script refuses, so the error is logged", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okJson({ ok: false, error: "wrong secret" })));
    await expect(sendThroughRelay(relay, mail)).rejects.toThrow("wrong secret");
  });
});
