import { z } from "zod";

// Empty values in .env (for example `BANK_NAME=`) count as "not set".
const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const seedEnvSchema = z.object({
  SEED_ADMIN_EMAIL: z.email("SEED_ADMIN_EMAIL must be an email address"),
  SEED_ADMIN_PASSWORD: z
    .string()
    .min(8, "SEED_ADMIN_PASSWORD must be at least 8 characters")
    .refine((value) => !/^change-me/i.test(value), "SEED_ADMIN_PASSWORD is still the placeholder from .env.example"),
  SEED_ADMIN_NAME: optionalText.transform((value) => value ?? "Store Admin"),
  BANK_NAME: optionalText,
  BANK_ACCOUNT_NAME: optionalText,
  BANK_ACCOUNT_NUMBER: optionalText,
});

export type SeedEnv = z.infer<typeof seedEnvSchema>;

export function parseSeedEnv(env: NodeJS.ProcessEnv): SeedEnv {
  if (env.NODE_ENV === "production") {
    throw new Error("The seed deletes all data, so it never runs with NODE_ENV=production.");
  }
  return seedEnvSchema.parse(env);
}
