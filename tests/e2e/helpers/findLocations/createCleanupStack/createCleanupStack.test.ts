import { describe, expect, it } from "vitest";
import { createCleanupStack } from "./createCleanupStack";

describe("createCleanupStack", () => {
  it("runs the newest cleanup first, each after the one before it ends", async () => {
    const stack = createCleanupStack();
    const events: string[] = [];
    ["dataset", "job server"].forEach((name) => {
      stack.add(async () => {
        events.push(`${name} started`);
        await Promise.resolve();
        events.push(`${name} ended`);
      });
    });

    await stack.runAll();

    expect(events).toEqual([
      "job server started",
      "job server ended",
      "dataset started",
      "dataset ended",
    ]);
  });

  it("runs the cleanups left after one rejects and another throws", async () => {
    const stack = createCleanupStack();
    let isDatasetDeleted = false;
    const rejection = new Error("usage delete failed");
    const thrown = new Error("no process to stop");
    stack.add(async () => {
      isDatasetDeleted = true;
    });
    stack.add(() => {
      return Promise.reject(rejection);
    });
    stack.add(() => {
      throw thrown;
    });

    const failure = await stack.runAll().catch((error: unknown) => {
      return error;
    });

    expect(isDatasetDeleted).toBe(true);
    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toEqual([thrown, rejection]);
  });

  it("runs a cleanup added while the others are running", async () => {
    const stack = createCleanupStack();
    let isLateServerStopped = false;
    stack.add(async () => {
      stack.add(async () => {
        isLateServerStopped = true;
      });
    });

    await stack.runAll();

    expect(isLateServerStopped).toBe(true);
  });
});
