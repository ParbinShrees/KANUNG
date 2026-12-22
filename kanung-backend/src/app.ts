import cors from "cors";
import express from "express";
import path from "node:path";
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
  /** Built React site (kanung-frontend/dist). When set, the API also serves the shop and back office. */
  webDir?: string;
}

// Builds the Express app without starting it, so tests can run it directly.
export function createApp({ clientUrl, pingDatabase, jwtSecret, secureCookie = false, trustProxy = false, uploadDir = "uploads", proofDir = "payment-proofs", webDir }: AppOptions) {
  const app = express();
  app.set("trust proxy", trustProxy);

  app.use(cors({ origin: clientUrl, credentials: true }));
  app.use(express.json());

  app.use("/uploads", express.static(uploadDir, { maxAge: "7d" }));
  app.use("/api", apiRouter({ clientUrl, pingDatabase, jwtSecret, secureCookie, uploadDir, proofDir }));

  if (webDir) {
    // Hashed asset files never change, so browsers may keep them; index.html is always re-checked.
    // COEP on files too: the back office's background remover runs in a worker, which must match its page (step 15).
    app.use(express.static(webDir, { index: false, maxAge: "1y", immutable: true, setHeaders: (res) => res.set("Cross-Origin-Embedder-Policy", "credentialless") }));
    const indexHtml = path.resolve(webDir, "index.html");
    // Any other page address (/products/..., /admin/...) is a React route: send the app's index.html.
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) return next();
      res.set("Cache-Control", "no-cache");
      // Back office only: lets the background remover use several threads. The shop's pages stay as they are.
      if (req.path.startsWith("/admin")) res.set({ "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" });
      res.sendFile(indexHtml);
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
