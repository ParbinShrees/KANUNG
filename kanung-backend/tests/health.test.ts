import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const clientUrl = "http://localhost:5173";
const jwtSecret = "test-only-secret-that-is-at-least-32-chars";

describe("GET /api/health", () => {
  it("reports ok and connected when the database answers", async () => {
    const app = createApp({ clientUrl, jwtSecret, pingDatabase: async () => {} });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
  });

  it("returns 503 SERVICE_UNAVAILABLE in the error format when the database fails", async () => {
    const app = createApp({
      clientUrl,
      jwtSecret,
      pingDatabase: async () => {
        throw new Error("connection refused");
      },
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: { code: "SERVICE_UNAVAILABLE", message: expect.any(String), details: { database: "disconnected" } },
    });
    expect(JSON.stringify(res.body)).not.toContain("connection refused");
  });

  it("returns 404 NOT_FOUND in the error format for unknown routes", async () => {
    const app = createApp({ clientUrl, jwtSecret, pingDatabase: async () => {} });

    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: expect.any(String), details: null } });
  });
});
