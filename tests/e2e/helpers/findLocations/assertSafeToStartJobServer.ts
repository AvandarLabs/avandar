import { E2EPreflight } from "../../setup/E2EPreflight";
import { createSupabaseAdminClient } from "../supabaseAdminClient";
import { assertIdleGeocodingStack } from "./geocodingUsageHelpers";
import { DEFAULT_JOB_SERVER_PORT } from "./startJobServerForE2E";

/**
 * Fails unless this machine's stack is safe to start a job server against.
 * The browser and the job server both use the URL checked here.
 */
export async function assertSafeToStartJobServer(
  baseUrl: string,
): Promise<void> {
  E2EPreflight.assertLocalSupabaseEnv();
  const isLoopbackApp = ["127.0.0.1", "localhost", "[::1]"].includes(
    new URL(baseUrl).hostname,
  );
  if (!isLoopbackApp) {
    throw new Error("[e2e] The app under test must be on loopback");
  }
  const isOtherServerUp = await fetch(
    `http://127.0.0.1:${DEFAULT_JOB_SERVER_PORT}/healthz`,
  ).then(
    () => {
      return true;
    },
    () => {
      return false;
    },
  );
  if (isOtherServerUp) {
    throw new Error("[e2e] Stop the other job server before this spec");
  }
  await assertIdleGeocodingStack(createSupabaseAdminClient());
}
