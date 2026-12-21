/** Counts down to an exit while the server has nothing to do. */
export type IdleExitTimer = {
  /** Stops the countdown. Called on an accepted wake or a claimed job. */
  markBusy: () => void;
  /** Starts the countdown unless one is already running. */
  markIdle: () => void;
  /** Stops the countdown for good. Called when shutdown starts. */
  cancel: () => void;
};

/**
 * Creates the timer that stops an idle job server, so its machine stops
 * until the next request starts it again.
 */
export function createIdleExitTimer(
  options: Readonly<{
    idleExitMs: number;
    /** Called once when the countdown ends. Exits the process. */
    onIdleExit: () => void;
  }>,
): IdleExitTimer {
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  let isCancelled = false;

  const clearExitTimer = () => {
    clearTimeout(exitTimer);
    exitTimer = undefined;
  };

  return {
    markBusy: clearExitTimer,
    markIdle: () => {
      if (isCancelled || exitTimer !== undefined) {
        return;
      }
      exitTimer = setTimeout(() => {
        exitTimer = undefined;
        options.onIdleExit();
      }, options.idleExitMs);
    },
    cancel: () => {
      isCancelled = true;
      clearExitTimer();
    },
  };
}
