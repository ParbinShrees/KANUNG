import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { AppError } from "../src/lib/app-error.js";
import { errorHandler, notFound } from "../src/middleware/error-handler.js";
import { validate } from "../src/middleware/validate.js";
import { StockError, type StockErrorCode } from "../src/services/stock.service.js";

const clientUrl = "http://localhost:5173";
const jwtSecret = "test-only-secret-that-is-at-least-32-chars";

// A test-only app: one route that throws the given error, then the real handlers.
function appThrowing(err: unknown) {
  const app = express();
  app.use(express.json());
  app.get("/boom", () => {
    throw err;
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

afterEach(() => vi.restoreAllMocks());

describe("error format", () => {
  it("returns an AppError as its status, code, message and details", async () => {
    const res = await request(appThrowing(new AppError(409, "LAST_ADMIN", "Need one admin", { a: 1 }))).get("/boom");

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: "LAST_ADMIN", message: "Need one admin", details: { a: 1 } } });
  });

  it("defaults AppError details to null", async () => {
    const res = await request(appThrowing(new AppError(403, "FORBIDDEN", "No access"))).get("/boom");

    expect(res.body).toEqual({ error: { code: "FORBIDDEN", message: "No access", details: null } });
  });

  it.each<[StockErrorCode, number]>([
    ["INVALID_QUANTITY", 400],
    ["VARIANT_NOT_FOUND", 404],
    ["INSUFFICIENT_STOCK", 409],
    ["NO_ACTIVE_RESERVATION", 409],
  ])("maps StockError %s to %i with details passed through", async (code, status) => {
    const res = await request(appThrowing(new StockError(code, "stock message", { available: 2 }))).get("/boom");

    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: { code, message: "stock message", details: { available: 2 } } });
  });

  it("gives null details for a StockError without details", async () => {
    const res = await request(appThrowing(new StockError("INVALID_QUANTITY", "bad"))).get("/boom");

    expect(res.body.error.details).toBeNull();
  });

  it("returns 500 with a generic message and no leak for an unexpected error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await request(appThrowing(new Error("db secret"))).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(res.body.error.details).toBeNull();
    expect(JSON.stringify(res.body)).not.toContain("db secret");
    expect(log).toHaveBeenCalled();
  });

  it("returns 404 NOT_FOUND for an unknown route", async () => {
    const res = await request(createApp({ clientUrl, jwtSecret, pingDatabase: async () => {} })).get("/api/nope");

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: "NOT_FOUND", details: null });
  });

  it("returns 400 VALIDATION_ERROR for malformed JSON", async () => {
    const res = await request(createApp({ clientUrl, jwtSecret, pingDatabase: async () => {} }))
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send("{not json");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: "VALIDATION_ERROR", details: null });
  });
});

describe("validate()", () => {
  const handler = vi.fn();

  function appWithValidation() {
    handler.mockReset();
    const app = express();
    app.use(express.json());
    app.post(
      "/items/:id",
      validate({
        body: z.object({ name: z.string().trim().min(1) }),
        params: z.object({ id: z.string().regex(/^\d+$/) }),
        query: z.object({ page: z.coerce.number().int().min(1) }),
      }),
      (req, res) => {
        handler();
        res.json({ body: req.body, params: res.locals.params, query: res.locals.query });
      },
    );
    app.use(errorHandler);
    return app;
  }

  it("passes parsed body, params and query to the handler", async () => {
    const res = await request(appWithValidation()).post("/items/7?page=2").send({ name: "  Kurta  ", extra: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ body: { name: "Kurta" }, params: { id: "7" }, query: { page: 2 } });
  });

  it("rejects a bad body with field details and does not run the handler", async () => {
    const res = await request(appWithValidation()).post("/items/7?page=1").send({ name: "" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual([{ field: "name", reason: expect.any(String) }]);
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects bad params", async () => {
    const res = await request(appWithValidation()).post("/items/abc?page=1").send({ name: "x" });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: "id", reason: expect.any(String) }]);
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects a bad query", async () => {
    const res = await request(appWithValidation()).post("/items/7?page=0").send({ name: "x" });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: "page", reason: expect.any(String) }]);
    expect(handler).not.toHaveBeenCalled();
  });
});
