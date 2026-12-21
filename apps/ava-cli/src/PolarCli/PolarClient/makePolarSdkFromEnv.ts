import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { Polar } from "@polar-sh/sdk";

/** Public type for polar server type. */
export type PolarServerType = "sandbox" | "production";

function _getPolarServerType(): PolarServerType {
  const serverType = AvaEnv.requireVar("POLAR_SERVER_TYPE");

  if (serverType !== "sandbox" && serverType !== "production") {
    throw new Error(
      "Invalid POLAR_SERVER_TYPE. Only 'sandbox' and 'production' are " +
        "supported.",
    );
  }
  return serverType;
}

/**
 * Makes a Polar SDK client from `POLAR_ACCESS_TOKEN` and
 * `POLAR_SERVER_TYPE` in whichever env file this invocation loaded.
 * Used by `createPolarCliClient` and by `ava user delete` to revoke
 * subscriptions.
 */
export function makePolarSdkFromEnv(): Polar {
  const accessToken = AvaEnv.requireVar("POLAR_ACCESS_TOKEN");
  return new Polar({ accessToken, server: _getPolarServerType() });
}
