import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import { describe, expect, it, vi } from "vitest";

async function _collectUnhandledRejections(
  run: () => Promise<void>,
): Promise<unknown[]> {
  const rejections: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return rejections;
}

describe("awaitOrAbort", () => {
  it("resolves with the value and removes the abort listener when the promise fulfills first", async () => {
    const controller = new AbortController();
    const removeSpy = vi.spyOn(controller.signal, "removeEventListener");
    const deferred = Promise.withResolvers<string>();

    const waiting = AbortRaceHelpers.awaitOrAbort({
      promise: deferred.promise,
      signal: controller.signal,
    });
    deferred.resolve("done");

    await expect(waiting).resolves.toEqual({ aborted: false, value: "done" });
    expect(removeSpy).toHaveBeenCalledWith("abort", expect.any(Function));
  });

  it("rejects cleanly, emits no unhandled rejection, and removes the abort listener when the promise rejects before abort", async () => {
    const controller = new AbortController();
    const removeSpy = vi.spyOn(controller.signal, "removeEventListener");
    const deferred = Promise.withResolvers<string>();
    const expectedError = new Error("Store write threw");
    let caught: unknown;

    const rejections = await _collectUnhandledRejections(async () => {
      const waiting = AbortRaceHelpers.awaitOrAbort({
        promise: deferred.promise,
        signal: controller.signal,
      }).catch((error: unknown) => {
        caught = error;
      });
      deferred.reject(expectedError);
      await waiting;
    });

    expect(caught).toBe(expectedError);
    expect(rejections).toEqual([]);
    expect(removeSpy).toHaveBeenCalledWith("abort", expect.any(Function));
  });

  it("resolves aborted with zero unhandled rejections when the promise rejects after abort", async () => {
    const controller = new AbortController();
    const deferred = Promise.withResolvers<string>();
    let result: unknown;

    const rejections = await _collectUnhandledRejections(async () => {
      const waiting = AbortRaceHelpers.awaitOrAbort({
        promise: deferred.promise,
        signal: controller.signal,
      });
      controller.abort();
      result = await waiting;
      deferred.reject(new Error("Late rejection after abort"));
    });

    expect(result).toEqual({ aborted: true });
    expect(rejections).toEqual([]);
  });

  it("resolves aborted with zero unhandled rejections when the signal is already aborted on entry", async () => {
    const controller = new AbortController();
    controller.abort();
    const deferred = Promise.withResolvers<string>();
    let result: unknown;

    const rejections = await _collectUnhandledRejections(async () => {
      result = await AbortRaceHelpers.awaitOrAbort({
        promise: deferred.promise,
        signal: controller.signal,
      });
      deferred.reject(new Error("Late rejection on pre-aborted signal"));
    });

    expect(result).toEqual({ aborted: true });
    expect(rejections).toEqual([]);
  });
});
