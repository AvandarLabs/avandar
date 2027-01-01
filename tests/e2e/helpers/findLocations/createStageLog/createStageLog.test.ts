import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStageLog } from "./createStageLog";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function _waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe("createStageLog", () => {
  it("lists the newest stage first with the time each one took", async () => {
    const log = createStageLog();
    const signIn = log.time("sign in", () => {
      return _waitFor(1_200);
    });
    await vi.advanceTimersByTimeAsync(1_200);
    await signIn;
    const importing = log.time("import", () => {
      return _waitFor(300);
    });
    await vi.advanceTimersByTimeAsync(300);
    await importing;

    expect(log.toLines()).toEqual(["import: 300 ms", "sign in: 1200 ms"]);
  });

  it("marks a stage that never ended with the time it has run so far", async () => {
    const log = createStageLog();
    void log.time("wait for the run", () => {
      return _waitFor(60_000);
    });
    await vi.advanceTimersByTimeAsync(45_000);

    expect(log.toLines()).toEqual(["wait for the run: 45000 ms, unfinished"]);
  });

  it("passes on a stage's result", async () => {
    const result = await createStageLog().time("seed", async () => {
      return "map-id";
    });

    expect(result).toBe("map-id");
  });

  it("passes on a stage's error and leaves the error's text out", async () => {
    const log = createStageLog();
    const error = new Error("text a page showed");

    await expect(
      log.time("preview", () => {
        return Promise.reject(error);
      }),
    ).rejects.toBe(error);

    expect(log.toLines()).toEqual(["preview: 0 ms, failed"]);
  });
});
