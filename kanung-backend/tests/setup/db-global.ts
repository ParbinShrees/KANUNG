import type { TestProject } from "vitest/node";
import { startTestDatabase } from "../helpers/test-database.js";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const { stop, databaseUrl } = await startTestDatabase();

  project.provide("databaseUrl", databaseUrl);

  return stop;
}
