import { describe, expect, it, vi } from "vitest";
import { abortDuckDbQuery } from "./abortDuckDbQuery";

describe("abortDuckDbQuery", () => {
  it("cancels the current query once and removes its listener", async () => {
    const controller = new AbortController();
    const cancelSent = vi.fn(async () => {
      return undefined;
    });
    const cleanup = abortDuckDbQuery({
      signal: controller.signal,
      connection: { cancelSent },
    });

    controller.abort();
    controller.abort();
    await Promise.resolve();

    expect(cancelSent).toHaveBeenCalledOnce();
    await cleanup();
  });

  it("waits for a pending cancellation before allowing the connection to be reused", async () => {
    const controller = new AbortController();
    const cancellation = Promise.withResolvers<boolean>();
    const cleanup = abortDuckDbQuery({
      signal: controller.signal,
      connection: {
        cancelSent: () => {
          return cancellation.promise;
        },
      },
    });
    controller.abort();
    let isCleanedUp = false;
    const result = Promise.resolve(cleanup()).then(() => {
      isCleanedUp = true;
    });
    await Promise.resolve();
    expect(isCleanedUp).toBe(false);
    cancellation.resolve(true);
    await result;
    expect(isCleanedUp).toBe(true);
  });

  it("throws before registration when already aborted", () => {
    const controller = new AbortController();
    controller.abort();

    expect(() => {
      abortDuckDbQuery({
        signal: controller.signal,
        connection: { cancelSent: vi.fn() },
      });
    }).toThrow();
  });
});
