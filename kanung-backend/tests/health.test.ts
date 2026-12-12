import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const clientUrl = "http://localhost:5173";

describe("GET /api/health", () => {
  it("reports ok and connected when the database answers", async () => {
    const app = createApp({ clientUrl, pingDatabase: async () => {} });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
  });

  it("reports error and disconnected with 503 when the database fails", async () => {
    const app = createApp({
      clientUrl,
      pingDatabase: async () => {
        throw new Error("connection refused");
      },
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("error");
    expect(res.body.database).toBe("disconnected");
    expect(JSON.stringify(res.body)).not.toContain("connection refused");
  });

  it("returns 404 JSON for unknown routes", async () => {
    const app = createApp({ clientUrl, pingDatabase: async () => {} });

    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });
});
