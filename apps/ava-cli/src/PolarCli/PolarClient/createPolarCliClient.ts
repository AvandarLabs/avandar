import { getItemsFromListPage } from "@ava-cli/PolarCli/PolarClient/listUtils";
import { makePolarSdkFromEnv } from "@ava-cli/PolarCli/PolarClient/makePolarSdkFromEnv";
import type { Polar } from "@polar-sh/sdk";

/** Public type for polar CLI client. */
export type PolarCliClient = {
  polar: Polar;
  organizationId: string;
};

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
 * Create an authenticated Polar client and resolve the organizationId.
 *
 * Reads `POLAR_ACCESS_TOKEN` and `POLAR_SERVER_TYPE` from whichever env file
 * this invocation loaded.
 */
export async function createPolarCliClient(): Promise<PolarCliClient> {
  const polar = makePolarSdkFromEnv();
  const organizationId = await _getOrganizationId(polar);
  return { polar, organizationId };
}
