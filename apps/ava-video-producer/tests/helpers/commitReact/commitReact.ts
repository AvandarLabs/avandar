import { setImmediate } from "node:timers/promises";
import { flushSync } from "react-dom";

/**
 * Runs an update of a mounted React tree and waits until its effects, and the
 * state they set, are drawn. Use it where a test mounts a tree and reads what
 * it drew, for example to seek a graphic the way a player does.
 *
 * React's own `act` exists in its development build only, and stock tests run
 * the production one, which draws a frame in about two thirds of the time.
 */
export async function commitReact(update: () => void): Promise<void> {
  flushSync(update);
  // State an effect sets is drawn in a task of its own, which is already
  // queued ahead of this one. Another flush runs the effects of that drawing.
  await setImmediate();
  flushSync(() => {});
  await setImmediate();
}
