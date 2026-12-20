import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

// Production serves the built React site from the same app (DEPLOY.md), so shop, admin and API share one address.
const webDir = mkdtempSync(path.join(tmpdir(), "kanung-web-"));
mkdirSync(path.join(webDir, "assets"));
writeFileSync(path.join(webDir, "index.html"), "<!doctype html><title>KANUNG</title>");
writeFileSync(path.join(webDir, "assets", "app.js"), "console.log('app')");
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

const app = createApp({ clientUrl: "http://localhost:5173", jwtSecret: "test-only-secret-that-is-at-least-32-chars", pingDatabase: async () => {}, webDir });

describe("serving the built site", () => {
  it("sends index.html for a page address, so React can show it", async () => {
    const res = await request(app).get("/admin/products");
    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>KANUNG</title>");
    expect(res.headers["cache-control"]).toBe("no-cache");
  });

  it("serves built asset files", async () => {
    const res = await request(app).get("/assets/app.js");
    expect(res.status).toBe(200);
    expect(res.text).toContain("console.log");
  });

  it("still answers an unknown API address with the JSON 404", async () => {
    const res = await request(app).get("/api/no-such-thing");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
