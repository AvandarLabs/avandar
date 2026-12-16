import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { getItemsFromListPage } from "@ava-cli/PolarCli/PolarClient/listUtils";
import { Polar } from "@polar-sh/sdk";

/** Public type for polar server type. */
export type PolarServerType = "sandbox" | "production";

/** Public type for polar CLI client. */
export type PolarCliClient = {
  polar: Polar;
  organizationId: string;
};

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

type Organization = Readonly<{
  id: string;
}>;

async function _getOrganizationId(polar: Polar): Promise<string> {
  const responses: AsyncIterable<unknown> = await polar.organizations.list({});
  const pages = await Array.fromAsync(responses);
  const organizations: readonly Organization[] = pages.flatMap((page) => {
    return getItemsFromListPage<Organization>(page);
  });

  const firstOrganization = organizations[0];
  if (!firstOrganization) {
    throw new Error(
      "No Polar organizations found for the provided POLAR_ACCESS_TOKEN.",
    );
  }

  return firstOrganization.id;
}

/**
 * Creates a Polar SDK client from `POLAR_ACCESS_TOKEN` and
 * `POLAR_SERVER_TYPE` in whichever env file this invocation loaded.
 */
export function createPolarSdkFromEnv(): Polar {
  const accessToken = AvaEnv.requireVar("POLAR_ACCESS_TOKEN");
  return new Polar({ accessToken, server: _getPolarServerType() });
}

/**
 * Create an authenticated Polar client and resolve the organizationId.
 *
 * Reads `POLAR_ACCESS_TOKEN` and `POLAR_SERVER_TYPE` from whichever env file
 * this invocation loaded.
 */
export async function createPolarCliClient(): Promise<PolarCliClient> {
  const polar = createPolarSdkFromEnv();
  const organizationId = await _getOrganizationId(polar);
  return { polar, organizationId };
}
