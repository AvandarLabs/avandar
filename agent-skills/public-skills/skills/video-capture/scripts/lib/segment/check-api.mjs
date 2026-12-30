import {
  assertSafeName,
  assertSafeRealPath,
  getPathWithinDir,
} from "../paths.mjs";
import { GateError, makeGateResultFromCheckValue } from "./gate-result.mjs";
import { assertSinglePage } from "./page-guards.mjs";

/**
 * Creates the helpers a scene uses to check the app rather than show it:
 * `gate` and `snapshot`. `createSegment` adds them to the segment.
 */
export function createCheckApi({ name, page, now, state, shotsDir }) {
  return {
    /**
     * Checks real app state. `check` returns a boolean, or `{ ok, detail }`
     * where `detail` says what it found. A failed gate fails the run, so no
     * video claims something the app did not do.
     */
    gate: async (label, check) => {
      assertSinglePage({ name, state });
      const { ok, detail } = makeGateResultFromCheckValue(await check());
      assertSinglePage({ name, state });
      state.steps.push({ seconds: now(), label, passed: ok, detail });
      const suffix = detail ? ` (${detail})` : "";
      console.log(
        `${name} ${now().toFixed(1).padStart(6)}s gate ${label}: ${ok ? "ok" : "FAILED"}${suffix}`,
      );
      if (!ok) {
        throw new GateError(label, detail);
      }
    },
    /** Saves a screenshot to the run's shots folder, for debugging. */
    snapshot: async (label) => {
      assertSinglePage({ name, state });
      const safeLabel = assertSafeName(label, "snapshot label");
      const shotPath = getPathWithinDir({
        baseDir: shotsDir,
        parts: [`${name}-${safeLabel}.png`],
        label: "snapshot path",
      });
      assertSafeRealPath({
        baseDir: shotsDir,
        targetPath: shotPath,
        label: "snapshot path",
      });
      await page.screenshot({ path: shotPath });
    },
  };
}
