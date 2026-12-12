import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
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

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
