import cors from "cors";
import express from "express";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { apiRouter } from "./routes/index.js";

export interface AppOptions {
  clientUrl: string;
  pingDatabase: () => Promise<void>;
}

// Builds the Express app without starting it, so tests can run it directly.
export function createApp({ clientUrl, pingDatabase }: AppOptions) {
  const app = express();

  app.use(cors({ origin: clientUrl, credentials: true }));
  app.use(express.json());

  app.use("/api", apiRouter({ pingDatabase }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
