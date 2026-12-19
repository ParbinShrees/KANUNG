import cors from "cors";
import express from "express";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { apiRouter } from "./routes/index.js";

export interface AppOptions {
  clientUrl: string;
  pingDatabase: () => Promise<void>;
  jwtSecret: string;
  /** Secure session cookie; true in production. */
  secureCookie?: boolean;
  /** Express "trust proxy": false, true or a hop count, so req.ip is the client's IP behind a proxy. */
  trustProxy?: boolean | number;
  /** Folder for uploaded product photos, served at /uploads. */
  uploadDir?: string;
  /** Folder for bank-transfer proofs; never served publicly, only through /api/proofs to staff. */
  proofDir?: string;
}

// Builds the Express app without starting it, so tests can run it directly.
export function createApp({ clientUrl, pingDatabase, jwtSecret, secureCookie = false, trustProxy = false, uploadDir = "uploads", proofDir = "payment-proofs" }: AppOptions) {
  const app = express();
  app.set("trust proxy", trustProxy);

  app.use(cors({ origin: clientUrl, credentials: true }));
  app.use(express.json());

  app.use("/uploads", express.static(uploadDir, { maxAge: "7d" }));
  app.use("/api", apiRouter({ clientUrl, pingDatabase, jwtSecret, secureCookie, uploadDir, proofDir }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
