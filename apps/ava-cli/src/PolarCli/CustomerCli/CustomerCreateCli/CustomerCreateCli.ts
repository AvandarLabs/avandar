import { createPolarCliClient } from "@ava-cli/PolarCli/PolarClient/createPolarCliClient";
import {
  getFreeProduct,
  getOrCreateCustomerByEmail,
  hasSubscriptionForProduct,
} from "@ava-cli/PolarCli/PolarClient/polarHelpers";
import {
  printError,
  printInfo,
  printSuccess,
  printWarn,
} from "@ava-cli/utils/cliOutput/cliOutput";
import { Acclimate } from "@avandar/acclimate";

async function _ensureFreeSubscription(email: string): Promise<void> {
  printInfo("Connecting to Polar...");
  const { polar, organizationId } = await createPolarCliClient();

  printInfo("Resolving Free plan product...");
  const freeProduct = await getFreeProduct({ polar, organizationId });

  printInfo(`Ensuring customer exists: ${email}...`);
  const customer = await getOrCreateCustomerByEmail({
    polar,
    organizationId,
    email,
  });

  printInfo("Checking existing subscriptions...");
  const alreadySubscribed = await hasSubscriptionForProduct({
    polar,
    customerId: customer.id,
    productId: freeProduct.id,
  });
  if (alreadySubscribed) {
    printSuccess("Customer already has a Free subscription. Nothing to do.");
    printSuccess(`customerId: ${customer.id}`);
    printSuccess(`freeProductId: ${freeProduct.id}`);
    return;
  }

  printInfo("Creating Free subscription...");
  const subscription = await polar.subscriptions.create({
    productId: freeProduct.id,
    customerId: customer.id,
  });
  const subscriptionId =
    typeof (subscription as { id?: unknown }).id === "string"
      ? (subscription as { id: string }).id
      : "unknown";

  printSuccess("Created test customer and Free subscription.");
  printSuccess(`customerId: ${customer.id}`);
  printSuccess(`freeProductId: ${freeProduct.id}`);
  printSuccess(`subscriptionId: ${subscriptionId}`);
}

/**
 * Create a test customer and subscribe them to the Free plan.
 *
 * If the customer already has a Free plan subscription we will do nothing.
 */
export async function runCustomerCreate(): Promise<void> {
  const email = "user@avandarlabs.com";

  printWarn("This command only supports creating a test customer:");
  printWarn(`- email: ${email}`);
  printWarn("- plan: Free (auto-selected)");

  try {
    await _ensureFreeSubscription(email);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    printError("Failed to create Polar customer / subscription.");
    printError(errorMessage);
    printError(
      "Verify .env.development contains POLAR_ACCESS_TOKEN and " +
        "POLAR_SERVER_TYPE.",
    );
    throw error;
  }
}

/** Create a test customer and subscribe them to the Free plan. */
export const CustomerCreateCli = Acclimate.createCli("create")
  .description("Create a test customer and subscribe them to the Free plan.")
  .action(runCustomerCreate);
