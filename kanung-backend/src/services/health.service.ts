export type DatabaseState = "connected" | "disconnected";

// Checks the database through the injected ping function. Error details are not
// returned to the client; they are logged by the caller instead.
export async function checkDatabase(ping: () => Promise<void>): Promise<DatabaseState> {
  try {
    await ping();
    return "connected";
  } catch (error) {
    console.error("Database health check failed:", error);
    return "disconnected";
  }
}
