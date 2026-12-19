import { exec } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(exec);
const backendDir = fileURLToPath(new URL("../..", import.meta.url));

const IMAGE = "mysql:8";
const ROOT_PASSWORD = "kanung-test-only";
const DATABASE = "kanung_test";

/**
 * Starts a throwaway MySQL in Docker (`--rm`, a random name, a random free port) and
 * pushes the schema into it. Used by the db tests (tests/setup/db-global.ts) and the e2e
 * server (tests/e2e-server.ts). Call the returned `stop()` to remove the container.
 */
export async function startTestDatabase(): Promise<{ databaseUrl: string; stop: () => Promise<void> }> {
  const name = `kanung-test-mysql-${randomUUID()}`;
  const stop = async () => {
    await run(`docker rm -f ${name}`).catch(() => {});
  };

  try {
    await run(`docker run -d --rm --name ${name} -e MYSQL_ROOT_PASSWORD=${ROOT_PASSWORD} -e MYSQL_DATABASE=${DATABASE} -p 127.0.0.1::3306 ${IMAGE}`);
    const { stdout: portLine } = await run(`docker port ${name} 3306/tcp`);
    const port = portLine.trim().split("\n")[0].split(":").pop();
    const databaseUrl = `mysql://root:${ROOT_PASSWORD}@127.0.0.1:${port}/${DATABASE}`;

    // MySQL takes a few seconds to accept connections after the container starts; retry
    // the first schema push instead of guessing a fixed delay.
    const deadline = Date.now() + 120_000; // a busy Docker can take over a minute
    for (;;) {
      try {
        const { stdout: output } = await run("npx prisma db push --skip-generate", { cwd: backendDir, env: { ...process.env, DATABASE_URL: databaseUrl } });
        // Stop if Prisma ever reports a database other than the throwaway one.
        if (!output.includes(DATABASE)) throw new Error(`prisma db push did not target the test database:\n${output}`);
        break;
      } catch (error) {
        if (Date.now() > deadline) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    return { databaseUrl, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
