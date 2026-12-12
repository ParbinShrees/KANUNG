import "dotenv/config";
import { z } from "zod";

// Validates environment variables once at startup so a missing value fails fast.
const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (see .env.example)"),
  CLIENT_URL: z.url().default("http://localhost:5173"),
});

export const env = envSchema.parse(process.env);
