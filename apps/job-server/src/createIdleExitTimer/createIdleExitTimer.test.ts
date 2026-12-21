import { createIdleExitTimer } from "@job-server/createIdleExitTimer/createIdleExitTimer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const IDLE_EXIT_MS = 300_000;

describe("createIdleExitTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("exits once the server has been idle for the whole period", () => {
    const onIdleExit = vi.fn();
    const idleExitTimer = createIdleExitTimer({
      idleExitMs: IDLE_EXIT_MS,
      onIdleExit,
    });

    idleExitTimer.markIdle();
    vi.advanceTimersByTime(IDLE_EXIT_MS - 1);
    expect(onIdleExit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onIdleExit).toHaveBeenCalledTimes(1);
  });

  it("does not restart the countdown when idle is reported again", () => {
    const onIdleExit = vi.fn();
    const idleExitTimer = createIdleExitTimer({
      idleExitMs: IDLE_EXIT_MS,
      onIdleExit,
    });

    idleExitTimer.markIdle();
    vi.advanceTimersByTime(200_000);
    idleExitTimer.markIdle();
    vi.advanceTimersByTime(100_000);

    expect(onIdleExit).toHaveBeenCalledTimes(1);
  });

  it("stops the countdown while busy and starts a full one when idle again", () => {
    const onIdleExit = vi.fn();
    const idleExitTimer = createIdleExitTimer({
      idleExitMs: IDLE_EXIT_MS,
      onIdleExit,
    });

    idleExitTimer.markIdle();
    vi.advanceTimersByTime(200_000);
    idleExitTimer.markBusy();
    vi.advanceTimersByTime(IDLE_EXIT_MS);
    expect(onIdleExit).not.toHaveBeenCalled();

    idleExitTimer.markIdle();
    vi.advanceTimersByTime(IDLE_EXIT_MS);
    expect(onIdleExit).toHaveBeenCalledTimes(1);
  });

  it("never exits after it is cancelled", () => {
    const onIdleExit = vi.fn();
    const idleExitTimer = createIdleExitTimer({
      idleExitMs: IDLE_EXIT_MS,
      onIdleExit,
    });

    idleExitTimer.markIdle();
    idleExitTimer.cancel();
    vi.advanceTimersByTime(IDLE_EXIT_MS * 2);

    expect(onIdleExit).not.toHaveBeenCalled();
  });
});
