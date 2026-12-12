import type { TestProject } from "vitest/node";
import { startTestDatabase } from "../helpers/test-database.js";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const { replSet, databaseUrl } = await startTestDatabase();

  project.provide("databaseUrl", databaseUrl);

  return async () => {
    await replSet.stop();
  };
}
