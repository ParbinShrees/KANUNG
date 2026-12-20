import "dotenv/config";
import { z } from "zod";

// The JWT_SECRET value in .env.example; never acceptable in production.
const PLACEHOLDER_JWT_SECRET = "change-me-to-a-long-random-string";

// Validates environment variables once at startup so a missing value fails fast.
const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required (see .env.example)"),
    CLIENT_URL: z.url().default("http://localhost:5173"),
    // Folder for uploaded product photos (relative to kanung-backend/ unless absolute).
    UPLOAD_DIR: z.string().min(1).default("uploads"),
    // Folder for bank-transfer proofs; kept private (never inside UPLOAD_DIR).
    PROOF_DIR: z.string().min(1).default("payment-proofs"),
    // Built React site to serve from this app (production: ../kanung-frontend/dist). Empty: API only.
    WEB_DIR: z
      .string()
      .optional()
      .transform((value) => value?.trim() || undefined),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters (see .env.example)"),
    // Express "trust proxy": false, or the number of proxy hops in front of the API. Never `true`:
    // it trusts the client-set left-most X-Forwarded-For and defeats the login limit (m-4).
    TRUST_PROXY: z
      .string()
      .regex(/^(false|[1-9]\d*)$/, "TRUST_PROXY must be false or a number of proxy hops (1 or more)")
      .transform((value) => (value === "false" ? false : Number(value)))
      .default(false),
  })
  .refine((env) => env.NODE_ENV !== "production" || env.JWT_SECRET !== PLACEHOLDER_JWT_SECRET, {
    message: "JWT_SECRET is still the placeholder from .env.example; set a long random value in production",
    path: ["JWT_SECRET"],
  });

export const env = envSchema.parse(process.env);
