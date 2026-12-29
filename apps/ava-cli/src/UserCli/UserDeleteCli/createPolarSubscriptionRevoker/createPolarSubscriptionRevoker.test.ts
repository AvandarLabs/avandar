import { createPolarSubscriptionRevoker } from "@ava-cli/UserCli/UserDeleteCli/createPolarSubscriptionRevoker/createPolarSubscriptionRevoker";
import { describe, expect, it, vi } from "vitest";

function _createPolarError(name: string): Error {
  const error = new Error(`Polar answered ${name}`);
  error.name = name;
  return error;
}

function _createRevokerThatThrows(name: string) {
  const revoke = vi.fn(async () => {
    throw _createPolarError(name);
  });
  return createPolarSubscriptionRevoker({
    getSubscriptionsApi: () => {
      return { revoke };
    },
  });
}

describe("createPolarSubscriptionRevoker", () => {
  it("revokes the Polar subscription it is given", async () => {
    const revoke = vi.fn(async () => {
      return {};
    });
    const revokePolarSubscription = createPolarSubscriptionRevoker({
      getSubscriptionsApi: () => {
        return { revoke };
      },
    });

    await revokePolarSubscription("polar-1");

    expect(revoke).toHaveBeenCalledWith({ id: "polar-1" });
  });

  it("treats a subscription Polar cannot find as revoked", async () => {
    await expect(
      _createRevokerThatThrows("ResourceNotFound")("polar-1"),
    ).resolves.toBeUndefined();
  });

  it("treats an already canceled subscription as revoked", async () => {
    await expect(
      _createRevokerThatThrows("AlreadyCanceledSubscription")("polar-1"),
    ).resolves.toBeUndefined();
  });

  it("rethrows any other Polar error", async () => {
    await expect(
      _createRevokerThatThrows("SubscriptionLocked")("polar-1"),
    ).rejects.toThrow("Polar answered SubscriptionLocked");
  });
});
